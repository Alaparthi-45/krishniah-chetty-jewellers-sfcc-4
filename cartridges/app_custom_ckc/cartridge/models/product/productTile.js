'use strict';

const base = module.superModule;

var decorators = require('*/cartridge/models/product/decorators/index');
var Site = require('dw/system/Site');

/**
 * Decorate product with product tile information
 * @param {Object} product - Product Model to be decorated
 * @param {dw.catalog.Product} apiProduct - Product information returned by the script API
 * @param {string} productType - Product type information
 *
 * @returns {Object} - Decorated product model
 */
module.exports = function productTile(product, apiProduct, productType) {
    base.call(this, product, apiProduct, productType);
    decorators.customAttributes(product, apiProduct);
    decorators.plpQuantity(product, apiProduct);

    var isSelectiveCheckoutEnabled = Site.getCurrent().getCustomPreferenceValue('isSelectiveCheckoutEnabled') || false;
    product.inProductlist = false;
    if (isSelectiveCheckoutEnabled && apiProduct) {
        var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');
        var list = selectiveCheckoutHelper.getOrCreateProductList(false);
        if (list) {
            var productListItems = list.getProductItems();
            var collections = require('*/cartridge/scripts/util/collections');
            collections.forEach(productListItems, function (item) {
                if (item.productID === apiProduct.ID) {
                    product.inProductlist = true;
                }
            });
        }
    }

    return product;
};
