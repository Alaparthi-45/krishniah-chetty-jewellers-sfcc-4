'use strict';

var base = module.superModule;
var ACTION_ENDPOINT = 'Search-ShowAjax';
var Resource = require('dw/web/Resource');
var Money = require('dw/value/Money');
var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
var formatMoney = moneyHelpers.formatMoney;

/**
 * gets display value for selected price filter
 * @param {string} minPriceFormatted min selected price formatted
 * @param {string} maxPriceFormatted max selceted price formatted
 * @returns {string} price filter display value
 */
function getPriceFilterDisplayValue(minPriceFormatted, maxPriceFormatted) {
    var priceFilterDisplayValue = '';
    var minPriceDisplayValue = minPriceFormatted ? minPriceFormatted.split('.')[0] : '';
    var maxPriceDisplayValue = maxPriceFormatted ? maxPriceFormatted.split('.')[0] : '';

    priceFilterDisplayValue = Resource.msgf('selected.price.range', 'search', null, minPriceDisplayValue, maxPriceDisplayValue);

    return priceFilterDisplayValue;
}

/**
 * @constructor
 * @classdesc Price refinement value class
 *
 * @param {dw.catalog.ProductSearchModel} productSearch - ProductSearchModel instance
 * @param {dw.catalog.ProductSearchRefinementDefinition} refinementDefinition - Refinement
 *     definition
 * @param {dw.catalog.ProductSearchRefinementValue} refinementValue - Raw DW refinement value
 */
function PriceRefinementValueWrapper(productSearch, refinementDefinition, refinementValue) {
    base.call(this, productSearch, refinementDefinition, refinementValue);
    this.hitCount = refinementValue.hitCount;
    this.valueFrom = refinementValue.valueFrom;
    this.valueTo = refinementValue.valueTo;

    // dynamically applied price refinement
    var minPriceInRange = !!(productSearch.priceMin && productSearch.priceMin > refinementValue.valueFrom);
    var maxPriceInRange = !!(productSearch.priceMax && productSearch.priceMax < refinementValue.valueTo);

    if (minPriceInRange || maxPriceInRange) {
        var currencyCode = session.currency ? session.currency.currencyCode : '';

        var minPrice = productSearch.priceMin || refinementValue.valueFrom;
        var maxPrice = productSearch.priceMax || refinementValue.valueTo;
        if (productSearch.priceMax > refinementValue.valueTo) {
            maxPrice = refinementValue.valueTo;
        }
        var minPriceFormatted = new Money(minPrice, currencyCode);
        minPriceFormatted = minPriceFormatted && minPriceFormatted.value >= 0 ? formatMoney(minPriceFormatted) : '';

        var maxPriceFormatted = new Money(maxPrice, currencyCode);
        maxPriceFormatted = maxPriceFormatted && maxPriceFormatted.value >= 0 ? formatMoney(maxPriceFormatted) : '';

        this.displayValue = getPriceFilterDisplayValue(minPriceFormatted, maxPriceFormatted);
        this.selected = true;
    } else {
        this.selected = false;
    }

    this.url = productSearch.urlRefinePrice(ACTION_ENDPOINT, this.valueFrom, this.valueTo).relative().toString();
    this.relaxedURL = productSearch.urlRelaxPrice(ACTION_ENDPOINT).relative().toString();
}

module.exports = PriceRefinementValueWrapper;
