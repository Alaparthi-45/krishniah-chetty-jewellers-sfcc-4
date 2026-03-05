'use strict';

var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');

var renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');
var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');
var cartProductListHelper = require('*/cartridge/scripts/helpers/cartProductListHelper');
var { getOrCreateProductList, isOOSItem, isSoldOutItem } = require('*/cartridge/scripts/cart/selectiveCheckoutUtils');
var collections = require('*/cartridge/scripts/util/collections');
var productHelper = require('*/cartridge/scripts/helpers/productHelpers');
var Logger = require('dw/system/Logger');
var bopisHelper = require('*/cartridge/scripts/helpers/bopisHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
var formatMoney = moneyHelpers.formatMoney;
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

/**
 * formatMoneyToNearest10
 * @param {Object} value - input value
 * @returns {Object} formatted money object
 */
function formatMoneyToNearest10(value) {
    return formatMoney(productPriceHelpers.roundToNearest10(value));
}

/**
 * Copies custom attributes from one object to another.
 *
 * @param {Object} fromObject - The object from which to copy the custom attributes.
 * @param {Object} toObject - The object to which the custom attributes will be copied.
 * @return {void} This function does not return anything.
 */
function copyCustomAttributes(fromObject, toObject) {
    var customAttributeKeys = Object.keys(fromObject.custom);
    for (var i = 0; i < customAttributeKeys.length; i += 1) {
        try {
            if (customAttributeKeys[i] !== 'selectedItem') {
                toObject.custom[customAttributeKeys[i]] = fromObject.custom[customAttributeKeys[i]];
            }
        } catch (err) { /* empty */ }
    }
}

/**
 * Moves a ProductLineItem to a ProductList.
 *
 * @param {dw.order.ProductLineItem} productLineItem - The ProductLineItem to be moved.
 * @param {dw.customer.ProductList} productList - The ProductList to move the ProductLineItem to.
 * @param {dw.order.Basket} currentBasket - The current basket from which the PLI originates.
 * @returns {dw.customer.ProductListItem|null} The created product list item if added, otherwise null.
 */
function movePLIToProductlist(productLineItem, productList, currentBasket) {
    var productItem = null;
    var isItemAlreadyExists = productList.getItem(productLineItem.getProductID());
    if (!isItemAlreadyExists) {
        productItem = productList.createProductItem(productLineItem.getProduct());
        productItem.setQuantityValue(productLineItem.getQuantityValue());

        if (!empty(productLineItem.optionProductLineItems)) {
            var optionalLineItem = productLineItem.optionProductLineItems[0];
            productItem.custom.optionId = optionalLineItem.optionID;
            productItem.custom.selectedValueId = optionalLineItem.optionValueID;
        }

        if (!empty(productLineItem.optionModel)) {
            productItem.setProductOptionModel(productLineItem.optionModel);
        }
        bopisHelper.clearSelection(productLineItem);
        productHelpers.handleProductLineItemInscription(currentBasket, productLineItem.productID, false, null);
        var giftwrapobj = {
            giftWrapFrom: null,
            giftWrapTo: null,
            giftWrapMessage: null
        };
        productHelpers.handleProductLineItemGiftWrap(currentBasket, productLineItem.UUID, false, giftwrapobj);
        copyCustomAttributes(productLineItem, productItem);
    }
    return productItem;
}

/**
 * Moves a product from a product list to the current basket if it exists in the product list.
 *
 * @param {Object} productObj - Contains the ID of the product to move.
 * @param {dw.order.Basket} currentBasket - The current basket to move the product to.
 * @return {void} This function does not return anything.
 */
function moveProductlistToBasket(productObj, currentBasket) {
    var productList = getOrCreateProductList(false);
    if (!productList || productList.getProductItems().size() === 0) {
        return;
    }

    var productLineItem = null;
    var isItemAlreadyExists = false;
    var productListItems = productList.getProductItems();
    var product = null;

    collections.forEach(productListItems, function (productListItem) {
        product = productListItem.getProduct();

        if (product && product.ID === productObj.pid) {
            var existingProducts = currentBasket.getProductLineItems(product.ID);
            isItemAlreadyExists = existingProducts.size() > 0;
            if (!isItemAlreadyExists) {
                var result = cartProductListHelper.createLineItem(currentBasket, productListItem);
                productLineItem = result.productLineItem;
                if (productLineItem) {
                    Transaction.wrap(function () {
                        productLineItem.custom.selectedItem = true;
                    });
                    productLineItem.setQuantityValue(productListItem.getQuantityValue());
                    copyCustomAttributes(productListItem, productLineItem);
                }
            }
            productList.removeItem(productListItem);
        }
    });
}

/**
 * Removes a product with a specific ID from the product list.
 *
 * @param {string} pid - The ID of the product to remove.
 * @return {void} This function does not return anything.
 */
function removeProductFromProductList(pid) {
    var productList = getOrCreateProductList(false);

    if (productList && pid) {
        var productListItems = productList.getItems().iterator();
        Transaction.wrap(function () {
            while (productListItems.hasNext()) {
                var productListItem = productListItems.next();
                if (productListItem.productID === pid) {
                    productList.removeItem(productListItem);
                    break;
                }
            }
        });
    }
}

/* eslint-disable consistent-return */
/**
 * Updates the quantity of a product in the product list.
 *
 * @param {string} pid - The ID of the product to update.
 * @param {number} quantity - The new quantity value.
 * @return {dw.customer.ProductList} returns the product list after updating the quantity.
 */
function updateProductlistQty(pid, quantity) {
    var productList = getOrCreateProductList(false);

    if (productList && pid) {
        var productListItems = productList.getItems().iterator();
        Transaction.wrap(function () {
            while (productListItems.hasNext()) {
                var productListItem = productListItems.next();
                if (productListItem.productID === pid) {
                    productListItem.setQuantityValue(quantity);
                    break;
                }
            }
        });

        return productList;
    }
}
/* eslint-enable consistent-return */

/**
 * Calculates the total price of a product based on its price model and quantity.
 *
 * @param {Object} productListItemObject - The object containing the product and quantity information.
 * @param {Object} productListItemObject.product - The product object.
 * @param {Object} productListItemObject.product.priceModel - The price model object.
 * @param {number} productListItemObject.quantityValue - The quantity of the product.
 * @return {Object} The object containing the formatted total price.
 * @property {string} price - The formatted total price.
 */
function getTotalPrice(productListItemObject) {
    var product = productListItemObject.product;
    var optionModelPrice = '';
    if (productListItemObject.productOptionModel) {
        optionModelPrice = product.getPriceModel(productListItemObject.productOptionModel);
    }

    var context;
    var price;
    var result = {};
    var priceObj;
    var listPrice;
    var template = 'checkout/productCard/productCardProductRenderedTotalPrice';
    var priceFactory = require('*/cartridge/scripts/factories/price');

    priceObj = priceFactory.getPrice(productListItemObject.product, null, false, null, null);
    var gstPercent = priceObj.attributes.gstPercent;
    var basePrice = priceObj.attributes.basePrice;
    listPrice = priceObj && priceObj.list && priceObj.list.unformattedPrice;
    price = productListItemObject.product.priceModel.price.multiply(productListItemObject.quantityValue);
    var rawPrice = price && price.valueOrNull ? price.valueOrNull : '';

    // The platform does not include prices for selected option values in a list item product's
    // price by default.  So, we must add the option price to get the correct line item total price.
    if (!empty(optionModelPrice)) {
        price = optionModelPrice.price.multiply(productListItemObject.quantityValue);
    }
    result.listPrice = null;

    if (listPrice) {
        listPrice = listPrice.multiply(productListItemObject.quantityValue);
        result.listPrice = formatMoneyToNearest10(listPrice);
    }

    result.percentage = (priceObj && priceObj.percentage) || '';
    result.rawPrice = rawPrice;
    result.price = formatMoneyToNearest10(price);

    var Money = require('dw/value/Money');
    var currencyCode = product.priceModel.price.currencyCode;

    // base values (no GST)
    var adjustedGrossPrice = rawPrice;
    var nonAdjustedGrossPrice = basePrice;

    // apply GST if applicable
    if (gstPercent > 0) {
        adjustedGrossPrice += rawPrice * (gstPercent / 100);
        nonAdjustedGrossPrice += basePrice * (gstPercent / 100);
    }

    result.adjustedGrossPrice = formatMoneyToNearest10(new Money(adjustedGrossPrice, currencyCode));
    result.nonAdjustedGrossPrice = formatMoneyToNearest10(new Money(nonAdjustedGrossPrice, currencyCode));

    context = { lineItem: { priceTotal: result, UUID: productListItemObject.UUID } };

    result.renderedPrice = renderTemplateHelper.getRenderedHtml(context, template);

    return result;
}

/**
 * Deletes multiple product line items from the current basket based on the provided IDs.
 *
 * @param {Array<Object>} idsArr - An array of objects containing the PID and UUID of the product line items to delete.
 * @param {Object} currentBasket - The current basket object.
 * @return {void}
 */
function deleteMultiplePLIs(idsArr, currentBasket) {
    var result = false;
    if (!(idsArr && idsArr.length)) return result;

    Transaction.wrap(function () {
        idsArr.forEach(function (PIDObj) {
            var productLineItems = currentBasket.getAllProductLineItems(PIDObj.pid);

            for (var i = 0; i < productLineItems.length; i += 1) {
                var item = productLineItems[i];
                if ((item.UUID === PIDObj.uuid)) {
                    currentBasket.removeProductLineItem(item);
                    result = true;
                }
            }
        });
    });
    return result;
}

/**
 * Moves product line items to a product list in the current basket based on the provided products.
 *
 * @param {Array<Object>} products - An array of objects containing the PID and UUID of the products.
 * @param {dw.order.Basket} currentBasket - The current basket object.
 * @return {void}
 */
function movePLIsToProductlist(products, currentBasket) {
    if (!(products && products.length) || !currentBasket) return;

    var productList = getOrCreateProductList(true);
    Transaction.wrap(function () {
        products.forEach(productObj => {
            if (productObj.pid && productObj.uuid) {
                var productLineItems = currentBasket.getAllProductLineItems(productObj.pid);

                collections.forEach(productLineItems, function (item) {
                    if ((item.UUID === productObj.uuid)) {
                        module.exports.movePLIToProductlist(item, productList, currentBasket);
                        item.custom.selectedItem = false;
                        currentBasket.removeProductLineItem(item);
                    }
                });
            }
        });
    });
}

/**
 * Moves specified Product Line Items (PLIs) from the basket to the wishlist,
 * and removes them from the basket. If selective checkout is enabled, also
 * removes the corresponding items from the product list used for checkout.
 *
 * @param {dw.system.Request} req - The current HTTP request object.
 * @param {Array<Object>} pidObj - Array of product objects to move. Each object should contain:
 * @param {string} pidObj[].pid - The product ID to move.
 * @param {number} [pidObj[].quantity=1] - Quantity of the product to move.
 *
 * @returns {Object} result - The operation result.
 * @returns {boolean} result.error - Indicates if any error occurred during the operation.
 * @returns {boolean} result.removedBasketItem - Indicates if basket items were successfully removed.
 *
 */
function moveToWishlistAndremovePLIs(req, pidObj) {
    var Site = require('dw/system/Site');

    var isSelectiveCheckoutEnabled = Site.current.getCustomPreferenceValue('isSelectiveCheckoutEnabled') || false;
    var result = { error: false, removedBasketItem: false };

    if (!(pidObj && pidObj.length)) {
        return result;
    }

    var currentBasket = BasketMgr.getCurrentBasket();
    if (!currentBasket) {
        result.error = true;
        return result;
    }

    var list = productListHelper.getCurrentOrNewList(req.currentCustomer.raw, { type: 10 });
    if (!list) {
        result.error = true;
        return result;
    }

    var config = {
        optionId: null,
        optionValue: null,
        req: req,
        type: 11,
        qty: 1
    };

    try {
        for (var i = 0; i < pidObj.length; i += 1) {
            var pid = pidObj[i].pid;
            var qty = pidObj[i].quantity ? parseInt(pidObj[i].quantity, 10) : 1;
            config.qty = qty;

            var success = productListHelper.addItem(list, pid, config);
            if (!success) {
                result.error = true;
            }
        }

        result.removedBasketItem = module.exports.deleteMultiplePLIs(pidObj, currentBasket);

        if (isSelectiveCheckoutEnabled) {
            module.exports.removeMultipleProductlist(pidObj);
        }
    } catch (e) {
        result.error = true;
    }

    return result;
}

/**
 * Moves out-of-stock line items from the current basket to a product list.
 *
 * @return {void} This function does not return anything.
 */
function moveOOSLineItemsToList() {
    var productList = getOrCreateProductList(true);
    var currentBasket = BasketMgr.getCurrentOrNewBasket();

    if (!currentBasket) return;

    var productLineItems = currentBasket.productLineItems;
    if (empty(productLineItems)) return;

    var movedAny = false;

    collections.forEach(productLineItems, function (item) {
        var product = item.product;
        var qty = item.quantityValue;

        // Check OOS or Sold Out
        var isOOS = module.exports.isOOSItem(product, qty);
        var isSoldOut = module.exports.isSoldOutItem(product);

        if (isOOS || isSoldOut) {
            // Move to Wishlist (ProductList)
            module.exports.movePLIToProductlist(item, productList, currentBasket);

            // Remove from Basket
            currentBasket.removeProductLineItem(item);

            movedAny = true;

            // Optionally log for debugging
            var reason = isSoldOut ? 'Sold Out' : 'Out of Stock';
            Logger.info('Moved item {0} ({1}) to product list: {2}', product.ID, item.UUID, reason);
        }
    });

    if (movedAny) {
        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
    }
}

/**
 * Removes multiple product list items from the customer's product list (e.g., wishlist or saved items)
 * based on an array of product line item UUIDs.
 *
 * @param {Array<Object>} idsArr - Array of objects containing the UUIDs of items to remove.
 * @param {string} idsArr[].uuid - The UUID of the product list item to remove.
 *
 * @returns {void} This function does not return a value.
 *
 * // This removes the product list items with the given UUIDs
 * // from the current user's product list (if found).
 */
function removeMultipleProductlist(idsArr) {
    var productList = getOrCreateProductList(false);
    if (!productList || productList.getProductItems().size() === 0 || empty(idsArr)) {
        return;
    }

    var item;
    Transaction.wrap(function () {
        for (var i = 0; i < idsArr.length; i += 1) {
            item = productList.getItem(idsArr[i].uuid);
            if (item) productList.removeItem(item);
        }
    });
}

/**
 * Moves a product to product list
 * @param {string} productID - The product ID
 * @param {number} quantity - Product quantity
 * @param {string} selectedOptionValueId - Selected option ID
 */
function moveProductToProductList(productID, quantity, selectedOptionValueId) {
    var ProductMgr = require('dw/catalog/ProductMgr');
    var product = ProductMgr.getProduct(productID);
    var productList = getOrCreateProductList(true);
    var productItem = null;

    if (product && productList) {
        Transaction.wrap(function () {
            productItem = productList.createProductItem(product);
            productItem.setQuantityValue(Number(quantity));

            // If the product has options
            var optionModel = product.getOptionModel();
            if (optionModel.options.length && selectedOptionValueId) {
                var productOption = optionModel.options.iterator().next();
                var productOptionValue = optionModel.getOptionValue(productOption, selectedOptionValueId);
                var optionID = productOption.ID;
                var selectedValue = productOptionValue.ID;

                productItem.custom.optionId = optionID;
                productItem.custom.selectedValueId = selectedValue;

                productHelper.getCurrentOptionModel(optionModel, [{
                    optionId: optionID,
                    productId: productID,
                    selectedValueId: selectedValue
                }]);

                productItem.setProductOptionModel(optionModel);
            }
        });
    }
}

/**
 * Merges the quantity of a product with its unselected quantity (if any)
 * from the unchecked product list before adding it to the cart.
 * Ensures the final quantity does not exceed the product's
 * max purchase limit or available-to-sell (ATS) value.
 *
 * @param {number} requestedQty - Quantity requested to add to the cart.
 * @param {dw.catalog.Product} product - Product object being added to the cart.
 * @returns {number} The final quantity to be added to the cart after merging and applying limits.
 */
function mergeUnselectedBeforeAdd(requestedQty, product) {
    var uncheckedProductList = getOrCreateProductList(false);

    // Step 1: Return same requestedQty → if uncheckedProductList list is empty
    if (!uncheckedProductList || !uncheckedProductList.items.length) {
        return requestedQty;
    }

    var unselectedQty;
    var matchFound = false;

    // Step 2: Check for matching product and if found → take quantity and remove from unchecked
    Transaction.wrap(function () {
        var unselectedPLIs = uncheckedProductList.items.toArray();

        unselectedPLIs.forEach(function (item) {
            if (item.productID === product.ID) {
                unselectedQty = item.quantityValue;
                uncheckedProductList.removeItem(item);
                matchFound = true;
            }
        });
    });

    // Step 3: If no match found → return same requestedQty
    if (!matchFound) {
        return requestedQty;
    }

    var maxPurchaseQty = product.custom.maxPurchaseQty ? product.custom.maxPurchaseQty : null;

    var finalQty;

    if (!maxPurchaseQty) { // Step 4: If maxPurchaseQty is not available → return same requestedQty
        return requestedQty;
    } // Step 5: Merge only if maxPurchaseQty exists
    var combinedQty = requestedQty + unselectedQty;

    var ATS;
    if (product.availabilityModel && product.availabilityModel.inventoryRecord && !product.availabilityModel.inventoryRecord.perpetual) {
        ATS = product.availabilityModel.inventoryRecord.ATS.value;
    }

    finalQty = combinedQty;

    if (finalQty > maxPurchaseQty) {
        finalQty = maxPurchaseQty;
    }
    if (finalQty > ATS) {
        finalQty = ATS;
    }

    return finalQty;
}

module.exports = {
    getOrCreateProductList,
    movePLIToProductlist,
    moveProductlistToBasket,
    removeProductFromProductList,
    updateProductlistQty,
    getTotalPrice,
    deleteMultiplePLIs,
    movePLIsToProductlist,
    moveToWishlistAndremovePLIs,
    moveOOSLineItemsToList,
    isOOSItem,
    isSoldOutItem,
    moveProductToProductList,
    removeMultipleProductlist,
    mergeUnselectedBeforeAdd
};
