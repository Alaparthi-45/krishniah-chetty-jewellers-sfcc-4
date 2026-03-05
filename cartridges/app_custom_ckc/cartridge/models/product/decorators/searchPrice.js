
'use strict';

module.exports = function (object, searchHit, activePromotions, getSearchHit) {
    Object.defineProperty(object, 'price', {
        enumerable: true,
        value: (function () {
            var pricingHelper = require('*/cartridge/scripts/helpers/pricing');
            var DefaultPrice = require('*/cartridge/models/price/default');
            var RangePrice = require('*/cartridge/models/price/range');

            var salePrice = { minPrice: searchHit.minPrice, maxPrice: searchHit.maxPrice };
            var promotions = pricingHelper.getPromotions(searchHit, activePromotions);
            if (promotions.getLength() > 0) {
                var promotionalPrice = pricingHelper.getPromotionPrice(searchHit.firstRepresentedProduct, promotions);
                if (promotionalPrice && promotionalPrice.available) {
                    salePrice = { minPrice: promotionalPrice, maxPrice: promotionalPrice };
                }
            }
            var listPrice = pricingHelper.getListPrices(searchHit, getSearchHit);

            if (salePrice.minPrice.value !== salePrice.maxPrice.value) {
                // range price
                return new RangePrice(salePrice.minPrice, salePrice.maxPrice);
            }

            // Custom logic: override salePrice if no sale price available
            var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
            var attributePrices = productPriceHelpers.getProductAttributePrices(searchHit.firstRepresentedProduct, listPrice.minPrice, salePrice.minPrice);

            if (attributePrices && attributePrices.hasDiscount && attributePrices.netPrice > 0) {
                salePrice.minPrice = new dw.value.Money(attributePrices.netPrice, session.currency.currencyCode);
            }
            // Always pass listPrice to DefaultPrice if available
            if (listPrice.minPrice && listPrice.minPrice.valueOrNull !== null) {
                if (salePrice.minPrice.value !== listPrice.minPrice.value) {
                    return new DefaultPrice(attributePrices, salePrice.minPrice, listPrice.minPrice);
                }
            }
            return new DefaultPrice(attributePrices, salePrice.minPrice);
        }())
    });
};
