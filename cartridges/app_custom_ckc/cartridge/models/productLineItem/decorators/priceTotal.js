'use strict';

var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
var formatMoney = moneyHelpers.formatMoney;
var collections = require('*/cartridge/scripts/util/collections');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

/**
 * formatMoneyToNearest10
 * @param {Object} value - input value
 * @returns {Object} formatted money object
 */
function formatMoneyToNearest10(value) {
    return formatMoney(productPriceHelpers.roundToNearest10(value));
    // return formatMoney(value);
}

/**
 * get the total price for the product line item
 * @param {dw.order.ProductLineItem} lineItem - API ProductLineItem instance
 * @returns {Object} an object containing the product line item total info.
 */
function getTotalPrice(lineItem) {
    if (!lineItem) {
        return {};
    }
    var result = {};
    var pricesExcludingCustomAdjustments = productPriceHelpers.getPricesExcludingCustomAdjustments(lineItem);

    var price = pricesExcludingCustomAdjustments.adjustedPrice;
    var adjustedGrossPriceB4CustomAdjustments = pricesExcludingCustomAdjustments.adjustedGrossPrice;
    // var price = lineItem.adjustedPrice;
    if (lineItem.priceAdjustments && lineItem.priceAdjustments.getLength() > 0) {
        result.nonAdjustedPrice = formatMoneyToNearest10(lineItem.getPrice());
    }
    // Add option prices
    if (lineItem.optionProductLineItems) {
        collections.forEach(lineItem.optionProductLineItems, function (item) {
            price = price.add(item.adjustedPrice);
        });
    }
    result.price = formatMoneyToNearest10(price);
    result.baseTax = formatMoneyToNearest10(lineItem.tax);
    result.adjustedTax = formatMoneyToNearest10(lineItem.adjustedTax);
    var hasOnlyPriceBookPromo = false;
    var pricebookDiscountPercentage = 0;
    if (session.currency.currencyCode === 'INR') {
        var gstPercentage = productPriceHelpers.getGSTPercentage(lineItem.product.custom.hsnCode);
        var nonAdjustedGrossPrice = lineItem.basePrice.multiply(lineItem.quantityValue);
        if (gstPercentage > 0) {
            nonAdjustedGrossPrice = new dw.value.Money((nonAdjustedGrossPrice.value * (1 + (gstPercentage / 100))), lineItem.basePrice.getCurrencyCode());
        }
        if (nonAdjustedGrossPrice.value !== adjustedGrossPriceB4CustomAdjustments.value) {
            result.nonAdjustedGrossPrice = formatMoneyToNearest10(nonAdjustedGrossPrice);
        } else {
            var listPricebookPrice = lineItem.product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices');
            var salePricebookPrice = lineItem.product.getPriceModel().getPriceBookPrice('ckc-inr-sale-prices');
            if (listPricebookPrice && salePricebookPrice && listPricebookPrice.value > salePricebookPrice.value) {
                result.nonAdjustedGrossPrice = formatMoneyToNearest10(listPricebookPrice.multiply(lineItem.quantityValue).multiply(1 + (gstPercentage / 100)));
                hasOnlyPriceBookPromo = true;
                pricebookDiscountPercentage = ((1 - (salePricebookPrice.value / listPricebookPrice.value)) * 100).toFixed(2);
            }
        }
    }
    var unitNetPrice = lineItem.adjustedPrice.divide(lineItem.quantityValue);
    if (hasOnlyPriceBookPromo && pricebookDiscountPercentage > 0) {
        result.percentage = pricebookDiscountPercentage;
    } else {
        var percentLess = !empty(lineItem.basePrice) ? unitNetPrice.percentLessThan(lineItem.basePrice) : null;
        result.percentage = percentLess !== null ? percentLess.toFixed(2) : null;
    }
    result.adjustedGrossPrice = formatMoneyToNearest10(adjustedGrossPriceB4CustomAdjustments);
    result.nonAdjustedGrossPrice = result.nonAdjustedGrossPrice > result.adjustedGrossPrice ? result.nonAdjustedGrossPrice : null;

    return result;
}

module.exports = function (object, lineItem) {
    Object.defineProperty(object, 'priceTotal', {
        enumerable: true,
        value: getTotalPrice(lineItem)
    });
};
