'use strict';

var Transaction = require('dw/system/Transaction');
var ProductListMgr = require('dw/customer/ProductListMgr');
var ProductList = require('dw/customer/ProductList');
// Use collections from app_storefront_base
var productListType = ProductList.TYPE_GIFT_REGISTRY;

/**
 * Creates or retrieves a product list based on the provided flag.
 * @param {boolean} createProductList - Flag indicating whether to create a new product list if not found.
 * @return {dw.customer.ProductList} The product list created or retrieved.
 */
function getOrCreateProductList(createProductList) {
    if (!customer) {
        var Logger = require('dw/system/Logger');
        Logger.error('No customer found in getOrCreateProductList');
        return null;
    }
    var productLists = ProductListMgr.getProductLists(customer, productListType);
    if (productLists.size() > 0) {
        return productLists[0];
    }
    if (createProductList) {
        return ProductListMgr.createProductList(customer, productListType);
    }
    // No product list found or created; return null to show empty cart
    return null;
}

/**
 * Copies all custom attributes from source to target.
 * @param {dw.order.ProductLineItem|dw.customer.ProductListItem} source - Source item
 * @param {dw.order.ProductLineItem|dw.customer.ProductListItem} target - Target item
 */
function copyCustomAttributes(source, target) {
    if (!source.custom) return;
    var keys = Object.keys(source.custom);
    keys.forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(source.custom, key)) {
            try {
                target.custom[key] = source.custom[key];
            } catch (e) {
                // Ignore errors for read-only or incompatible attributes
            }
        }
    });
}

/**
 * Restores items marked as 'selectedItem' from the ProductList to the Basket.
 * Used to bring back items that should be visible in the current context.
 * @param {dw.customer.ProductList} productList - The storage product list
 * @param {dw.order.Basket} basket - The current basket
 * @param {boolean} isRegistryCart - Flag indicating if the current view is for the registry cart (true) or normal cart (false). Only restores items relevant to the current cart type.
 */
function moveProductListItemToBasket(productList, basket, isRegistryCart) {
    if (!productList || !basket) return;
    var collections = require('app_storefront_base/cartridge/scripts/util/collections');
    var items = productList.getProductItems();
    var restoreRegistryItems = isRegistryCart === true;
    // Only restore items of the correct type (registry or mybag)
    Transaction.wrap(function () {
        collections.forEach(items, function (item) {
            var isRegistryItem = item.custom && item.custom.isGiftRegistry === true;
            var isSelected = item.custom && item.custom.selectedItem === true;
            // Only restore registry items if in registry cart, or mybag items if not
            var shouldRestore = restoreRegistryItems ? isRegistryItem : !isRegistryItem;
            if (shouldRestore && isSelected) {
                var qty = item.getQuantityValue();
                var productID = item.getProductID();
                if (productID && qty > 0) {
                    var newPLI = basket.createProductLineItem(productID, basket.getDefaultShipment());
                    newPLI.setQuantityValue(qty);
                    copyCustomAttributes(item, newPLI);
                    productList.removeItem(item);
                }
            }
        });
    });
}

/**
 * Moves non-registry items to storage and restores registry items to basket.
 * Used when switching TO Registry Cart mode.
 * @param {boolean} isRegistryCart - Flag indicating registry mode (should be true)
 * @param {dw.util.Collection<dw.order.ProductLineItem>|Array} nonRegistryItemsInBasket - Items currently in basket that are NOT registry items
 * @param {dw.order.Basket} currentBasket - The current basket
 */
function moveProductLineItemsToProductList(isRegistryCart, nonRegistryItemsInBasket, currentBasket) {
    var collections = require('app_storefront_base/cartridge/scripts/util/collections');
    var productList = getOrCreateProductList(true);
    if (!productList) return;

    var storedItems = productList.getProductItems();

    Transaction.wrap(function () {
        // 1. Restore ONLY Registry Items from Storage to Basket
        collections.forEach(storedItems, function (item) {
            var isRegistryItem = item.custom && item.custom.isGiftRegistry === true;
            if (isRegistryItem && isRegistryCart) {
                var qty = item.getQuantityValue();
                var productID = item.getProductID();
                if (productID && qty > 0) {
                    var newPLI = currentBasket.createProductLineItem(productID, currentBasket.getDefaultShipment());
                    newPLI.setQuantityValue(qty);
                    copyCustomAttributes(item, newPLI);
                    productList.removeItem(item);
                }
            }
        });

        // 2. Move ONLY MyBag (non-registry) Items from Basket to Storage
        if (nonRegistryItemsInBasket) {
            var itemsToMove = Array.isArray(nonRegistryItemsInBasket) ? nonRegistryItemsInBasket : collections.map(nonRegistryItemsInBasket, function (item) { return item; });
            itemsToMove.forEach(function (pli) {
                var isRegistryItem = pli.custom && pli.custom.isGiftRegistry === true;
                if (!isRegistryItem) {
                    var productListItem = productList.createProductItem(pli.getProduct());
                    productListItem.setQuantityValue(pli.getQuantityValue());
                    copyCustomAttributes(pli, productListItem);
                    currentBasket.removeProductLineItem(pli);
                }
            });
        }
    });
}

/**
 * Moves registry items from basket to storage.
 * Used when switching FROM Registry Cart mode (to Normal mode).
 * @param {dw.util.Collection<dw.order.ProductLineItem>|Array} registryItemsInBasket - Registry items currently in basket
 * @param {dw.order.Basket} currentBasket - The current basket
 */
function moveRegistryItemsToProductList(registryItemsInBasket, currentBasket) {
    var productList = getOrCreateProductList(true);
    if (!productList) return;

    var collections = require('app_storefront_base/cartridge/scripts/util/collections');
    Transaction.wrap(function () {
        var itemsToMove = Array.isArray(registryItemsInBasket) ? registryItemsInBasket : collections.map(registryItemsInBasket, function (item) { return item; });
        itemsToMove.forEach(function (pli) {
            var isRegistryItem = pli.custom && pli.custom.isGiftRegistry === true;
            if (isRegistryItem) {
                var productListItem = productList.createProductItem(pli.getProduct());
                productListItem.setQuantityValue(pli.getQuantityValue());
                copyCustomAttributes(pli, productListItem);
                currentBasket.removeProductLineItem(pli);
            }
        });
    });
}

/**
 * Retrieves the appropriate product list based on the registry cart flag.
 * If isRegistryCart is true, it fetches or creates the product list.
 * Otherwise, it returns the provided product list.
 *
 * @param {dw.customer.ProductList} productList - The initial product list.
 * @param {boolean} isRegistryCart - Flag indicating if the current view is for the registry cart.
 * @returns {dw.customer.ProductList} The resolved product list.
 */
function moveRigistryProductstoList(productList, isRegistryCart) {
    var listProduct = productList;
    if (isRegistryCart) {
        listProduct = getOrCreateProductList(false);
    }
    return listProduct;
}

module.exports = {
    getOrCreateProductList: getOrCreateProductList,
    moveProductListItemToBasket: moveProductListItemToBasket,
    moveProductLineItemsToProductList: moveProductLineItemsToProductList,
    moveRegistryItemsToProductList: moveRegistryItemsToProductList,
    moveRigistryProductstoList: moveRigistryProductstoList
};
