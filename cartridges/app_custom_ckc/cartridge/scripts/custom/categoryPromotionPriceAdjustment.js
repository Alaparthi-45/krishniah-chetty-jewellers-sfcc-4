'use strict';

var AmountDiscount = require('dw/campaign/AmountDiscount');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('promotion-check', 'promotion-check');

var customPromotionHelper = require('*/cartridge/scripts/helpers/customPromotionHelper');

/**
 * Applies manual discount to a product line item using AmountDiscount.
 * @param {dw.order.ProductLineItem} productLineItem - The product line item to apply discount to.
 */
function applyCategoryPromotionPriceAdjustment(productLineItem) {
    var product = productLineItem.product;
    if (!product) {
        log.error('Product not found for line item: {0}', productLineItem.productID);
        return;
    }
    var priceBookPrice = product.getPriceModel().getPrice();
    var customSalePrice = customPromotionHelper.getCustomSalePrice(product);
    if (customSalePrice < priceBookPrice.value) {
        var priceDiscount = priceBookPrice.value - customSalePrice;
        productLineItem.createPriceAdjustment('foo-promo-' + productLineItem.productID, new AmountDiscount(priceDiscount));
        log.info('Applied manual custom promotion to product {0}, adjustment: {1}', productLineItem.productID, priceDiscount);
    } else {
        log.info('No manual custom promotion applied for product: {0}', productLineItem.productID);
    }
}

module.exports = {
    applyCategoryPromotionPriceAdjustment: applyCategoryPromotionPriceAdjustment
};
