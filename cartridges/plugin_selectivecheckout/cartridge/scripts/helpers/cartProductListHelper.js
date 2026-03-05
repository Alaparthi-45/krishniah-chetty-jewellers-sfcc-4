'use strict';

var Resource = require('dw/web/Resource');
var cartHelpers = require('*/cartridge/scripts/cart/cartHelpers');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');

/**
 * Creates a line item for a product in the current basket.
 *
 * @param {Basket} currentBasket - The current basket object.
 * @param {Product} product - The product to create the line item for.
 * @param {number} quantity - The quantity of the product.
 * @param {Product[]} childProducts - Array of child products associated with the main product.
 * @param {Object} options - Options for the product.
 * @return {Object} An object containing information about the created line item.
 */
function createLineItemFromProductlist(currentBasket, product, quantity, childProducts, options) {
    var optionModel = productHelpers.getCurrentOptionModel(product.optionModel, options);

    var result = {
        error: false,
        message: Resource.msg('text.alert.addedtobasket', 'product', null),
        productLineItem: null
    };

    var productLineItem = null;
    var shipment = currentBasket.defaultShipment;

    productLineItem = cartHelpers.addLineItem(
        currentBasket,
        product,
        quantity,
        childProducts,
        optionModel,
        shipment
    );
    result.uuid = productLineItem.UUID;
    result.productLineItem = productLineItem;

    return result;
}

/**
 * Creates a line item for a product in the current basket.
 *
 * @param {Basket} currentBasket - The current basket object.
 * @param {Object} productListItem - The product list item object.
 * @return {Object} An object containing information about the created line item.
 */
function createLineItem(currentBasket, productListItem) {
    var quantity = productListItem.quantityValue;
    var childProducts = [];
    var options = [];
    if ('optionId' in productListItem.custom && productListItem.custom.optionId && 'selectedValueId' in productListItem.custom && productListItem.custom.selectedValueId) {
        options = [{ optionId: productListItem.custom.optionId, selectedValueId: productListItem.custom.selectedValueId }];
    }

    return createLineItemFromProductlist(currentBasket, productListItem.product, quantity, childProducts, options);
}

module.exports = {
    createLineItem
};
