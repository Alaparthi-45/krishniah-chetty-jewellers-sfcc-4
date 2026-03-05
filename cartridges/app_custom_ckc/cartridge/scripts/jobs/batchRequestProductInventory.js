/**
 * Job script will be scheduled to get Jewellery product prices from ERP service
 * and creates INR pricebook and price custom attributes for product catalog to SFCC import
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchRequestProductInventory.js
 */

'use strict';

var Logger = require('dw/system/Logger');
var log = Logger.getLogger('inventory-batch-request', 'inventory-batch-request');
var Status = require('dw/system/Status');
var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var productsIter = null;
var chunks = 0;
var requestedSkus = 0;
var requestedBatchCalls = 0;
var productEntity = null;
var inventoryServiceName = '';
var executionSiteId = '';
var saleforceConnectedHost = '';
var jobArgs = null;
var jobHasError = false;
var jobErrors = [];

/**
 * Basic URL validation for job parameter.
 * @param {string} url - URL string.
 * @returns {boolean} True if URL looks valid.
 */
function isValidHttpUrl(url) {
    var v = (url === null || typeof url === 'undefined') ? '' : String(url);
    v = v.trim();
    if (!v) {
        return false;
    }
    // Require http/https scheme, no spaces
    if (!/^https?:\/\//i.test(v)) {
        return false;
    }
    if (/\s/.test(v)) {
        return false;
    }
    // Require at least a host part after scheme
    return /^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/.*)?$/i.test(v);
}

/**
 * @param {*} value - Any value.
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
 * @param {*} err - Any thrown value.
 * @returns {string} Error message text.
 */
function getErrorMessage(err) {
    if (err instanceof Error) {
        return err.message;
    }
    return String(err);
}

/**
 * @param {string} message - Error message.
 * @returns {void} No return.
 */
function recordJobError(message) {
    jobHasError = true;
    if (message) {
        // avoid unbounded growth
        if (jobErrors.length < 50) {
            jobErrors.push(String(message));
        }
    }
}

/**
 * Sends a configuration error email and stops the job.
 * @param {string} message - Config error message.
 * @returns {void}
 */
function notifyConfigErrorAndStop(message) {
    try {
        var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');
        var effectiveArgs = jobArgs || {};

        var subject = JobEmailHelper.formatSubject(effectiveArgs, (productEntity || 'N/A') + ' - Inventory Batch Request - Config Error');
        var to = JobEmailHelper.resolveToEmail(effectiveArgs, '');
        var cc = JobEmailHelper.resolveCcEmail(effectiveArgs);

        var body = '';
        body += '<div style="font-family:Arial,Helvetica,sans-serif; font-size:13px; color:#222;">';
        body += '<p>Hi Team,</p>';
        body += '<p><b>Status:</b> Failed</p>';
        body += '<p><b>Reason:</b> ' + htmlEscape(message || 'Invalid email configuration') + '</p>';
        if (executionSiteId) {
            body += '<p><b>Execution Site:</b> ' + htmlEscape(executionSiteId) + '</p>';
        }
        body += '<p>Please review the job step parameters in Business Manager and correct the configuration.</p>';
        body += '<p>Thanks,<br/>Team C. Krishniah Chetty Group Of Jewellers.</p>';
        body += '</div>';

        JobEmailHelper.sendEmail(to, cc, subject, body, effectiveArgs);
    } catch (e) {
        log.error('Failed to send config error email: {0}', getErrorMessage(e));
    }
}

/**
 * Calls the inventory service with the given payload.
 * @param {Object} payload - The payload to send.
 * @returns {Object} Result object with ok/status/errorMessage.
 */
function callInventoryService(payload) {
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
    try {
        var service = LocalServiceRegistry.createService(inventoryServiceName, {
            createRequest: function (svc, params) {
                var hostUrl;
                var username = preferenceHelper.getCustomPreference('serviceAuthUserName');
                var password = preferenceHelper.getCustomPreference('serviceAuthUserPassword');

                if (productEntity === 'CKCJ') {
                    username = preferenceHelper.getCustomPreference('userNameCKCJ');
                    password = preferenceHelper.getCustomPreference('passwordCKCJ');
                    hostUrl = preferenceHelper.getCustomPreference('hostNameCkcj');
                } else if (productEntity === 'CKCS') {
                    username = preferenceHelper.getCustomPreference('userNameCKCS');
                    password = preferenceHelper.getCustomPreference('passwordCKCS');
                    hostUrl = preferenceHelper.getCustomPreference('hostNameCkcs');
                }

                var basicToken = dw.util.StringUtils.encodeBase64(username + ':' + password);
                svc.addHeader('Authorization', 'Basic ' + basicToken);
                svc.setRequestMethod('POST');
                svc.addHeader('Content-Type', 'application/json');

                var baseUrl = svc.getURL ? svc.getURL() : null;
                if (hostUrl && baseUrl) {
                    baseUrl = hostUrl + baseUrl;
                    svc.setURL(baseUrl);
                }

                return JSON.stringify(params);
            },
            parseResponse: function (svc, client) {
                return client.text;
            }
        });
        var result = service.call(payload);
        if (!result.ok) {
            log.error('Inventory Service call failed. Status: {0}, Error: {1}', result.status, result.errorMessage);
            recordJobError('Service call failed. Status: ' + String(result.status) + ' | Error: ' + String(result.errorMessage || 'N/A'));
            return {
                ok: false,
                status: result.status,
                errorMessage: result.errorMessage
            };
        }

        log.debug('Inventory Service call successful.');
        return {
            ok: true,
            status: result.status,
            errorMessage: null
        };
    } catch (e) {
        var message = getErrorMessage(e);
        log.error('Exception during Inventory Service call: {0}', message);
        recordJobError('Exception during service call: ' + message);
        return {
            ok: false,
            status: 'EXCEPTION',
            errorMessage: message
        };
    }
}

/**
 * Called before the job step starts. Initializes CSV output and product query.
 * @param {Object} parameters - Job parameters.
 * @returns {any} - products objects.
 */
exports.beforeStep = function (parameters) {
    var isEnabled = parameters.isEnabled;
    jobArgs = parameters;
    productEntity = parameters.productEntity;
    inventoryServiceName = parameters.inventoryServiceName || 'int.sap.zproduct_upd_1';

    // Always take site from job parameter. No fallback.
    executionSiteId = parameters.siteId || '';
    log.debug('Job execution site: {0}', executionSiteId || 'N/A');

    if (!executionSiteId) {
        recordJobError('Missing required job parameter siteId (no fallback).');
    }

    // Host must come from job parameter. No fallback.
    saleforceConnectedHost = parameters.saleforceConnectedHost || '';
    if (!saleforceConnectedHost || !isValidHttpUrl(saleforceConnectedHost)) {
        var hostVal = parameters.saleforceConnectedHost ? String(parameters.saleforceConnectedHost) : '';
        recordJobError('Invalid saleforceConnectedHost. Expected a valid http(s) URL | Actual: ' + hostVal);
        notifyConfigErrorAndStop('Invalid saleforceConnectedHost. Expected a valid http(s) URL | Actual: ' + hostVal);
        return new Status(Status.ERROR, 'ERROR', 'Invalid saleforceConnectedHost configuration');
    }

    log.debug('Inventory Service Name: {0}', inventoryServiceName);
    if (!isEnabled) {
        log.error('Job is not enabled, hence not executed!');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }
    productsIter = dw.catalog.ProductMgr.queryAllSiteProducts();
    return productsIter;
};

/**
 * Reads products and writes product stock info to CSV.
 * @returns {Object|null} - Next product or null.
 */
exports.read = function () {
    while (productsIter.hasNext()) {
        var product = productsIter.next();
        if (!empty(product) && product.custom.entity === productEntity
            && product.custom.availabilityStatus.value !== '0'
            // && product.custom.articleType === 'ZFAC'
            && product.custom.paperGold !== true
            && product.custom.paperSilver !== true
            && product.custom.giftVoucher !== true
            && !product.custom.isDYOJProduct && !product.custom.isDiamondOnCall) {
            return product;
        }
    }
    return null;
};

/**
 * Writes the CSV output to the file.
 * @param {Object[]} lines - Array of product objects.
 */
exports.write = function (lines) {
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    if (!lines || lines.length === 0) {
        log.debug('Writing 0 lines to CSV');
        return;
    }

    log.debug('Writing {0} lines to CSV', lines.length);
    var items = [];

    // Track total SKUs requested (sum of products sent to ERP)
    requestedSkus += lines.length;

    // Track batch call count separately for logging
    requestedBatchCalls += 1;
    var batchIndex = requestedBatchCalls;

    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        var cleanID = productHelpers.getCleanProductID(product.ID);
        items.push({
            Charg: cleanID,
            Site: ''
        });
        log.debug('Processing product ID: {0}', product.ID);
    }
    var payload = {
        item: items
    };
    log.debug('Payload for inventory request: {0}', JSON.stringify(payload));
    var svcResult = callInventoryService(payload);
    if (!svcResult || !svcResult.ok) {
        recordJobError('Batch #' + String(batchIndex) + ' request failed. ' + (svcResult && svcResult.errorMessage ? String(svcResult.errorMessage) : ''));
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
    log.info('Chunk {0} processed successfully', chunks);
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
    if (saleforceConnectedHost) {
        var lastBatchPayload = {
            item: [
                {
                    Charg: 'SOMESKU',
                    Site: ''
                }
            ],
            isLastBatch: true,
            saleforceConnectedHost: saleforceConnectedHost
        };
        log.debug('Sending last batch payload: {0}', JSON.stringify(lastBatchPayload));
        var lastBatchResult = callInventoryService(lastBatchPayload);
        if (!lastBatchResult || !lastBatchResult.ok) {
            recordJobError('Last-batch marker request failed. ' + (lastBatchResult && lastBatchResult.errorMessage ? String(lastBatchResult.errorMessage) : ''));
        }
    } else {
        log.error('Missing job parameter saleforceConnectedHost; skipping last-batch marker request.');
    }

    // Send completion email with total batches requested (excluding the last-batch marker payload)
    try {
        var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');
        var skuCount = requestedSkus;
        var baseSubject = (productEntity || 'N/A') + ' - Inventory Batches requested';
        if (jobHasError) {
            baseSubject += ' - Failed';
        }
        var finalSubject = JobEmailHelper.formatSubject(jobArgs, baseSubject);

        var to = JobEmailHelper.resolveToEmail(jobArgs, '');
        var cc = JobEmailHelper.resolveCcEmail(jobArgs);

        var body = '';
        body += '<div style="font-family:Arial,Helvetica,sans-serif; font-size:13px; color:#222;">';
        body += '<p>Hi Team,</p>';
        if (jobHasError) {
            body += '<p><b>Status:</b> Failed</p>';
            body += '<p>Inventory batch request encountered errors. Please review the details below and SFCC logs.</p>';
        } else {
            body += '<p><b>Status:</b> Success</p>';
            body += '<p>Inventory is requested. ERP will process, generate and upload the data to ECOM.</p>';
        }
        body += '<p>';
        if (executionSiteId) {
            body += '<b>Execution Site:</b> ' + htmlEscape(executionSiteId) + '<br/>';
        }
        body += '<b>Product Entity:</b> ' + htmlEscape(productEntity || 'N/A') + '<br/>';
        body += '<b>SKUs requested:</b> ' + htmlEscape(skuCount) + '</p>';

        if (jobHasError && jobErrors.length > 0) {
            body += '<p><b>Error Details:</b></p>';
            body += '<pre style="white-space:pre-wrap; font-family:Consolas,Monaco,monospace; font-size:12px; background:#f7f7f7; padding:10px; border:1px solid #ddd;">';
            for (var eidx = 0; eidx < jobErrors.length; eidx += 1) {
                body += htmlEscape(jobErrors[eidx]) + '\n';
            }
            body += '</pre>';
        }
        body += '<p>Thanks,<br/>Team C. Krishniah Chetty Group Of Jewellers.</p>';
        body += '</div>';

        JobEmailHelper.sendEmail(to, cc, finalSubject, body, jobArgs);
    } catch (emailErr) {
        log.error('Failed to send inventory batches request email: {0}', getErrorMessage(emailErr));
    }

    if (jobHasError) {
        return new Status(Status.ERROR, 'ERROR', 'Inventory batch request failed');
    }

    return new Status(Status.OK, 'OK', 'Process Successful');
};
