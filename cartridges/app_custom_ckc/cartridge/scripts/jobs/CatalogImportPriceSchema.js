'use strict';

var System = require('dw/system/System');
var File = require('dw/io/File');
var CSVStreamReader = require('dw/io/CSVStreamReader');
var FileReader = require('dw/io/FileReader');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('catalog-import-job', 'catalog-import-job');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var ProductMgr = require('dw/catalog/ProductMgr');

var SELLING_PRICE_WITHOUT_PROMOTION = 'Selling Price Without Promotion';
var SELLING_PRICE_WITH_PROMOTION = 'Selling Price with Promotion';
var SKU_ID = 'sku id';
var ENTITY = 'entity';
var INR = 'INR';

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
 * @param {*} value - any
 * @returns {boolean} True when value contains non-whitespace text.
 */
function hasText(value) {
    return value !== null && typeof value !== 'undefined' && trimCell(value) !== '';
}

/**
 * @param {*} value - any
 * @returns {boolean} True when value is a number >= 0 (supports decimals and commas).
 */
function isValidNonNegativeNumber(value) {
    if (!hasText(value)) {
        return false;
    }
    // Some CSV exports include non-breaking spaces (\u00A0) which `trim()` may not remove reliably in SFCC's JS engine.
    var v = String(value).replace(/,/g, '').replace(/[\s\uFEFF\u00A0]/g, '');
    if (!/^\d+(\.\d+)?$/.test(v)) {
        return false;
    }
    return Number(v) >= 0;
}

/**
 * @param {*} value - any
 * @returns {boolean} True when value is a number > 0 (supports decimals and commas).
 */
function isValidPositiveNumber(value) {
    if (!hasText(value)) {
        return false;
    }
    var v = String(value).replace(/,/g, '').replace(/[\s\uFEFF\u00A0]/g, '');
    if (!/^\d+(\.\d+)?$/.test(v)) {
        return false;
    }
    return Number(v) > 0;
}

/**
 * @param {*} value - any
 * @returns {boolean} True when value is a finite number (not NaN/Infinity).
 */
function isFiniteNumber(value) {
    if (typeof Number.isFinite === 'function') {
        return Number.isFinite(value);
    }
    // Fallback for older SFCC JS engines.
    return typeof value === 'number' && value !== Infinity && value !== -Infinity && String(value) !== 'NaN';
}

/**
 * @param {*} flag - Requiredness indicator (e.g. "true", "false", "Mandatory", "Non Mandatory").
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
 * Validates a CSV row against attribute mapping requiredness + data types.
 * - Only validates a mapping when its header exists in the CSV header row.
 * - Required fields are enforced based on mapping column 4.
 * - Numeric validation is applied to float/integer/text when a value is present.
 * @param {Array} row - CSV row.
 * @param {Object} headerMap - normalized headerKey => index.
 * @param {Array} mapRows - mapping rows arrays.
 * @returns {string[]} invalid/missing column names.
 */
function getInvalidColumnsForPriceSchemaRowByMapping(row, headerMap, mapRows) {
    var invalid = [];
    if (!row || !headerMap || !mapRows) {
        return invalid;
    }

    for (var i = 0; i < mapRows.length; i += 1) {
        var mapRow = mapRows[i];
        if (mapRow && mapRow.length >= 4) {
            var headerName = mapRow[1] ? trimCell(mapRow[1]) : '';
            var headerKey = normalizeHeaderKey(headerName);
            if (headerKey && Object.prototype.hasOwnProperty.call(headerMap, headerKey)) {
                var idx = headerMap[headerKey];
                var cellValue = (idx >= 0 && idx < row.length) ? row[idx] : null;
                var requiredFlag = mapRow[3];
                var isRequired = isMandatoryFlag(requiredFlag);
                var dataType = mapRow[2] ? String(mapRow[2]).trim().toLowerCase() : '';
                var defaultValue = (mapRow.length > 4 && hasText(mapRow[4])) ? trimCell(mapRow[4]) : '';
                var effectiveValue = hasText(cellValue) ? cellValue : defaultValue;

                // If a float column value is empty/null:
                // - mandatory: keep empty so it fails mandatory validation
                // - non-mandatory: default to 0.0
                if (dataType === 'float' && !hasText(effectiveValue) && !isRequired) {
                    effectiveValue = '0.0';
                }

                if (isRequired && !hasText(effectiveValue)) {
                    invalid.push(headerName || ('COL_' + (idx + 1)));
                } else if (hasText(effectiveValue)) {
                    // For numeric-like types, validate numeric only when a value is present.
                    if (dataType === 'float' || dataType === 'integer' || dataType === 'text') {
                        if (!isValidNonNegativeNumber(effectiveValue)) {
                            invalid.push(headerName || ('COL_' + (idx + 1)));
                        } else if (dataType === 'integer') {
                            var digits = String(effectiveValue).replace(/,/g, '').replace(/[\s\uFEFF\u00A0]/g, '');
                            if (!/^\d+$/.test(digits)) {
                                invalid.push(headerName || ('COL_' + (idx + 1)));
                            }
                        }
                    }
                }
            }
        }
    }

    return invalid;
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
 * Checks if a CSV row is effectively empty (all cells blank after trimming).
 * @param {Array} row - CSV row
 * @returns {boolean} True when all cells are empty.
 */
function isRowEffectivelyEmpty(row) {
    if (!row || row.length === 0) {
        return true;
    }
    for (var i = 0; i < row.length; i += 1) {
        if (hasText(row[i])) {
            return false;
        }
    }
    return true;
}

/**
 * Creates a pricebook XML file from the given CSV input file.
 * @param {*} inputFile - The input CSV file.
 * @param {*} outputFolder - The output folder for the XML file.
 * @param {*} priceType - The type of price (e.g., 'list-price', 'sale-price').
 * @param {*} priceHeader - The header name for the price column in the CSV.
 * @param {*} timestamp - The timestamp to include in the XML file name.
 * @returns {void}
 */
function createPricebookXML(inputFile, outputFolder, priceType, priceHeader, timestamp) {
    var productPriceHelpers = require('~/cartridge/scripts/helpers/productPriceHelpers');
    var fr = new FileReader(inputFile, 'UTF-8');
    var csvReader = new CSVStreamReader(fr);
    var headerRow = sanitizeRow(csvReader.readNext());
    if (!headerRow) {
        log.error('No header row found in file: {0}', inputFile.getName());
        csvReader.close();
        fr.close();
        return;
    }
    // Convert headerRow to lowercase for easy comparison
    var lowerHeaderRow = headerRow.map(function (h) { return trimCell(h).toLowerCase(); });
    var lowerPriceHeader = priceHeader.trim().toLowerCase();
    var skuIdx = lowerHeaderRow.indexOf(SKU_ID);
    var priceIdx = lowerHeaderRow.indexOf(lowerPriceHeader);
    if (skuIdx === -1 || priceIdx === -1) {
        log.error('Required columns not found in file: {0}', inputFile.getName());
        csvReader.close();
        fr.close();
        return;
    }
    var baseName = inputFile.getName().replace(/\.csv$/i, '');
    var xmlFolder = new File(outputFolder.getFullPath() + File.SEPARATOR + 'PriceBookXML');
    if (!xmlFolder.exists()) {
        xmlFolder.mkdirs();
    }
    var xmlFileName = 'PriceBook_' + baseName + '-' + priceType + '-' + timestamp + '.xml';
    var outputFile = new File(xmlFolder.getFullPath() + File.SEPARATOR + xmlFileName);
    var fw = new FileWriter(outputFile, 'UTF-8');
    var xsw = new XMLStreamWriter(fw);
    xsw.writeStartElement('pricebooks');
    xsw.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/pricebook/2006-10-31');
    xsw.writeStartElement('pricebook');
    xsw.writeStartElement('header');
    xsw.writeAttribute('pricebook-id', priceType === 'list-price' ? 'ckc-inr-list-prices' : 'ckc-inr-sale-prices');
    xsw.writeStartElement('currency');
    xsw.writeCharacters(INR);
    xsw.writeEndElement();
    xsw.writeStartElement('display-name');
    xsw.writeAttribute('xml:lang', 'x-default');
    xsw.writeCharacters(priceType === 'list-price' ? 'List Prices' : 'Sale Prices');
    xsw.writeEndElement();
    xsw.writeStartElement('online-flag');
    xsw.writeCharacters('true');
    xsw.writeEndElement();
    xsw.writeEndElement();
    xsw.writeStartElement('price-tables');
    var row = sanitizeRow(csvReader.readNext());
    while (row !== null) {
        var productId = row[skuIdx];
        var rawPrice = (priceIdx >= 0 && priceIdx < row.length) ? row[priceIdx] : null;
        var price = hasText(rawPrice) ? String(rawPrice).replace(/,/g, '').replace(/[\s\uFEFF\u00A0]/g, '') : '';
        if (hasText(productId) && hasText(price) && isValidPositiveNumber(price)) {
            var finalPrice = productPriceHelpers.getNetPriceExcludingGST(productId, price);
            var finalPriceNum = Number(finalPrice);
            if (finalPrice !== null && typeof finalPrice !== 'undefined' && isFiniteNumber(finalPriceNum)) {
                xsw.writeStartElement('price-table');
                xsw.writeAttribute('product-id', productId);
                xsw.writeStartElement('amount');
                xsw.writeAttribute('quantity', '1');
                xsw.writeCharacters(finalPriceNum.toFixed(2) + '');
                xsw.writeEndElement();
                xsw.writeEndElement();
            }
        }
        row = sanitizeRow(csvReader.readNext());
    }
    xsw.writeEndElement(); // price-tables
    xsw.writeEndElement(); // pricebook
    xsw.writeEndElement(); // pricebooks
    xsw.writeEndDocument();
    xsw.close();
    fw.close();
    csvReader.close();
    fr.close();
}

/**
 * Converts price from INR to the specified currency using exchange rates from system preferences.
 * @param {*} sourcePrice - The source price in INR
 * @param {*} currency - The target currency
 * @returns {string} The converted price in the target currency, formatted to 3 decimals.
 */
function priceByCurrency(sourcePrice, currency) {
    var organizationValue = System.getPreferences();
    var priceBookValue = organizationValue.getCustom()[currency];
    var pricebookInfo = priceBookValue ? JSON.parse(String(priceBookValue)) : null;
    var priceBook = pricebookInfo && pricebookInfo.length > 0 ? pricebookInfo[0] : null;
    var exchangeRate = priceBook['exchange-rate'];
    var price = Number(sourcePrice) * exchangeRate;
    return price.toFixed(3);
}
/**
 * Converts a value to the specified data type.
 * @param {*} value - The value to convert.
 * @param {*} dataType - The data type to convert to.
 * @returns {*} - The converted value.
 */
function convertValueByDataType(value, dataType) {
    if (typeof value === 'undefined' || value === null) return null;
    var trimmedValue = value ? String(value).replace(/^[\s\uFEFF\u00A0]+|[\s\uFEFF\u00A0]+$/g, '') : value;
    switch (dataType) {
        case 'boolean': {
            var boolVal = false;
            if (typeof trimmedValue === 'boolean') {
                boolVal = trimmedValue;
            } else if (typeof trimmedValue === 'number') {
                boolVal = trimmedValue !== 0;
            } else {
                var str = String(trimmedValue).replace(/^[\s\uFEFF\u00A0]+|[\s\uFEFF\u00A0]+$/g, '').toLowerCase();
                boolVal = (str === 'yes' || str === 'true' || str === '1' || str === 'y');
            }
            return boolVal ? 'true' : 'false';
        }
        case 'float': {
            var strVal = String(trimmedValue);
            return /^-?\d+(\.\d+)?$/.test(strVal) ? strVal : null;
        }
        case 'integer': {
            var intVal = String(trimmedValue);
            return /^-?\d+$/.test(intVal) ? intVal : null;
        }
        case 'text': {
            var textVal = String(trimmedValue);
            var digitsINR = /^-?\d+(\.\d+)?$/.test(textVal) ? textVal : 0.0;
            var priceObject = {
                inr: Number(digitsINR),
                usd: priceByCurrency(digitsINR, 'USDPriceBook'),
                eur: priceByCurrency(digitsINR, 'EURPriceBook'),
                gbp: priceByCurrency(digitsINR, 'GBPPriceBook')
            };
            return JSON.stringify(priceObject);
        }
        case 'string':
        default:
            return String(trimmedValue);
    }
}

/**
 * Gets the effective (row or default) value for a mapped attribute id.
 * Applies float defaulting to 0.0 when not mandatory.
 * @param {string} attributeId - mapping attribute id
 * @param {Object} attrMapById - attributeId => mapping row
 * @param {Object} headerMap - normalized headerKey => index
 * @param {Array} row - CSV row
 * @returns {string} effective value
 */
function getEffectiveMappedValue(attributeId, attrMapById, headerMap, row) {
    if (!attributeId || !attrMapById || !row) {
        return '';
    }

    var mapRow = attrMapById[attributeId];
    if (!mapRow) {
        return '';
    }

    var headerName = mapRow[1];
    var dataType = mapRow[2] ? String(mapRow[2]).trim() : '';
    var requiredFlag = mapRow[3];
    var defaultValue = (mapRow.length > 4 && hasText(mapRow[4])) ? trimCell(mapRow[4]) : '';

    var headerKey = normalizeHeaderKey(headerName);
    var idx = (headerKey && headerMap && Object.prototype.hasOwnProperty.call(headerMap, headerKey))
        ? headerMap[headerKey]
        : -1;
    var rawValue = (idx >= 0 && idx < row.length) ? row[idx] : null;
    var effectiveValue = hasText(rawValue) ? rawValue : defaultValue;

    if (String(dataType).toLowerCase() === 'float' && !hasText(effectiveValue) && !isMandatoryFlag(requiredFlag)) {
        effectiveValue = '0.0';
    }

    return String(effectiveValue);
}

exports.execute = function (args) {
    var JobEmailHelper = require('~/cartridge/scripts/helpers/JobEmailHelper');
    var productPriceHelpers = require('~/cartridge/scripts/helpers/productPriceHelpers');

    var executionType = args && args.executionType ? String(args.executionType).trim() : '';
    var executionTypeNormalized = executionType.toLowerCase();
    var isBatchExecution = executionTypeNormalized === 'batch';
    var productEntity = args && args.productEntity ? String(args.productEntity).trim() : '';
    var subjectPrefix = isBatchExecution
        ? ('Price Batch Import' + (productEntity ? (' - ' + productEntity) : ''))
        : 'Price Schema Import';

    var sourceFolderPath = args.SourceFilePath || '/src/CatalogImport/PriceSchema';
    var catalogID = args.CatalogID || 'ckc-master-catalog';
    var folder = new File(File.IMPEX + sourceFolderPath);
    if (!folder.exists() || !folder.isDirectory()) {
        log.error('Source folder not found or is not a directory: {0}', folder.getFullPath());
        return new Status(Status.ERROR, 'ERROR', 'Source folder not found or is not a directory: ' + folder.getFullPath());
    }
    var files = folder.listFiles();
    if (!files || files.length === 0) {
        log.error('No files found in source folder: {0}', folder.getFullPath());
        return new Status(Status.ERROR, 'ERROR', 'No files found in source folder: ' + folder.getFullPath());
    }
    var now = new Calendar(new Date());
    now.setTimeZone('Asia/Kolkata');
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddhhmmss_a');
    var jobRunDateTime = StringUtils.formatCalendar(now, 'dd/MM/yyyy hh:mm a');
    var CustomObjectMgr = require('dw/object/CustomObjectMgr');
    for (var f = 0; f < files.length; f += 1) {
        var inputFile = files[f];
        if (inputFile && inputFile.isFile() && inputFile.getName().toLowerCase().endsWith('.csv')) {
            var fileStartTimeMs = new Date().getTime();
            var baseName = inputFile.getName().replace(/\.csv$/i, '');
            var filePathStr = inputFile.getFullPath();
            var lastSep = filePathStr.lastIndexOf('/') > -1 ? filePathStr.lastIndexOf('/') : filePathStr.lastIndexOf('\\');
            var folderPathStr = (typeof filePathStr === 'string' && lastSep > -1) ? filePathStr.substring(0, lastSep + 1) : '';
            // --- Product Custom Attribute XML ---
            var xmlFolderPath = folderPathStr + 'ProductXML' + File.SEPARATOR;
            var xmlFolder = new File(xmlFolderPath);
            if (!xmlFolder.exists()) {
                xmlFolder.mkdirs();
            }
            var outputFileName = 'ProductPriceAttr_' + baseName + '_' + timestamp + '.xml';
            var outFile = new File(xmlFolderPath + outputFileName);
            var fw = new FileWriter(outFile);
            var fr = new FileReader(inputFile);
            var csvReader = new CSVStreamReader(fr);
            var xw = new XMLStreamWriter(fw);
            var fileErrors = [];
            var totalDataRows = 0;
            var convertedRows = 0;
            var idIndex = -1;
            var idLabel = 'Product ID';
            try {
                xw.writeStartDocument('UTF-8', '1.0');
                xw.writeStartElement('catalog');
                xw.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
                xw.writeAttribute('catalog-id', catalogID);
                var headerRow = sanitizeRow(csvReader.readNext());
                if (!headerRow) {
                    log.error('No header row found in file: {0}', inputFile.getName());
                    var headerEmailData = {
                        jobName: subjectPrefix,
                        runDateTimeIst: jobRunDateTime,
                        durationMs: 0,
                        sourceFilePath: inputFile.getFullPath(),
                        totalDataRows: 0,
                        uploadedRows: 0,
                        skippedRows: 0,
                        idLabel: 'Product ID',
                        success: false,
                        reportFilePath: '',
                        error: 'No header row found in file.'
                    };
                    try {
                        JobEmailHelper.sendJobEmail(args, subjectPrefix + ' - Missing Header - ' + inputFile.getName(), headerEmailData);
                    } catch (emailErr) {
                        log.error('Failed to send missing-header email for file {0}: {1}', inputFile.getName(), String(emailErr));
                    }
                    try { xw.close(); fw.close(); csvReader.close(); fr.close(); } catch (e1) { /* no-op */ }
                }
                var headerMap = {};
                var duplicateHeaders = [];
                for (var h = 0; h < headerRow.length; h += 1) {
                    var hdrKey = normalizeHeaderKey(headerRow[h]);
                    if (hdrKey) {
                        if (!Object.prototype.hasOwnProperty.call(headerMap, hdrKey)) {
                            headerMap[hdrKey] = h;
                        } else {
                            duplicateHeaders.push(trimCell(headerRow[h]) || ('COL_' + (h + 1)));
                        }
                    }
                }
                log.info('Header mapping: {0}', JSON.stringify(headerMap));
                if (duplicateHeaders.length > 0) {
                    log.warn('Duplicate header(s) detected after normalization (first index used): {0}', duplicateHeaders.join(', '));
                }

                var headerLength = headerRow.length;
                var sellingWithPromoKey = normalizeHeaderKey(SELLING_PRICE_WITH_PROMOTION);
                var sellingWithoutPromoKey = normalizeHeaderKey(SELLING_PRICE_WITHOUT_PROMOTION);
                var sellingWithPromoIndex = Object.prototype.hasOwnProperty.call(headerMap, sellingWithPromoKey)
                    ? headerMap[sellingWithPromoKey]
                    : -1;
                var sellingWithoutPromoIndex = Object.prototype.hasOwnProperty.call(headerMap, sellingWithoutPromoKey)
                    ? headerMap[sellingWithoutPromoKey]
                    : -1;
                var configObj = CustomObjectMgr.getCustomObject('CatalogImportConfigurations', 'Product');
                var ecomObjects = [];
                if (configObj && configObj.custom) {
                    ecomObjects = String(configObj.custom.priceAttributeMapping || '').split('\n').filter(function (line) {
                        return line && line.trim();
                    }).map(function (line) {
                        return sanitizeRow(line.split('|'));
                    });
                }

                var attrMapById = {};
                for (var am = 0; am < ecomObjects.length; am += 1) {
                    var amRow = ecomObjects[am];
                    var amId = amRow && amRow[0] ? String(amRow[0]).trim() : '';
                    if (amId && !Object.prototype.hasOwnProperty.call(attrMapById, amId)) {
                        attrMapById[amId] = amRow;
                    }
                }

                // Determine Product ID column index from mapping or SKU header
                for (var mi = 0; mi < ecomObjects.length; mi += 1) {
                    var mapRow = ecomObjects[mi];
                    var attrId = mapRow && mapRow[0] ? String(mapRow[0]).trim() : '';
                    if (attrId === 'product_id') {
                        var pidHeader = mapRow[1] ? String(mapRow[1]).trim() : '';
                        var pidKey = normalizeHeaderKey(pidHeader);
                        if (pidKey && Object.prototype.hasOwnProperty.call(headerMap, pidKey)) {
                            idIndex = headerMap[pidKey];
                            idLabel = pidHeader;
                        }
                        break;
                    }
                }
                if (idIndex < 0) {
                    var lowerHeaders = headerRow.map(function (colName) { return String(colName || '').trim().toLowerCase(); });
                    var skuIdx = lowerHeaders.indexOf(SKU_ID);
                    if (skuIdx > -1) {
                        idIndex = skuIdx;
                        idLabel = headerRow[skuIdx] ? String(headerRow[skuIdx]).trim() : idLabel;
                    }
                }

                // Allow 'Entity' column as mandatory text (string), not numeric.
                var lowerHeadersForEntity = headerRow.map(function (colName) { return String(colName || '').trim().toLowerCase(); });
                var entityIndex = lowerHeadersForEntity.indexOf(ENTITY);
                var textColumnIndexes = [];
                if (entityIndex > -1) {
                    textColumnIndexes.push(entityIndex);
                }

                var row = sanitizeRow(csvReader.readNext());
                // CSV row number is 1-based and includes the header row.
                // Header is row 1, first data line is row 2.
                var csvRowNumber = 1;
                // Data row number counts non-empty data rows only (excludes header and fully blank lines).
                var dataRowNumber = 0;
                while (row !== null) {
                    csvRowNumber += 1;

                    // Skip truly blank rows to keep reporting aligned with actual SKU rows.
                    if (!isRowEffectivelyEmpty(row)) {
                        dataRowNumber += 1;
                        totalDataRows += 1;

                        var productID = '';
                        for (var a = 0; a < ecomObjects.length; a += 1) {
                            var attrMap = ecomObjects[a];
                            var attributeId = attrMap[0];
                            var headerName = attrMap[1];
                            if (attributeId === 'product_id') {
                                var pidHeaderKey = normalizeHeaderKey(headerName);
                                if (pidHeaderKey && Object.prototype.hasOwnProperty.call(headerMap, pidHeaderKey)) {
                                    productID = row[headerMap[pidHeaderKey]] || '';
                                }
                                break;
                            }
                        }

                        if (!productID && typeof idIndex === 'number' && idIndex >= 0 && idIndex < row.length) {
                            productID = row[idIndex] || '';
                        }
                        productID = String(productID || '').trim();

                        var productExists = !!ProductMgr.getProduct(productID);

                        var invalidColumns = getInvalidColumnsForPriceSchemaRowByMapping(row, headerMap, ecomObjects);
                        var invalidDetails = invalidColumns.slice(0);

                        // Selling prices must be present and > 0.
                        // If 0/blank/non-positive, row is skipped and reported.
                        for (var pc0 = 0; pc0 < ecomObjects.length; pc0 += 1) {
                            var prow0 = ecomObjects[pc0];
                            var pAttrId0 = prow0 && prow0[0] ? String(prow0[0]).trim() : '';
                            if (pAttrId0 === 'sellingPriceWithPromotion' || pAttrId0 === 'sellingPriceWithoutPromotion') {
                                var pHeaderName0 = prow0[1] ? String(prow0[1]).trim() : '';
                                var pHeaderKey0 = normalizeHeaderKey(pHeaderName0);
                                if (pHeaderKey0 && Object.prototype.hasOwnProperty.call(headerMap, pHeaderKey0)) {
                                    var pIdx0 = headerMap[pHeaderKey0];
                                    var pRaw0 = (pIdx0 >= 0 && pIdx0 < row.length) ? row[pIdx0] : null;
                                    var pDefault0 = (prow0.length > 4 && hasText(prow0[4])) ? trimCell(prow0[4]) : '';
                                    var pEffective0 = hasText(pRaw0) ? pRaw0 : pDefault0;

                                    if (!isValidPositiveNumber(pEffective0)) {
                                        if (invalidColumns.indexOf(pHeaderName0) === -1) {
                                            invalidColumns.push(pHeaderName0);
                                        }
                                        invalidDetails.push(pHeaderName0 + ' (must be > 0)');
                                    }
                                }
                            }
                        }

                        // Validate net price calculation for known selling price columns
                        if (invalidColumns.length === 0) {
                            for (var pc = 0; pc < ecomObjects.length; pc += 1) {
                                var prow = ecomObjects[pc];
                                var pAttrId = prow && prow[0] ? String(prow[0]).trim() : '';
                                if (pAttrId === 'sellingPriceWithPromotion' || pAttrId === 'sellingPriceWithoutPromotion') {
                                    var pHeaderName = prow[1] ? String(prow[1]).trim() : '';
                                    var pHeaderKey = normalizeHeaderKey(pHeaderName);
                                    if (pHeaderKey && Object.prototype.hasOwnProperty.call(headerMap, pHeaderKey)) {
                                        var pIdx = headerMap[pHeaderKey];
                                        var pValRaw = (pIdx >= 0 && pIdx < row.length) ? row[pIdx] : null;
                                        var pDefault = (prow.length > 4 && hasText(prow[4])) ? trimCell(prow[4]) : '';
                                        var pVal = hasText(pValRaw) ? pValRaw : pDefault;
                                        if (isValidPositiveNumber(pVal)) {
                                            var netPrice = productPriceHelpers.getNetPriceExcludingGST(productID, String(pVal));
                                            if (netPrice === null || typeof netPrice === 'undefined') {
                                                invalidColumns.push(pHeaderName);
                                                invalidDetails.push(pHeaderName + ' (net price calc failed: product not found)');
                                            } else if (!isFiniteNumber(Number(netPrice))) {
                                                invalidColumns.push(pHeaderName);
                                                invalidDetails.push(pHeaderName + ' (net price calc failed: invalid number)');
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if (invalidColumns.length > 0) {
                            var pidForLog = productID || 'N/A';
                            var issueText = (invalidDetails.length > 0) ? invalidDetails.join(', ') : invalidColumns.join(', ');
                            log.error('Skipping CSV row {0} (data row {1}) for product {2} due to validation issues: {3}.', csvRowNumber, dataRowNumber, pidForLog, issueText);

                            var withPromoVal = '[HEADER_NOT_FOUND]';
                            if (sellingWithPromoIndex > -1) {
                                withPromoVal = (sellingWithPromoIndex < row.length) ? row[sellingWithPromoIndex] : '[OUT_OF_RANGE]';
                            }

                            var withoutPromoVal = '[HEADER_NOT_FOUND]';
                            if (sellingWithoutPromoIndex > -1) {
                                withoutPromoVal = (sellingWithoutPromoIndex < row.length) ? row[sellingWithoutPromoIndex] : '[OUT_OF_RANGE]';
                            }

                            fileErrors.push({
                                rowNumber: csvRowNumber,
                                dataRowNumber: dataRowNumber,
                                productID: pidForLog,
                                missing: issueText,
                                rowLength: row.length,
                                headerLength: headerLength,
                                productExists: productExists,
                                sellingPriceWithPromotion: withPromoVal,
                                sellingPriceWithoutPromotion: withoutPromoVal
                            });
                        } else {
                            xw.writeStartElement('product');
                            xw.writeAttribute('product-id', productID);
                            var hasCustom = false;
                            for (var c = 0; c < ecomObjects.length; c += 1) {
                                var cattr = ecomObjects[c];
                                var attributeIdC = cattr[0];
                                var headerNameC = cattr[1];
                                var dataType = cattr[2].trim();
                                var requiredFlag = cattr[3];
                                var defaultValue = cattr[4];
                                if (attributeIdC !== 'product_id') {
                                    var cHeaderKey = normalizeHeaderKey(headerNameC);
                                    var cvalue = (cHeaderKey && Object.prototype.hasOwnProperty.call(headerMap, cHeaderKey)
                                        && row[headerMap[cHeaderKey]] !== undefined && row[headerMap[cHeaderKey]] !== null && row[headerMap[cHeaderKey]] !== '')
                                        ? row[headerMap[cHeaderKey]]
                                        : defaultValue;

                                    // If float column is empty/null, default it to 0.0 only when NOT mandatory.
                                    if (String(dataType).toLowerCase() === 'float' && !hasText(cvalue) && !isMandatoryFlag(requiredFlag)) {
                                        cvalue = '0.0';
                                    }

                                    if (attributeIdC === 'sellingPriceWithPromotion' || attributeIdC === 'sellingPriceWithoutPromotion') {
                                        var netPriceVal = productPriceHelpers.getNetPriceExcludingGST(productID, cvalue);
                                        cvalue = (netPriceVal !== null && typeof netPriceVal !== 'undefined') ? Number(netPriceVal).toFixed(2) : '';
                                    }

                                    if (attributeIdC === 'totalMakingCost') {
                                        var makingRaw = getEffectiveMappedValue('makingPrice', attrMapById, headerMap, row);
                                        var wastageRaw = getEffectiveMappedValue('wastagePrice', attrMapById, headerMap, row);

                                        var makingClean = String(makingRaw).replace(/,/g, '').replace(/[\s\uFEFF\u00A0]/g, '');
                                        var wastageClean = String(wastageRaw).replace(/,/g, '').replace(/[\s\uFEFF\u00A0]/g, '');

                                        var makingNum = isValidNonNegativeNumber(makingClean) ? Number(makingClean) : 0;
                                        var wastageNum = isValidNonNegativeNumber(wastageClean) ? Number(wastageClean) : 0;

                                        cvalue = String(makingNum + wastageNum);
                                    }

                                    var convertedCValue = convertValueByDataType(cvalue, dataType);
                                    if (convertedCValue !== null && convertedCValue !== undefined && convertedCValue !== '') {
                                        if (!hasCustom) {
                                            xw.writeStartElement('custom-attributes');
                                            hasCustom = true;
                                        }
                                        xw.writeStartElement('custom-attribute');
                                        xw.writeAttribute('attribute-id', attributeIdC);
                                        xw.writeCharacters(String(convertedCValue));
                                        xw.writeEndElement();
                                    }
                                }
                            }
                            if (hasCustom) {
                                xw.writeEndElement(); // custom-attributes
                            }
                            xw.writeEndElement(); // product
                            convertedRows += 1;
                        }
                    }
                    row = sanitizeRow(csvReader.readNext());
                }
                xw.writeEndElement(); // catalog
                xw.writeEndDocument();
                log.info('Catalog import job completed for file: {0}', inputFile.getName());
            } catch (e) {
                log.error('Failed to generate catalog import XML for file {0}: {1}', inputFile.getName(), String(e));
            } finally {
                try {
                    xw.close(); fw.close(); csvReader.close(); fr.close();
                } catch (e1) {
                    log.error('Error closing resources: {0}', String(e1));
                }
            }

            var fileEndTimeMs = new Date().getTime();
            var durationMs = fileEndTimeMs - fileStartTimeMs;

            var baseEmailData = {
                jobName: subjectPrefix,
                runDateTimeIst: jobRunDateTime,
                durationMs: durationMs,
                sourceFilePath: inputFile.getFullPath(),
                totalDataRows: totalDataRows,
                uploadedRows: convertedRows,
                skippedRows: fileErrors.length,
                idLabel: idLabel
            };

            if (fileErrors.length > 0) {
                var errorsFolder = new File(folderPathStr + 'errors');
                if (!errorsFolder.exists()) {
                    errorsFolder.mkdirs();
                }
                var errorFileName = 'PriceSchema_Errors_' + baseName + '_' + timestamp + '.txt';
                var errorFile = new File(errorsFolder.getFullPath() + File.SEPARATOR + errorFileName);
                var errorWriter = new FileWriter(errorFile);
                try {
                    errorWriter.writeLine('CSVRowNumber | DataRowNumber | ProductID | Validation Issues | ProductExists | RowLen/HeaderLen | Parsed Selling Price with Promotion | Parsed Selling Price Without Promotion');
                    for (var eidx = 0; eidx < fileErrors.length; eidx += 1) {
                        var err = fileErrors[eidx];
                        var rowLenText = 'row=' + String(err.rowLength) + ';header=' + String(err.headerLength);
                        var parsedWithPromo = trimCell(err.sellingPriceWithPromotion).replace(/\|/g, '/');
                        var parsedWithoutPromo = trimCell(err.sellingPriceWithoutPromotion).replace(/\|/g, '/');
                        errorWriter.writeLine([
                            String(err.rowNumber),
                            String(err.dataRowNumber),
                            String(err.productID),
                            String(err.missing),
                            String(!!err.productExists),
                            rowLenText,
                            parsedWithPromo,
                            parsedWithoutPromo
                        ].join(' | '));
                    }
                    errorWriter.writeLine([
                        'TOTAL',
                        '',
                        'TotalDataRows=' + totalDataRows + ';UploadedRows=' + convertedRows + ';SkippedRows=' + fileErrors.length
                    ].join(' | '));
                } finally {
                    try { errorWriter.close(); } catch (eclose) { /* no-op */ }
                }

                baseEmailData.success = false;
                baseEmailData.reportFilePath = errorFile.getFullPath();
                JobEmailHelper.sendJobEmail(args, subjectPrefix + ' - Missing Mandatory Fields - ' + inputFile.getName(), baseEmailData);
            } else if (totalDataRows > 0 && convertedRows === totalDataRows) {
                baseEmailData.success = true;
                JobEmailHelper.sendJobEmail(args, subjectPrefix + ' - Success - ' + inputFile.getName(), baseEmailData);
            }

            // --- Pricebook XML ---
            createPricebookXML(inputFile, folder, 'list-price', SELLING_PRICE_WITHOUT_PROMOTION, timestamp);
            createPricebookXML(inputFile, folder, 'sale-price', SELLING_PRICE_WITH_PROMOTION, timestamp);
            // --- Archive CSV ---
            var archiveFolder = new File(folderPathStr + File.SEPARATOR + 'Archive');
            if (!archiveFolder.exists()) {
                archiveFolder.mkdirs();
            }
            var archivedFile = new File(archiveFolder.getFullPath() + File.SEPARATOR + baseName + '_' + timestamp + '.csv');
            if (!inputFile.renameTo(archivedFile)) {
                log.error('Failed to move input file {0} to archive as {1}', inputFile.getFullPath(), archivedFile.getFullPath());
            } else {
                log.info('Moved input file {0} to archive as {1}', inputFile.getFullPath(), archivedFile.getFullPath());
            }
        }
    }
    return new Status(Status.OK);
};
