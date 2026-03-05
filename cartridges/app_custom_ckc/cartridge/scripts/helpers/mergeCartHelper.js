'use strict';

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var collections = require('*/cartridge/scripts/util/collections');
var Logger = require('dw/system/Logger');
var cartHelper = require('*/cartridge/scripts/cart/cartHelpers');
var quantityHelpers = require('*/cartridge/scripts/helpers/quantityHelpers');
var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
var accessoriesArticleType = preferenceHelper.getCustomPreference('accessoriesArticleType');
var buyNowHelper = require('*/cartridge/scripts/helpers/buyNowHelper');

/**
 * Merges the stored basket with the current basket.
 * Handles Buy Now flow, merges quantities, and updates PLI positions.
 * @param {string} buyNowFlow - Indicates if Buy Now flow is triggered ("true"/"false").
 * @returns {Array<string>} List of merged product IDs.
 */
function mergeBasket(buyNowFlow) {
    var BasketMgr = require('dw/order/BasketMgr');
    var Transaction = require('dw/system/Transaction');
    var storedBasket = BasketMgr.getStoredBasket();
    var currentBasket = BasketMgr.getCurrentBasket();
    var mergedProducts = {};
    var pliBeforeUpdate = null;
    var PIDObjResult = null;
    var mergedListItemProducts = [];
    var mergedLineItemProducts = [];
    var formData = {};
    try {
        if (storedBasket && currentBasket) {
            var allLineItems = storedBasket.productLineItems;
            var allLineItemsOfCurrentBasket = currentBasket.productLineItems;
            pliBeforeUpdate = allLineItemsOfCurrentBasket;
            Transaction.wrap(function () {
                if (buyNowFlow && buyNowFlow === 'true') {
                    buyNowHelper.persistStoredBasketForBuyNow();
                    return;
                }
                var options = [];
                var childProducts = [];
                collections.forEach(allLineItems, function (pli) {
                    var isProductInCurrentBasket = false;
                    try {
                        collections.forEach(allLineItemsOfCurrentBasket, function (pliOfCurrentBasket) {
                            if (pliOfCurrentBasket.productID === pli.productID) {
                                var articleType = pliOfCurrentBasket.product.custom.articleType;
                                var qtyMax = quantityHelpers.setMaxOrderQuantity(pliOfCurrentBasket.product); // fetch the threshold quantity
                                var totalQty = quantityHelpers.allowedOrderQuantity(pliOfCurrentBasket.product, pli.quantityValue, pliOfCurrentBasket.quantityValue);
                                mergedLineItemProducts.push(pliOfCurrentBasket.productID);
                                mergedProducts.mergedLineItemProducts = mergedLineItemProducts;
                                if ((qtyMax >= totalQty) && (articleType === accessoriesArticleType || articleType === giftVoucherArticleType || articleType === paperGoldArticleType || articleType === paperSilverArticleType)) { // check if storeBasket quantity and current Basket quantity is greater then threshold qunatity or not
                                    var quantityToBeAdded = totalQty - pliOfCurrentBasket.quantityValue;
                                    PIDObjResult = cartHelper.addProductToCart(
                                        currentBasket,
                                        pli.productID,
                                        quantityToBeAdded,
                                        childProducts,
                                        options,
                                        formData
                                    );
                                    if (PIDObjResult.error) {
                                        Logger.error('Account.js : not able to add product into cart : {0}', PIDObjResult.error);
                                    }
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
                                options,
                                formData
                            );
                            if (PIDObjResult.error) {
                                Logger.error('Account.js : not able to add product into cart : {0}', PIDObjResult.error);
                            }
                        }
                    } catch (err) {
                        Logger.error('Error in Cart Merge :', err.message);
                    }
                });
            });
        }
        if (currentBasket && currentBasket.productLineItems && currentBasket.productLineItems.length > 0) {
            mergedListItemProducts = quantityHelpers.updatePLIQtyAndRemoveProductlist(currentBasket);
            mergedProducts.mergedListItemProducts = mergedListItemProducts;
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
                require('dw/system/Logger').error('mergeCartHelpers.js ' + JSON.stringify(error));
            }
        }
    } catch (error) {
        Logger.error('Error in mergeBasket: ' + error.message);
    }
    return mergedProducts;
}

module.exports = {
    mergeBasket: mergeBasket
};
