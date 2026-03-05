/*
 * UpdateProductCustomAttributes.js
 * SFCC Job Script to update custom attributes for all site products
 */

'use strict';

var catalog = require('dw/catalog');
var Status = require('dw/system/Status');
var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
var logger = Logger.getLogger('product-custom-attributes', 'product-custom-attributes');
var products = null;
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var paperGoldArticleCode = preferenceHelper.getCustomPreference('paperGoldArticleCode') || 'GHOASG28CONF';
var paperSilverArticleCode = preferenceHelper.getCustomPreference('paperSilverArticleCode') || 'SHOSPS02CONF';
var giftVoucherArticleCodePrefix = preferenceHelper.getCustomPreference('giftVoucherArticleCodePrefix') || 'PPGV';
/**
 * Called before the job step starts. Gets all site products.
 * @returns {dw.util.Iterator} - Iterator of all site products.
 */
exports.beforeStep = function () {
    logger.info('Starting UpdateProductCustomAttributes job');
    products = catalog.ProductMgr.queryAllSiteProducts();
    return products;
};

/**
 * Reads products one by one.
 * @returns {Object|null} - Next product or null.
 */
exports.read = function () {
    if (products.hasNext()) {
        var product = products.next();
        return product;
    }
    return null;
};

/**
 * Updates custom attributes for a product.
 * @param {dw.catalog.Product} product - Product object.
 * @returns {dw.catalog.Product} - Updated product.
 */
exports.process = function (product) {
    if (!product) {
        logger.info('No product found to process');
        return null;
    }
    if (product.custom.isDiamondOnCall) {
        return product;
    }
    Transaction.wrap(function () {
        try {
            if (!product.custom.isServiceBasedOrder) {
                product.custom.entity = product.ID ? product.ID.substring(0, 4) : '';
            }
            product.custom.paperGold = product.custom.articleCode && product.custom.articleCode === paperGoldArticleCode;
            product.custom.paperSilver = product.custom.articleCode && product.custom.articleCode === paperSilverArticleCode;
            // Set jewelTypeMaster to last 2 chars of jewelType
            var jewelType = product.custom.jewelType;
            product.custom.jewelTypeMaster = (jewelType && jewelType.length >= 2) ? jewelType.substring(jewelType.length - 2) : '';
            // Set coinOrBar to true if last 2 chars of jewelType are 'CO'
            product.custom.coinOrBar = (jewelType && jewelType === 'GCO') || (jewelType && jewelType === 'SCO');
            // Set giftVoucher to true if articleCode starts with 'PPGV'
            product.custom.giftVoucher = (product.custom.articleCode && product.custom.articleCode.substring(0, 4) === giftVoucherArticleCodePrefix);
            // set flags for product level availability status
            if (product.custom.paperGold || product.custom.paperSilver || product.custom.giftVoucher || product.custom.isServiceBasedOrder) {
                product.custom.availabilityStatus = '1';
            }
            logger.info('Updated product {0}: entity={1}, paperGold={2}, paperSilver={3}, jewelTypeMaster={4} availabilityStatus={5}, {6}', product.ID, product.custom.entity, product.custom.paperGold, product.custom.paperSilver, product.custom.jewelTypeMaster, product.custom.availabilityStatus.value, product.custom.availabilityStatus.displayValue);
        } catch (e) {
            logger.error('Error updating product {0}: error={1}', product.ID, e.message);
        }
    });
    return product;
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} - Total product count.
 */
exports.getTotalCount = function () {
    var count = products ? products.count : 0;
    logger.error('Total products: {0}', count);
    return count;
};

/**
 * Writes the product (no-op).
 */
exports.write = function () {
    // No output file needed
};

/**
 * Called after the job step completes.
 * @returns {dw.system.Status} - Job status.
 */
exports.afterStep = function () {
    logger.info('UpdateProductCustomAttributes job completed');
    return new Status(Status.OK, 'OK', 'Process Successful');
};
