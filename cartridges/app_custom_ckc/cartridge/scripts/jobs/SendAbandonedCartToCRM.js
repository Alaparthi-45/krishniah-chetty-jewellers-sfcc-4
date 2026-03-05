/**
 * Job: SendAbandonedCartToCRM
 * Sends abandoned cart data to CRM after inactivity threshold.
 */

'use strict';

var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Site = require('dw/system/Site');
var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
var CustomerMgr = require('dw/customer/CustomerMgr');
var Status = require('dw/system/Status');

var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers.js');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');

var log = Logger.getLogger('abandoned-cart-crm', 'abandoned-cart-crm');

var totalSent = 0;
var iterator = null;
var siteId = null;
var threshold = null;
var BATCH_SIZE = null;
var tokenCreated = null;

/**
 * Resolve batch size from parameters
 * @param {Object} parameters - job parameters
 * @returns {number|null} batch size or null
 */
function resolveBatchSize(parameters) {
    if (!parameters || typeof parameters.batchSize === 'undefined' || parameters.batchSize === null) {
        return null;
    }
    var val = String(parameters.batchSize);
    if (!val || val === 'null') {
        return null;
    }
    var parsed = parseInt(val, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
        return null;
    }
    return parsed;
}

/**
 * Check if job is enabled
 * @param {Object} parameters - job parameters
 * @returns {boolean} true if enabled
 */
function isJobEnabled(parameters) {
    var isEnabled = parameters && parameters.isEnabled;
    return (isEnabled === true);
}

/**
 * Format date for display
 * @param {Date} date - date to format
 * @returns {string} formatted date
 */
function formatDate(date) {
    if (!date) {
        return '';
    }
    var d = new Date(date);
    var day = d.getDate();
    var month = d.getMonth() + 1;
    var year = d.getFullYear();
    var hours = d.getHours();
    var minutes = d.getMinutes();
    var hh = hours < 10 ? '0' + hours : String(hours);
    var mm = minutes < 10 ? '0' + minutes : String(minutes);
    return [day, month, year].join('/') + ' ' + [hh, mm].join(':');
}

/**
 * Parse cart items JSON
 * @param {string} cartItemsJson - JSON string
 * @param {string} objectId - object ID
 * @param {string} basketUUID - basket UUID
 * @returns {Array} parsed cart items
 */
function parseCartItems(cartItemsJson, objectId, basketUUID) {
    var items = [];
    if (!cartItemsJson) {
        return items;
    }
    try {
        items = JSON.parse(cartItemsJson);
    } catch (e) {
        log.error('Invalid cartItemsJson objectId={0} basketUUID={1} error={2}', objectId, basketUUID, e.message);
        return [];
    }

    var cartItems = [];
    for (var i = 0; i < items.length; i += 1) {
        var item = items[i] || {};
        var listPrice = item.listPrice || item.price || 0;
        var salePrice = item.salesPrice || item.price || 0;
        var discount = 0;
        if (listPrice > 0 && salePrice > 0 && listPrice > salePrice) {
            discount = Math.round(((listPrice - salePrice) / listPrice) * 100);
        }

        cartItems.push({
            skuId: item.productId || '',
            name: item.productName || '',
            listPrice: listPrice,
            salePrice: salePrice,
            discountPercentage: discount,
            qty: item.quantity || 1,
            productUrl: item.productUrl || ''
        });
    }

    return cartItems;
}

/**
 * Get CRM authentication token
 * @returns {string} CRM token
 */
function getCRMToken() {
    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    return cacheHelper.getCRMAuthToken(CRMAuthCredentials);
}

/**
 * Mark custom objects as sent to CRM
 * @param {Array} customObjects - array of custom objects
 */
function markCustomObjectsAsSent(customObjects) {
    Transaction.wrap(function () {
        for (var i = 0; i < customObjects.length; i += 1) {
            customObjects[i].custom.sentToCRM = true;
            customObjects[i].custom.sentToCRMAt = new Date();
        }
    });
}

exports.beforeStep = function (parameters) {
    if (!isJobEnabled(parameters)) {
        log.error('Job not enabled');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }

    totalSent = 0;

    siteId = Site.current.ID;

    var hours = Site.current.getCustomPreferenceValue('abandonCartHours') || 4;
    var now = new Date();
    threshold = new Date(now.getTime() - (hours * 60 * 60 * 1000));

    BATCH_SIZE = resolveBatchSize(parameters);
    if (!BATCH_SIZE) {
        log.error('Invalid batchSize parameter value={0}', parameters && parameters.batchSize);
        return new Status(Status.ERROR, 'ERROR', 'Missing or invalid job parameter: batchSize');
    }

    tokenCreated = getCRMToken();
    if (!tokenCreated) {
        log.error('CRM token creation failed');
        return new Status(Status.ERROR, 'ERROR', 'CRM token creation failed');
    }

    iterator = CustomObjectMgr.getAllCustomObjects('AbandonedCart');
    log.info('Job started siteId={0} threshold={1} batchSize={2}', siteId, threshold, BATCH_SIZE);

    return iterator;
};

exports.getTotalCount = function () {
    return 0;
};

exports.read = function () {
    if (iterator && iterator.hasNext()) {
        return iterator.next();
    }
    return null;
};

exports.process = function (co) {
    if (!co) {
        return null;
    }

    if (co.custom.siteId !== siteId) {
        return null;
    }

    if (co.custom.sentToCRM) {
        return null;
    }

    if (co.custom.lastTouched && co.custom.lastTouched > threshold) {
        return null;
    }

    var cartItems = parseCartItems(co.custom.cartItemsJson, co.UUID, co.custom.basketUUID);
    var lastModified = co.custom.lastTouched || co.lastModified;
    var formattedDate = formatDate(lastModified);

    var mobileDialingCode = '';
    var mobileNumber = '';
    var erpCustomerId = '';

    if (co.custom.customerNo) {
        var customer = CustomerMgr.getCustomerByCustomerNumber(co.custom.customerNo);
        if (customer && customer.profile) {
            erpCustomerId = customer.profile.custom.erpCustomerId || '';
            mobileDialingCode = customer.profile.custom.mobileDialingCode || '';
            mobileNumber = customer.profile.phoneHome || '';
        }
    }

    return {
        cartData: {
            customerId: erpCustomerId,
            email: co.custom.customerEmail || '',
            mobileDialingCode: mobileDialingCode,
            mobileNumber: mobileNumber,
            items: cartItems,
            lastModifiedDateTime: formattedDate
        },
        customObject: co
    };
};

exports.write = function (lines) {
    if (!lines || lines.length === 0) {
        return new Status(Status.OK, 'OK', 'Empty chunk');
    }

    var chunkPayload = [];
    var chunkCustomObjects = [];

    for (var i = 0; i < lines.length; i += 1) {
        if (lines[i] && lines[i].cartData && lines[i].customObject) {
            chunkPayload.push(lines[i].cartData);
            chunkCustomObjects.push(lines[i].customObject);
        }
    }

    if (chunkPayload.length === 0) {
        return new Status(Status.OK, 'OK', 'Nothing to send');
    }

    for (var index = 0; index < chunkPayload.length; index += BATCH_SIZE) {
        var batchPayload = chunkPayload.slice(index, index + BATCH_SIZE);
        var batchCustomObjects = chunkCustomObjects.slice(index, index + BATCH_SIZE);

        log.info('Sending batch size={0} globalIndex={1}-{2}', batchPayload.length, totalSent, totalSent + batchPayload.length - 1);

        var result = createLeadHelper.sendAbandonedCartToCRM(batchPayload, tokenCreated);
        log.info('CRM response {0}', JSON.stringify(result));

        if (!result || !result.success) {
            log.error('Batch failed globalIndex={0}-{1} reason={2}', totalSent, totalSent + batchPayload.length - 1, JSON.stringify(result));
            return new Status(Status.ERROR, 'ERROR', 'Failed to send carts to CRM');
        }

        markCustomObjectsAsSent(batchCustomObjects);

        totalSent += batchCustomObjects.length;
        log.info('Updated carts count={0}', batchCustomObjects.length);
    }

    return new Status(Status.OK, 'OK', 'Chunk processed');
};

exports.afterStep = function () {
    if (iterator) {
        try {
            iterator.close();
        } catch (e) {
            // ignore
        }
    }
    log.info('Total carts sent to CRM={0}', totalSent);
    log.info('Job completed');
    return new Status(Status.OK, 'OK', 'Job completed');
};
