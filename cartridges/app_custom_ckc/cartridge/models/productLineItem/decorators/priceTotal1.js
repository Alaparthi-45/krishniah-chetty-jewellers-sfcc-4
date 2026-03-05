'use strict';

var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
var formatMoney = moneyHelpers.formatMoney;
var collections = require('*/cartridge/scripts/util/collections');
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
    var price = lineItem.adjustedPrice;
    if (lineItem.priceAdjustments && lineItem.priceAdjustments.getLength() > 0) {
        result.nonAdjustedPrice = formatMoney(lineItem.getPrice());
    }
    // Add option prices
    if (lineItem.optionProductLineItems) {
        collections.forEach(lineItem.optionProductLineItems, function (item) {
            price = price.add(item.adjustedPrice);
        });
    }
    result.price = formatMoney(price);
    result.baseTax = formatMoney(lineItem.tax);
    result.adjustedTax = formatMoney(lineItem.adjustedTax);
    // var nonAdjustedGrossPrice = lineItem.basePrice.add(dw.value.Money((lineItem.basePrice.value * 0.03) * lineItem.getQuantity(), lineItem.basePrice.getCurrencyCode()));
    // result.nonAdjustedGrossPrice = formatMoney(nonAdjustedGrossPrice);
    result.adjustedGrossPrice = formatMoney(lineItem.adjustedGrossPrice);
    // var nonAdjustedGrossPrice = adjustedGrossPrice.add(dw.value.Money((lineItem.basePrice.value * 0.03) * lineItem.getQuantity(), lineItem.basePrice.getCurrencyCode()));
    // result.percentage = !empty(lineItem.basePrice) ? Math.round(price.percentLessThan(lineItem.basePrice)).toFixed(0) : null;
    // result.percentageGross = !empty(nonAdjustedGrossPrice) ? Math.round(lineItem.adjustedGrossPrice.percentLessThan(nonAdjustedGrossPrice)).toFixed(0) : null;

    return result;
}

module.exports = function (object, lineItem) {
    Object.defineProperty(object, 'priceTotal', {
        enumerable: true,
        value: getTotalPrice(lineItem)
    });
};
