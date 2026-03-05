'use strict';

var Site = require('dw/system/Site');
const txn = require('dw/system/Transaction');
const ProductListMgr = require('dw/customer/ProductListMgr');
var collections = require('*/cartridge/scripts/util/collections');

const cartProductListType = require('dw/customer/ProductList').TYPE_CUSTOM_2;
const isSelectiveCheckoutEnabled = Site.current.getCustomPreferenceValue('isSelectiveCheckoutEnabled') || false;
// var maxOrderQty = require('*/cartridge/config/preferences').maxOrderQty;

/**
 * Creates or retrieves a product list based on the provided flag.
 *
 * @param {boolean} createProductList - Flag indicating whether to create a new product list if not found.
 * @return {dw.customer.ProductList} The product list created or retrieved based on the flag.
 */
function getOrCreateProductList(createProductList) {
    if (!customer) {
        return null;
    }
    var productLists = ProductListMgr.getProductLists(customer, cartProductListType);
    if (productLists.size() > 0) {
        return productLists[0];
    }

    if (createProductList) {
        var productList = ProductListMgr.createProductList(customer, cartProductListType);
        return productList;
    }

    return null;
}

/**
 * Searches a product list for a product with the given pid.
 * @param {dw.catalog.ProductList} list - The product list to search.
 * @param {string} pid - The product ID to search for.
 * @returns {dw.catalog.ProductListItem} The product list item if found, otherwise null.
 */
function getItemFromList(list, pid) {
    var found = null;
    var listItems = list.items;
    collections.forEach(listItems, function (item) {
        if (item.productID === pid) {
            found = item;
        }
    });
    return found;
}

/**
 * Updates the quantity of a product in a product list.
 * @param {dw.catalog.ProductListItem} productInProductList - The product list item to update.
 * @param {number} quantity - The quantity to add to the product list item.
 * @returns {Object} An object with the updated quantity, or an error message if the quantity cannot be added.
 */
function updateProductlistItemQty(productInProductList, quantity) {
    var Resource = require('dw/web/Resource');
    var canBeAdded = false;
    var reqQty = quantity;
    var product = productInProductList.product;
    var totalQtyRequested = reqQty + productInProductList.quantityValue;

    var perpetual = product.availabilityModel.inventoryRecord.perpetual;
    canBeAdded = (perpetual
        || totalQtyRequested <= product.availabilityModel.inventoryRecord.ATS.value);

    var result = {
        error: false,
        message: Resource.msg('text.alert.addedtobasket', 'product', null)
    };

    if (!canBeAdded) {
        result.error = true;
        var availableQuantity = empty(product.availabilityModel.inventoryRecord) ? 0 : product.availabilityModel.inventoryRecord.ATS.value;
        result.message = Resource.msgf(
            'error.alert.selected.quantity.cannot.be.added.for',
            'product',
            null,
            availableQuantity,
            product.name
        );
    } else {
        var updateQty = productInProductList.quantityValue + reqQty;
        txn.wrap(function () {
            productInProductList.setQuantityValue(updateQty);
        });
        result.uuid = productInProductList.UUID;
    }

    return result;
}

/**
 * Checks if the given product is out of stock
 *
 * @param {Object} apiProduct - The product object from the API.
 * @return {boolean} Returns true if the product is out of stock, false otherwise.
 */
function isOOSItem(apiProduct) {
    var result = true;
    var product = apiProduct;

    if (empty(product) || !product.online) return result;

    // Only check the custom availability status
    if (product.custom && product.custom.availabilityStatus && product.custom.availabilityStatus.value === '2') {
        result = true;
    } else {
        result = false;
    }

    return result;
}

/**
 * Checks if a product is permanently Sold Out (availabilityStatus = '0').
 *
 * @param {dw.catalog.Product} apiProduct - The product to check.
 * @returns {boolean} Returns true if the product is sold out, otherwise false.
 */
function isSoldOutItem(apiProduct) {
    if (empty(apiProduct) || !apiProduct.online) return false;
    var product = apiProduct;

    return (
        product.custom
        && product.custom.availabilityStatus
        && product.custom.availabilityStatus.value === '0'
    );
}

module.exports = {
    getOrCreateProductList,
    getItemFromList,
    updateProductlistItemQty,
    isSelectiveCheckoutEnabled,
    isOOSItem,
    isSoldOutItem
};
