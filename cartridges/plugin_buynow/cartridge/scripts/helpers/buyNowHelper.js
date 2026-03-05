'use strict';

var BasketMgr = require('dw/order/BasketMgr');
var ProductListMgr = require('dw/customer/ProductListMgr');
var Site = require('dw/system/Site');
var Transaction = require('dw/system/Transaction');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var quantityHelpers = require('*/cartridge/scripts/helpers/quantityHelpers');

/**
 * @param {boolean} createIfNotExist - Create or return existing ProductList object.
 * @returns {dw.customer.ProductList} - ProductList object used to store the items temporarily.
 */
function getOrCreateProductList(createIfNotExist) {
    if (!customer) {
        return null;
    }

    var productListType = Site.getCurrent().getCustomPreferenceValue('productListType');
    var productLists = ProductListMgr.getProductLists(customer, productListType);
    if (productLists.size() > 0) {
        return productLists[0];
    }

    if (createIfNotExist) {
        var productList = ProductListMgr.createProductList(customer, productListType);
        return productList;
    }

    return null;
}

/**
 * Delete ProductList
 */
function deleteProductList() {
    var productListType = Site.getCurrent().getCustomPreferenceValue('productListType');
    var productLists = ProductListMgr.getProductLists(customer, productListType);
    var productListsSize = productLists.size();
    while (productListsSize > 0) {
        ProductListMgr.removeProductList(productLists[productListsSize -= 1]);
    }
}

/**
 * Copy custom attributes of fromObject to toObject
 *
 * @param {Object} fromObject Either ProductLineItem/ProductItem
 * @param {Object} toObject Either ProductLineItem/ProductItem
 */
function copyCustomAttributes(fromObject, toObject) {
    var customAttributeKeys = Object.keys(fromObject.custom);
    for (var i = 0; i < customAttributeKeys.length; i += 1) {
        if (fromObject.custom[customAttributeKeys[i]]) {
            try {
                toObject.custom[customAttributeKeys[i]] = fromObject.custom[customAttributeKeys[i]];
            } catch (e) {
                // Skip attributes that don't exist
            }
        }
    }
}

/**
 * Moves orderable product line items from the basket to a Product List,
 * copies custom attributes, removes items from the basket,
 * and returns product IDs already present in the list.
 *
 * @param {dw.order.Basket} basket - Current customer basket.
 * @returns {Array<string>} List of product IDs already in the Product List.
 */
function moveProductLineItemsToProductList(basket) {
    // Skip if basket does not exists or empty.
    if (!basket || basket.getProductLineItems().size() === 0) {
        deleteProductList();
        return;
    }

    var productList = getOrCreateProductList(true);

    var productLineItem = null;
    var productItem = null;
    var isItemAlreadyExists = false;

    var productLineItems = basket.getProductLineItems();
    for (var i = 0; i < productLineItems.size(); i += 1) {
        productLineItem = productLineItems[i];
        if (productLineItem.getProduct() && productLineItem.getProduct().getAvailabilityModel().isOrderable()) {
            isItemAlreadyExists = productList.getItem(productLineItem.getProductID());
            if (!isItemAlreadyExists || (productLineItem.custom && productLineItem.custom.isGiftCard && productLineItem.custom.isGiftCard === true)) {
                productItem = productList.createProductItem(productLineItem.getProduct());
                productItem.setQuantityValue(productLineItem.getQuantityValue());
                copyCustomAttributes(productLineItem, productItem);
                basket.removeProductLineItem(productLineItem);
            }
        }
    }
    var alreadyinCart = [];
    var productListItems = productList.items;
    /* eslint-disable */
    for (let index = 0; index < productListItems.length; index++) {
        var buyNowProductID = productLineItems[0].productID;
        var checkBuyNowProductID = productListItems[index].productID;
        if (buyNowProductID === checkBuyNowProductID) {
            alreadyinCart.push(checkBuyNowProductID);
        }
        return alreadyinCart;
    }
    return alreadyinCart;
}
/* eslint-enable */
/**
 * Prepares basket for Buy Now flow.
 * Moves all ProductLineItems from Stored Basket to ProductList.
 */
function persistStoredBasketForBuyNow() {
    Transaction.wrap(function () {
        var storedBasket = BasketMgr.getStoredBasket();
        if (!storedBasket || storedBasket.getProductLineItems().size() === 0) return;
        moveProductLineItemsToProductList(storedBasket);
    });
}

/**
 * Move ProductItems from ProductList to Basket and then delete the ProductList object.
 */
function moveProductItemsToBasket() {
    var accessoriesArticleType = preferenceHelper.getCustomPreference('accessoriesArticleType');
    var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
    var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
    var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
    var productList = getOrCreateProductList(false);
    // Skip if productList does not exists or empty.
    if (!productList || productList.getProductItems().size() === 0) {
        return;
    }

    var currentBasket = BasketMgr.getCurrentOrNewBasket();

    var productLineItem = null;
    var productItem = null;
    var existingProductLineItems = null;
    var totalQty;
    var qtyMax;

    var productItems = productList.getProductItems();
    for (var i = 0; i < productItems.size(); i += 1) {
        productItem = productItems[i];
        if (productItem.getProduct()) {
            existingProductLineItems = currentBasket.getProductLineItems(productItem.getProductID());

            if (existingProductLineItems.size() > 0) {
                productLineItem = existingProductLineItems[0];
                var currentQuantity = productLineItem.getQuantityValue();
                var product = productItem.getProduct();
                if (currentQuantity > 0) {
                    var articleType = product.custom && product.custom.articleType ? product.custom.articleType : '';
                    qtyMax = quantityHelpers.setMaxOrderQuantity(productLineItem.product); // fetch the threshold quantity
                    totalQty = quantityHelpers.allowedOrderQuantity(productLineItem.product, productItem.quantityValue, productLineItem.quantityValue);
                    if ((qtyMax > totalQty) && (articleType === accessoriesArticleType || articleType === giftVoucherArticleType || articleType === paperGoldArticleType || articleType === paperSilverArticleType)) {
                        var newQuantity = currentQuantity + productItem.getQuantityValue();
                        productLineItem.setQuantityValue(newQuantity);
                    } else {
                        productLineItem.setQuantityValue(1);
                    }
                } else {
                    productLineItem.setQuantityValue(1);
                }
                copyCustomAttributes(productItem, productLineItem);
            } else if (productItem.custom && productItem.custom.isGiftCard && productItem.custom.isGiftCard === true) {
                productLineItem = currentBasket.createProductLineItem(productItem.getProductID(), currentBasket.getDefaultShipment());
                productLineItem.setQuantityValue(productItem.getQuantityValue());
                copyCustomAttributes(productItem, productLineItem);
            } else {
                productLineItem = currentBasket.createProductLineItem(productItem.getProductID(), currentBasket.getDefaultShipment());
                productLineItem.setQuantityValue(productItem.getQuantityValue());
                copyCustomAttributes(productItem, productLineItem);
            }
        }
    }

    // Delete the ProductList since all the items are moved to the basket.
    deleteProductList();
}

/** Module Exports * */
module.exports = {
    moveProductLineItemsToProductList: moveProductLineItemsToProductList,
    moveProductItemsToBasket: moveProductItemsToBasket,
    persistStoredBasketForBuyNow: persistStoredBasketForBuyNow
};
