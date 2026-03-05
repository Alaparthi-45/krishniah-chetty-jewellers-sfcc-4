'use strict';

var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var CSVStreamWriter = require('dw/io/CSVStreamWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('catalog-import-job', 'catalog-import-job');

// ToDo: need to invoke oci import job after this job completes successfully.

/**
 * Trims common whitespace including BOM and non-breaking spaces.
 * @param {*} value - any
 * @returns {string} Trimmed string value.
 */
function trimCell(value) {
    return String(value === null || typeof value === 'undefined' ? '' : value)
        .replace(/^[\s\uFEFF\u00A0]+|[\s\uFEFF\u00A0]+$/g, '');
}

/**
 * Normalizes a header name for map lookups (trimmed + lower-cased).
 * @param {string} headerName - header
 * @returns {string} Normalized header key.
 */
function normalizeHeaderKey(headerName) {
    return trimCell(headerName).toLowerCase();
}

/**
 * Returns a new row with all cell values trimmed.
 * @param {Array} row - CSV row
 * @returns {Array} Trimmed row.
 */
function sanitizeRow(row) {
    if (!row) {
        return row;
    }
    var out = [];
    for (var i = 0; i < row.length; i += 1) {
        out.push(trimCell(row[i]));
    }
    return out;
}

/**
 * @param {Object} headerMap - Map of header name => index.
 * @param {string} headerName - CSV column header name.
 * @returns {boolean} True when header exists.
 */
function headerExists(headerMap, headerName) {
    if (!headerName || !headerMap) {
        return false;
    }
    return Object.prototype.hasOwnProperty.call(headerMap, normalizeHeaderKey(headerName));
}

/**
 * @param {*} flag - Requiredness indicator (e.g. "Mandatory", "Non Mandatory").
 * @returns {boolean} True when the flag indicates mandatory.
 */
function isMandatoryFlag(flag) {
    if (flag === null || typeof flag === 'undefined') {
        return false;
    }
    var v = String(flag).trim().toLowerCase();
    return v === 'mandatory' || v === 'required' || v === 'true' || v === 'yes' || v === '1' || v === 'y' || v === 'm';
}

/**
 * @param {*} value - any
 * @returns {boolean} True when value contains non-whitespace text.
 */
function hasText(value) {
    return value !== null && typeof value !== 'undefined' && trimCell(value) !== '';
}

/**
 * Indicates whether mapping rows include the 4th pipe column (RequiredFiled).
 * @param {Array} mapRows - array of mapping rows (arrays).
 * @returns {boolean} true when at least one row has a 4th column.
 */
function mappingHasRequirednessColumn(mapRows) {
    if (!mapRows || !mapRows.length) {
        return false;
    }
    for (var i = 0; i < mapRows.length; i += 1) {
        if (mapRows[i] && mapRows[i].length > 3) {
            return true;
        }
    }
    return false;
}

/**
 * Collects required field definitions from mapping rows.
 * Mapping format: Attr Id|Header|DataType|RequiredFiled|DefaultValue|Localizable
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
                var headerName = mapRow[1] ? trimCell(mapRow[1]) : '';
                var defaultValue = mapRow[4] ? trimCell(mapRow[4]) : '';
                requiredDefs.push({
                    headerName: headerName,
                    headerKey: normalizeHeaderKey(headerName),
                    defaultValue: defaultValue
                });
            }
        }
    }

    return requiredDefs;
}

/**
 * @param {Object} headerMap - Map of header name => index.
 * @param {Array} row - CSV row.
 * @param {string[]} headerCandidates - Possible header names.
 * @returns {string} First matching value or empty string.
 */
function getValueByHeaderCandidates(headerMap, row, headerCandidates) {
    if (!row || !headerCandidates || headerCandidates.length === 0) {
        return '';
    }
    for (var i = 0; i < headerCandidates.length; i += 1) {
        var headerName = headerCandidates[i];
        if (headerExists(headerMap, headerName)) {
            var idx = headerMap[normalizeHeaderKey(headerName)];
            if (typeof idx !== 'undefined' && idx !== null && idx >= 0 && idx < row.length) {
                return row[idx] ? trimCell(row[idx]) : '';
            }
        }
    }
    return '';
}

/**
 * @param {Array} systemObjects - Mapping rows.
 * @param {Object} headerMap - Map of header name => index.
 * @param {Array} row - CSV row.
 * @returns {string} product id or empty string.
 */
function getProductIdFromMapping(systemObjects, headerMap, row) {
    if (!systemObjects || !row) {
        return '';
    }
    for (var i = 0; i < systemObjects.length; i += 1) {
        var mapRow = systemObjects[i];
        var attributeId = mapRow && mapRow[0] ? String(mapRow[0]).trim() : '';
        if (attributeId === 'product_id') {
            var headerName = mapRow[1] ? trimCell(mapRow[1]) : '';
            if (headerExists(headerMap, headerName)) {
                var idx = headerMap[normalizeHeaderKey(headerName)];
                return (row[idx] || '').toString().trim();
            }
            break;
        }
    }

    return getValueByHeaderCandidates(headerMap, row, ['product_id', 'product-id', 'Batch ID', 'ProductID', 'productId']);
}

/**
 * Converts a value to the specified data type.
 * @param {string} value - The value to convert.
 * @param {string} dataType - The data type: 'string', 'boolean', or 'float'.
 * @returns {string|boolean|number|null} - Converted value or null if conversion fails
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
        case 'string':
        default:
            return String(value);
    }
}

/**
 * Custom job step to read a source XML file and create a new SFCC catalog import XML file.
 * @param {Object} args - Job arguments: SourceFilePath, OutputFilePath, CatalogID
 * @return {Status} - Status of the job step execution
 */
exports.execute = function (args) {
    var JobEmailHelper = require('~/cartridge/scripts/helpers/JobEmailHelper');
    var preferenceHelper = require('~/cartridge/scripts/helpers/preferenceHelper');
    var defaultStoreId = preferenceHelper.getCustomPreference('defaultStoreId');
    var folderPath = args.SourceFilePath || '/CatalogImport/ProductSchema';
    var catalogID = args.catalogID || 'ckc-master-catalog';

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

    var CSVStreamReader = require('dw/io/CSVStreamReader');
    var FileReader = require('dw/io/FileReader');

    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    for (var f = 0; f < files.length; f += 1) {
        var inputFile = files[f];
        if (inputFile && inputFile.isFile() && inputFile.getName().toLowerCase().endsWith('.csv')) {
            // Generate timestamp string in IST with AM/PM marker (yyyyMMddhhmmss_a)
            var now = new Calendar(new Date());
            now.setTimeZone('Asia/Kolkata');
            var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddhhmmss_a');
            var jobRunDateTime = StringUtils.formatCalendar(now, 'dd/MM/yyyy hh:mm a');
            var fileStartTimeMs = new Date().getTime();
            var baseName = inputFile.getName().replace(/\.csv$/i, '');
            var outputFileName = 'ProductSchema_' + baseName + '_' + timestamp + '.xml';
            var outputPath = folderPath + (folderPath.endsWith('/') ? 'xml/' : '/xml/') + outputFileName;

            // OCI inventory import CSV output (Location ID, SKU, Quantity On Hand, Safety Stock)
            var ociExportPath = (args && args.ociExportPath) ? String(args.ociExportPath) : '';
            var ociOutFile = null;
            if (ociExportPath) {
                var lowerOciPath = ociExportPath.toLowerCase();
                var ociExtIdx = lowerOciPath.lastIndexOf('.csv');
                if (ociExtIdx !== -1 && ociExtIdx === lowerOciPath.length - 4) {
                    ociExportPath = ociExportPath.substring(0, ociExtIdx) + '_' + timestamp + '.csv';
                } else {
                    var sep = ociExportPath.endsWith('/') ? '' : '/';
                    ociExportPath = ociExportPath + sep + 'Inventory_' + baseName + '_' + timestamp + '.csv';
                }

                var ociFolderPathStr = ociExportPath.substring(0, ociExportPath.lastIndexOf('/'));
                var ociFolder = new File(File.IMPEX + ociFolderPathStr);
                if (!ociFolder.exists()) {
                    ociFolder.mkdirs();
                }
                ociOutFile = new File(File.IMPEX + ociExportPath);
            } else {
                // Backward compatible default: write under the same source folder
                var ociOutputFolderPath = folderPath + (folderPath.endsWith('/') ? 'oci/' : '/oci/');
                var defaultOciFolder = new File(File.IMPEX + ociOutputFolderPath);
                if (!defaultOciFolder.exists()) {
                    defaultOciFolder.mkdirs();
                }
                var ociOutputFileName = 'OCIInventory_' + baseName + '_' + timestamp + '.csv';
                ociOutFile = new File(File.IMPEX + ociOutputFolderPath + ociOutputFileName);
            }

            var ociFileWriter = new FileWriter(ociOutFile);
            var ociCsvWriter = new CSVStreamWriter(ociFileWriter);
            ociCsvWriter.writeNext(['Location ID', 'SKU', 'Quantity On Hand', 'Safety Stock']);

            var fr = new FileReader(inputFile);
            var csvReader = new CSVStreamReader(fr);
            var outFile = new File(File.IMPEX + outputPath);
            var fw = new FileWriter(outFile);
            var xw = new XMLStreamWriter(fw);
            try {
                // Write XML header
                xw.writeStartDocument('UTF-8', '1.0');
                xw.writeStartElement('catalog');
                xw.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
                xw.writeAttribute('catalog-id', catalogID);

                // Read header row
                var headerRow = sanitizeRow(csvReader.readNext());
                var headerMap = {};
                for (var h = 0; h < headerRow.length; h += 1) {
                    headerMap[normalizeHeaderKey(headerRow[h])] = h;
                }
                log.info('Header mapping: {0}', JSON.stringify(headerMap));

                // Actual data begins from row 2 (immediately after header).
                var rowNumber = 1;

                // Fetch all attribute mappings from all CatalogImportJobConfigurations custom objects
                var CustomObjectMgr = require('dw/object/CustomObjectMgr');
                var configObj = CustomObjectMgr.getCustomObject('CatalogImportConfigurations', 'Product');
                var systemObjects = [];
                var customObjects = [];
                if (configObj && configObj.custom) {
                    var sysMap = configObj.custom.systemAttributeMapping || '';
                    var cusMap = configObj.custom.customAttributeMapping || '';
                    systemObjects = String(sysMap).split('\n').filter(function (line) {
                        return line && line.trim();
                    }).map(function (line) {
                        return sanitizeRow(line.split('|'));
                    });
                    customObjects = String(cusMap).split('\n').filter(function (line) {
                        return line && line.trim();
                    }).map(function (line) {
                        return sanitizeRow(line.split('|'));
                    });
                }

                // Requiredness is controlled by mapping column 4: RequiredFiled (true/false)
                // Fallback to legacy CSV metadata row 6 validation when mappings don't include the requiredness column.
                var hasMappingRequiredness = mappingHasRequirednessColumn(systemObjects) || mappingHasRequirednessColumn(customObjects);
                var requiredSystemMappings = hasMappingRequiredness ? collectRequiredMappings(systemObjects) : [];
                var requiredCustomMappings = hasMappingRequiredness ? collectRequiredMappings(customObjects) : [];

                var fileErrors = [];
                var totalDataRows = 0;
                var convertedRows = 0;

                var row = sanitizeRow(csvReader.readNext());
                while (row !== null) {
                    rowNumber += 1;
                    if (row && row.length > 0) {
                        totalDataRows += 1;
                        var productID = getProductIdFromMapping(systemObjects, headerMap, row);
                        var missingRequired = [];
                        var missingRequiredSet = {};

                        // Validate mandatory fields based on mapping column 4 (RequiredFiled).
                        // No CSV-file-based mandatory validation is performed.
                        if (hasMappingRequiredness) {
                            var allReq = requiredSystemMappings.concat(requiredCustomMappings);
                            for (var r = 0; r < allReq.length; r += 1) {
                                var reqDef = allReq[r];
                                if (reqDef) {
                                    var reqHeader = reqDef.headerName ? trimCell(reqDef.headerName) : '';
                                    var reqHeaderKey = reqDef.headerKey ? String(reqDef.headerKey) : normalizeHeaderKey(reqHeader);
                                    var reqDefault = reqDef.defaultValue ? trimCell(reqDef.defaultValue) : '';

                                    // Only validate requiredness when the mapped header exists in the CSV.
                                    // If the column is not present, ignore mandatory validation for that mapping.
                                    if (reqHeaderKey && Object.prototype.hasOwnProperty.call(headerMap, reqHeaderKey)) {
                                        var reqValue = reqDefault;
                                        if (!hasText(reqValue)) {
                                            reqValue = row[headerMap[reqHeaderKey]];
                                        }

                                        if (!hasText(reqValue)) {
                                            var missingLabel = reqHeader || 'UNKNOWN_HEADER';
                                            var missingKey = reqHeaderKey || normalizeHeaderKey(missingLabel);
                                            if (!missingRequiredSet[missingKey]) {
                                                missingRequiredSet[missingKey] = true;
                                                missingRequired.push(missingLabel);
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if (missingRequired.length > 0) {
                            var pidForLog = productID || 'N/A';
                            log.error('Skipping row {0} for product {1} due to missing mandatory fields: {2}.', rowNumber, pidForLog, missingRequired.join(', '));
                            fileErrors.push({
                                rowNumber: rowNumber,
                                productID: pidForLog,
                                missing: missingRequired.join(', '),
                                row: JSON.stringify(row)
                            });
                        } else {
                            // Write OCI inventory CSV row using Quantity column from input CSV
                            var storeId = getValueByHeaderCandidates(headerMap, row, ['Site']);
                            if (!storeId) {
                                storeId = defaultStoreId ? String(defaultStoreId) : '';
                            }
                            var qtyRaw = getValueByHeaderCandidates(headerMap, row, ['Quantity', 'quantity']);
                            var qty = qtyRaw ? String(qtyRaw).replace(/,/g, '').trim() : '';
                            if (!/^\d+(\.\d+)?$/.test(qty)) {
                                log.error('Invalid Quantity for product {0} at row {1}: {2}. Writing 0 to OCI CSV.', productID || 'N/A', rowNumber, qtyRaw);
                                qty = '0';
                            }
                            ociCsvWriter.writeNext([storeId, productID, qty, '0']);

                            xw.writeStartElement('product');
                            xw.writeAttribute('product-id', productID);
                            convertedRows += 1;

                            // Write all mapped system attributes as XML attributes (except product_id)
                            for (var b = 0; b < systemObjects.length; b += 1) {
                                var attrMap2 = systemObjects[b];
                                var attributeId2 = attrMap2 && attrMap2[0] ? trimCell(attrMap2[0]) : '';
                                var headerName2 = attrMap2 && attrMap2[1] ? trimCell(attrMap2[1]) : '';
                                var dataType2 = attrMap2 && attrMap2[2] ? trimCell(attrMap2[2]) : '';
                                var defaultValue2 = attrMap2[4] ? attrMap2[4].trim() : '';
                                // var localizable2 = attrMap2[5] ? String(attrMap2[5]).trim() : '';

                                if (attributeId2 !== 'product_id') {
                                    var value2 = defaultValue2;
                                    if (empty(value2)) {
                                        if (headerExists(headerMap, headerName2)) {
                                            value2 = row[headerMap[normalizeHeaderKey(headerName2)]];
                                        }
                                    }
                                    var convertedValue = convertValueByDataType(value2, dataType2);
                                    if (convertedValue !== null && convertedValue !== undefined && convertedValue !== '') {
                                        xw.writeStartElement(attributeId2);
                                        /*
                                        if (localizable2 && localizable2.trim() === 'true') {
                                            xw.writeAttribute('xml:lang', 'x-default');
                                        }
                                            */
                                        xw.writeCharacters(String(convertedValue));
                                        xw.writeEndElement();
                                    }
                                }
                            }

                            xw.writeStartElement('page-attributes');
                            xw.writeEndElement();

                            // Write custom attributes as <custom-attributes><custom-attribute .../></custom-attributes>
                            xw.writeStartElement('custom-attributes');

                            // Always set availabilityStatus = '1' for all generated products
                            xw.writeStartElement('custom-attribute');
                            xw.writeAttribute('attribute-id', 'availabilityStatus');
                            xw.writeCharacters('1');
                            xw.writeEndElement();

                            for (var c = 0; c < customObjects.length; c += 1) {
                                var cattr = customObjects[c];
                                var attributeIdC = cattr && cattr[0] ? trimCell(cattr[0]) : '';
                                var headerNameC = cattr && cattr[1] ? trimCell(cattr[1]) : '';
                                var dataTypeC = cattr && cattr[2] ? trimCell(cattr[2]) : '';
                                var defaultValueC = cattr[4] ? cattr[4].trim() : '';
                                // var localizableC = cattr[5] ? String(cattr[5]).trim() : '';

                                // Prevent duplicate availabilityStatus if it exists in the mapping
                                if (!(attributeIdC && String(attributeIdC).toLowerCase() === 'availabilitystatus')) {
                                    var cvalue = defaultValueC;
                                    if (empty(cvalue) && headerExists(headerMap, headerNameC)) {
                                        cvalue = row[headerMap[normalizeHeaderKey(headerNameC)]];
                                    }
                                    var convertedCValue = convertValueByDataType(cvalue, dataTypeC);
                                    if (convertedCValue !== null && convertedCValue !== undefined && convertedCValue !== '') {
                                        xw.writeStartElement('custom-attribute');
                                        xw.writeAttribute('attribute-id', attributeIdC);

                                        /* if (localizableC && localizableC.trim() === 'true') {
                                            xw.writeAttribute('xml:lang', 'x-default');
                                        }
                                            */
                                        xw.writeCharacters(String(convertedCValue));
                                        xw.writeEndElement();
                                    }
                                }
                            }
                            xw.writeEndElement(); // custom-attributes

                            xw.writeEndElement(); // product
                        }
                    }
                    row = sanitizeRow(csvReader.readNext());
                }
                xw.writeEndElement();

                var fileEndTimeMs = new Date().getTime();
                var durationMs = fileEndTimeMs - fileStartTimeMs;

                var baseEmailData = {
                    jobName: 'Product Schema Import',
                    runDateTimeIst: jobRunDateTime,
                    durationMs: durationMs,
                    sourceFilePath: inputFile.getFullPath(),
                    totalDataRows: totalDataRows,
                    uploadedRows: convertedRows,
                    skippedRows: fileErrors.length,
                    idLabel: 'Product ID'
                };

                // Write errors file + email summary if any rows were skipped
                if (fileErrors.length > 0) {
                    var errorsFolderPath = folderPath + (folderPath.endsWith('/') ? 'errors/' : '/errors/');
                    var errorsFolder = new File(File.IMPEX + errorsFolderPath);
                    if (!errorsFolder.exists()) {
                        errorsFolder.mkdirs();
                    }

                    var errorFileName = 'ProductSchema_Errors_' + baseName + '_' + timestamp + '.txt';
                    var errorFile = new File(File.IMPEX + errorsFolderPath + errorFileName);
                    var errorWriter = new FileWriter(errorFile);
                    try {
                        errorWriter.writeLine('RowNumber | ProductID | Missing Mandatory Columns');
                        for (var eidx = 0; eidx < fileErrors.length; eidx += 1) {
                            var err = fileErrors[eidx];
                            errorWriter.writeLine(String(err.rowNumber) + ' | ' + String(err.productID) + ' | ' + String(err.missing));
                        }

                        // Total row (actual data rows excluding metadata)
                        errorWriter.writeLine('TOTAL |  | TotalDataRows=' + totalDataRows + ';UploadedRows=' + convertedRows + ';SkippedRows=' + fileErrors.length);
                    } finally {
                        try { errorWriter.close(); } catch (eclose) { /* no-op */ }
                    }

                    baseEmailData.success = false;
                    baseEmailData.reportFilePath = errorFile.getFullPath();
                    JobEmailHelper.sendJobEmail(args, 'Product Schema Import - Missing Mandatory Fields - ' + inputFile.getName(), baseEmailData);
                } else if (totalDataRows > 0 && convertedRows === totalDataRows) {
                    baseEmailData.success = true;
                    JobEmailHelper.sendJobEmail(args, 'Product Schema Import - Success - ' + inputFile.getName(), baseEmailData);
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
            } catch (e) {
                log.error('Failed to generate catalog import XML for file {0}: {1}', inputFile.getName(), String(e));
            } finally {
                try { xw.close(); fw.close(); csvReader.close(); fr.close(); } catch (e1) {
                    log.error('Error closing resources: {0}', String(e1));
                }
                try { ociCsvWriter.close(); ociFileWriter.close(); } catch (e2) { /* no-op */ }
            }
        }
    }
    return new Status(Status.OK);
};
