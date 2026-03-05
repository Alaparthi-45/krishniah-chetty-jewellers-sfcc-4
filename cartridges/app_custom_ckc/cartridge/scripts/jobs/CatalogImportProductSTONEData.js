'use strict';

var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('catalog-import-job', 'catalog-import-job');

/**
 * Converts a string to camelCase.
 * @param {string} str - The string to convert.
 * @returns {string} - The camelCased string output.
 */
function toCamelCase(str) {
    return str.replace(/[-_\s]+(.)?/g, function (match, chr) {
        return chr ? chr.toUpperCase() : '';
    }).replace(/^(.)/, function (match, chr) {
        return chr ? chr.toLowerCase() : '';
    });
}

/**
 * Maps a row object from the source CSV/XLS file to the desired format for the catalog import.
 * @param {*} rowObj - The row object to map.
 * @returns {*} - The mapped row object.
 */
function mapStoneRow(rowObj) {
    var newObj = {};
    for (var k = 0; k < Object.keys(rowObj).length; k += 1) {
        var key = Object.keys(rowObj)[k];
        var cleanKey = key.replace(/\./g, '');
        if (cleanKey.trim() !== 'SKU ID' && cleanKey.trim() !== 'Brand') {
            newObj[toCamelCase(cleanKey)] = rowObj[key];
        }
    }
    return newObj;
}
/**
 * Custom job step to read a source XLS/CSV file and create a new SFCC catalog import XML file with a custom attribute containing a JSON array.
 * @param {Object} args - Job arguments: SourceFilePath, OutputFilePath, CatalogID
 * @returns {dw.system.Status} - Status object indicating the result of the job step
 */
exports.execute = function (args) {
    var JobEmailHelper = require('~/cartridge/scripts/helpers/JobEmailHelper');
    var sourceFolderPath = args.SourceFilePath || '/CatalogImport/ProductSTONESchema';
    var catalogID = args.CatalogID || 'ckc-master-catalog';
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var now = new Calendar(new Date());
    now.setTimeZone('Asia/Kolkata');
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
    var jobRunDateTime = StringUtils.formatCalendar(now, 'dd/MM/yyyy hh:mm a');
    var jobStartTimeMs = new Date().getTime();
    var outputPath;
    if (args.OutputFilePath) {
        // If the provided OutputFilePath does not already contain a timestamp, add it before the extension
        var extIdx = args.OutputFilePath.lastIndexOf('.');
        if (extIdx > -1 && args.OutputFilePath.indexOf(timestamp) === -1) {
            outputPath = args.OutputFilePath.slice(0, extIdx) + '_' + timestamp + args.OutputFilePath.slice(extIdx);
        } else {
            outputPath = args.OutputFilePath;
        }
    } else {
        outputPath = '/CatalogImport/ProductSTONESchema/catalog-import-products_stone_' + timestamp + '.xml';
    }

    var folder = new File(File.IMPEX + sourceFolderPath);
    if (!folder.exists() || !folder.isDirectory()) {
        log.error('Source folder not found or is not a directory: {0}', folder.getFullPath());
        JobEmailHelper.sendJobEmail(args, 'Stone Schema Import - Failed', {
            success: false,
            jobName: 'Stone Schema Import',
            runDateTimeIst: jobRunDateTime,
            durationMs: new Date().getTime() - jobStartTimeMs,
            sourceFilePath: folder.getFullPath(),
            outputFilePath: File.IMPEX + outputPath,
            totalDataRows: 0,
            uploadedRows: 0,
            skippedRows: 0,
            errorMessage: 'Source folder not found or is not a directory: ' + folder.getFullPath()
        });
        return new Status(Status.ERROR, 'ERROR', 'Source folder not found or is not a directory: ' + folder.getFullPath());
    }

    var files = folder.listFiles();
    if (!files || files.length === 0) {
        log.error('No files found in source folder: {0}', folder.getFullPath());
        JobEmailHelper.sendJobEmail(args, 'Stone Schema Import - Failed', {
            success: false,
            jobName: 'Stone Schema Import',
            runDateTimeIst: jobRunDateTime,
            durationMs: new Date().getTime() - jobStartTimeMs,
            sourceFilePath: folder.getFullPath(),
            outputFilePath: File.IMPEX + outputPath,
            totalDataRows: 0,
            uploadedRows: 0,
            skippedRows: 0,
            errorMessage: 'No files found in source folder: ' + folder.getFullPath()
        });
        return new Status(Status.ERROR, 'ERROR', 'No files found in source folder: ' + folder.getFullPath());
    }

    var CSVStreamReader = require('dw/io/CSVStreamReader');
    var FileReader = require('dw/io/FileReader');
    var headers = null;
    var totalDataRows = 0;
    var uploadedRows = 0;
    var skippedRows = 0;
    var hadProcessingErrors = false;
    var processingErrors = [];
    var errorReportFile = null;
    var outFile = new File(File.IMPEX + outputPath);
    var fw = new FileWriter(outFile);
    var xw = new XMLStreamWriter(fw);

    /**
     * Flush grouped rows for a product to XML.
     * @param {string} productId - Product id.
     * @param {Object} grouped - Grouped rows by product id.
     * @returns {void}
     */
    function flushProduct(productId, grouped) {
        if (!productId || !grouped || !grouped[productId] || grouped[productId].length === 0) {
            return;
        }

        xw.writeStartElement('product');
        xw.writeAttribute('product-id', productId);
        xw.writeStartElement('custom-attributes');
        xw.writeStartElement('custom-attribute');
        xw.writeAttribute('attribute-id', 'stoneData');
        var stoneRows = grouped[productId].map(function (rowObj) {
            return mapStoneRow(rowObj);
        });
        xw.writeCData(JSON.stringify(stoneRows));
        xw.writeEndElement(); // custom-attribute
        xw.writeEndElement(); // custom-attributes
        xw.writeEndElement(); // product
        uploadedRows += 1;
    }

    /**
     * Create an error report file under IMPEX errors folder.
     * @returns {dw.io.File|null} Error report file.
     */
    function createErrorReportFile() {
        var errorsFolderPath = sourceFolderPath + (String(sourceFolderPath).endsWith('/') ? 'errors/' : '/errors/');
        var errorsFolder = new File(File.IMPEX + errorsFolderPath);
        if (!errorsFolder.exists()) {
            errorsFolder.mkdirs();
        }
        var errorFileName = 'StoneSchema_Errors_' + timestamp + '.txt';
        return new File(File.IMPEX + errorsFolderPath + errorFileName);
    }

    try {
        // Write XML header
        xw.writeStartDocument('UTF-8', '1.0');
        xw.writeStartElement('catalog');
        xw.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
        xw.writeAttribute('catalog-id', catalogID);

        // Process each file and write product XML as soon as its rows are grouped
        for (var f = 0; f < files.length; f += 1) {
            var inputFile = files[f];
            if (inputFile.isFile() && inputFile.getName().toLowerCase().endsWith('.csv')) {
                var baseName = inputFile.getName().replace(/\.csv$/i, '');
                var fr = new FileReader(inputFile);
                var csvReader = new CSVStreamReader(fr);
                var headerRow = csvReader.readNext();
                if (!headerRow) {
                    log.error('No header row found in file: {0}', inputFile.getName());
                    hadProcessingErrors = true;
                    processingErrors.push({
                        fileName: inputFile.getName(),
                        rowNumber: 1,
                        reason: 'No header row found'
                    });
                    csvReader.close();
                    fr.close();
                } else {
                    var productIdHeader = headerRow[0].trim();
                    // Build headers array, skipping productName and brand
                    if (!headers) {
                        headers = [productIdHeader];
                        for (var h = 1; h < headerRow.length; h += 1) {
                            // Skip productName and brand (index 1 and 2)
                            headers.push(headerRow[h].trim());
                        }
                    }
                    var grouped = {};
                    var row = csvReader.readNext();
                    var previousProductId = null;
                    var count = 0;
                    var pid = null;
                    var rowNumber = 1;
                    while (row !== null) {
                        rowNumber += 1;
                        if (!row || row.length === 0) {
                            log.error('Empty row found in file: {0}', inputFile.getName());
                            skippedRows += 1;
                            hadProcessingErrors = true;
                            processingErrors.push({
                                fileName: inputFile.getName(),
                                rowNumber: rowNumber,
                                reason: 'Empty row'
                            });
                        } else {
                            var obj = {};
                            // Only map headers (skipping productName and brand)
                            for (var i = 0; i < headers.length; i += 1) {
                                obj[headers[i]] = row[i];
                            }
                            pid = obj[productIdHeader];
                            if (!empty(pid)) {
                                totalDataRows += 1;
                                if (count > 0 && previousProductId && previousProductId !== pid) {
                                    flushProduct(previousProductId, grouped);
                                    grouped = {};
                                }
                                if (!grouped[pid]) grouped[pid] = [];
                                grouped[pid].push(obj);
                            } else {
                                skippedRows += 1;
                                hadProcessingErrors = true;
                                processingErrors.push({
                                    fileName: inputFile.getName(),
                                    rowNumber: rowNumber,
                                    reason: 'Missing product id'
                                });
                            }
                        }
                        row = csvReader.readNext();
                        count += 1;
                        previousProductId = pid;
                    }

                    // Flush the last product group after reaching EOF
                    if (previousProductId) {
                        flushProduct(previousProductId, grouped);
                    }

                    csvReader.close();
                    fr.close();
                }
                // Move input file to Archive folder and rename with timestamp
                var filePathStr = inputFile.getFullPath();
                var lastSep = filePathStr.lastIndexOf('/') > -1 ? filePathStr.lastIndexOf('/') : filePathStr.lastIndexOf('\\');
                var parentFolder = (typeof filePathStr === 'string' && lastSep > -1) ? filePathStr.substring(0, lastSep + 1) : '';
                var archiveFolder = new File(parentFolder + File.SEPARATOR + 'Archive');
                if (!archiveFolder.exists()) {
                    archiveFolder.mkdirs();
                }

                var archivedFile = new File(archiveFolder.getFullPath() + File.SEPARATOR + baseName + '_' + timestamp + '.csv');
                if (!inputFile.renameTo(archivedFile)) {
                    log.error('Failed to move input file {0} to archive as {1}', inputFile.getFullPath(), archivedFile.getFullPath());
                    hadProcessingErrors = true;
                    processingErrors.push({
                        fileName: inputFile.getName(),
                        rowNumber: 0,
                        reason: 'Failed to archive file to ' + archivedFile.getFullPath()
                    });
                } else {
                    log.info('Moved input file {0} to archive as {1}', inputFile.getFullPath(), archivedFile.getFullPath());
                }
            }
        }

        xw.writeEndElement(); // catalog
        xw.writeEndDocument();
        log.info('Catalog import job with stone data completed successfully.');

        if (hadProcessingErrors) {
            // Write error report file for email preview + IMPEX inspection
            try {
                errorReportFile = createErrorReportFile();
                var errorWriter = new FileWriter(errorReportFile);
                try {
                    errorWriter.writeLine('FileName | RowNumber | Reason');
                    for (var eidx = 0; eidx < processingErrors.length; eidx += 1) {
                        var err = processingErrors[eidx];
                        errorWriter.writeLine(String(err.fileName) + ' | ' + String(err.rowNumber) + ' | ' + String(err.reason));
                    }
                    errorWriter.writeLine('TOTAL |  | TotalDataRows=' + totalDataRows + ';UploadedProducts=' + uploadedRows + ';SkippedRows=' + skippedRows);
                } finally {
                    try { errorWriter.close(); } catch (eclose) { /* no-op */ }
                }
            } catch (erep) {
                // If report creation fails, continue with email without report path
                errorReportFile = null;
            }

            JobEmailHelper.sendJobEmail(args, 'Stone Schema Import - Failed', {
                success: false,
                jobName: 'Stone Schema Import',
                runDateTimeIst: jobRunDateTime,
                durationMs: new Date().getTime() - jobStartTimeMs,
                sourceFilePath: folder.getFullPath(),
                outputFilePath: outFile.getFullPath(),
                totalDataRows: totalDataRows,
                uploadedRows: uploadedRows,
                skippedRows: skippedRows,
                reportFilePath: errorReportFile ? errorReportFile.getFullPath() : '',
                errorMessage: 'Stone schema import completed with errors. Please review the error report.'
            });
            return new Status(Status.ERROR, 'ERROR', 'Stone schema import completed with errors.');
        }

        JobEmailHelper.sendJobEmail(args, 'Stone Schema Import - Success', {
            success: true,
            jobName: 'Stone Schema Import',
            runDateTimeIst: jobRunDateTime,
            durationMs: new Date().getTime() - jobStartTimeMs,
            sourceFilePath: folder.getFullPath(),
            outputFilePath: outFile.getFullPath(),
            totalDataRows: totalDataRows,
            uploadedRows: uploadedRows,
            skippedRows: skippedRows
        });

        return new Status(Status.OK);
    } catch (e) {
        log.error('Failed to generate catalog import XML: {0}', e);

        // Best-effort error report for unexpected exceptions
        try {
            errorReportFile = createErrorReportFile();
            var errorWriter2 = new FileWriter(errorReportFile);
            try {
                errorWriter2.writeLine('Exception during Stone schema import');
                errorWriter2.writeLine((e && e.stack) ? String(e.stack) : String(e));
                errorWriter2.writeLine('TOTAL |  | TotalDataRows=' + totalDataRows + ';UploadedProducts=' + uploadedRows + ';SkippedRows=' + skippedRows);
            } finally {
                try { errorWriter2.close(); } catch (eclose2) { /* no-op */ }
            }
        } catch (erep2) {
            errorReportFile = null;
        }

        JobEmailHelper.sendJobEmail(args, 'Stone Schema Import - Failed', {
            success: false,
            jobName: 'Stone Schema Import',
            runDateTimeIst: jobRunDateTime,
            durationMs: new Date().getTime() - jobStartTimeMs,
            sourceFilePath: folder.getFullPath(),
            outputFilePath: outFile.getFullPath(),
            totalDataRows: totalDataRows,
            uploadedRows: uploadedRows,
            skippedRows: skippedRows,
            errorMessage: 'Failed to generate catalog import XML.',
            errorDetails: (e && e.stack) ? String(e.stack) : String(e),
            reportFilePath: errorReportFile ? errorReportFile.getFullPath() : ''
        });

        return new Status(Status.ERROR, 'ERROR', 'Failed to generate catalog import XML: ' + e);
    } finally {
        try {
            xw.close(); fw.close();
        } catch (e1) {
            var errorMsg = (e1 && typeof e1 === 'object' && 'message' in e1) ? e1.message : String(e1);
            log.error('Error closing resources: {0}', errorMsg);
        }
    }
};

