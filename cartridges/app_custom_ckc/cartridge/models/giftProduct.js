/**
 * Custom Product Model for GiftRegistry MiniCart
 * Decorates product with images like miniCart and tile
 */

'use strict';

var imagesDecorator = require('*/cartridge/models/product/decorators/images');

/**
 * @param {dw.catalog.Product} product - API Product
 * @returns {Object} Decorated product object with images
 */
function GiftRegistryMiniCartProduct(product) {
    var model = {
        ID: product.ID,
        name: product.name,
        priceModel: product.priceModel,
        custom: product.custom
    };
    // Decorate with images (small, medium, swatch)
    imagesDecorator(model, product, { types: ['small', 'medium', 'swatch'], quantity: 'single' });
    return model;
}

module.exports = GiftRegistryMiniCartProduct;
