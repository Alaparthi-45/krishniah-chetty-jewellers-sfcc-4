/**
 * Job script will be scheduled to get Jewellery product prices from ERP service
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchRequestProductPrice.js
 */

'use strict';

var Logger = require('dw/system/Logger');
var log = Logger.getLogger('price-batch-request', 'price-batch-request');
var Status = require('dw/system/Status');
var ProductMgr = require('dw/catalog/ProductMgr');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');

var productsIter = null;
var chunks = 0;
var productEntity = null;
var priceServiceName = '';
var requestedSkus = 0;
var requestedBatchCalls = 0;
var executionSiteId = '';
var saleforceConnectedHost = '';
var jobArgs = null;
var jobHasError = false;
var jobErrors = [];
var jobStartTimeMs = 0;
var jobRunDateTimeIst = '';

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
 * @returns {void}
 */
function recordJobError(message) {
    jobHasError = true;
    if (message && jobErrors.length < 50) {
        jobErrors.push(String(message));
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

        var subject = JobEmailHelper.formatSubject(effectiveArgs, (productEntity || 'N/A') + ' - Price Batch Request - Config Error');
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
 * Calls the price service with the given payload.
 * @param {Object} payload - The payload to send.
 * @returns {{ok: boolean, status: (number|string), errorMessage: (string|null)}} Result object.
 */
function callPriceService(payload) {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
    try {
        var service = LocalServiceRegistry.createService(priceServiceName, {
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
                var basicToken = StringUtils.encodeBase64(username + ':' + password);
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
            log.error('Price Service call failed. Status: {0}, Error: {1}', result.status, result.errorMessage);
            recordJobError('Service call failed. Status: ' + String(result.status) + ' | Error: ' + String(result.errorMessage || 'N/A'));
            return {
                ok: false,
                status: result.status,
                errorMessage: result.errorMessage
            };
        }

        log.debug('Price Service call successful.');
        return {
            ok: true,
            status: result.status,
            errorMessage: null
        };
    } catch (e) {
        var message = getErrorMessage(e);
        log.error('Exception during Price Service call: {0}', message);
        recordJobError('Exception during service call: ' + message);
        return {
            ok: false,
            status: 'EXCEPTION',
            errorMessage: message
        };
    }
}

/**
 * Called before the job step starts.
 * @param {Object} parameters - Job parameters.
 * @returns {any} - products objects.
 */
exports.beforeStep = function (parameters) {
    var isEnabled = parameters.isEnabled;
    jobArgs = parameters;
    productEntity = parameters.productEntity;
    priceServiceName = parameters.priceServiceName || 'int.sap.zproduct_price_upd';
    log.debug('Price Service Name: {0}', priceServiceName);

    // Always take site from job parameter. No fallback.
    executionSiteId = parameters.siteId || '';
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

    var nowCal = new Calendar(new Date());
    nowCal.setTimeZone('Asia/Kolkata');
    jobRunDateTimeIst = StringUtils.formatCalendar(nowCal, 'dd/MM/yyyy hh:mm a');
    jobStartTimeMs = new Date().getTime();

    if (!isEnabled) {
        log.debug('Job is not enabled, hence not executed!');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }
    productsIter = ProductMgr.queryAllSiteProducts();
    return productsIter;
};

/**
 * Reads products.
 * @returns {Object|null} - Next product or null.
 */
exports.read = function () {
    while (productsIter.hasNext()) {
        var product = productsIter.next();
        if (!empty(product) && product.custom.entity === productEntity
            && product.custom.availabilityStatus.value === '1'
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
 * Writes the payload to service.
 * @param {Object[]} lines - Array of product objects.
 */
exports.write = function (lines) {
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    log.debug('Writing {0} lines to payload', lines.length);
    if (!lines || lines.length === 0) {
        return;
    }

    requestedSkus += lines.length;
    requestedBatchCalls += 1;
    var batchIndex = requestedBatchCalls;

    var items = [];

    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        var cleanID = productHelpers.getCleanProductID(product.ID);
        items.push({
            Charg: cleanID
        });
    }
    var payload = {
        ItCharg: {
            item: items
        }
    };
    log.debug('Payload for price request: {0}', JSON.stringify(payload));
    var svcResult = callPriceService(payload);
    if (!svcResult || !svcResult.ok) {
        recordJobError('Batch #' + String(batchIndex) + ' request failed. ' + (svcResult && svcResult.errorMessage ? String(svcResult.errorMessage) : ''));
    }
};

exports.process = function (product) {
    return product;
};

exports.afterChunk = function () {
    chunks += 1;
    log.info('Chunk {0} processed successfully', chunks);
};

exports.getTotalCount = function () {
    return productsIter;
};

exports.afterStep = function () {
    if (saleforceConnectedHost) {
        var lastBatchPayload = {
            ItCharg: {
                item: [
                    {
                        Charg: 'SOMESKU'
                    }
                ]
            },
            isLastBatch: true,
            saleforceConnectedHost: saleforceConnectedHost
        };
        log.debug('Sending last batch payload {0}', JSON.stringify(lastBatchPayload));
        var lastBatchResult = callPriceService(lastBatchPayload);
        if (!lastBatchResult || !lastBatchResult.ok) {
            recordJobError('Last-batch marker request failed. ' + (lastBatchResult && lastBatchResult.errorMessage ? String(lastBatchResult.errorMessage) : ''));
        }
    } else {
        log.error('Missing job parameter saleforceConnectedHost; skipping last-batch marker request.');
    }

    // Send completion email
    try {
        var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');
        var baseSubject = (productEntity || 'N/A') + ' - Price Batches requested';
        if (jobHasError) {
            baseSubject += ' - Failed';
        }
        var finalSubject = JobEmailHelper.formatSubject(jobArgs, baseSubject);
        var to = JobEmailHelper.resolveToEmail(jobArgs, '');
        var cc = JobEmailHelper.resolveCcEmail(jobArgs);

        var durationMs = jobStartTimeMs ? (new Date().getTime() - jobStartTimeMs) : 0;

        var body = '';
        body += '<div style="font-family:Arial,Helvetica,sans-serif; font-size:13px; color:#222;">';
        body += '<p>Hi Team,</p>';
        if (jobHasError) {
            body += '<p><b>Status:</b> Failed</p>';
            body += '<p>Price batch request encountered errors. Please review the details below and SFCC logs.</p>';
        } else {
            body += '<p><b>Status:</b> Success</p>';
            body += '<p>Prices are requested. ERP will process, generate and upload the data to ECOM.</p>';
        }

        body += '<p>';
        if (executionSiteId) {
            body += '<b>Execution Site:</b> ' + htmlEscape(executionSiteId) + '<br/>';
        }
        if (jobRunDateTimeIst) {
            body += '<b>Run Time (IST):</b> ' + htmlEscape(jobRunDateTimeIst) + '<br/>';
        }
        body += '<b>Duration:</b> ' + htmlEscape(JobEmailHelper.formatDurationMs(durationMs)) + '<br/>';
        body += '<b>Product Entity:</b> ' + htmlEscape(productEntity || 'N/A') + '<br/>';
        body += '<b>SKUs requested:</b> ' + htmlEscape(requestedSkus) + '<br/>';
        body += '<b>Batch calls:</b> ' + htmlEscape(requestedBatchCalls) + '</p>';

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
        log.error('Failed to send price batches request email: {0}', getErrorMessage(emailErr));
    }

    if (jobHasError) {
        return new Status(Status.ERROR, 'ERROR', 'Price batch request failed');
    }

    return new Status(Status.OK, 'OK', 'Process Successful');
};
