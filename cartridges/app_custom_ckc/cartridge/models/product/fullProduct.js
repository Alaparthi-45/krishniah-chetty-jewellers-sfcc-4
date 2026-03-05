
'use strict';

/**
 * Decorate product with full product information
 * @param {Object} product - Product Model to be decorated
 * @param {dw.catalog.Product} apiProduct - Product information returned by the script API
 * @param {Object} options - Options passed in from the factory
 * @property {dw.catalog.ProductVarationModel} options.variationModel - Variation model returned by the API
 * @property {Object} options.options - Options provided on the query string
 * @property {dw.catalog.ProductOptionModel} options.optionModel - Options model returned by the API
 * @property {dw.util.Collection} options.promotions - Active promotions for a given product
 * @property {number} options.quantity - Current selected quantity
 * @property {Object} options.variables - Variables passed in on the query string
 *
 * @returns {Object} - Decorated product model
 */
var base = module.superModule;
var decorators = require('*/cartridge/models/product/decorators/index');

module.exports = function fullProduct(product, apiProduct, options) {
    base.call(this, product, apiProduct, options);
    if (options.variationModel) {
        decorators.images(product, options.variationModel, { types: ['large', 'x-medium', 'xl-medium', 'small'], quantity: 'all' });
    } else {
        decorators.images(product, apiProduct, { types: ['large', 'x-medium', 'xl-medium', 'small'], quantity: 'all' });
    }
    decorators.customAttributes(product, apiProduct);
    decorators.priceAttributes(product, apiProduct);
    return product;
};
