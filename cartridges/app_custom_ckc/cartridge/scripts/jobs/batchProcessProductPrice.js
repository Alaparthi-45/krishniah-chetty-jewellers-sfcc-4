/**
 * Job script will be scheduled to get Jewellery product prices from ERP service
 * and creates INR pricebook and price custom attributes for product catalog to SFCC import
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchProductPriceProcessResponse.js
 */

'use strict';

var Logger = require('dw/system/Logger');
var log = Logger.getLogger('export-inventory', 'export-inventory');
var Status = require('dw/system/Status');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');

var productsIter = null;
var chunks = 0;

var jobArgs = null;
var executionSiteId = '';
var jobRunDateTimeIst = '';
var jobStartTimeMs = 0;
var jobHasError = false;
var jobErrors = [];
var processedRows = 0;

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
 * Sends the completion email (success/failure).
 * @param {boolean} success - True when job succeeded.
 * @param {string} errorMessage - Short error message.
 * @returns {void}
 */
function sendCompletionEmail(success, errorMessage) {
    JobEmailHelper.sendJobEmail(jobArgs || {}, 'Price Batch Process - ' + (success ? 'Success' : 'Failed'), {
        success: !!success,
        jobName: 'Price Batch Process',
        runDateTimeIst: jobRunDateTimeIst,
        durationMs: jobStartTimeMs ? (new Date().getTime() - jobStartTimeMs) : 0,
        sourceFilePath: '',
        outputFilePath: '',
        reportFilePath: '',
        totalDataRows: processedRows,
        uploadedRows: processedRows,
        skippedRows: 0,
        errorMessage: success ? '' : (errorMessage || 'Price batch process completed with errors. Please review SFCC logs.'),
        errorDetails: (!success && jobErrors.length > 0) ? jobErrors.join('\n') : ''
    });
}

/**
 * Called before the job step starts. Initializes CSV output and product query.
 * @param {Object} parameters - Job parameters.
 * @returns {any} - products objects.
 */
exports.beforeStep = function (parameters) {
    jobArgs = parameters;

    var isEnabled = parameters.isEnabled;
    if (!isEnabled) {
        log.error('Job is not enabled, hence not executed!');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }

    // Always take site from job parameter. No fallback.
    executionSiteId = parameters.siteId || '';
    if (!executionSiteId) {
        recordJobError('Missing required job parameter siteId (no fallback).');
    }

    var nowCal = new Calendar(new Date());
    nowCal.setTimeZone('Asia/Kolkata');
    jobRunDateTimeIst = StringUtils.formatCalendar(nowCal, 'dd/MM/yyyy hh:mm a');
    jobStartTimeMs = new Date().getTime();

    // productsIter = ProductMgr.queryAllSiteProducts();
    return productsIter;
};

/**
 * Reads products and writes product stock info to CSV.
 * @returns {Object|null} - Next product or null.
 */
exports.read = function () {
    if (!productsIter || !productsIter.hasNext) {
        return null;
    }

    if (productsIter.hasNext()) {
        var product = productsIter.next();
        return product; // && product.custom.articleType === 'ZFNG' ? product : null; // Jewellery products only
    }
    return null;
};

/**
 * Writes the CSV output to the file.
 * @param {Object[]} lines - Array of product objects.
 */
exports.write = function (lines) {
    log.error('Writing {0} lines to CSV', lines.length);
    var entityCKCS = [];
    var entityCKCJ = [];

    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        processedRows += 1;
        if (!empty(product) && product.custom.articleType === 'ZFNG') {
            var pid = product.ID;
            if (pid.indexOf('CKCS') === 0) {
                entityCKCS.push(product);
            } else if (pid.indexOf('CKCJ') === 0) {
                entityCKCJ.push(product);
            }
        }
    }
};

/**
 * Processes a single product (pass-through in this implementation).
 * @param {Object} product - Product object.
 * @returns {Object} - The same product object.
 */
exports.process = function (product) {
    return product;
};

exports.afterChunk = function () {
    chunks += 1;
    log.error('Chunk {0} processed successfully', chunks);
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} The total count (currently always 0).
 */
exports.getTotalCount = function () {
    log.debug('batchProductPriceAccessory: getTotalCount -> {0}', productsIter);
    return productsIter;
};

/**
 * Called after the job step completes. Finalizes and closes the CSV file.
 * @returns {dw.system.Status} - Status object indicating success.
 */
exports.afterStep = function () {
    if (jobHasError) {
        try {
            sendCompletionEmail(false, 'Price batch process failed.');
        } catch (e) {
            log.error('Failed to send completion email: {0}', e && e.message ? e.message : String(e));
        }
        return new Status(Status.ERROR, 'ERROR', 'Process Failed');
    }

    try {
        sendCompletionEmail(true, '');
    } catch (e2) {
        log.error('Failed to send completion email: {0}', e2 && e2.message ? e2.message : String(e2));
    }

    return new Status(Status.OK, 'OK', 'Process Successful');
};
