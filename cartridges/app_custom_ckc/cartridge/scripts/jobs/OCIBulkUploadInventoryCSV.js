'use strict';

/**
 * Job: OCI Bulk Inventory Upload (CSV multipart/form-data)
 *
 * Uploads a CSV file to Salesforce Omni-Channel Inventory (OCI) bulk inventory endpoint.
 *
 * Expected OCI behavior: multipart/form-data with file upload (as in Postman form-data "fileUpload").
 */

var File = require('dw/io/File');
var FileReader = require('dw/io/FileReader');
var FileWriter = require('dw/io/FileWriter');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');

var log = Logger.getLogger('oci-bulk-inventory', 'oci-bulk-inventory');

/**
 * @param {*} value - any
 * @returns {string} HTML-escaped text.
 */
function htmlEscape(value) {
    var v = (value === null || typeof value === 'undefined') ? '' : String(value);
    return v
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Find all CSV files within a folder.
 * @param {dw.io.File} folder - folder
 * @returns {dw.io.File[]} csv files
 */
function findCsvFiles(folder) {
    if (!folder || !folder.exists() || !folder.isDirectory()) {
        return [];
    }

    var files = folder.listFiles(function (f) {
        var name = f && f.getName ? f.getName() : '';
        return f.isFile() && (/\.csv$/i).test(String(name));
    });

    return files || [];
}

/**
 * Archive a file into the IMPEX root archive folder.
 * WebDAV: /on/demandware.servlet/webdav/Sites/Impex/archive
 * @param {dw.io.File} inputFile - file to archive
 * @param {string} timestamp - yyyyMMddHHmmss
 * @returns {boolean} true when archived
 */
function archiveSourceFile(inputFile, timestamp) {
    if (!inputFile || !inputFile.exists()) {
        return false;
    }

    var archiveFolder = new File(File.IMPEX + File.SEPARATOR + 'archive');
    if (!archiveFolder.exists()) {
        archiveFolder.mkdirs();
    }

    var originalName = String(inputFile.getName());
    var dotIdx = originalName.lastIndexOf('.');
    var baseName = dotIdx !== -1 ? originalName.substring(0, dotIdx) : originalName;
    var extName = dotIdx !== -1 ? originalName.substring(dotIdx) : '';

    var archivedFile = new File(archiveFolder.getFullPath() + File.SEPARATOR + baseName + '_' + timestamp + extName);
    return inputFile.renameTo(archivedFile);
}

/**
 * Normalize a header line for comparison.
 * - strips UTF-8 BOM if present
 * @param {string} line - line
 * @returns {string} normalized
 */
function normalizeHeaderLine(line) {
    if (!line) {
        return '';
    }
    var out = String(line);
    if (out.length > 0 && out.charCodeAt(0) === 0xFEFF) {
        out = out.substring(1);
    }
    return out;
}

/**
 * Merge multiple CSV files into a single CSV file.
 * - Writes the header only once (from the first file).
 * - For subsequent files, skips the first line if it matches the first header.
 *
 * @param {dw.io.File[]} csvFiles - input files
 * @param {string} timestamp - yyyyMMddHHmmss
 * @param {dw.io.File} tempFolder - (Optional) folder to create the merged CSV in.
 * @returns {dw.io.File} merged file
 */
function mergeCsvFiles(csvFiles, timestamp, tempFolder) {
    var effectiveTempFolder = tempFolder;
    if (!effectiveTempFolder) {
        effectiveTempFolder = new File(File.IMPEX + File.SEPARATOR + 'src' + File.SEPARATOR + 'export' + File.SEPARATOR + 'inventory-oci' + File.SEPARATOR + 'temp');
    }
    if (!effectiveTempFolder.exists()) {
        effectiveTempFolder.mkdirs();
    }

    var mergedFile = new File(effectiveTempFolder.getFullPath() + File.SEPARATOR + 'inv-oci_merged_' + timestamp + '.csv');
    var writer = new FileWriter(mergedFile, 'UTF-8');

    var header = '';
    var headerNormalized = '';

    try {
        for (var i = 0; i < csvFiles.length; i++) {
            var f = csvFiles[i];
            if (!f || !f.exists() || !f.isFile()) {
                // skip missing files
            } else {
                var reader = new FileReader(f, 'UTF-8');
                try {
                    var line = reader.readLine();
                    if (i === 0) {
                        header = normalizeHeaderLine(line);
                        headerNormalized = header;
                        if (headerNormalized) {
                            writer.writeLine(headerNormalized);
                        }
                    } else {
                        var otherHeader = normalizeHeaderLine(line);
                        // If the file has no header or header differs, keep the line as data.
                        if (otherHeader && headerNormalized && otherHeader !== headerNormalized) {
                            writer.writeLine(otherHeader);
                        }
                    }

                    // write remaining lines
                    var dataLine = reader.readLine();
                    while (dataLine !== null) {
                        if (dataLine !== '') {
                            writer.writeLine(String(dataLine));
                        }
                        dataLine = reader.readLine();
                    }
                } finally {
                    reader.close();
                }
            }
        }
    } finally {
        writer.close();
    }

    return mergedFile;
}

/**
 * Send an email notification containing OCI response text.
 *
 * @param {{ok:boolean,statusCode:number,statusMessage:string,text:string,errorText:string}} uploadResult - service result
 * @param {string} fileLabel - label (e.g. filename)
 * @param {string} fullPath - file path
 * @param {Object} effectiveArgs - job args including siteId / EmailTo / EmailCc / FromEmail
 * @returns {void}
 */
function notifyByEmail(uploadResult, fileLabel, fullPath, effectiveArgs) {
    try {
        var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');

        var to = JobEmailHelper.resolveToEmail(effectiveArgs, '');
        var cc = JobEmailHelper.resolveCcEmail(effectiveArgs);
        var statusLabel = (uploadResult && uploadResult.ok) ? 'SUCCESS' : 'FAILURE';
        var subject = JobEmailHelper.formatSubject(
            effectiveArgs,
            'OCI Bulk Inventory Upload - ' + statusLabel + ' - ' + String(fileLabel || '')
        );

        var body = [];
        body.push('<div style="font-family:Arial,Helvetica,sans-serif; font-size:13px; color:#222;">');
        body.push('<p>Hi Team,</p>');
        body.push('<p>OCI bulk inventory upload executed for: <b>' + htmlEscape(fileLabel) + '</b></p>');
        if (fullPath) {
            body.push('<p><b>File path:</b> ' + htmlEscape(fullPath) + '</p>');
        }
        body.push('<p><b>Status:</b> ' + htmlEscape(statusLabel) + '<br/>');
        body.push('<b>HTTP Status Code:</b> ' + htmlEscape(uploadResult ? uploadResult.statusCode : '') + '<br/>');
        body.push('<b>HTTP Status Message:</b> ' + htmlEscape(uploadResult ? uploadResult.statusMessage : '') + '</p>');

        var respText = uploadResult && uploadResult.text ? String(uploadResult.text) : '';
        var errText = uploadResult && uploadResult.errorText ? String(uploadResult.errorText) : '';

        var maxLen = 50000;
        if (respText && respText.length > maxLen) {
            respText = respText.substring(0, maxLen) + '\n... (truncated)';
        }
        if (errText && errText.length > maxLen) {
            errText = errText.substring(0, maxLen) + '\n... (truncated)';
        }

        body.push('<p><b>Response Text:</b></p>');
        body.push('<pre style="white-space:pre-wrap; word-break:break-word; border:1px solid #ddd; padding:10px;">' + htmlEscape(respText) + '</pre>');
        if (errText) {
            body.push('<p><b>Error Text:</b></p>');
            body.push('<pre style="white-space:pre-wrap; word-break:break-word; border:1px solid #ddd; padding:10px;">' + htmlEscape(errText) + '</pre>');
        }
        body.push('<p>Thanks,<br/>SFCC Job</p>');
        body.push('</div>');

        JobEmailHelper.sendEmail(to, cc, subject, body.join(''), effectiveArgs);
    } catch (eEmail) {
        log.warn('Failed to send OCI upload email notification: {0}', String(eEmail));
    }
}

/**
 * Execute job step.
 *
 * Job Parameters:
 * - inputFolderPath: folder containing CSV file (IMPEX-relative, e.g. /src/export/inventory-oci)
 * @param {Object} args - job args
 * @returns {dw.system.Status} status
 */
exports.execute = function (args) {
    var uploadHelpers = require('*/cartridge/scripts/helpers/ociBulkInventoryUploadHelpers');
    var Site = require('dw/system/Site');

    var effectiveArgs = args || {};
    try {
        if (!effectiveArgs.siteId) {
            effectiveArgs.siteId = Site.getCurrent().getID();
        }
    } catch (eSite) {
        // no-op
    }

    var inputFolderPath = (effectiveArgs && effectiveArgs.inputFolderPath) ? String(effectiveArgs.inputFolderPath) : '/src/export/inventory-oci';
    var inputFilePath = (effectiveArgs && effectiveArgs.inputFilePath) ? String(effectiveArgs.inputFilePath) : '';

    var csvFiles = [];
    if (uploadHelpers.hasText(inputFilePath)) {
        csvFiles = [new File(File.IMPEX + inputFilePath)];
    } else {
        var folder = new File(File.IMPEX + inputFolderPath);
        csvFiles = findCsvFiles(folder);
    }

    if (!csvFiles || csvFiles.length === 0) {
        log.error('No CSV files found. inputFolderPath={0}', inputFolderPath);
        return new Status(Status.ERROR, 'ERROR', 'No CSV files found');
    }

    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');

    // If the folder contains multiple CSV files, merge them into one file and upload once.
    // If inputFilePath is provided, upload that file only (no merge).
    var uploadedCount = 0;
    var archivedCount = 0;

    if (!uploadHelpers.hasText(inputFilePath) && csvFiles.length > 1) {
        var mergedFile;
        try {
            var inputFolder = new File(File.IMPEX + inputFolderPath);
            var tempFolder = new File(inputFolder.getFullPath() + File.SEPARATOR + 'temp');
            mergedFile = mergeCsvFiles(csvFiles, timestamp, tempFolder);
        } catch (e) {
            var msg = String(e);
            log.error('Failed to merge CSV files: {0}', msg);
            return new Status(Status.ERROR, 'ERROR', 'Failed to merge CSV files');
        }

        log.info('Uploading merged CSV to OCI: {0}', mergedFile.getFullPath());

        var mergedUploadResult = uploadHelpers.uploadInventoryCsv(mergedFile);
        notifyByEmail(mergedUploadResult, 'MERGED', mergedFile ? mergedFile.getFullPath() : '', effectiveArgs);
        if (!mergedUploadResult.ok) {
            log.error(
                'OCI upload failed for merged file. status={0} message={1} errorText={2}',
                mergedUploadResult.statusCode,
                mergedUploadResult.statusMessage,
                mergedUploadResult.errorText
            );
            return new Status(Status.ERROR, 'ERROR', 'OCI upload failed for merged file: ' + mergedUploadResult.statusCode);
        }

        uploadedCount = 1;

        // Archive source files after successful upload
        for (var a = 0; a < csvFiles.length; a++) {
            var src = csvFiles[a];
            if (src && src.exists() && src.isFile()) {
                var didArchive = false;
                try {
                    didArchive = archiveSourceFile(src, timestamp);
                } catch (e2) {
                    didArchive = false;
                }
                if (didArchive) {
                    archivedCount++;
                }
            }
        }

        // Archive merged file after success (do not delete temp folder)
        try {
            if (mergedFile && mergedFile.exists()) {
                var mergedArchived = archiveSourceFile(mergedFile, timestamp);
                if (mergedArchived) {
                    archivedCount++;
                } else {
                    log.warn('Failed to archive merged file: {0}', mergedFile.getFullPath());
                }
            }
        } catch (e3) {
            log.warn('Failed to archive merged file: {0}', mergedFile ? mergedFile.getFullPath() : 'null');
        }
    } else {
        // Single file mode: upload each file found (typically one)
        for (var i = 0; i < csvFiles.length; i++) {
            var csvFile = csvFiles[i];
            if (!csvFile || !csvFile.exists() || !csvFile.isFile()) {
                log.warn('Skipping missing/non-file CSV: {0}', csvFile ? csvFile.getFullPath() : 'null');
            } else {
                log.info('Uploading CSV to OCI: {0}', csvFile.getFullPath());

                var uploadResult = uploadHelpers.uploadInventoryCsv(csvFile);
                notifyByEmail(uploadResult, csvFile.getName(), csvFile ? csvFile.getFullPath() : '', effectiveArgs);
                if (!uploadResult.ok) {
                    log.error(
                        'OCI upload failed for file={0}. status={1} message={2} errorText={3}',
                        csvFile.getName(),
                        uploadResult.statusCode,
                        uploadResult.statusMessage,
                        uploadResult.errorText
                    );
                    return new Status(Status.ERROR, 'ERROR', 'OCI upload failed for ' + csvFile.getName() + ': ' + uploadResult.statusCode);
                }

                uploadedCount++;

                var archived = false;
                try {
                    archived = archiveSourceFile(csvFile, timestamp);
                } catch (e4) {
                    archived = false;
                }

                if (archived) {
                    archivedCount++;
                }
            }
        }
    }

    if (uploadedCount === 0) {
        return new Status(Status.ERROR, 'ERROR', 'No CSV files were uploaded');
    }

    return new Status(Status.OK, 'OK', 'OCI upload successful. uploaded=' + uploadedCount + ' archived=' + archivedCount);
};
