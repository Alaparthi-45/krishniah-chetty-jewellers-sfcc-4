'use strict';

/**
 * Retrieves the locale ID based on the provided currency code and locale ID.
 * If a matching currency code is found in the countries configuration,
 * the corresponding locale ID will be returned. If no match is found,
 * the default locale ID is returned.
 * @param {string} currencyCode - The currency code to match against the countries configuration (e.g., 'USD', 'EUR').
 * @param {string} localeId - The default locale ID to return if no match is found.
 * @returns {string} - The matching locale ID if a currency code match is found, otherwise the default locale ID.
 */
function getLocaleIdCurrency(currencyCode, localeId) {
    var countries = require('*/cartridge/config/countries');
    var defaultLocaleId = localeId;
    for (var i = 0; i < countries.length; i += 1) {
        var locale = countries[i];
        if (currencyCode === locale.currencyCode) {
            defaultLocaleId = locale.id;
        }
    }

    return defaultLocaleId;
}

/**
 * Checks if there are items in the current basket or the selective checkout product list.
 * @returns {boolean} True if items exist, false otherwise.
 */
function hasItemsInCartOrList() {
    var BasketMgr = require('dw/order/BasketMgr');
    var selectiveCheckoutUtils = require('*/cartridge/scripts/cart/selectiveCheckoutUtils');

    var currentBasket = BasketMgr.getCurrentBasket();
    var productList = selectiveCheckoutUtils.getOrCreateProductList(false);

    return !!((currentBasket && !currentBasket.productLineItems.empty) || (productList && !productList.items.empty));
}

module.exports.getLocaleIdCurrency = getLocaleIdCurrency;
module.exports.hasItemsInCartOrList = hasItemsInCartOrList;
