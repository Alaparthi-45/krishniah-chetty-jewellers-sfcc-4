'use strict';

var File = require('dw/io/File');
var FileReader = require('dw/io/FileReader');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('catalog-import-job', 'catalog-import-job');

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
 * @param {Array} ecomObjects - Mapping rows.
 * @param {Object} headerMap - Map of header name => index.
 * @param {Array} row - CSV row.
 * @returns {string} product id or empty string.
 */
function getProductIdFromMapping(ecomObjects, headerMap, row) {
    if (!ecomObjects || !row) {
        return '';
    }
    for (var i = 0; i < ecomObjects.length; i += 1) {
        var mapRow = ecomObjects[i];
        var attributeId = mapRow && mapRow[0] ? String(mapRow[0]).trim() : '';
        if (attributeId === 'product_id') {
            var headerName = mapRow[1] ? String(mapRow[1]).trim() : '';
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
 * @param {string} dataType - The data type: 'string', 'boolean', 'float', or 'integer'.
 * @returns {string|boolean|number|null} - The converted value or null if conversion is not possible.
 */
function convertValueByDataType(value, dataType) {
    if (typeof value === 'undefined' || value === null) return null;
    var trimmedValue = value ? value.trim() : value;
    switch (dataType) {
        case 'boolean': {
            var boolVal = false;
            if (typeof trimmedValue === 'boolean') {
                boolVal = trimmedValue;
            } else if (typeof trimmedValue === 'number') {
                boolVal = trimmedValue !== 0;
            } else {
                var str = String(trimmedValue).toLowerCase();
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
        case 'string':
        default:
            return String(trimmedValue);
    }
}

/**
 * Custom job step to read a source XML file and create a new SFCC catalog import XML file.
 * @param {Object} args - Job arguments: SourceFilePath, OutputFilePath, CatalogID
 * @returns {Status} - Status of the job step execution
 */
exports.execute = function (args) {
    var JobEmailHelper = require('~/cartridge/scripts/helpers/JobEmailHelper');
    var folderPath = args.SourceFilePath || '/CatalogImport/ECOMSchema';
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

    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var CSVStreamReader = require('dw/io/CSVStreamReader');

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
            // Extract folder path as string
            var filePathStr = inputFile.getFullPath();
            var lastSep = filePathStr.lastIndexOf('/') > -1 ? filePathStr.lastIndexOf('/') : filePathStr.lastIndexOf('\\');
            var folderPathStr = (typeof filePathStr === 'string' && lastSep > -1) ? filePathStr.substring(0, lastSep + 1) : '';
            var outputFileName = 'ECOMSchema_' + baseName + '_' + timestamp + '.xml';
            // Ensure 'xml' subfolder exists
            var xmlFolderPath = folderPathStr + 'xml' + File.SEPARATOR;
            var xmlFolder = new File(xmlFolderPath);
            if (!xmlFolder.exists()) {
                xmlFolder.mkdirs();
            }
            var outputPath = xmlFolderPath + outputFileName;
            var outFile = new File(outputPath);
            var fw = new FileWriter(outFile);
            var fr = new FileReader(inputFile);
            var csvReader = new CSVStreamReader(fr);
            var xw = new XMLStreamWriter(fw);
            try {
                // Write XML header
                xw.writeStartDocument('UTF-8', '1.0');
                xw.writeStartElement('catalog');
                xw.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
                xw.writeAttribute('catalog-id', catalogID);

                // New ECOM schema format:
                // Row 1: headers
                // Row 2: Mandatory/Non Mandatory flags
                // Row 3+: actual data
                var headerRow = sanitizeRow(csvReader.readNext());
                if (!headerRow) {
                    throw new Error('No header row found in file: ' + inputFile.getName());
                }
                var mandatoryFlagsRow = sanitizeRow(csvReader.readNext());
                if (!mandatoryFlagsRow) {
                    log.warn('Mandatory flags row (file row 2) not found. Mandatory validation will be skipped for file: {0}', inputFile.getName());
                }

                var headerMap = {};
                for (var h = 0; h < headerRow.length; h += 1) {
                    headerMap[normalizeHeaderKey(headerRow[h])] = h;
                }
                log.info('Header mapping: {0}', JSON.stringify(headerMap));

                // Fetch all attribute mappings from all CatalogImportJobConfigurations custom objects
                var CustomObjectMgr = require('dw/object/CustomObjectMgr');
                var configObj = CustomObjectMgr.getCustomObject('CatalogImportConfigurations', 'Product');
                var ecomObjects = [];
                if (configObj && configObj.custom && configObj.custom.ecomAttributeMapping) {
                    ecomObjects = String(configObj.custom.ecomAttributeMapping).split('\n').filter(function (line) {
                        return line && line.trim();
                    }).map(function (line) {
                        return sanitizeRow(line.split('|'));
                    });
                }

                // Start counting from row 2 (we already consumed row 1 + row 2)
                var rowNumber = 2;

                var fileErrors = [];
                var totalDataRows = 0;
                var convertedRows = 0;

                var row = sanitizeRow(csvReader.readNext());
                while (row !== null) {
                    rowNumber += 1;
                    if (row && row.length !== 0) {
                        totalDataRows += 1;
                        var productID = getProductIdFromMapping(ecomObjects, headerMap, row);
                        var missingRequired = [];

                        // Validate mandatory columns based on CSV row 2 (per column)
                        if (mandatoryFlagsRow) {
                            for (var col = 0; col < headerRow.length; col += 1) {
                                var headerNameCol = headerRow[col] ? trimCell(headerRow[col]) : ('COL_' + (col + 1));
                                var flagCol = (col < mandatoryFlagsRow.length) ? mandatoryFlagsRow[col] : null;
                                if (isMandatoryFlag(flagCol)) {
                                    var valueCol = (col < row.length) ? row[col] : null;
                                    if (!hasText(valueCol)) {
                                        missingRequired.push(headerNameCol);
                                    }
                                }
                            }
                        }

                        if (missingRequired.length > 0) {
                            var pidForLog = productID || 'N/A';
                            log.error('Skipping row {0} for product {1} due to missing mandatory fields: {2}', rowNumber, pidForLog, missingRequired.join(', '));
                            fileErrors.push({
                                rowNumber: rowNumber,
                                productID: pidForLog,
                                missing: missingRequired.join(', ')
                            });
                        } else {
                            xw.writeStartElement('product');
                            xw.writeAttribute('product-id', productID);
                            convertedRows += 1;

                            // Write custom attributes as <custom-attributes><custom-attribute .../></custom-attributes>
                            var hasCustom = false;
                            for (var c = 0; c < ecomObjects.length; c += 1) {
                                var cattr = ecomObjects[c];
                                var attributeIdC = cattr[0];
                                var headerNameC = cattr[1];
                                var dataType = cattr[2].trim();
                                // var requiredField = cattr[3];
                                var defaultValue = cattr[4];
                                if (attributeIdC !== 'product_id') {
                                    var headerKeyC = normalizeHeaderKey(headerNameC);
                                    var cvalue = (headerKeyC && Object.prototype.hasOwnProperty.call(headerMap, headerKeyC)
                                        && row[headerMap[headerKeyC]] !== undefined && row[headerMap[headerKeyC]] !== null && row[headerMap[headerKeyC]] !== '')
                                        ? row[headerMap[headerKeyC]]
                                        : defaultValue;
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
                        }
                    }
                    row = sanitizeRow(csvReader.readNext());
                }
                xw.writeEndElement(); // catalog
                xw.writeEndDocument();

                var fileEndTimeMs = new Date().getTime();
                var durationMs = fileEndTimeMs - fileStartTimeMs;

                var baseEmailData = {
                    jobName: 'ECOM Schema Import',
                    runDateTimeIst: jobRunDateTime,
                    durationMs: durationMs,
                    sourceFilePath: inputFile.getFullPath(),
                    totalDataRows: totalDataRows,
                    uploadedRows: convertedRows,
                    skippedRows: fileErrors.length,
                    idLabel: 'Batch ID'
                };

                // Write errors file + email summary if any rows were skipped
                if (fileErrors.length > 0) {
                    var errorsFolderPath = folderPath + (folderPath.endsWith('/') ? 'errors/' : '/errors/');
                    var errorsFolder = new File(File.IMPEX + errorsFolderPath);
                    if (!errorsFolder.exists()) {
                        errorsFolder.mkdirs();
                    }

                    var errorFileName = 'ECOMSchema_Errors_' + baseName + '_' + timestamp + '.txt';
                    var errorFile = new File(File.IMPEX + errorsFolderPath + errorFileName);
                    var errorWriter = new FileWriter(errorFile);
                    try {
                        errorWriter.writeLine('RowNumber | Batch ID | Missing Mandatory Columns');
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
                    JobEmailHelper.sendJobEmail(args, 'ECOM Schema Import - Missing Mandatory Fields - ' + inputFile.getName(), baseEmailData);
                } else if (totalDataRows > 0 && convertedRows === totalDataRows) {
                    baseEmailData.success = true;
                    JobEmailHelper.sendJobEmail(args, 'ECOM Schema Import - Success - ' + inputFile.getName(), baseEmailData);
                }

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
            // Move input file to Archive folder and rename with timestamp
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
        }
    }
    return new Status(Status.OK);
};
