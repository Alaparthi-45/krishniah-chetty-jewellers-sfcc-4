/**
 * Job script to read inventory from CSV, update product availability status, and export for OCI.
 * Input: CSV at /src/CatalogImport/InventoryBatch
 * Output: CSV at /src/export/inventory-oci
 * Output: XML at /src/CatalogImport/Inventory/xml
 *
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchProcessProductInventory
 */

'use strict';

var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var FileReader = require('dw/io/FileReader');
var CSVStreamReader = require('dw/io/CSVStreamReader');
var CSVStreamWriter = require('dw/io/CSVStreamWriter');
var XMLIndentingStreamWriter = require('dw/io/XMLIndentingStreamWriter');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('batch-inventory-oci', 'batch-inventory-oci');
var Status = require('dw/system/Status');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var ProductMgr = require('dw/catalog/ProductMgr');
var Transaction = require('dw/system/Transaction');
var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');

var csvReader = null;
var csvWriter = null;
var fileReader = null;
var fileWriter = null;
var xmlWriter = null;
var xmlFileWriter = null;

var inputFileToArchive = null;
var currentInputFile = null;
var inputFilesQueue = [];
var invalidInputFiles = [];
var runTimestamp = null;
var jobArgs = null;
var jobRunDateTimeIst = '';
var jobStartTimeMs = 0;
var totalDataRows = 0;
var processedRows = 0;
var updatedProducts = 0;
var skippedRows = 0;
var jobHasError = false;
var jobErrors = [];
var currentRowNumber = 1; // header row
var outputOciFullPath = '';
var outputXmlFullPath = '';
var errorReportFile = null;
var inputFolderPathGlobal = '';
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var defaultQuantity = preferenceHelper.getCustomPreference('defaultQuantity');

/**
 * @param {*} value - Any value.
 * @returns {string} Normalized string.
 */
function normalizeString(value) {
    return (value === null || typeof value === 'undefined') ? '' : String(value);
}

/**
 * Records a job error and keeps the list bounded.
 * @param {string} message - Error message.
 * @returns {void}
 */
function recordJobError(message) {
    jobHasError = true;
    if (message && jobErrors.length < 50) {
        jobErrors.push(String(message));
    }
}

/**
 * @param {dw.io.File} file - File to archive.
 * @param {string} subfolderName - Optional subfolder under Archive.
 * @returns {boolean} True if archived.
 */
function archiveFile(file, subfolderName) {
    try {
        if (!file || !file.exists || !file.exists()) {
            return false;
        }

        var filePathStr = normalizeString(file.getFullPath());
        var lastSep = filePathStr.lastIndexOf('/') > -1 ? filePathStr.lastIndexOf('/') : filePathStr.lastIndexOf('\\');
        var parentFolderPath = lastSep > -1 ? filePathStr.substring(0, lastSep) : '';

        var archivePath = parentFolderPath + File.SEPARATOR + 'Archive';
        if (subfolderName) {
            archivePath += File.SEPARATOR + String(subfolderName);
        }

        var archiveFolder = new File(archivePath);
        if (!archiveFolder.exists()) {
            archiveFolder.mkdirs();
        }

        var originalName = normalizeString(file.getName());
        var dotIdx = originalName.lastIndexOf('.');
        var baseName = dotIdx !== -1 ? originalName.substring(0, dotIdx) : originalName;
        var extName = dotIdx !== -1 ? originalName.substring(dotIdx) : '';

        var ts = runTimestamp || StringUtils.formatCalendar(new Calendar(new Date()), 'yyyyMMddHHmmss');
        var archivedFile = new File(archiveFolder.getFullPath() + File.SEPARATOR + baseName + '_' + ts + extName);
        var archived = file.renameTo(archivedFile);

        if (archived) {
            log.info('Archived source file to: {0}', archivedFile.getFullPath());
            return true;
        }

        log.error('Failed to archive source file: {0}', file.getFullPath());
        recordJobError('Failed to archive source file: ' + normalizeString(file.getFullPath()));
        return false;
    } catch (e) {
        log.error('Error archiving source file: {0}', e && e.message);
        recordJobError('Error archiving source file: ' + normalizeString(e && e.message ? e.message : e));
        return false;
    }
}

/**
 * Validates that the CSV file has an expected header.
 * @param {dw.io.File} file - CSV file.
 * @returns {{ok: boolean, reason: string}} Result.
 */
function validateInventoryCsvFile(file) {
    var fr = null;
    var reader = null;
    try {
        fr = new FileReader(file);
        reader = new CSVStreamReader(fr);
        var header = reader.readNext();

        if (!header || header.length < 6) {
            return { ok: false, reason: 'Missing/invalid header (expected at least 6 columns)' };
        }

        // Expected header (comment): SKU ID,Status Code,Upload Status,Status,Site,Quantity,Entity
        var h0 = normalizeString(header[0]).toLowerCase();
        var h3 = normalizeString(header[3]).toLowerCase();
        var h4 = normalizeString(header[4]).toLowerCase();
        var h5 = normalizeString(header[5]).toLowerCase();

        if (h0.indexOf('sku') === -1) {
            return { ok: false, reason: 'Unexpected header: first column should contain SKU' };
        }
        if (h3.indexOf('status') === -1) {
            return { ok: false, reason: 'Unexpected header: status column missing' };
        }
        if (h4.indexOf('site') === -1) {
            return { ok: false, reason: 'Unexpected header: site column missing' };
        }
        if (h5.indexOf('quantity') === -1 && h5.indexOf('qty') === -1) {
            return { ok: false, reason: 'Unexpected header: quantity column missing' };
        }

        return { ok: true, reason: '' };
    } catch (e) {
        return { ok: false, reason: 'Exception while reading header: ' + normalizeString(e && e.message ? e.message : e) };
    } finally {
        try { if (reader) reader.close(); } catch (e1) { /* no-op */ }
        try { if (fr) fr.close(); } catch (e2) { /* no-op */ }
    }
}

/**
 * Opens the next valid CSV file from the queue (skips invalid ones).
 * @returns {boolean} True if a new file is opened for processing.
 */
function openNextValidInputFile() {
    while (inputFilesQueue && inputFilesQueue.length > 0) {
        var nextFile = inputFilesQueue.shift();

        var shouldSkip = (!nextFile || !nextFile.exists || !nextFile.exists());
        if (!shouldSkip) {
            var validation = validateInventoryCsvFile(nextFile);
            if (!validation.ok) {
                invalidInputFiles.push({
                    name: normalizeString(nextFile.getName()),
                    fullPath: normalizeString(nextFile.getFullPath()),
                    reason: validation.reason
                });
                // Do not process invalid file.
                archiveFile(nextFile, 'Invalid');
                shouldSkip = true;
            }
        }

        if (shouldSkip) {
            // try next
        } else {
            // Close any previous readers
            try { if (csvReader) csvReader.close(); } catch (ecr) { /* no-op */ }
            try { if (fileReader) fileReader.close(); } catch (efr) { /* no-op */ }

            currentInputFile = nextFile;
            inputFileToArchive = nextFile;

            fileReader = new FileReader(nextFile);
            csvReader = new CSVStreamReader(fileReader);
            csvReader.readNext(); // Skip header
            currentRowNumber = 1;

            log.info('Processing input file: {0}', nextFile.getFullPath());
            return true;
        }
    }

    currentInputFile = null;
    inputFileToArchive = null;
    return false;
}

/**
 * Sends an email notification for invalid input CSV files.
 * @returns {void}
 */
function sendInvalidFilesEmail() {
    if (!invalidInputFiles || invalidInputFiles.length === 0) {
        return;
    }

    var details = [];
    for (var i = 0; i < invalidInputFiles.length; i += 1) {
        var item = invalidInputFiles[i];
        details.push((i + 1) + ') ' + normalizeString(item.name) + ' | ' + normalizeString(item.fullPath) + ' | ' + normalizeString(item.reason));
    }

    JobEmailHelper.sendJobEmail(jobArgs || {}, 'Inventory Batch Process - Invalid CSV Skipped', {
        success: false,
        jobName: 'Inventory Batch Process',
        runDateTimeIst: jobRunDateTimeIst,
        durationMs: jobStartTimeMs ? (new Date().getTime() - jobStartTimeMs) : 0,
        sourceFilePath: inputFolderPathGlobal ? (File.IMPEX + inputFolderPathGlobal) : '',
        outputFilePath: '',
        reportFilePath: '',
        totalDataRows: 0,
        uploadedRows: 0,
        skippedRows: invalidInputFiles.length,
        errorMessage: 'One or more CSV files were invalid and were skipped (archived under Archive/Invalid).',
        errorDetails: details.join('\n')
    });
}

/**
 * Creates an error report file under IMPEX errors folder.
 * @returns {dw.io.File|null} Error report file or null.
 */
function createErrorReportFile() {
    try {
        var errorsFolderPath = inputFolderPathGlobal + (String(inputFolderPathGlobal).endsWith('/') ? 'errors/' : '/errors/');
        var errorsFolder = new File(File.IMPEX + errorsFolderPath);
        if (!errorsFolder.exists()) {
            errorsFolder.mkdirs();
        }
        return new File(File.IMPEX + errorsFolderPath + 'InventoryBatchProcess_Errors_' + (runTimestamp || '') + '.txt');
    } catch (e) {
        return null;
    }
}

/**
 * Sends the completion email (success/failure) with optional error report.
 * @param {boolean} success - True when job succeeded.
 * @param {string} errorMessage - Short error message.
 * @returns {void}
 */
function sendCompletionEmail(success, errorMessage) {
    var outputInfo = '';
    if (outputOciFullPath) {
        outputInfo += 'OCI CSV: ' + outputOciFullPath;
    }
    if (outputXmlFullPath) {
        outputInfo += (outputInfo ? ' | ' : '') + 'SFCC XML: ' + outputXmlFullPath;
    }

    JobEmailHelper.sendJobEmail(jobArgs || {}, 'Inventory Batch Process - ' + (success ? 'Success' : 'Failed'), {
        success: !!success,
        jobName: 'Inventory Batch Process',
        runDateTimeIst: jobRunDateTimeIst,
        durationMs: new Date().getTime() - jobStartTimeMs,
        sourceFilePath: inputFileToArchive ? inputFileToArchive.getFullPath() : '',
        outputFilePath: outputInfo,
        reportFilePath: (!success && errorReportFile) ? errorReportFile.getFullPath() : '',
        totalDataRows: totalDataRows,
        uploadedRows: updatedProducts,
        skippedRows: skippedRows,
        errorMessage: success ? '' : (errorMessage || 'Inventory batch process completed with errors. Please review the error report.'),
        errorDetails: (!success && jobErrors.length > 0) ? jobErrors.join('\n') : ''
    });
}

/**
 * Update product.custom.availabilityStatus from CSV line.
 * @param {Object} line - Processed CSV line
 * @param {dw.catalog.Product} product - Product object
 * @returns {void}
 */
function updateProductAvailabilityStatus(line, product) {
    try {
        if (!line || !line.sku) {
            return;
        }

        var statusValue = (line.statusCode !== null && line.statusCode !== undefined && String(line.status).replace(/\s+/g, '') !== '')
            ? String(line.statusCode)
            : '2';

        Transaction.wrap(function () {
            product.custom.availabilityStatus = statusValue;
            if (statusValue === '0') {
                product.custom.soldDate = new Date();
            }
        });
    } catch (e) {
        log.error('Error updating availabilityStatus for SKU {0}: {1}', line && line.sku, e && e.message);
    }
}

/**
 * Writes the header section of the SFCC inventory XML file.
 *
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriter - The XML writer instance used to generate the XML content.
 * @param {string} inventoryId - The ID of the inventory list to be set in the header.
 * @returns {void}
 */
function writeSFCCXMLHeaderEntry(localXmlWriter, inventoryId) {
    localXmlWriter.writeStartDocument('UTF-8', '1.0');
    localXmlWriter.writeStartElement('inventory');
    localXmlWriter.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/inventory/2007-05-31');
    localXmlWriter.writeStartElement('inventory-list');
    localXmlWriter.writeStartElement('header');
    localXmlWriter.writeAttribute('list-id', inventoryId);
    localXmlWriter.writeStartElement('default-instock');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('description');
    localXmlWriter.writeCharacters('CKC Inventory List');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('use-bundle-inventory-only');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('on-order');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeEndElement(); // header
}

/**
 * Writes a single product inventory record entry into the SFCC inventory XML file.
 *
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriter - The XML writer instance used to write XML elements.
 * @param {Object} csvRow - The data object representing a single product's inventory.
 * @param {string} csvRow.sku - The product SKU to be written as `product-id`.
 * @param {string} [csvRow.site] - The site/location ID (optional, not directly written here but part of the row context).
 * @param {number|string} csvRow.qty - The quantity on hand for the product.
 * @param {string} [csvRow.status] - The availability status code from SAP (if not present, it will be derived from qty).
 * @returns {void}
 */
function writeSFCCXMLSingleEntry(localXmlWriter, csvRow) {
    localXmlWriter.writeStartElement('record');
    localXmlWriter.writeAttribute('product-id', csvRow.sku);
    localXmlWriter.writeStartElement('allocation');
    localXmlWriter.writeCharacters(csvRow.qty.toString());
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('custom-attributes');
    localXmlWriter.writeStartElement('custom-attribute');
    localXmlWriter.writeAttribute('attribute-id', 'availabilityStatus');

    var availStatus = '2'; // Default Not Available
    // Logic based on exportProductInventoryForOCIImport.js (adapted for CSV input)
    // If quantity > 0 or Status is Available -> 1, else 2
    if (csvRow.status && csvRow.status.toLowerCase() === 'available') {
        availStatus = '1';
    } else if (csvRow.qty > 0) {
        availStatus = '1';
    }

    localXmlWriter.writeCharacters(availStatus);
    localXmlWriter.writeEndElement(); // custom-attribute
    localXmlWriter.writeEndElement(); // custom-attributes
    localXmlWriter.writeEndElement(); // record
}

/**
 * Called before the job step starts. Initializes CSV reader and writer.
 * @param {Object} parameters - Job parameters.
 * @returns {Object} - Reader object or null.
 */
exports.beforeStep = function (parameters) {
    jobArgs = parameters;

    var isEnabled = parameters.isEnabled;
    if (isEnabled === false) {
        return new Status(Status.OK, 'OK', 'Job is not enabled ');
    }

    // Basic job timing (IST)
    var nowCal = new Calendar(new Date());
    nowCal.setTimeZone('Asia/Kolkata');
    jobRunDateTimeIst = StringUtils.formatCalendar(nowCal, 'dd/MM/yyyy hh:mm a');
    jobStartTimeMs = new Date().getTime();

    // Input Setup
    var inputFolderPath = parameters.inputFolderPath || '/src/CatalogImport/InventoryBatch';
    inputFolderPathGlobal = inputFolderPath;
    var inputFolder = new File(File.IMPEX + inputFolderPath);

    if (!inputFolder.exists() || !inputFolder.isDirectory()) {
        log.error('Input folder does not exist: {0}', inputFolderPath);
        recordJobError('Input folder does not exist: ' + String(inputFolderPath));
        sendCompletionEmail(false, 'Input folder missing: ' + String(inputFolderPath));
        return new Status(Status.ERROR, 'ERROR', 'Input folder missing');
    }

    var files = inputFolder.listFiles(function (f) {
        var name = f && f.getName ? f.getName() : '';
        return f.isFile() && (/\.csv$/i).test(String(name));
    });

    if (files.length === 0) {
        log.error('No CSV files found in: {0}', inputFolderPath);
        recordJobError('No CSV files found in: ' + String(inputFolderPath));
        sendCompletionEmail(false, 'No CSV files found in: ' + String(inputFolderPath));
        return new Status(Status.ERROR, 'ERROR', 'No CSV files found');
    }

    // Convert to a plain JS array for reliable sort/shift
    var inputFiles = [];
    for (var fidx = 0; fidx < files.length; fidx += 1) {
        inputFiles.push(files[fidx]);
    }

    // Sort for deterministic processing
    inputFiles.sort(function (a, b) {
        return normalizeString(a.getName()).localeCompare(normalizeString(b.getName()));
    });

    inputFilesQueue = inputFiles;

    // Open first valid file (invalid files are skipped + archived + notified)
    if (!openNextValidInputFile()) {
        log.error('No valid CSV files found in: {0}', inputFolderPath);
        recordJobError('No valid CSV files found in: ' + String(inputFolderPath));
        try { sendInvalidFilesEmail(); } catch (einv1) { /* no-op */ }
        sendCompletionEmail(false, 'No valid CSV files found in: ' + String(inputFolderPath));
        return new Status(Status.ERROR, 'ERROR', 'No valid CSV files found');
    }

    // Output OCI CSV Setup
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
    runTimestamp = timestamp;

    var outputOCIFilePath = parameters.outputOCIFilePath || '/src/export/inventory-oci/inventory-oci.csv';
    var outputOCIFilePathLower = String(outputOCIFilePath).toLowerCase();
    var fileExtIdx = outputOCIFilePathLower.lastIndexOf('.csv');
    if (fileExtIdx !== -1 && fileExtIdx === outputOCIFilePathLower.length - 4) {
        outputOCIFilePath = outputOCIFilePath.substring(0, fileExtIdx) + '_' + timestamp + '.csv';
    } else {
        outputOCIFilePath = outputOCIFilePath + '_' + timestamp + '.csv';
    }

    var outputFile = new File(File.IMPEX + outputOCIFilePath);
    var outputFolderPathStr = outputOCIFilePath.substring(0, outputOCIFilePath.lastIndexOf('/'));
    var outputFolder = new File(File.IMPEX + outputFolderPathStr);
    if (!outputFolder.exists()) {
        outputFolder.mkdirs();
    }

    fileWriter = new FileWriter(outputFile);
    csvWriter = new CSVStreamWriter(fileWriter);
    // Header from exportProductInventoryForOCIImport.js: Location ID, SKU, Quantity On Hand, Safety Stock
    csvWriter.writeNext(['Location ID', 'SKU', 'Quantity On Hand', 'Safety Stock']);
    outputOciFullPath = outputFile.getFullPath();

    // Output SFCC XML Setup
    var inventoryId = parameters.inventoryId || 'ckc-inventory';
    var outputSFCCXMLFilePath = parameters.outputSFCCXMLFilePath || '/src/CatalogImport/Inventory/xml/batch-ckc-inventory.xml';

    var outputSFCCXMLFilePathLower = String(outputSFCCXMLFilePath).toLowerCase();
    var xmlExtIdx = outputSFCCXMLFilePathLower.lastIndexOf('.xml');
    if (xmlExtIdx !== -1 && xmlExtIdx === outputSFCCXMLFilePathLower.length - 4) {
        outputSFCCXMLFilePath = outputSFCCXMLFilePath.substring(0, xmlExtIdx) + '_' + timestamp + '.xml';
    } else {
        outputSFCCXMLFilePath = outputSFCCXMLFilePath + '_' + timestamp + '.xml';
    }

    var xmlOutputFile = new File(File.IMPEX + outputSFCCXMLFilePath);
    var xmlOutputFolderPathStr = outputSFCCXMLFilePath.substring(0, outputSFCCXMLFilePath.lastIndexOf('/'));
    var xmlOutputFolder = new File(File.IMPEX + xmlOutputFolderPathStr);
    if (!xmlOutputFolder.exists()) {
        xmlOutputFolder.mkdirs();
    }

    xmlFileWriter = new FileWriter(xmlOutputFile);
    xmlWriter = new XMLIndentingStreamWriter(xmlFileWriter);

    outputXmlFullPath = xmlOutputFile.getFullPath();

    writeSFCCXMLHeaderEntry(xmlWriter, inventoryId);
    xmlWriter.writeStartElement('records');

    return csvReader;
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} - Total count (unknown for stream).
 */
exports.getTotalCount = function () {
    return 0; // Unknown for stream
};

/**
 * Reads next line from CSV.
 * @returns {Array|null} - CSV row or null.
 */
exports.read = function () {
    if (csvReader) {
        try {
            var nextRow = csvReader.readNext();

            // Move to next file when current file is exhausted
            while (nextRow === null) {
                // Close current readers and archive the finished file
                try { if (csvReader) csvReader.close(); } catch (ecr) { /* no-op */ }
                try { if (fileReader) fileReader.close(); } catch (efr) { /* no-op */ }

                if (currentInputFile) {
                    archiveFile(currentInputFile, '');
                }

                if (!openNextValidInputFile()) {
                    return null;
                }

                nextRow = csvReader.readNext();
            }

            currentRowNumber += 1;
            return nextRow;
        } catch (e) {
            log.error('Error reading CSV: {0}', e.message);
            recordJobError('Error reading CSV: ' + String(e && e.message ? e.message : e));
            return null;
        }
    }
    return null;
};

/**
 * Processes a single CSV row.
 * @param {Array} row - CSV row data.
 * @returns {Object} - Processed data object.
 */
exports.process = function (row) {
    if (!row || row.length < 6) {
        if (row) {
            skippedRows += 1;
            recordJobError('Row ' + String(currentRowNumber) + ': Invalid row format');
        }
        return null;
    }
    // SKU ID,Status Code,Upload Status,Status,Site,Quantity,Entity
    var sku = row[0];
    var statusCode = row[1];
    var status = row[3];
    var site = row[4];
    var qtyStr = row[5];
    var qty = parseFloat(qtyStr);
    if (String(qty) === 'NaN') {
        qty = 0;
    }

    totalDataRows += 1;

    return {
        sku: sku,
        statusCode: statusCode,
        status: status,
        site: site,
        qty: qty,
        rowNumber: currentRowNumber
    };
};

/**
 * Writes the processed data to OCI CSV and SFCC XML.
 * @param {Object} lines - List of processed data objects.
 */
exports.write = function (lines) {
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (line) {
            processedRows += 1;
            var product = ProductMgr.getProduct(String(line.sku));
            if (product) {
                updateProductAvailabilityStatus(line, product);
                updatedProducts += 1;
            } else {
                log.warn('Product not found for SKU: {0}', line.sku);
                skippedRows += 1;
                recordJobError('Row ' + String(line.rowNumber) + ': Product not found for SKU ' + String(line.sku));
            }

            // Write to OCI CSV
            // Format: Location ID, SKU, Quantity On Hand, Safety Stock
            var qty = line.qty;
            if (product && product.custom.articleType !== 'ZFAC' && qty === 0) {
                qty = defaultQuantity; // Default quantity for non-prepaid when qty is 0
            }
            csvWriter.writeNext([line.site, line.sku, qty, 0]);

            // Write to SFCC XML
            writeSFCCXMLSingleEntry(xmlWriter, line);
        }
    }
};

/**
 * Called after the job step completes. Closes readers and writers.
 * @returns {dw.system.Status} - Status object.
 */
exports.afterStep = function () {
    // Create error report if needed
    if (jobHasError) {
        try {
            errorReportFile = createErrorReportFile();
            if (errorReportFile) {
                var errorWriter = new FileWriter(errorReportFile);
                try {
                    errorWriter.writeLine('RowNumber | SKU | Reason');
                    for (var eidx = 0; eidx < jobErrors.length; eidx += 1) {
                        errorWriter.writeLine(' |  | ' + String(jobErrors[eidx]));
                    }
                    errorWriter.writeLine('TOTAL |  | TotalDataRows=' + totalDataRows + ';ProcessedRows=' + processedRows + ';UpdatedProducts=' + updatedProducts + ';SkippedRows=' + skippedRows);
                } finally {
                    try { errorWriter.close(); } catch (eclose) { /* no-op */ }
                }
            }
        } catch (erep) {
            errorReportFile = null;
        }
    }

    if (csvReader) csvReader.close();
    if (fileReader) fileReader.close();
    if (csvWriter) csvWriter.close();
    if (fileWriter) fileWriter.close();

    if (xmlWriter) {
        xmlWriter.writeEndElement(); // records
        xmlWriter.writeEndElement(); // inventory-list
        xmlWriter.writeEndElement(); // inventory
        xmlWriter.writeEndDocument();
        xmlWriter.close();
    }
    if (xmlFileWriter) xmlFileWriter.close();

    // Ensure any currently open file is archived (if it wasn't already archived in read())
    if (currentInputFile && currentInputFile.exists && currentInputFile.exists()) {
        archiveFile(currentInputFile, '');
    }

    inputFileToArchive = null;
    currentInputFile = null;
    inputFilesQueue = [];
    runTimestamp = null;

    // Notify invalid files (if any)
    try {
        sendInvalidFilesEmail();
    } catch (einv2) {
        log.error('Failed to send invalid files email: {0}', einv2 && einv2.message ? einv2.message : String(einv2));
    }

    // Send final email
    try {
        if (jobHasError) {
            sendCompletionEmail(false, 'Inventory batch process completed with errors. Please review the error report.');
        } else {
            sendCompletionEmail(true, '');
        }
    } catch (emailErr) {
        log.error('Failed to send inventory batch process email: {0}', emailErr && emailErr.message ? emailErr.message : String(emailErr));
    }

    if (jobHasError) {
        return new Status(Status.ERROR, 'ERROR', 'Inventory batch process failed');
    }

    return new Status(Status.OK, 'OK', 'Process Successful');
};

