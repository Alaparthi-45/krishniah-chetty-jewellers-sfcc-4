'use strict';

/**
 * Decorator for product price attributes
 * @param {Object} object - The product view model object
 * @param {dw.catalog.Product} apiProduct - The API product object
 */
/**
 * Price attributes decorator using Object.defineProperty (like customAttributes.js)
 * @param {Object} object - Product model to decorate
 * @param {dw.catalog.Product} product - API product object
 */
module.exports = function (object, product) {
    Object.defineProperty(object, 'metalCost', {
        enumerable: true,
        value: product && product.custom && product.custom.metalCost ? product.custom.metalCost : ''
    });
    Object.defineProperty(object, 'diamondCost', {
        enumerable: true,
        value: product && product.custom && product.custom.diamondCost ? product.custom.diamondCost : ''
    });
    Object.defineProperty(object, 'gemstoneCost', {
        enumerable: true,
        value: product && product.custom && product.custom.gemstoneCost ? product.custom.gemstoneCost : ''
    });
    Object.defineProperty(object, 'makingPrice', {
        enumerable: true,
        value: product && product.custom && product.custom.makingPrice ? parseFloat(product.custom.makingPrice) : ''
    });
    Object.defineProperty(object, 'wastagePrice', {
        enumerable: true,
        value: product && product.custom && product.custom.wastagePrice ? parseFloat(product.custom.wastagePrice) : ''
    });
    Object.defineProperty(object, 'accessoriesCost', {
        enumerable: true,
        value: product && product.custom && product.custom.accessoriesCost ? parseFloat(product.custom.accessoriesCost) : ''
    });
    Object.defineProperty(object, 'gst', {
        enumerable: true,
        value: require('*/cartridge/scripts/helpers/productPriceHelpers').getGSTPercentage(product.custom.hsnCode)
    });
    Object.defineProperty(object, 'sellingPriceWithPromotion', {
        enumerable: true,
        value: product && product.custom && product.custom.sellingPriceWithPromotion ? product.custom.sellingPriceWithPromotion : ''
    });
    Object.defineProperty(object, 'sellingPriceWithoutPromotion', {
        enumerable: true,
        value: product && product.custom && product.custom.sellingPriceWithoutPromotion ? product.custom.sellingPriceWithoutPromotion : ''
    });
    Object.defineProperty(object, 'priceGroupCode', {
        enumerable: true,
        value: product && product.custom && product.custom.priceGroupCode ? product.custom.priceGroupCode : ''
    });
};
