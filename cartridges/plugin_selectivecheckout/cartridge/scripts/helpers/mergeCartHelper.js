'use strict';

var Logger = require('dw/system/Logger');
var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');
var collections = require('*/cartridge/scripts/util/collections');
var cartHelper = require('*/cartridge/scripts/cart/cartHelpers');
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');

/**
 * loop through the products and match the id
 * @param {dw.customer.ProductList} list - target productList
 * @param {string} pid - The product's id
 * @param {Object} config - configuration object
 * @return {boolean} - boolean based on if the pid exists with the productList
 */
function itemExists(list, pid, config) {
    var listItems = list.items.toArray();
    var found = false;
    listItems.forEach(function (item) {
        if (item.productID === pid) {
            found = item;
        }
    });
    if (found && found.productOptionModel && config.optionId && config.optionValue) {
        var optionModel = found.productOptionModel;
        var option = optionModel.getOption(config.optionId);
        var optionValue = optionModel.getSelectedOptionValue(option);
        if (optionValue.ID !== config.optionValue) {
            try {
                Transaction.wrap(function () {
                    list.removeItem(found);
                });
            } catch (e) {
                return found;
            }
            found = false;
        }
    }

    return found;
}

/**
 * Copies custom attributes of fromObject to toObject
 * @param {Object} fromObject either ProductLineItem/ProductListItem
 * @param {Object} toObject either ProductLineItem/ProductListItem
 */
function copyCustomAttributes(fromObject, toObject) {
    var customAttributeKeys = Object.keys(fromObject.custom);
    // eslint-disable-next-line no-plusplus
    for (var i = 0; i < customAttributeKeys.length; i++) {
        if (fromObject.custom[customAttributeKeys[i]]) {
            try {
                toObject.custom[customAttributeKeys[i]] = fromObject.custom[customAttributeKeys[i]];
            } catch (err) { /* empty */ }
        }
    }
}

/**
 * Persists the product list data.
 *
 * This function persists the product list data by adding new products to the product list
 * if they don't already exist.
 *
 * @param {dw.customer.ProductList} productListData - The product list data to persist.
 */
function persistProductList(productListData) {
    // If productListData is null or undefined, return
    if (!productListData) {
        return;
    }
    // Get or create the customer's product list
    var productList = selectiveCheckoutHelper.getOrCreateProductList(false);
    var config = {};

    // Retrieve product items from productListData
    var productListItems = productListData.getProductItems();
    // Iterate through product items
    for (let i = 0; i < productListItems.length; i += 1) {
        var productListItem = productListItems[i];
        // Check if item already exists in the product list
        var isItemAlreadyExists = itemExists(productList, productListItem.productID, config);
        // If item doesn't already exist, create otherwise increase quantity
        if (!isItemAlreadyExists) {
            var productItem = productList.createProductItem(productListItem.getProduct());
            productItem.setQuantityValue(productListItem.getQuantityValue());
            copyCustomAttributes(productListItem, productItem);
        } else if (!empty(isItemAlreadyExists)) {
            isItemAlreadyExists.setQuantityValue(productListItem.getQuantityValue() + isItemAlreadyExists.getQuantityValue());
        }
    }
}
/**
 * Merges the current basket, stored basket, and product list to ensure
 * product line items are consolidated, quantities updated, and positions fixed.
 *
 * Process:
 * 1. If a product list exists, quantities are merged with the current basket and
 *    duplicate items removed from the product list.
 * 2. If a stored basket exists, its items are added to the current basket
 *    (respecting options, bundled products, and quantities).
 * 3. Ensures product line item (PLI) positions in the basket are corrected
 *    after merging, fixing any mismatch in order.
 *
 * @function mergeBasket
 * @returns {void} Does not return a value. Updates the current basket in place.
 *
 * @throws {Error} Logs an error if merging product line items fails or if cart
 * operations throw exceptions during transaction wrapping.
 *
 * @requires dw/order/BasketMgr
 * @requires dw/system/Transaction
 * @requires dw/system/Logger
 * @requires /cartridge/scripts/helpers/selectiveCheckoutHelper
 * @requires /cartridge/scripts/helpers/cartHelper
 * @requires /cartridge/scripts/util/collections
 */
function mergeBasket() {
    var currentBasket = BasketMgr.getCurrentBasket();
    var storedBasket = BasketMgr.getStoredBasket();
    var productList = selectiveCheckoutHelper.getOrCreateProductList(false);
    var PIDObjResult;
    var pliBeforeUpdate;

    if (productList && currentBasket) {
        var productListItems = productList.getProductItems();

        for (var i = 0; i < productListItems.size(); i++) {
            var productListItem = productListItems[i];
            if (productListItem.getProduct()) {
                var pliByID = currentBasket.getProductLineItems(productListItem.getProductID());
                if (pliByID.length > 0) {
                    var pliQuantity = (pliByID.size() > 0) && pliByID[0].getQuantityValue();
                    var productListQuantity = productListItem.getQuantityValue();
                    var quantity = pliQuantity + productListQuantity;
                    pliByID[0].setQuantityValue(quantity);
                    productList.removeItem(productListItem);
                }
            }
        }
    }

    if (storedBasket && currentBasket) {
        var allLineItems = storedBasket.productLineItems;
        var allLineItemsOfCurrentBasket = currentBasket.productLineItems;
        pliBeforeUpdate = allLineItemsOfCurrentBasket;

        Transaction.wrap(function () {
            var options = [];
            var childProducts = [];
            collections.forEach(allLineItems, function (pli) {
                var isProductInCurrentBasket = false;

                try {
                    collections.forEach(allLineItemsOfCurrentBasket, function (pliOfCurrentBasket) {
                        if (pliOfCurrentBasket.productID === pli.productID) {
                            if (pliOfCurrentBasket.optionProductLineItems.length) {
                                var optionProductLineItem = pliOfCurrentBasket.optionProductLineItems[0];

                                options.push({
                                    optionId: optionProductLineItem.optionID,
                                    selectedValueId: optionProductLineItem.optionValueID
                                });
                            }

                            if (pliOfCurrentBasket.product.bundle) {
                                var bundledProducts = pliOfCurrentBasket.product.bundledProducts;

                                collections.forEach(bundledProducts, function (bundledProduct) {
                                    // eslint-disable-next-line no-shadow
                                    var quantity = pliOfCurrentBasket.product.getBundledProductQuantity(bundledProduct);
                                    childProducts.push({
                                        pid: bundledProduct.ID,
                                        quantity: quantity
                                    });
                                });
                            }

                            PIDObjResult = cartHelper.addProductToCart(
                                currentBasket,
                                pli.productID,
                                pli.quantityValue,
                                childProducts,
                                options
                            );
                            if (PIDObjResult.error) {
                                Logger.error('Account.js : not able to add product into cart : {0}', PIDObjResult.error);
                            }

                            isProductInCurrentBasket = true;
                        }
                    });
                    if (!isProductInCurrentBasket) {
                        PIDObjResult = cartHelper.addProductToCart(
                            currentBasket,
                            pli.productID,
                            pli.quantityValue,
                            childProducts,
                            options
                        );
                        if (PIDObjResult.error) {
                            Logger.error('Account.js : not able to add product into cart : {0}', PIDObjResult.error);
                        }
                    }
                } catch (err) {
                    Logger.error('Error in Cart Merge : {0}', err.message);
                }
            });
        });
    }

    // merge cart - pli position mismatch fix
    var updatedCurrentBasket = BasketMgr.getCurrentBasket();
    if (updatedCurrentBasket) {
        try {
            var updatedCurrentBasketPli = !empty(updatedCurrentBasket) ? updatedCurrentBasket.productLineItems : [];
            var lengthOfPliBeforeUpdate = !empty(pliBeforeUpdate) ? pliBeforeUpdate.length : 0;
            var thrusholdDiff = updatedCurrentBasketPli.length - lengthOfPliBeforeUpdate; // difference
            // Update position of products in the cart
            if (lengthOfPliBeforeUpdate !== updatedCurrentBasketPli.length) {
                var positionCounter = thrusholdDiff + 1;
                Transaction.wrap(function () {
                    // eslint-disable-next-line no-shadow
                    for (let i = 0; i < updatedCurrentBasketPli.length; i += 1) {
                        updatedCurrentBasketPli[i].setPosition(positionCounter);
                        positionCounter += 1;
                        if (i === (lengthOfPliBeforeUpdate - 1)) {
                            positionCounter = 1;
                        }
                    }
                });
            }
        } catch (error) {
            Logger.error('mergeCartHelpers.js, {0}', JSON.stringify(error));
        }
    }
}

module.exports = {
    persistProductList,
    mergeBasket
};
