'use strict';

var ProductListMgr = require('dw/customer/ProductListMgr');
var ProductList = require('dw/customer/ProductList');
var Transaction = require('dw/system/Transaction');

/**
 * Get or create the ProductList used for registry items.
 * Defaults to `TYPE_GIFT_REGISTRY` product list type.
 *
 * @param {boolean} createIfNotExist - Create when missing.
 * @param {number} [type] - ProductList type constant.
 * @returns {dw.customer.ProductList|null} - The ProductList or null.
 */
function getOrCreateProductList(createIfNotExist, type) {
    var customerObj = customer; // global SFCC `customer`
    if (!customerObj) return null;

    var listType = typeof type === 'number' ? type : ProductList.TYPE_GIFT_REGISTRY;
    var lists = ProductListMgr.getProductLists(customerObj, listType);
    if (lists && lists.size() > 0) {
        return lists[0];
    }

    if (createIfNotExist) {
        return ProductListMgr.createProductList(customerObj, listType);
    }
    return null;
}

/**
 * Move ONLY registry-flagged PLIs from basket to ProductList.
 * A PLI is considered registry-flagged if either:
 *  - `pli.custom.isGiftRegistryProduct === true`, or
 *  - `pli.custom.isGiftRegistry === true`, or
 *  - `pli.product.custom.isGiftRegistryProduct === true`.
 *
 * @param {dw.order.Basket} basket - Current basket.
 */
function moveRegistryItemsToProductList(basket) {
    if (!basket) return;

    var basketCustomer = basket.customer || (basket.getCustomer ? basket.getCustomer() : null);
    if (!basketCustomer || !basketCustomer.authenticated) return;

    var registryList = getOrCreateProductList(true, ProductList.TYPE_GIFT_REGISTRY);
    if (!registryList) return;

    Transaction.wrap(function () {
        var plis = basket.getAllProductLineItems().toArray();

        for (var i = 0; i < plis.length; i += 1) {
            var pli = plis[i];
            if (pli.custom && pli.custom.isGiftRegistry === true) {
                var product = pli.getProduct();
                if (!product) {
                    break;
                }

                var item = registryList.getItem(pli.getProductID());
                if (item) {
                    item.setQuantityValue(item.getQuantityValue() + pli.getQuantityValue());
                } else {
                    item = registryList.createProductItem(product);
                    item.setQuantityValue(pli.getQuantityValue());
                }

                // Remove from basket
                basket.removeProductLineItem(pli);
            }
        }
    });
}

module.exports = {
    moveRegistryItemsToProductList: moveRegistryItemsToProductList
};
