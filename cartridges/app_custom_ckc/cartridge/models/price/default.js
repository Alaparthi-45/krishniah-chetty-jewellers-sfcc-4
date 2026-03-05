'use strict';

var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
var formatMoney = moneyHelpers.formatMoney;

/**
 * Rounds a number to the nearest 10
 * @param {*} value - Value to be rounded
 * @returns {number} - Rounded value
 */
function roundToNearest10(value) {
    return Math.round(value / 10) * 10;
}

/**
 * Convert API price to an object
 * @param {dw.value.Money} price - Price object returned from the API
 * @returns {Object} price formatted as a simple object
 */
function toPriceModel(price) {
    var value = price.available ? price.getDecimalValue().get() : null;
    var currency = price.available ? price.getCurrencyCode() : null;
    var formattedPrice = price.available ? formatMoney(price) : null;
    var decimalPrice;

    if (formattedPrice) { decimalPrice = price.getDecimalValue().toString(); }

    return {
        value: value,
        currency: currency,
        formatted: formattedPrice,
        decimalPrice: decimalPrice
    };
}

/**
 * @constructor
 * @classdesc Default price class
 * @param {Object} attributePrices - Attribute price details
 * @param {dw.value.Money} pSalesPrice - Sales price
 * @param {dw.value.Money} pListPrice - List price
 */
function DefaultPrice(attributePrices, pSalesPrice, pListPrice) {
    var listPrice = pListPrice;
    var salesPrice = pSalesPrice;
    var computedSalesPrice = attributePrices && attributePrices.netPrice > 0 ? new dw.value.Money(attributePrices.netPrice, session.currency.currencyCode) : salesPrice;
    var computedSalesPriceWithGst = computedSalesPrice;
    var listPriceWithGst = listPrice;

    if (session.currency.currencyCode === 'INR' && attributePrices) {
        computedSalesPriceWithGst = new dw.value.Money(computedSalesPrice.value * (1 + attributePrices.gstPercent / 100), 'INR');
        if (listPriceWithGst && !empty(listPriceWithGst.valueOrNull)) {
            listPriceWithGst = new dw.value.Money(listPriceWithGst.value * (1 + attributePrices.gstPercent / 100), 'INR');
        }
    }
    if (session.currency.currencyCode === 'INR') {
        if (listPriceWithGst && !empty(listPriceWithGst.valueOrNull)) {
            listPriceWithGst = new dw.value.Money(roundToNearest10(listPriceWithGst.value), session.currency.currencyCode);
        }
        computedSalesPriceWithGst = new dw.value.Money(roundToNearest10(computedSalesPriceWithGst.value), session.currency.currencyCode);
    }
    this.sales = toPriceModel(computedSalesPriceWithGst);
    this.list = listPriceWithGst ? toPriceModel(listPriceWithGst) : null;
    // Show percentage with 2 decimal places
    if (!empty(listPrice) && 'value' in listPrice) {
        var rawPercent = computedSalesPrice.percentLessThan(listPrice);
        if (rawPercent === null || typeof rawPercent === 'undefined') {
            this.percentage = null;
        } else {
            this.percentage = rawPercent.toFixed(2);
        }
    } else {
        this.percentage = null;
    }
    // Add discountAmount attribute
    if (listPriceWithGst && computedSalesPriceWithGst) {
        var discountAmount = listPriceWithGst.value - computedSalesPriceWithGst.value;
        this.discountAmount = discountAmount > 0 ? discountAmount : 0;
    } else {
        this.discountAmount = 0;
    }
    this.attributes = attributePrices;
}

module.exports = DefaultPrice;
