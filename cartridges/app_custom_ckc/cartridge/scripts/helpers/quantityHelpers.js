'use strict';

var Transaction = require('dw/system/Transaction');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
var accessoriesArticleType = preferenceHelper.getCustomPreference('accessoriesArticleType');
const cartProductListType = require('dw/customer/ProductList').TYPE_CUSTOM_2;
var ProductListMgr = require('dw/customer/ProductListMgr');
/**
 * Returns the maximum allowed order quantity for a given product,
 * based on configured limits and available inventory (ATS).
 *
 * @param {dw.catalog.Product} product - The product for which to determine the max order quantity.
 * @returns {number} The maximum order quantity allowed for the product.
 */
function setMaxOrderQuantity(product) {
    // var defaultMax = Number(preferenceHelper.getCustomPreference('maxOrderQuantity')) || 100;
    var configuredMax = 0;
    if (product && product.custom && Number(product.custom.maxPurchaseQty) > 0) {
        configuredMax = Number(product.custom.maxPurchaseQty);
    }

    if (product && product.getAvailabilityModel && product.getAvailabilityModel().getInventoryRecord) {
        var invRec = product.getAvailabilityModel().getInventoryRecord();
        if (invRec && invRec.getATS && typeof invRec.getATS().getValue()) {
            var ats = Number(invRec.getATS().getValue()) || 0;
            return Math.min(configuredMax, ats);
        }
    }

    return configuredMax;
}

/**
 * Calculates the total allowed order quantity for a product by considering
 * its configured maximum purchase limit, available stock (ATS), and existing quantity.
 *
 * @param {dw.catalog.Product} product - The product to validate quantity for.
 * @param {number} storedQty - The quantity already present in the cart or stored basket.
 * @param {number} requestedQty - The newly requested quantity to add.
 * @returns {number} The total allowed quantity for the product based on limits and availability.
 */
function allowedOrderQuantity(product, storedQty, requestedQty) {
    var configuredMax = 0;
    if (product && product.custom && Number(product.custom.maxPurchaseQty) > 0) {
        configuredMax = Number(product.custom.maxPurchaseQty);
    }
    var effectiveMax = (configuredMax > 0) ? configuredMax : Number.POSITIVE_INFINITY;
    if (product && product.getAvailabilityModel && product.getAvailabilityModel().getInventoryRecord) {
        var invRec = product.getAvailabilityModel().getInventoryRecord();
        if (invRec && invRec.getATS && typeof invRec.getATS().getValue() !== 'undefined') {
            var ats = Number(invRec.getATS().getValue()) || 0;
            if (storedQty > 0 && requestedQty > 0) {
                var maxAllowedForRequest = Math.max(0, ats - storedQty);
                var cappedRequested = Math.min(requestedQty, maxAllowedForRequest, effectiveMax);
                return Math.min(storedQty + cappedRequested, ats, effectiveMax);
            }
            return Math.min(effectiveMax, ats);
        }
    }
    return configuredMax;
}

/**
 * @param {boolean} createProductList - Create or return existing ProductList object.
 * @returns {dw.customer.ProductList} - ProductList object used to store the items temporarily.
 */
function getOrCreateProductList(createProductList) {
    if (!customer) {
        return null;
    }
    var productLists = ProductListMgr.getProductLists(customer, cartProductListType);
    if (productLists.size() > 0) {
        return productLists;
    }

    if (createProductList) {
        var productList = ProductListMgr.createProductList(customer, cartProductListType);
        return productList;
    }

    return null;
}
/**
 * Merges ProductList items into the current basket.
 * If a ProductListItem already exists in the basket, its quantity is added
 * (only for allowed article types), and the item is removed from the ProductList.
 *
 * @param {dw.order.Basket} currentBasket - The active customer basket.
 * @returns {string[]} Array of product IDs that were merged from ProductList into the basket.
 */
function updatePLIQtyAndRemoveProductlist(currentBasket) {
    var productList = getOrCreateProductList(false);
    var mergedProductListProducts = [];

    if (empty(productList) || productList.length === 0 || empty(currentBasket) || currentBasket.productLineItems.length === 0) {
        return [];
    }
    var listItems = productList.toArray();
    Transaction.wrap(function () {
        for (var i = 0; i < listItems.length; i += 1) {
            var listItem = listItems[i];
            var pListItems = listItem.items.toArray();

            for (var k = 0; k < pListItems.length; k += 1) {
                var plistitem = pListItems[k];
                var existingProducts = currentBasket.getProductLineItems(plistitem.productID);
                var isItemAlreadyExists = false;
                var productLineItem;

                if (existingProducts.size() > 0) {
                    var plis = existingProducts.toArray();

                    for (let j = 0; j < plis.length; j += 1) {
                        const element = plis[j];
                        isItemAlreadyExists = (plistitem.productID === existingProducts[j].productID);

                        if (isItemAlreadyExists) {
                            productLineItem = element;
                            break;
                        }
                    }
                }
                if (isItemAlreadyExists) {
                    var articleType = plistitem.product.custom.articleType;
                    var qtyMax = setMaxOrderQuantity(plistitem.product); // fetch the threshold quantity
                    var totalQty = allowedOrderQuantity(plistitem.product, plistitem.quantityValue, productLineItem.quantityValue);
                    if ((qtyMax >= totalQty) && (articleType === accessoriesArticleType || articleType === giftVoucherArticleType || articleType === paperGoldArticleType || articleType === paperSilverArticleType)) { // check if storeBasket quantity and current Basket quantity is greater then threshold qunatity or not
                        productLineItem.setQuantityValue(productLineItem.quantityValue + plistitem.quantityValue);
                    }
                    listItem.removeItem(plistitem);
                    mergedProductListProducts.push(plistitem.productID);
                }
            }
        }
    });
    return mergedProductListProducts;
}

module.exports = {
    setMaxOrderQuantity: setMaxOrderQuantity,
    allowedOrderQuantity: allowedOrderQuantity,
    updatePLIQtyAndRemoveProductlist: updatePLIQtyAndRemoveProductlist
};
