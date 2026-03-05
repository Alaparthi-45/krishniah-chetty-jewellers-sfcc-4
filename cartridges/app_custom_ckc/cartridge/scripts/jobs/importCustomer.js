/**
 * Job: importCustomer
 * Reads customer data from CSV file and generates a customer import XML for SFCC.
 *
 * Job Parameters:
 *   - SourceFilePath: String - Path to the source folder containing CSV files (relative to IMPEX, e.g., '/CustomerImport')
 *   - catalogID: String (optional) - Not used for customers, kept for consistency
 *
 * Configuration:
 *   - Uses CustomObject 'CatalogImportConfigurations' with key 'Customer'
 *   - Attribute mapping format: attributeId|headerName|dataType|required|defaultValue|localizable
 */

'use strict';

var File = require('dw/io/File');
var FileReader = require('dw/io/FileReader');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var CSVStreamReader = require('dw/io/CSVStreamReader');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var CustomerMgr = require('dw/customer/CustomerMgr');
var Site = require('dw/system/Site');
var log = Logger.getLogger('importCustomer', 'importCustomer');

/**
 * @param {*} flag - Requiredness indicator (e.g. true/false, "Mandatory", "Non Mandatory").
 * @returns {boolean} True when the flag indicates mandatory.
 */
function isMandatoryFlag(flag) {
    if (flag === null || typeof flag === 'undefined') {
        return false;
    }
    if (flag === true) {
        return true;
    }
    var v = String(flag).trim().toLowerCase();
    return v === 'mandatory' || v === 'required' || v === 'true' || v === 'yes' || v === '1' || v === 'y' || v === 'm';
}

/**
 * @param {*} value - any
 * @returns {boolean} True when value contains non-whitespace text.
 */
function hasText(value) {
    return value !== null && typeof value !== 'undefined' && String(value).trim() !== '';
}

/**
 * Collects required field definitions from mapping rows.
 * Mapping format: attributeId|headerName|dataType|required|defaultValue|localizable
 * @param {Array} mapRows - mapping rows (arrays).
 * @returns {Array} required definitions.
 */
function collectRequiredMappings(mapRows) {
    var requiredDefs = [];
    if (!mapRows || !mapRows.length) {
        return requiredDefs;
    }

    for (var i = 0; i < mapRows.length; i += 1) {
        var mapRow = mapRows[i];
        if (mapRow && mapRow.length >= 4) {
            var requiredFlag = mapRow[3];
            if (isMandatoryFlag(requiredFlag)) {
                var headerName = mapRow[1] ? String(mapRow[1]).trim() : '';
                var defaultValue = (mapRow.length > 4 && hasText(mapRow[4])) ? String(mapRow[4]).trim() : '';
                requiredDefs.push({
                    attributeId: mapRow[0] ? String(mapRow[0]).trim() : '',
                    headerName: headerName,
                    defaultValue: defaultValue
                });
            }
        }
    }

    return requiredDefs;
}

/**
 * Converts country name to ISO country code.
 * @param {string} countryName - The country name to convert.
 * @returns {string} - ISO country code (2 chars) or original value if not found
 */
function getCountryCodeFromName(countryName) {
    if (!countryName) return '';

    var countryUtils = require('~/cartridge/scripts/util/countryUtils');

    var countryOptions = countryUtils.getCountryCodesOptions();
    var countryNameLower = String(countryName).trim().toLowerCase();

    for (var i = 0; i < countryOptions.length; i += 1) {
        var option = countryOptions[i];
        if (option.countryName && option.countryName.toLowerCase() === countryNameLower) {
            return option.countryValue;
        }
    }

    // If not found, return first 2 characters as fallback
    return String(countryName).substring(0, 2).toUpperCase();
}

/**
 * Converts a value to the specified data type.
 * @param {string} value - The value to convert.
 * @param {string} dataType - The data type: 'string', 'boolean', 'float', 'integer', 'date'.
 * @returns {string|null} - Converted value or null if conversion fails
 */
function convertValueByDataType(value, dataType) {
    if (typeof value === 'undefined' || value === null) return null;
    switch ((dataType || '').toLowerCase()) {
        case 'boolean': {
            var boolVal = false;
            if (typeof value === 'boolean') {
                boolVal = value;
            } else if (typeof value === 'number') {
                boolVal = value !== 0;
            } else {
                var str = String(value).trim().toLowerCase();
                boolVal = (str === 'yes' || str === 'true' || str === '1' || str === 'y');
            }
            return boolVal ? 'true' : 'false';
        }
        case 'float': {
            var strVal = String(value).trim();
            return /^-?\d+(\.\d+)?$/.test(strVal) ? strVal : null;
        }
        case 'integer': {
            var intVal = String(value).trim();
            return /^-?\d+$/.test(intVal) ? intVal : null;
        }
        case 'date': {
            var dateStr = String(value).trim();
            if (!dateStr) return null;

            // Support DD-MM-YYYY, DD.MM.YYYY, DD/MM/YYYY and D-M-YYYY variants;
            // convert to ISO date format (YYYY-MM-DD) which matches xsd:date
            var ddmmyyyyPattern = /^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/;
            var match = dateStr.match(ddmmyyyyPattern);

            if (match) {
                var day = match[1];
                var month = match[2];
                var year = match[3];
                if (day.length === 1) day = '0' + day;
                if (month.length === 1) month = '0' + month;
                return year + '-' + month + '-' + day;
            }

            // Attempt to normalize ISO-like inputs (YYYY-MM-DD or full ISO)
            var isoLike = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?$/;
            var isoMatch = dateStr.match(isoLike);
            if (isoMatch) {
                return isoMatch[1] + '-' + isoMatch[2] + '-' + isoMatch[3];
            }

            // Return as-is if unable to normalize
            return dateStr;
        }
        case 'string':
        default:
            return String(value);
    }
}

/* Removed duplicate mapping function. Use `mapPreferenceKey` for preference key mapping. */

/**
 * Map an input value to a preference key.
 * Returns the preference key when the CSV value matches the mapped label or key.
 * @param {string} inputVal - The input string from CSV
 * @param {string|Array|Object} pref - Preference mapping (JSON object, array, or delimited list)
 * @returns {string} - The mapped key (code) or original input when not found
 */
function mapPreferenceKey(inputVal, pref) {
    if (!inputVal) return inputVal;
    var val = String(inputVal).trim();
    if (!pref) return val;

    var prefStr = pref;
    if (typeof pref !== 'string' && pref.length) {
        try { prefStr = pref.join('\n'); } catch (e) { prefStr = String(pref); }
    }

    try {
        var parsed = JSON.parse(prefStr);
        if (parsed) {
            if (Array.isArray(parsed)) {
                for (var i = 0; i < parsed.length; i += 1) {
                    var it = parsed[i];
                    if (it && it.code && it.title) {
                        if (String(it.title).toLowerCase() === val.toLowerCase()) return String(it.code);
                        if (String(it.code).toLowerCase() === val.toLowerCase()) return String(it.code);
                    }
                }
            } else if (typeof parsed === 'object') {
                var keys = Object.keys(parsed || {});
                for (var kidx = 0; kidx < keys.length; kidx += 1) {
                    var k = keys[kidx];
                    var pv = parsed[k];
                    if (k && k.toLowerCase() === val.toLowerCase()) return String(k);
                    if (pv && String(pv).toLowerCase() === val.toLowerCase()) return String(k);
                }
            }
        }
    } catch (e) {
        // not JSON - continue
    }

    var entries = prefStr.split(/\r?\n|,|;/);
    for (var ei = 0; ei < entries.length; ei += 1) {
        var entry = entries[ei].trim();
        if (entry) {
            var sepIdx = entry.search(/[=|:]/);
            if (sepIdx > -1) {
                var key = entry.substring(0, sepIdx).trim();
                var valstr = entry.substring(sepIdx + 1).trim();
                if (key.toLowerCase() === val.toLowerCase()) return key;
                if (valstr.toLowerCase() === val.toLowerCase()) return key;
            }

            if (entry.toLowerCase() === val.toLowerCase()) return entry;
        }
    }

    return val;
}

/**
 * Execute the job
 * @param {Object} args - Job parameters
 * @returns {dw.system.Status} - Status object indicating success or failure of the job
 */
exports.execute = function (args) {
    var JobEmailHelper = require('~/cartridge/scripts/helpers/JobEmailHelper');
    var folderPath = args.SourceFilePath || '/CustomerImport';

    var folder = new File(File.IMPEX + folderPath);
    if (!folder.exists() || !folder.isDirectory()) {
        log.error('Source folder not found or is not a directory: {0}', folder.getFullPath());
        return new Status(Status.ERROR, 'ERROR', 'Source folder not found or is not a directory: ' + folder.getFullPath());
    }

    var files = folder.listFiles();
    if (!files || files.length === 0) {
        log.error('No files found in source folder: {0}', folder.getFullPath());
        return new Status(Status.ERROR, 'ERROR', 'No files found in source folder: ' + folder.getFullPath());
    }

    for (var f = 0; f < files.length; f += 1) {
        var inputFile = files[f];
        if (inputFile && inputFile.isFile() && inputFile.getName().toLowerCase().endsWith('.csv')) {
            // Generate timestamp string (yyyyMMddHHmmss)
            var now = new Calendar(new Date());
            var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
            var baseName = inputFile.getName().replace(/\.csv$/i, '');
            var outputFileName = 'CustomerImport_' + baseName + '_' + timestamp + '.xml';
            var outputPath = folderPath + (folderPath.endsWith('/') ? 'xml/' : '/xml/') + outputFileName;

            // Email metadata (IST)
            var nowIst = new Calendar(new Date());
            nowIst.setTimeZone('Asia/Kolkata');
            var jobRunDateTime = StringUtils.formatCalendar(nowIst, 'dd/MM/yyyy hh:mm a');
            var fileStartTimeMs = new Date().getTime();

            // Ensure xml output folder exists
            var xmlFolder = new File(File.IMPEX + folderPath + (folderPath.endsWith('/') ? 'xml' : '/xml'));
            if (!xmlFolder.exists()) {
                xmlFolder.mkdirs();
            }

            var fr = new FileReader(inputFile);
            var csvReader = new CSVStreamReader(fr);
            var outFile = new File(File.IMPEX + outputPath);
            var fw = new FileWriter(outFile);
            var xw = new XMLStreamWriter(fw);

            var fileErrors = [];
            var totalDataRows = 0;

            try {
                // Write XML header
                xw.writeStartDocument('UTF-8', '1.0');
                xw.writeStartElement('customers');
                xw.writeDefaultNamespace('http://www.demandware.com/xml/impex/customer/2006-10-31');

                // Read header row
                var headerRow = csvReader.readNext();
                var headerMap = {};
                for (var h = 0; h < headerRow.length; h += 1) {
                    headerMap[headerRow[h].trim()] = h;
                }
                log.info('Header mapping: {0}', JSON.stringify(headerMap));

                // Fetch attribute mappings from CatalogImportConfigurations custom object
                var configObj = CustomObjectMgr.getCustomObject('CustomerImportConfigurations', 'Customer');
                var systemObjects = [];
                var customObjects = [];
                if (configObj && configObj.custom) {
                    var sysMap = configObj.custom.systemAttributeMapping || '';
                    var cusMap = configObj.custom.customAttributeMapping || '';

                    systemObjects = String(sysMap).split('\n').filter(function (line) {
                        return line && line.trim();
                    }).map(function (line) {
                        return line.split('|');
                    });

                    customObjects = String(cusMap).split('\n').filter(function (line) {
                        return line && line.trim();
                    }).map(function (line) {
                        return line.split('|');
                    });
                }

                var requiredMappings = collectRequiredMappings(systemObjects).concat(collectRequiredMappings(customObjects));

                var row = csvReader.readNext();
                var processedCount = 0;
                var skippedCount = 0;
                var rowNumber = 1;

                while (row !== null) {
                    rowNumber += 1;
                    if (row && row.length > 0) {
                        totalDataRows += 1;
                        try {
                            var customerNo = '';
                            var login = '';
                            var phoneMobile = '';
                            var skipWrite = false;
                            var isUpdate = false;
                            var countryForDialing = '';
                            var isIndiaForDialing = false;
                            var mobileDialingCodeValue = '';

                            // Find customer-no, login, and phone-mobile from system attributes
                            for (var a = 0; a < systemObjects.length; a += 1) {
                                var attrMap = systemObjects[a];
                                var attributeId = attrMap[0].trim();
                                var headerName = attrMap[1].trim();

                                if (attributeId === 'customer-no') {
                                    customerNo = row[headerMap[headerName]] || '';
                                } else if (attributeId === 'login') {
                                    login = row[headerMap[headerName]] || '';
                                } else if (attributeId === 'phone-mobile') {
                                    phoneMobile = row[headerMap[headerName]] || '';
                                } else if (attributeId === 'country-code') {
                                    if (headerMap[headerName] !== undefined) {
                                        countryForDialing = row[headerMap[headerName]] || '';
                                    }
                                }
                            }

                            if (countryForDialing) {
                                var countryCodeForDialing = getCountryCodeFromName(countryForDialing);
                                isIndiaForDialing = String(countryCodeForDialing || '').toUpperCase() === 'IN'
                                    || String(countryForDialing || '').trim().toLowerCase() === 'india';
                            }

                            // Mandatory field validation based on mapping required flag (4th pipe column)
                            if (requiredMappings && requiredMappings.length > 0) {
                                var missingRequired = [];
                                var missingSet = {};
                                for (var rm = 0; rm < requiredMappings.length; rm += 1) {
                                    var reqDef = requiredMappings[rm];
                                    if (reqDef && reqDef.headerName) {
                                        var idx = headerMap[reqDef.headerName];
                                        if (typeof idx !== 'undefined' && idx !== null && idx >= 0 && idx < row.length) {
                                            var cellVal = row[idx];
                                            var effectiveVal = hasText(cellVal) ? cellVal : reqDef.defaultValue;
                                            if (!hasText(effectiveVal)) {
                                                var missLabel = String(reqDef.headerName);
                                                var missKey = missLabel.toLowerCase();
                                                if (!missingSet[missKey]) {
                                                    missingSet[missKey] = true;
                                                    missingRequired.push(missLabel);
                                                }
                                            }
                                        }
                                    }
                                }

                                if (missingRequired.length > 0) {
                                    skipWrite = true;
                                    skippedCount += 1;
                                    fileErrors.push({
                                        rowNumber: rowNumber,
                                        customerNo: customerNo,
                                        login: login,
                                        phoneMobile: phoneMobile,
                                        reason: 'Missing mandatory fields: ' + missingRequired.join(', ')
                                    });
                                }
                            }

                            // Extract erpCustomerId from CSV for comparison
                            var csvErpCustomerId = '';
                            for (var erpIdx = 0; erpIdx < customObjects.length; erpIdx += 1) {
                                var erpAttr = customObjects[erpIdx];
                                if (erpAttr[0].trim() === 'erpCustomerId') {
                                    var val = row[headerMap[erpAttr[1].trim()]];
                                    if (val) {
                                        csvErpCustomerId = String(val).trim().replace(/\D/g, '');
                                        while (csvErpCustomerId.length < 10) csvErpCustomerId = '0' + csvErpCustomerId;
                                    }
                                    break;
                                }
                            }

                            /** @type {dw.customer.Profile|null} */
                            var existingProfile = null;
                            if (login) {
                                var existingByEmail = CustomerMgr.getCustomerByLogin(login);
                                if (existingByEmail) {
                                    existingProfile = existingByEmail.profile;
                                }
                            }

                            if (!existingProfile && phoneMobile) {
                                try {
                                    var existingByPhone = CustomerMgr.searchProfiles('phoneMobile = {0}', null, phoneMobile);
                                    if (existingByPhone && existingByPhone.hasNext()) {
                                        existingProfile = /** @type {dw.customer.Profile} */ (existingByPhone.next());
                                    }
                                    if (existingByPhone) {
                                        try { existingByPhone.close(); } catch (eClose) { /* ignore */ }
                                    }
                                } catch (eQuery) {
                                    log.warn('Error querying customer by phone {0}: {1}', phoneMobile, String(eQuery));
                                }
                            }

                            if (!skipWrite && existingProfile) {
                                var existingErpId = existingProfile.custom.erpCustomerId;
                                if (existingErpId === csvErpCustomerId) {
                                    customerNo = existingProfile.customerNo;
                                    isUpdate = true;
                                } else {
                                    log.error('Mismatch ERP ID for customer {0}. Existing: {1}, CSV: {2}. Skipping.', existingProfile.customerNo, existingErpId, csvErpCustomerId);
                                    skipWrite = true;
                                    skippedCount += 1;
                                    fileErrors.push({
                                        rowNumber: rowNumber,
                                        customerNo: existingProfile.customerNo,
                                        login: login,
                                        phoneMobile: phoneMobile,
                                        reason: 'Mismatch ERP ID. Existing: ' + String(existingErpId) + ', CSV: ' + String(csvErpCustomerId)
                                    });
                                }
                            }

                            if (!skipWrite) {
                                xw.writeStartElement('customer');
                                xw.writeAttribute('customer-no', customerNo);

                                // Credentials
                                xw.writeStartElement('credentials');
                                xw.writeStartElement('login');
                                xw.writeCharacters(login);
                                xw.writeEndElement(); // login
                                xw.writeEndElement(); // credentials

                                // Profile
                                xw.writeStartElement('profile');

                                // Collect Customer Name for splitting
                                var fullCustomerName = '';
                                for (var nameCheck = 0; nameCheck < systemObjects.length; nameCheck += 1) {
                                    var nameAttr = systemObjects[nameCheck];
                                    var nameAttrId = nameAttr[0].trim();
                                    var nameHeaderName = nameAttr[1].trim();

                                    if ((nameAttrId === 'first-name' || nameAttrId === 'last-name') && headerMap[nameHeaderName] !== undefined) {
                                        var nameValue = row[headerMap[nameHeaderName]];
                                        if (nameValue) {
                                            fullCustomerName = String(nameValue).trim();
                                            break;
                                        }
                                    }
                                }

                                // Split name at first space
                                var firstName = '';
                                var lastName = '';
                                if (fullCustomerName) {
                                    var firstSpaceIndex = fullCustomerName.indexOf(' ');
                                    if (firstSpaceIndex > 0) {
                                        // Name has space - split it
                                        firstName = fullCustomerName.substring(0, firstSpaceIndex).trim();
                                        lastName = fullCustomerName.substring(firstSpaceIndex + 1).trim();
                                    } else {
                                        // No space - put entire name in last-name
                                        firstName = '';
                                        lastName = fullCustomerName;
                                    }
                                }

                                // Write all mapped system attributes (except customer-no, login, and address fields)
                                var mappedCustomerTitle = null;
                                for (var b = 0; b < systemObjects.length; b += 1) {
                                    var attrMap2 = systemObjects[b];
                                    var attributeId2 = attrMap2[0].trim();
                                    var headerName2 = attrMap2[1].trim();
                                    var dataType2 = attrMap2[2].trim();
                                    var defaultValue2 = attrMap2[4] ? attrMap2[4].trim() : '';
                                    var localizable2 = attrMap2[5] ? attrMap2[5].trim() : '';

                                    // Skip customer-no, login, and address-related fields
                                    var addressFields = ['address1', 'address2', 'city', 'postal-code', 'state-code', 'country-code'];
                                    if (attributeId2 !== 'customer-no' && attributeId2 !== 'login' && addressFields.indexOf(attributeId2) === -1) {
                                        var value2 = defaultValue2;

                                        // Special handling for first-name and last-name
                                        if (attributeId2 === 'first-name') {
                                            value2 = firstName;
                                        } else if (attributeId2 === 'last-name') {
                                            value2 = lastName;
                                        } else if (empty(value2) && headerMap[headerName2] !== undefined) {
                                            value2 = row[headerMap[headerName2]];
                                        }

                                        // Map gender system attribute using site preference `genderOptions`
                                        if (attributeId2 === 'gender' || attributeId2 === 'gender-code') {
                                            try {
                                                var genderPref = Site.getCurrent().getCustomPreferenceValue('genderOptions');
                                                value2 = mapPreferenceKey(value2, genderPref);
                                            } catch (eGender) {
                                                log.warn('Error mapping gender value {0}: {1}', value2, String(eGender));
                                            }
                                        }

                                        var convertedValue = convertValueByDataType(value2, dataType2);
                                        if (convertedValue !== null && convertedValue !== undefined && convertedValue !== '') {
                                            xw.writeStartElement(attributeId2);
                                            if (localizable2 && localizable2.trim() === 'true') {
                                                xw.writeAttribute('xml:lang', 'x-default');
                                            }
                                            xw.writeCharacters(String(convertedValue));
                                            xw.writeEndElement();
                                        }
                                    }
                                }

                                // Write custom attributes
                                var hasCustom = false;
                                var losIdValue = null;
                                var panCardSubmittedFlag = false;

                                // First pass: check for LOS ID to determine isLoyaltyProgramEnrolled
                                for (var preCheck = 0; preCheck < customObjects.length; preCheck += 1) {
                                    var preAttr = customObjects[preCheck];
                                    var preAttrId = preAttr[0].trim();
                                    var preHeaderName = preAttr[1].trim();

                                    if (preAttrId === 'loyaltyEnrolmentId' && headerMap[preHeaderName] !== undefined) {
                                        losIdValue = row[headerMap[preHeaderName]];
                                        if (losIdValue) {
                                            losIdValue = String(losIdValue).trim();
                                        }
                                        break;
                                    }
                                }

                                for (var c = 0; c < customObjects.length; c += 1) {
                                    var cattr = customObjects[c];
                                    var attributeIdC = cattr[0].trim();
                                    var headerNameC = cattr[1].trim();
                                    var dataTypeC = cattr[2].trim();
                                    var defaultValueC = cattr[4] ? cattr[4].trim() : '';
                                    var localizableC = cattr[5] ? cattr[5].trim() : '';

                                    var cvalue = defaultValueC;
                                    if (empty(cvalue) && headerMap[headerNameC] !== undefined) {
                                        cvalue = row[headerMap[headerNameC]];
                                    }

                                    // Special handling for mobileDialingCode:
                                    // if empty and country is India, default to +91.
                                    if (attributeIdC === 'mobileDialingCode') {
                                        if (!hasText(cvalue) && isIndiaForDialing) {
                                            cvalue = '+91';
                                        }
                                        mobileDialingCodeValue = hasText(cvalue) ? String(cvalue).trim() : '';
                                    }

                                    // Special handling for isLoyaltyProgramEnrolled
                                    if (attributeIdC === 'isLoyaltyProgramEnrolled') {
                                        cvalue = (losIdValue && losIdValue !== '') ? 'true' : 'false';
                                    }

                                    // Special handling for customerTitle when it's stored as a custom attribute
                                    if (attributeIdC === 'customerTitle' || attributeIdC === 'customer-title') {
                                        try {
                                            var titlePref = Site.getCurrent().getCustomPreferenceValue('customerTitlesList');
                                            cvalue = mapPreferenceKey(cvalue, titlePref);
                                            // capture mapped title for address custom-attributes later
                                            if (cvalue) {
                                                mappedCustomerTitle = String(cvalue);
                                            }
                                        } catch (eTitle) {
                                            log.warn('Error mapping custom customer title value {0}: {1}', cvalue, String(eTitle));
                                        }
                                    }

                                    // Special handling for customerRecordType stored as a custom attribute
                                    if (attributeIdC === 'customerRecordType' || attributeIdC === 'customer-record-type') {
                                        try {
                                            var typePref = Site.getCurrent().getCustomPreferenceValue('customerTypeList');
                                            cvalue = mapPreferenceKey(cvalue, typePref);
                                            // no additional capture needed; will be written as custom-attribute
                                        } catch (eType) {
                                            log.warn('Error mapping custom customer record type value {0}: {1}', cvalue, String(eType));
                                        }
                                    }

                                    // Special handling for erpCustomerId - ensure 10 digits with leading zeros
                                    if (attributeIdC === 'erpCustomerId' && cvalue) {
                                        var erpIdStr = String(cvalue).trim();
                                        // Remove any non-digit characters
                                        erpIdStr = erpIdStr.replace(/\D/g, '');
                                        // Pad with leading zeros to make it 10 digits
                                        while (erpIdStr.length < 10) {
                                            erpIdStr = '0' + erpIdStr;
                                        }
                                        cvalue = erpIdStr;
                                    }

                                    // Detect PAN card presence to mark panCardSubmitted
                                    if (attributeIdC === 'panCardNumber') {
                                        if (hasText(cvalue)) {
                                            panCardSubmittedFlag = true;
                                        }
                                    }

                                    var convertedCValue = convertValueByDataType(cvalue, dataTypeC);
                                    if (convertedCValue !== null && convertedCValue !== undefined && convertedCValue !== '') {
                                        if (!hasCustom) {
                                            xw.writeStartElement('custom-attributes');
                                            hasCustom = true;
                                        }
                                        xw.writeStartElement('custom-attribute');
                                        xw.writeAttribute('attribute-id', attributeIdC);
                                        if (localizableC && localizableC.trim() === 'true') {
                                            xw.writeAttribute('xml:lang', 'x-default');
                                        }
                                        xw.writeCharacters(String(convertedCValue));
                                        xw.writeEndElement();
                                    }
                                }

                                // Add imported customer attributes
                                if (!hasCustom) {
                                    xw.writeStartElement('custom-attributes');
                                    hasCustom = true;
                                }

                                if (!isUpdate) {
                                    // isImportedCustomer - always true for imported customers
                                    xw.writeStartElement('custom-attribute');
                                    xw.writeAttribute('attribute-id', 'isImportedCustomer');
                                    xw.writeCharacters('true');
                                    xw.writeEndElement();

                                    // importedDateTime - current date and time in ISO format
                                    var importDateTime = new Calendar(new Date());
                                    var importDateTimeStr = StringUtils.formatCalendar(importDateTime, 'yyyy-MM-dd') + 'T'
                                        + StringUtils.formatCalendar(importDateTime, 'HH:mm:ss') + '.000Z';
                                    xw.writeStartElement('custom-attribute');
                                    xw.writeAttribute('attribute-id', 'importedDateTime');
                                    xw.writeCharacters(importDateTimeStr);
                                    xw.writeEndElement();

                                    // isPasswordResetRequiredForImportedCustomer - always true for imported customers
                                    xw.writeStartElement('custom-attribute');
                                    xw.writeAttribute('attribute-id', 'isPasswordResetRequiredForImportedCustomer');
                                    xw.writeCharacters('true');
                                    xw.writeEndElement();
                                }

                                // If PAN card was provided, add panCardSubmitted custom attribute
                                if (panCardSubmittedFlag) {
                                    xw.writeStartElement('custom-attribute');
                                    xw.writeAttribute('attribute-id', 'panCardSubmitted');
                                    xw.writeCharacters('true');
                                    xw.writeEndElement();
                                }

                                if (hasCustom) {
                                    xw.writeEndElement(); // custom-attributes
                                }

                                xw.writeEndElement(); // profile

                                // External profiles
                                if (login) {
                                    xw.writeStartElement('external-profiles');
                                    xw.writeStartElement('external-profile');
                                    xw.writeStartElement('provider-id');
                                    xw.writeCharacters('ckcOtpLogin');
                                    xw.writeEndElement(); // provider-id
                                    xw.writeStartElement('external-id');
                                    xw.writeCharacters(login);
                                    xw.writeEndElement(); // external-id
                                    xw.writeStartElement('email');
                                    xw.writeCharacters(login);
                                    xw.writeEndElement(); // email
                                    xw.writeEndElement(); // external-profile
                                    xw.writeEndElement(); // external-profiles
                                }

                                // Addresses - collect address data from CSV
                                var add1 = '';
                                var add2 = '';
                                var add3 = '';
                                var add4 = '';
                                var city = '';
                                var postalCode = '';
                                var state = '';
                                var country = '';

                                // Collect address fields from system attributes mapping
                                for (var addrCheck = 0; addrCheck < systemObjects.length; addrCheck += 1) {
                                    var addrAttr = systemObjects[addrCheck];
                                    var addrAttrId = addrAttr[0].trim();
                                    var addrHeaderName = addrAttr[1].trim();

                                    if (headerMap[addrHeaderName] !== undefined) {
                                        var addrValue = row[headerMap[addrHeaderName]];
                                        if (addrValue) {
                                            addrValue = String(addrValue).trim();
                                            if (addrAttrId === 'address1') {
                                                add1 = addrValue;
                                            } else if (addrAttrId === 'address2') {
                                                add2 = addrValue;
                                            } else if (addrAttrId === 'address3') {
                                                add3 = addrValue;
                                            } else if (addrAttrId === 'address4') {
                                                add4 = addrValue;
                                            } else if (addrAttrId === 'city') {
                                                city = addrValue;
                                            } else if (addrAttrId === 'postal-code') {
                                                postalCode = addrValue;
                                            } else if (addrAttrId === 'state-code') {
                                                state = addrValue;
                                            } else if (addrAttrId === 'country-code') {
                                                country = addrValue;
                                            }
                                        }
                                    }
                                }

                                // Write address if we have at least city or postal code
                                if (city || postalCode || add1) {
                                    xw.writeStartElement('addresses');
                                    xw.writeStartElement('address');
                                    xw.writeAttribute('address-id', 'primary_address');
                                    xw.writeAttribute('preferred', 'true');
                                    // Combine address lines
                                    var addressLine1 = add1;
                                    var addressLine2 = '';

                                    // Combine ADD2, ADD3, ADD4 into address2 if they exist
                                    var additionalLines = [];
                                    if (add2) {
                                        additionalLines.push(add2);
                                    }
                                    if (add3) {
                                        additionalLines.push(add3);
                                    }
                                    if (add4) {
                                        additionalLines.push(add4);
                                    }
                                    if (additionalLines.length > 0) {
                                        addressLine2 = additionalLines.join(', ');
                                    }

                                    if (firstName) {
                                        xw.writeStartElement('first-name');
                                        xw.writeCharacters(firstName);
                                        xw.writeEndElement();
                                    }

                                    if (lastName) {
                                        xw.writeStartElement('last-name');
                                        xw.writeCharacters(lastName);
                                        xw.writeEndElement();
                                    }

                                    if (addressLine1) {
                                        xw.writeStartElement('address1');
                                        xw.writeCharacters(addressLine1);
                                        xw.writeEndElement();
                                    }

                                    if (addressLine2) {
                                        xw.writeStartElement('address2');
                                        xw.writeCharacters(addressLine2);
                                        xw.writeEndElement();
                                    }

                                    if (city) {
                                        xw.writeStartElement('city');
                                        xw.writeCharacters(city);
                                        xw.writeEndElement();
                                    }

                                    if (postalCode) {
                                        xw.writeStartElement('postal-code');
                                        xw.writeCharacters(postalCode);
                                        xw.writeEndElement();
                                    }

                                    if (state) {
                                        xw.writeStartElement('state-code');
                                        xw.writeCharacters(state);
                                        xw.writeEndElement();
                                    }

                                    if (country) {
                                        var countryCode = getCountryCodeFromName(country);
                                        xw.writeStartElement('country-code');
                                        xw.writeCharacters(countryCode);
                                        xw.writeEndElement();
                                    }

                                    if (phoneMobile) {
                                        xw.writeStartElement('phone');
                                        xw.writeCharacters(phoneMobile);
                                        xw.writeEndElement();
                                    }

                                    // Address custom attributes
                                    if (login || mappedCustomerTitle || mobileDialingCodeValue) {
                                        xw.writeStartElement('custom-attributes');
                                        if (login) {
                                            xw.writeStartElement('custom-attribute');
                                            xw.writeAttribute('attribute-id', 'email');
                                            xw.writeCharacters(login);
                                            xw.writeEndElement(); // custom-attribute
                                        }
                                        if (mappedCustomerTitle) {
                                            xw.writeStartElement('custom-attribute');
                                            xw.writeAttribute('attribute-id', 'customerTitle');
                                            xw.writeCharacters(mappedCustomerTitle);
                                            xw.writeEndElement(); // custom-attribute
                                        }
                                        if (mobileDialingCodeValue) {
                                            xw.writeStartElement('custom-attribute');
                                            xw.writeAttribute('attribute-id', 'mobileDialingCode');
                                            xw.writeCharacters(mobileDialingCodeValue);
                                            xw.writeEndElement(); // custom-attribute
                                        }
                                        xw.writeEndElement(); // custom-attributes
                                    }

                                    xw.writeEndElement(); // address
                                    xw.writeEndElement(); // addresses
                                }

                                xw.writeEndElement(); // customer
                                processedCount += 1;
                            }
                        } catch (rowErr) {
                            skippedCount += 1;
                            log.error('Error processing customer row {0}: {1}', rowNumber, String(rowErr));
                            fileErrors.push({
                                rowNumber: rowNumber,
                                customerNo: '',
                                login: '',
                                phoneMobile: '',
                                reason: 'Unhandled row error: ' + String(rowErr)
                            });
                        }
                    }
                    row = csvReader.readNext();
                }

                xw.writeEndElement(); // customers

                var fileEndTimeMs = new Date().getTime();
                var durationMs = fileEndTimeMs - fileStartTimeMs;

                var baseEmailData = {
                    jobName: 'Customer Import',
                    runDateTimeIst: jobRunDateTime,
                    durationMs: durationMs,
                    sourceFilePath: inputFile.getFullPath(),
                    outputFilePath: outFile.getFullPath(),
                    totalDataRows: totalDataRows,
                    uploadedRows: processedCount,
                    skippedRows: skippedCount,
                    idLabel: 'Customer No'
                };

                if (fileErrors.length > 0) {
                    var errorsFolderPath = folderPath + (folderPath.endsWith('/') ? 'errors/' : '/errors/');
                    var errorsFolder = new File(File.IMPEX + errorsFolderPath);
                    if (!errorsFolder.exists()) {
                        errorsFolder.mkdirs();
                    }

                    var errorFileName = 'CustomerImport_Errors_' + baseName + '_' + timestamp + '.txt';
                    var errorFile = new File(File.IMPEX + errorsFolderPath + errorFileName);
                    var errorWriter = new FileWriter(errorFile);
                    try {
                        errorWriter.writeLine('RowNumber | CustomerNo | Login | PhoneMobile | Reason');
                        for (var eidx = 0; eidx < fileErrors.length; eidx += 1) {
                            var err = fileErrors[eidx];
                            errorWriter.writeLine(String(err.rowNumber) + ' | ' + String(err.customerNo) + ' | ' + String(err.login) + ' | ' + String(err.phoneMobile) + ' | ' + String(err.reason));
                        }
                        errorWriter.writeLine('TOTAL |  |  |  | TotalDataRows=' + totalDataRows + ';UploadedRows=' + processedCount + ';SkippedRows=' + skippedCount);
                    } finally {
                        try { errorWriter.close(); } catch (eclose) { /* no-op */ }
                    }

                    baseEmailData.success = false;
                    baseEmailData.errorMessage = 'Skipped rows detected; see report for details.';
                    baseEmailData.reportFilePath = errorFile.getFullPath();
                    JobEmailHelper.sendJobEmail(args, 'Customer Import - Skipped Rows - ' + inputFile.getName(), baseEmailData);
                } else if (totalDataRows > 0 && processedCount === totalDataRows) {
                    baseEmailData.success = true;
                    JobEmailHelper.sendJobEmail(args, 'Customer Import - Success - ' + inputFile.getName(), baseEmailData);
                }

                // Move input file to Archive folder and rename with timestamp
                var lastSep = inputFile.getFullPath().lastIndexOf('/');
                var parentFolder = inputFile.getFullPath().substring(0, lastSep + 1);
                var archiveFolder = new File(parentFolder + File.SEPARATOR + 'Archive');
                if (!archiveFolder.exists()) {
                    archiveFolder.mkdirs();
                }
                var archivedFile = new File(archiveFolder.getFullPath() + File.SEPARATOR + baseName + '_' + timestamp + '.csv');
                if (!inputFile.renameTo(archivedFile)) {
                    log.error('Failed to move input file {0} to archive as {1}', inputFile.getFullPath(), archivedFile.getFullPath());
                } else {
                    log.info('Moved input file {0} to archive as {1}', inputFile.getFullPath(), archivedFile.getFullPath());
                }

                log.info('importCustomer job completed for file: {0}', inputFile.getName());
                log.info('Processed: {0}, Skipped: {1}', processedCount, skippedCount);
                log.info('Output file: {0}', outFile.getFullPath());
            } catch (e) {
                log.error('Failed to generate customer import XML for file {0}: {1}', inputFile.getName(), String(e));
            } finally {
                try {
                    xw.close(); fw.close(); csvReader.close(); fr.close();
                } catch (e1) {
                    log.error('Error closing resources: {0}', String(e1));
                }
            }
        }
    }

    return new Status(Status.OK);
};

