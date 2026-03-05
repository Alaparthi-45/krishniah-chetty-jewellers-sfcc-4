'use strict';

var File = require('dw/io/File');
var FileReader = require('dw/io/FileReader');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('catalog-import-dyoj-job', 'catalog-import-dyoj-job');

/**
 * Converts a value to the specified data type.
 * @param {string} value - The value to convert.
 * @param {string} dataType - The data type: 'string', 'boolean', 'float', or 'integer'.
 * @returns {string|boolean|number|null} - The converted value or null if conversion is not possible.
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
 * Custom job step to read a source CSV file and create a new SFCC catalog import XML file for DYOJ Products.
 * @param {Object} args - Job arguments: SourceFilePath, OutputFilePath, CatalogID
 * @returns {Status} - Status of the job step execution
 */
exports.execute = function (args) {
    var folderPath = args.SourceFilePath || '/CatalogImport/DYOJSchema';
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
            // Generate timestamp string (yyyyMMddHHmmss)
            var now = new Calendar(new Date());
            var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
            var baseName = inputFile.getName().replace(/\.csv$/i, '');
            // Extract folder path as string
            var filePathStr = inputFile.getFullPath();
            var lastSep = filePathStr.lastIndexOf('/') > -1 ? filePathStr.lastIndexOf('/') : filePathStr.lastIndexOf('\\');
            var folderPathStr = (typeof filePathStr === 'string' && lastSep > -1) ? filePathStr.substring(0, lastSep + 1) : '';
            var outputFileName = 'DYOJSchema_' + baseName + '_' + timestamp + '.xml';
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

                // Read header row (after skipping 8 rows)
                var headerRow = csvReader.readNext();
                var headerMap = {};
                for (var h = 0; h < headerRow.length; h += 1) {
                    headerMap[headerRow[h].trim()] = h;
                }
                log.info('Header mapping: {0}', JSON.stringify(headerMap));

                // Fetch all attribute mappings from CatalogImportConfigurations custom object for DYOJProduct
                var CustomObjectMgr = require('dw/object/CustomObjectMgr');
                var configObj = CustomObjectMgr.getCustomObject('CatalogImportConfigurations', 'DYOJProduct');
                var systemObjects = [];
                var customObjects = [];
                if (configObj && configObj.custom) {
                    if (configObj.custom.systemAttributeMapping) {
                        systemObjects = configObj.custom.systemAttributeMapping.split('\n').map(function (line) {
                            return line.split('|');
                        });
                    }
                    if (configObj.custom.customAttributeMapping) {
                        customObjects = configObj.custom.customAttributeMapping.split('\n').map(function (line) {
                            return line.split('|');
                        });
                    }
                }
                // Skip the first 8 rows (header already read, so skip 7 more)
                for (var skip = 0; skip < 7; skip += 1) {
                    csvReader.readNext();
                }
                var row = csvReader.readNext();
                while (row !== null) {
                    if (row && row.length !== 0) {
                        var productID = '';
                        for (var a = 0; a < systemObjects.length; a += 1) {
                            var attrMap = systemObjects[a];
                            var attributeId = attrMap[0].trim();
                            var headerName = attrMap[1].trim();
                            if (attributeId === 'product_id') {
                                productID = row[headerMap[headerName]] || '';
                                break;
                            }
                        }

                        if (!productID) {
                            log.error('Skipping row due to missing product ID. Row: {0}', JSON.stringify(row));
                        } else {
                            xw.writeStartElement('product');
                            xw.writeAttribute('product-id', productID);

                            // Write all mapped system attributes as XML elements (except product_id)
                            for (var b = 0; b < systemObjects.length; b += 1) {
                                var attrMap2 = systemObjects[b];
                                var attributeId2 = attrMap2[0].trim();
                                var headerName2 = attrMap2[1].trim();
                                var dataType2 = attrMap2[2].trim();
                                // var requiredField2 = attrMap2[3];
                                var defaultValue2 = attrMap2[4] ? attrMap2[4].trim() : '';
                                var localizable2 = attrMap2[5] ? attrMap2[5].trim() : '';

                                if (attributeId2 !== 'product_id') {
                                    var value2 = defaultValue2;
                                    if (empty(value2) && headerMap[headerName2] !== undefined) {
                                        value2 = row[headerMap[headerName2]];
                                    }
                                    var convertedValue = convertValueByDataType(value2, dataType2);
                                    if (convertedValue !== null && convertedValue !== undefined && convertedValue !== '') {
                                        xw.writeStartElement(attributeId2);
                                        if (localizable2 && localizable2.toLowerCase() === 'true') {
                                            xw.writeAttribute('xml:lang', 'x-default');
                                        }
                                        xw.writeCharacters(String(convertedValue));
                                        xw.writeEndElement();
                                    }
                                }
                            }

                            // Write custom attributes as <custom-attributes><custom-attribute .../></custom-attributes>
                            xw.writeStartElement('custom-attributes');

                            // Default attributes
                            xw.writeStartElement('custom-attribute');
                            xw.writeAttribute('attribute-id', 'isDYOJProduct');
                            xw.writeCharacters('true');
                            xw.writeEndElement();

                            xw.writeStartElement('custom-attribute');
                            xw.writeAttribute('attribute-id', 'quantity');
                            xw.writeCharacters('1');
                            xw.writeEndElement();

                            for (var c = 0; c < customObjects.length; c += 1) {
                                var cattr = customObjects[c];
                                var attributeIdC = cattr[0].trim();
                                var headerNameC = cattr[1].trim();
                                var dataTypeC = cattr[2].trim();
                                // var requiredFieldC = cattr[3];
                                var defaultValueC = cattr[4] ? cattr[4].trim() : '';
                                var localizableC = cattr[5] ? cattr[5].trim() : '';

                                var cvalue = defaultValueC;
                                if (empty(cvalue) && headerMap[headerNameC] !== undefined) {
                                    cvalue = row[headerMap[headerNameC]];
                                }
                                var convertedCValue = convertValueByDataType(cvalue, dataTypeC);
                                if (convertedCValue !== null && convertedCValue !== undefined && convertedCValue !== '') {
                                    xw.writeStartElement('custom-attribute');
                                    xw.writeAttribute('attribute-id', attributeIdC);
                                    if (localizableC && localizableC.toLowerCase() === 'true') {
                                        xw.writeAttribute('xml:lang', 'x-default');
                                    }
                                    xw.writeCharacters(String(convertedCValue));
                                    xw.writeEndElement();
                                }
                            }
                            xw.writeEndElement(); // custom-attributes
                            xw.writeEndElement(); // product
                        }
                    }
                    row = csvReader.readNext();
                }
                xw.writeEndElement(); // catalog
                xw.writeEndDocument();
                log.info('Catalog import job completed for file: {0}', inputFile.getName());
            } catch (e) {
                log.error('Failed to generate catalog import XML for file {0}: {1}, {2}', inputFile.getName(), e, e.stack);
            } finally {
                try {
                    xw.close(); fw.close(); csvReader.close(); fr.close();
                } catch (e1) {
                    log.error('Error closing resources: {0}', e1.message);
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
