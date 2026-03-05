'use strict';

var logger = require('dw/system/Logger').getLogger('feedHelpers');

/**
 * Converts price from INR to the specified currency using exchange rates from system preferences.
 * @param {*} sourcePrice - The source price in INR
 * @param {*} currency - The target currency
 * @returns {*}- The converted price in the target currency
 */
function priceByCurrency(sourcePrice, currency) {
    var System = require('dw/system/System');
    var localSourcePrice = sourcePrice || 0;
    var organizationValue = System.getPreferences();
    var priceBookValue = organizationValue.getCustom()[currency];
    var pricebookInfo = priceBookValue ? JSON.parse(priceBookValue) : null;
    var priceBook = pricebookInfo && pricebookInfo.length > 0 ? pricebookInfo[0] : null;
    var exchangeRate = priceBook['exchange-rate'];
    var price = Number(localSourcePrice) * exchangeRate;
    return price.toFixed(3);
}

/**
 * Converts a price from INR to all other currencies using the priceByCurrency function.
 * @param {*} sourcePrice - The source price in INR
 * @returns {Object} - An object containing prices in all currencies
 */
function getAllCurrencyPriceByINR(sourcePrice) {
    var priceINR = /^-?\d+(\.\d+)?$/.test(sourcePrice) ? sourcePrice : 0.0;
    var priceObject = {
        inr: Number(priceINR),
        usd: this.priceByCurrency(priceINR, 'USDPriceBook'),
        eur: this.priceByCurrency(priceINR, 'EURPriceBook'),
        gbp: this.priceByCurrency(priceINR, 'GBPPriceBook')
    };
    return priceObject;
}

/**
 * Creates the product search model for fetching products.
 * @param {*} orderableOnly - Boolean to filter orderable products
 * @param {string} categoryId - Category id
 * @returns {dw.catalog.ProductSearchModel} - Product search model
 */
function getProductSearchModelProducts(orderableOnly, categoryId) {
    var productSearch = new dw.catalog.ProductSearchModel();
    productSearch.setOrderableProductsOnly(orderableOnly);
    if (!empty(categoryId)) {
        productSearch.setCategoryID(categoryId);
    } else {
        productSearch.setCategoryID(dw.catalog.CatalogMgr.getSiteCatalog().getRoot().getID());
    }
    productSearch.setRecursiveCategorySearch(true);
    productSearch.search();
    return productSearch;
}

/**
 * Converts an amount from a foreign currency to INR using the exchange rate from organization preferences.
 * If the currency is already INR, returns the amount as is.
 *
 * @param {number} amount - The amount to convert.
 * @param {string} currencyCode - The currency code of the amount (e.g., 'USD', 'EUR').
 * @returns {number} The converted amount in INR.
 */
function convertToINR(amount, currencyCode) {
    if (currencyCode === 'INR') {
        return amount;
    }

    var preferenceKey = currencyCode + 'PriceBook';
    var System = require('dw/system/System');
    var organizationValue = System.getPreferences();
    var priceBookJson = organizationValue.getCustom()[preferenceKey];

    if (priceBookJson) {
        try {
            var priceBookInfo = JSON.parse(priceBookJson);
            if (priceBookInfo && Array.isArray(priceBookInfo) && priceBookInfo.length > 0) {
                var exchangeRate = priceBookInfo[0]['exchange-rate'];
                if (exchangeRate && !Number.isNaN(Number(exchangeRate)) && exchangeRate !== 0) {
                    var usdfs = amount / exchangeRate;
                    return usdfs;
                }
                logger.warn('Invalid or missing exchange rate for price book preference {0}. Amount will be returned without conversion.', preferenceKey);
            } else {
                logger.warn('Price book preference {0} is empty or malformed. Amount will be returned without conversion.', preferenceKey);
            }
        } catch (e) {
            logger.error('Error parsing price book preference for {0}: {1}', preferenceKey, e.message);
            logger.warn('Error while converting from {0} to INR. Amount will be returned without conversion.', currencyCode);
        }
    } else {
        logger.warn('Price book preference not found for key {0}. Amount will be returned without conversion.', preferenceKey);
    }

    return amount;
}

module.exports = {
    priceByCurrency: priceByCurrency,
    getAllCurrencyPriceByINR: getAllCurrencyPriceByINR,
    getProductSearchModelProducts: getProductSearchModelProducts,
    convertToINR: convertToINR
};
