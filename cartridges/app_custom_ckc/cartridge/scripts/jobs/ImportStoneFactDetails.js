// Clean, correct implementation

'use strict';

var Status = require('dw/system/Status');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var File = require('dw/io/File');
var CSVStreamReader = require('dw/io/CSVStreamReader');
var Logger = require('dw/system/Logger');
var Transaction = require('dw/system/Transaction');
var FileReader = require('dw/io/FileReader');
var FileWriter = require('dw/io/FileWriter');

// Column positions (0-based):
// 0: Sl No
// 1: Article Type
// 2: MC - Article (key)
// 3: Priority
// 4: Empty colunm header
// 5: Sorted on family
// 6: Name change of gemstones
// 7: vVision name of gems current
// 8: Fast facts
// 9: More fast facts
// 10: Astral and celebratory comments
// 11: Fun facts
// 12: Video

/**
 * Processes a single row of the CSV file.
 * @param {*} row - The row data
 * @returns {boolean} - True if the row was processed successfully, false otherwise
 */
function processRow(row) {
    var key = row[2]; // MC - Article
    if (!key) {
        Logger.error('Skipping row with empty MC - Article key');
        return false;
    }
    Transaction.wrap(function () {
        var co = CustomObjectMgr.getCustomObject('StoneFactDetails', key);
        if (!co) {
            co = CustomObjectMgr.createCustomObject('StoneFactDetails', key);
        }
        co.custom.articleType = row[1]; // Article Type
        co.custom.priority = row[3] ? parseInt(row[3], 10) : 0; // Priority
        co.custom.sortedOnFamily = row[5]; // Sorted on family
        co.custom.nameChangeOfGemstones = row[6]; // Name change of gemstones
        co.custom.visionNameOfGemsCurrent = row[7]; // vVision name of gems current
        co.custom.fastFacts = row[8]; // Fast facts
        co.custom.moreFastFacts = row[9]; // More fast facts
        co.custom.astralAndCelebratoryComments = row[10]; // Astral and celebratory comments
        co.custom.funFacts = row[11]; // Fun facts
    });
    return true;
}
/**
 * Executes the import job for stone fact details.
 * @param {*} params - The parameters for the job execution
 * @returns {dw/system/Status} - The status of the job execution
 */
function execute(params) {
    var JobEmailHelper = require('~/cartridge/scripts/helpers/JobEmailHelper');
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    var now = new Calendar(new Date());
    now.setTimeZone('Asia/Kolkata');
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddhhmmss_a');
    var jobRunDateTime = StringUtils.formatCalendar(now, 'dd/MM/yyyy hh:mm a');
    var jobStartTimeMs = new Date().getTime();

    var inputFolderPath = params.inputFilePath;
    var inputFolder = new File(File.IMPEX + inputFolderPath);
    if (!inputFolder.exists() || !inputFolder.isDirectory()) {
        Logger.error('Input folder not found or is not a directory: {0}', inputFolderPath);
        JobEmailHelper.sendJobEmail(params, 'Stone Fact Details Import - Failed', {
            success: false,
            jobName: 'Stone Fact Details Import',
            runDateTimeIst: jobRunDateTime,
            durationMs: new Date().getTime() - jobStartTimeMs,
            sourceFilePath: inputFolder.getFullPath(),
            totalDataRows: 0,
            uploadedRows: 0,
            skippedRows: 0,
            errorMessage: 'Input folder not found or is not a directory: ' + inputFolderPath
        });
        return new Status(Status.ERROR);
    }

    var files = inputFolder.listFiles();
    var totalDataRows = 0;
    var processedRows = 0;
    var skippedRows = 0;
    var hadProcessingErrors = false;
    var processingErrors = [];
    var errorReportFile = null;

    /**
     * Creates an error report file under IMPEX errors folder.
     * @returns {dw.io.File} Error report file.
     */
    function createErrorReportFile() {
        var errorsFolderPath = inputFolderPath + (String(inputFolderPath).endsWith('/') ? 'errors/' : '/errors/');
        var errorsFolder = new File(File.IMPEX + errorsFolderPath);
        if (!errorsFolder.exists()) {
            errorsFolder.mkdirs();
        }
        return new File(File.IMPEX + errorsFolderPath + 'StoneFactDetails_Errors_' + timestamp + '.txt');
    }

    for (var f = 0; f < files.length; f += 1) {
        var file = files[f];
        if (file.isFile() && file.getName().toLowerCase().indexOf('.csv') !== -1) {
            var fileReader = new FileReader(file);
            var reader = new CSVStreamReader(fileReader);
            try {
                var header = reader.readNext();
                if (header) {
                    var rowNumber = 1;
                    var row = reader.readNext();
                    while (row !== null) {
                        rowNumber += 1;
                        totalDataRows += 1;
                        try {
                            if (processRow(row)) {
                                processedRows += 1;
                            } else {
                                skippedRows += 1;
                                hadProcessingErrors = true;
                                processingErrors.push({
                                    fileName: file.getName(),
                                    rowNumber: rowNumber,
                                    key: row && row[2] ? String(row[2]) : '',
                                    reason: 'Row skipped (missing key or invalid data)'
                                });
                            }
                        } catch (rowEx) {
                            skippedRows += 1;
                            hadProcessingErrors = true;
                            processingErrors.push({
                                fileName: file.getName(),
                                rowNumber: rowNumber,
                                key: row && row[2] ? String(row[2]) : '',
                                reason: (rowEx && rowEx.stack) ? String(rowEx.stack) : String(rowEx)
                            });
                        }
                        row = reader.readNext();
                    }

                    // Move processed file to Archive folder and rename with timestamp
                    var archiveDir = inputFolder.getFullPath() + File.SEPARATOR + 'Archive';
                    var archiveFolder = new File(archiveDir);
                    if (!archiveFolder.exists()) {
                        archiveFolder.mkdirs();
                    }
                    var archiveFileName = file.getName().replace(/\.csv$/i, '') + '_' + timestamp + '.csv';
                    var archiveFile = new File(archiveDir + File.SEPARATOR + archiveFileName);
                    if (!file.renameTo(archiveFile)) {
                        Logger.error('Failed to archive file: {0} -> {1}', file.getFullPath(), archiveFile.getFullPath());
                        hadProcessingErrors = true;
                        processingErrors.push({
                            fileName: file.getName(),
                            rowNumber: 0,
                            key: '',
                            reason: 'Failed to archive file to ' + archiveFile.getFullPath()
                        });
                    } else {
                        Logger.info('Processed file {0}. Archived to {1}', file.getName(), archiveFile.getFullPath());
                    }
                } else {
                    Logger.error('CSV file is empty: {0}', file.getFullPath());
                    hadProcessingErrors = true;
                    processingErrors.push({
                        fileName: file.getName(),
                        rowNumber: 1,
                        key: '',
                        reason: 'CSV file is empty (no header row)'
                    });
                }
            } finally {
                try { reader.close(); } catch (eClose1) { /* no-op */ }
                try { fileReader.close(); } catch (eClose2) { /* no-op */ }
            }
        } else {
            // Skip non-CSV files silently
        }
    }

    if (hadProcessingErrors) {
        try {
            errorReportFile = createErrorReportFile();
            var errorWriter = new FileWriter(errorReportFile);
            try {
                errorWriter.writeLine('FileName | RowNumber | MC-Article | Reason');
                for (var eidx = 0; eidx < processingErrors.length; eidx += 1) {
                    var err = processingErrors[eidx];
                    errorWriter.writeLine(String(err.fileName) + ' | ' + String(err.rowNumber) + ' | ' + String(err.key) + ' | ' + String(err.reason));
                }
                errorWriter.writeLine('TOTAL |  |  | TotalDataRows=' + totalDataRows + ';ProcessedRows=' + processedRows + ';SkippedRows=' + skippedRows);
            } finally {
                try { errorWriter.close(); } catch (eclose) { /* no-op */ }
            }
        } catch (erep) {
            errorReportFile = null;
        }

        JobEmailHelper.sendJobEmail(params, 'Stone Fact Details Import - Failed', {
            success: false,
            jobName: 'Stone Fact Details Import',
            runDateTimeIst: jobRunDateTime,
            durationMs: new Date().getTime() - jobStartTimeMs,
            sourceFilePath: inputFolder.getFullPath(),
            reportFilePath: errorReportFile ? errorReportFile.getFullPath() : '',
            totalDataRows: totalDataRows,
            uploadedRows: processedRows,
            skippedRows: skippedRows,
            errorMessage: 'Stone fact details import completed with errors. Please review the error report.'
        });

        return new Status(Status.ERROR, 'ERROR', 'Stone fact details import completed with errors.');
    }

    JobEmailHelper.sendJobEmail(params, 'Stone Fact Details Import - Success', {
        success: true,
        jobName: 'Stone Fact Details Import',
        runDateTimeIst: jobRunDateTime,
        durationMs: new Date().getTime() - jobStartTimeMs,
        sourceFilePath: inputFolder.getFullPath(),
        totalDataRows: totalDataRows,
        uploadedRows: processedRows,
        skippedRows: skippedRows
    });

    Logger.info('Total processed rows from all files: {0}', processedRows);
    return new Status(Status.OK);
}

module.exports = {
    execute: execute
};
