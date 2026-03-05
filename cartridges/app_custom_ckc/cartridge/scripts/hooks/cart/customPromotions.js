'use strict';

var Logger = require('dw/system/Logger');

/**
 * Get the list price of a product
 * @param {dw.catalog.Product} basket - The basket to get the list price for
 */
exports.applyProductAttributePromotions = function (basket) {
    var Transaction = require('dw/system/Transaction');
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

    Transaction.wrap(function () {
        basket.getAllProductLineItems().toArray().forEach(function (pli) {
            // if (pli.custom.applyCustomPromo === true) {
            if (!pli.custom.ecomAttributeDiscountApplied) {
                var product = pli.product;
                if (product) {
                    var price = product.getPriceModel().getPrice();
                    var listPrice = productPriceHelpers.getListPrice(product);
                    var customSalePrice = productPriceHelpers.getProductAttributePrices(product, listPrice, price);
                    if (customSalePrice && customSalePrice.netPrice < price.value) {
                        // var gstPercent = productPriceHelpers.getGSTPercentage(product.custom.hsnCode);
                        var priceDiscount = price.value - customSalePrice.netPrice;
                        var priceAdjustment = pli.createPriceAdjustment('ProductAttribute-' + pli.productID, new dw.campaign.AmountDiscount(priceDiscount));
                        priceAdjustment.setManual(true);
                        priceAdjustment.custom.adjustmentType = 'ProductAttributeDiscounts';
                        priceAdjustment.custom.ecomAttributeDiscountAmountApplied = priceDiscount;

                        pli.custom.ecomAttributeDiscountApplied = true;
                        Logger.info('Applied manual custom promotion to product {0}, adjustment: {1}', pli.productID, priceDiscount);
                    } else {
                        Logger.info('No manual custom promotion applied for product: {0}', pli.productID);
                    }
                } else {
                    Logger.error('Product not found for line item: {0}', pli.productID);
                }
            }
            // }
        });
    });
};
