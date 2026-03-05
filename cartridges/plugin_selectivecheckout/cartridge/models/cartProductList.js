'use strict';

var CartProductListItemModel = require('*/cartridge/models/cartProductListItem');
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');

/**
 * creates a plain object that represents a productList
 * @param {dw.customer.ProductList} productListObject - User's productList object
 * @returns {Object} an object that contains information about the users productList
 */
function createProductListObject(productListObject) {
    var result = { items: [], oosItems: [], soldItems: [] };

    if (productListObject) {
        var productListItem;
        var items = productListObject.productItems.toArray();

        for (var i = 0; i < items.length; i += 1) {
            var item = items[i];
            if (empty(item.product)) {
                // eslint-disable-next-line no-continue
                continue;
            }

            productListItem = new CartProductListItemModel(item).productListItem;
            if (productListItem) {
                if (selectiveCheckoutHelper.isOOSItem(item.product, item.quantityValue)) {
                    result.oosItems.push(productListItem);
                } else if (selectiveCheckoutHelper.isSoldOutItem(item.product)) {
                    result.soldItems.push(productListItem);
                } else {
                    result.items.push(productListItem);
                }
            }
        }
    } else {
        result = null;
    }
    return result;
}

/**
 * List class that represents a productList
 * @param {dw.customer.ProductList} productListObject - User's productlist
 * @constructor
 */
function cartProductList(productListObject) {
    this.productList = createProductListObject(productListObject);
}

module.exports = cartProductList;
