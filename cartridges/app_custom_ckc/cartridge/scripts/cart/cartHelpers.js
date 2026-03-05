'use strict';

var base = module.superModule;

var Resource = require('dw/web/Resource');
var ProductMgr = require('dw/catalog/ProductMgr');
var Currency = require('dw/util/Currency');
var productHelper = require('*/cartridge/scripts/helpers/productHelpers');

/**
 * Checks if a product has at least one unit available for purchase,
 * considering current inventory and quantity already in the cart.
 *
 * @param {dw.catalog.Product} apiProduct - The product to check availability for.
 * @param {Array} productLineItems - The list of current product line items in the basket.
 * @returns {boolean} - Returns true if at least one unit is available to add to cart, false otherwise.
 */
function isProductAvailableForOneQty(apiProduct, productLineItems) {
    if (!apiProduct) return false;
    var inventoryRecord = apiProduct.availabilityModel && apiProduct.availabilityModel.inventoryRecord;
    if (!inventoryRecord) return false;
    var ats = inventoryRecord.ATS ? inventoryRecord.ATS.value : 0;
    var alreadyInCart = base.getQtyAlreadyInCart(apiProduct.ID, productLineItems);
    return (ats - alreadyInCart) > 0;
}

/**
 * Function to get cost based on currency code from JSON string
 * @param {string} costArr - JSON string containing cost data.
 * @param {string} currencyCode - The currency code to retrieve the cost for.
 * @returns {number} - The cost corresponding to the given currency code, or 0 if not found.
 */
function getCost(costArr, currencyCode) {
    const rates = JSON.parse(costArr);
    return rates[currencyCode.toLowerCase()] ? parseFloat(rates[currencyCode.toLowerCase()]) : 0;
}

/**
 * Adds custom attributes to a product line item based on the associated product's custom attributes.
 *
 * @param {Array} productLineItem - The list of current product line items in the basket.
 * @param {dw.catalog.Product} product - The product to check availability for.
 */
function addLineItemAttributes(productLineItem, product) {
    productLineItem.custom.articleCode = product.custom.articleCode || '';
    var apiProduct = ProductMgr.getProduct(product.ID);
    var productImageUrl = productHelper.getProductImageURL(apiProduct);
    if (productImageUrl) {
        productLineItem.custom.productImageUrl = productImageUrl;
    }

    productLineItem.custom.siteID = product.custom.storeId || '';
    productLineItem.custom.entity = product.custom.entity || '';
    productLineItem.custom.storageLocation = product.custom.storageLocation || '';
    productLineItem.custom.jewelType = product.custom.jewelType || '';
    productLineItem.custom.HSNCode = product.custom.hsnCode || '';
    productLineItem.custom.pieces = product.custom.pieces || 0;
    productLineItem.custom.vendorNumber = product.custom.vendor || '';
    productLineItem.custom.grossWeight = product.custom.grossItemWeight || 0;
    productLineItem.custom.finishCode = product.custom.finish || '';
    productLineItem.custom.shape = product.custom.shape || product.custom.stoneShape || product.custom.bangleShape || '';
    productLineItem.custom.diameter = product.custom.itemDiameter || 0;
    productLineItem.custom.height = product.custom.height || 0;
    productLineItem.custom.bangleSize = product.custom.bangleSize || 0;
    productLineItem.custom.productDescription = product.longDescription || product.shortDescription || '';
    productLineItem.custom.articleDescription = product.custom.articleDescription || '';
    productLineItem.custom.uom = product.custom.uom ? product.custom.uom : '';
    productLineItem.custom.metalPurity = product.custom.metalPurity ? product.custom.metalPurity.value : '';
    productLineItem.custom.netMetalWeight = product.custom.netMetalWeight ? product.custom.netMetalWeight : null;
    productLineItem.custom.netMetalWeightUnits = product.custom.netMetalWeightUnits ? product.custom.netMetalWeightUnits.value : '';
    var currencyCode = session.custom.currencyCode ? Currency.getCurrency(session.custom.currencyCode) : null;
    productLineItem.custom.currencyCode = currencyCode ? currencyCode.getCurrencyCode() : 'INR';
    productLineItem.custom.metalPrice = product.custom.metalCost ? getCost(product.custom.metalCost, productLineItem.custom.currencyCode) : 0;
    productLineItem.custom.makingCharges = product.custom.makingPrice ? getCost(product.custom.makingPrice, productLineItem.custom.currencyCode) : 0;
    productLineItem.custom.wastageCost = product.custom.wastagePrice ? getCost(product.custom.wastagePrice, productLineItem.custom.currencyCode) : 0;
    productLineItem.custom.diamondPrice = product.custom.diamondCost ? getCost(product.custom.diamondCost, productLineItem.custom.currencyCode) : 0;
    productLineItem.custom.gemstonePrice = product.custom.gemstoneCost ? getCost(product.custom.gemstoneCost, productLineItem.custom.currencyCode) : 0;
    productLineItem.custom.size = product.custom.size ? product.custom.size : '';
    productLineItem.custom.length = product.custom.length ? product.custom.length : '';
    productLineItem.custom.netAmountWithoutPromotion = product.custom.sellingPriceWithoutPromotion ? getCost(product.custom.sellingPriceWithoutPromotion, productLineItem.custom.currencyCode) : 0;
    productLineItem.custom.stoneDetails = product.custom.stoneData ? product.custom.stoneData : '';
    if (product.custom.metalPurity) productLineItem.custom.customizedMetalPurity = product.custom.metalPurity.displayValue + ',' + product.custom.metalPurity.value;
    // Determine base item type from articleType or articleCode mapping
    var articleType = product.custom.articleType || '';
    var baseItemType;
    if (articleType) {
        if (articleType === 'ZFAC') {
            baseItemType = 'Accessory';
        } else if (articleType === 'ZRDS') {
            baseItemType = 'Diamond';
        } else if (articleType === 'ZFNG') {
            baseItemType = 'Jewellery';
        } else if (articleType === 'ZROS') {
            baseItemType = 'GemStone';
        }
    }
    // Allow special product flags (coins, vouchers, paper gold/silver) to take precedence
    productLineItem.custom.itemType = (product.custom.coinOrBar ? 'CoinOrBar' : '') || (product.custom.giftVoucher ? 'GiftVoucher' : '') || (product.custom.paperGold ? 'PaperGold' : '') || (product.custom.paperSilver ? 'PaperSilver' : '') || baseItemType;
}

/**
 * Adds a product line item to the current basket with custom gift receiver details.
 *
 * @param {dw.order.Basket} currentBasket - The current basket to which the product line item will be added.
 * @param {dw.catalog.Product} product - The product to add to the basket.
 * @param {number} quantity - The quantity of the product to add.
 * @param {Array<dw.catalog.Product>} childProducts - Array of child products for bundles.
 * @param {dw.catalog.ProductOptionModel} optionModel - The option model for the product.
 * @param {dw.order.Shipment} defaultShipment - The shipment to associate with the product line item.
 * @param {Object} formData - Object containing custom gift receiver details.
 * @param {string} formData.giftReceiverName - Name of the gift receiver.
 * @param {string} formData.giftReceiverEmail - Email of the gift receiver.
 * @param {string} formData.giftReceiverMobileNumber - Mobile number of the gift receiver.
 * @param {string} formData.giftMessageForReceiver - Gift message for the receiver.
 * @param {string} formData.giftReceiverTime - Time when the gift should be sent.
 * @param {string} formData.giftReceiverDate - Date when the gift should be sent.
 * @returns {dw.order.ProductLineItem} The created product line item with custom attributes.
 */
function addLineItem(
    currentBasket,
    product,
    quantity,
    childProducts,
    optionModel,
    defaultShipment,
    formData
) {
    var productLineItem = currentBasket.createProductLineItem(
        product,
        optionModel,
        defaultShipment
    );

    if (product.bundle && childProducts.length) {
        base.updateBundleProducts(productLineItem, childProducts);
    }
    productLineItem.setQuantityValue(quantity);
    if (!empty(formData) && formData.isGiftCardPage && formData.isGiftCardPage === 'true') {
        productLineItem.custom.giftReceiverName = formData.giftReceiverName !== 'null' ? formData.giftReceiverName : '';
        productLineItem.custom.giftReceiverEmail = formData.giftReceiverEmail !== 'null' ? formData.giftReceiverEmail : '';
        productLineItem.custom.giftReceiverMobileNumber = formData.giftReceiverMobileNumber !== 'null' ? formData.giftReceiverMobileNumber : '';
        productLineItem.custom.giftMessageForReceiver = formData.giftMessageForReceiver !== 'null' ? formData.giftMessageForReceiver : '';
        productLineItem.custom.giftReceiverDate = formData.giftReceiverDate;

        // When "For Myself" is selected, all three delivery channels are sent as boolean true
        productLineItem.custom.giftShareviaWhatsapp = formData.giftShareviaWhatsapp === 'true' || formData.giftShareviaWhatsapp === true;
        productLineItem.custom.giftShareviaMessage = formData.giftShareviaMessage === 'true' || formData.giftShareviaMessage === true;
        productLineItem.custom.giftShareviaEmail = formData.giftShareviaEmail === 'true' || formData.giftShareviaEmail === true;
        productLineItem.custom.isGiftCard = true;
        productLineItem.custom.giftForMyself = formData.giftFor !== 'true';
        productLineItem.custom.giftSendNow = formData.giftReceiverTime === 'sendnow';
    }

    // Product info
    addLineItemAttributes(productLineItem, product);
    return productLineItem;
}

/**
 * Adds a specified quantity of a gold coin product (or its alternate SKUs) to the cart.
 *
 * - Tries to add unique alternate products from the product's list first.
 * - Ensures each product is not already in the cart.
 * - Falls back to the main product if no alternates are available.
 * - Only adds one unit per product ID to avoid duplicates.
 *
 * @param {dw.order.Basket} currentBasket - The current user's shopping basket.
 * @param {dw.catalog.Product} mainProduct - The main gold coin product to add.
 * @param {number} quantity - The total quantity of gold coins to add.
 * @param {Array} childProducts - Any child products (for bundled/variant products).
 * @param {Array} options - Selected product options.
 * @returns {Object} result - Result object with success message and optional UUID.
 */
function addGoldCoinProductsToCart(currentBasket, mainProduct, quantity, childProducts, options) {
    var totalAddedToCart = 0;
    var resultLocal = { error: false, message: Resource.msg('text.alert.addedtobasket', 'product', null) };
    var alternateProductIds = mainProduct.custom && mainProduct.custom.productBatchIds;
    var availableAlternates = alternateProductIds.slice();
    var alreadyUsedProductIds = [];
    var productLineItems = currentBasket.productLineItems;

    for (var qtyCounter = 0; qtyCounter < quantity; qtyCounter += 1) {
        var productAddedInThisIteration = false;
        for (var altIndex = 0; altIndex < availableAlternates.length; altIndex += 1) {
            var altProductId = availableAlternates[altIndex];
            if (alreadyUsedProductIds.indexOf(altProductId) > -1) continue; // eslint-disable-line
            var altProduct = ProductMgr.getProduct(altProductId);
            if (altProduct) {
                var alreadyInCart = currentBasket.getAllProductLineItems(altProductId);
                if (!(alreadyInCart && alreadyInCart.length)) {
                    if (isProductAvailableForOneQty(altProduct, productLineItems)) {
                        var optionModel = productHelper.getCurrentOptionModel(altProduct.optionModel, []);
                        var altPLI = addLineItem(currentBasket, altProduct, 1, [], optionModel, currentBasket.defaultShipment);
                        alreadyUsedProductIds.push(altProductId);
                        totalAddedToCart += 1;
                        resultLocal.uuid = altPLI.UUID;
                        productAddedInThisIteration = true;
                        break;
                    }
                }
            }
        }
        if (!productAddedInThisIteration) {
            if (isProductAvailableForOneQty(mainProduct, productLineItems)) {
                var mainInCart = base.getExistingProductLineItemInCart(mainProduct, mainProduct.ID, productLineItems, childProducts, options);
                if (!mainInCart) {
                    var mainOptionModel = productHelper.getCurrentOptionModel(mainProduct.optionModel, options);
                    var mainPli = addLineItem(currentBasket, mainProduct, 1, childProducts, mainOptionModel, currentBasket.defaultShipment);
                    resultLocal.uuid = mainPli.UUID;
                    totalAddedToCart += 1;
                }
            }
        }
        if (totalAddedToCart >= quantity) break;
    }

    return resultLocal;
}

/**
 * Adds a product to the current basket, handling bundles, gold coins, inventory checks, and options.
 *
 * @param {dw.order.Basket} currentBasket - The current basket to add the product to.
 * @param {string} productId - The ID of the product to add.
 * @param {number} quantity - The quantity of the product to add.
 * @param {Array<Object>} childProducts - Array of child products (for bundles).
 * @param {Object} options - Selected product options.
 * @param {Object} formData - Additional form data, such as gift card flags.
 * @returns {Object} result - The result of the add operation.
 * @returns {boolean} result.error - Indicates if there was an error adding the product.
 * @returns {string} result.message - Message describing the result or error.
 * @returns {string} [result.uuid] - The UUID of the product line item added or updated.
 */
function addProductToCart(currentBasket, productId, quantity, childProducts, options, formData) { // Added formData parameter for gift card
    var availableToSell;
    var defaultShipment = currentBasket.defaultShipment;
    var perpetual;
    var product = ProductMgr.getProduct(productId);
    var productInCart;
    var productLineItems = currentBasket.productLineItems;
    var productQuantityInCart;
    var quantityToSet;
    var optionModel = productHelper.getCurrentOptionModel(product.optionModel, options);
    var result = {
        error: false,
        message: Resource.msg('text.alert.addedtobasket', 'product', null)
    };

    var totalQtyRequested = 0;
    var canBeAdded = false;

    if (product && product.custom && product.custom.coinOrBar && !(formData.isGiftCardPage && formData.isGiftCardPage === 'true')) { // product.custom.isGoldCoin
        var goldResultTop = addGoldCoinProductsToCart(currentBasket, product, quantity || 1, childProducts, options);
        return goldResultTop;
    }

    if (product.bundle) {
        canBeAdded = base.checkBundledProductCanBeAdded(childProducts, productLineItems, quantity);
    } else {
        totalQtyRequested = quantity + base.getQtyAlreadyInCart(productId, productLineItems);
        perpetual = product.availabilityModel && product.availabilityModel.inventoryRecord ? product.availabilityModel.inventoryRecord.perpetual : false;
        canBeAdded = (perpetual
            || totalQtyRequested <= product.availabilityModel.inventoryRecord.ATS.value);
    }

    if (!canBeAdded) {
        result.error = true;
        var atsVal = 0;
        var prodName = '';
        if (product && product.availabilityModel && product.availabilityModel.inventoryRecord) {
            atsVal = product.availabilityModel.inventoryRecord.ATS.value;
        }
        if (product && product.name) {
            prodName = product.name;
        }
        result.message = Resource.msgf(
            'error.alert.selected.quantity.cannot.be.added.for',
            'product',
            null,
            atsVal,
            prodName
        );
        return result;
    }

    productInCart = base.getExistingProductLineItemInCart(product, productId, productLineItems, childProducts, options);

    if (productInCart && !(formData.isGiftCardPage && formData.isGiftCardPage === 'true')) {
        productQuantityInCart = productInCart.quantity.value;
        quantityToSet = quantity ? quantity + productQuantityInCart : productQuantityInCart + 1;
        if (productInCart.product && productInCart.product.availabilityModel && productInCart.product.availabilityModel.inventoryRecord) {
            availableToSell = productInCart.product.availabilityModel.inventoryRecord.ATS.value;
        } else {
            availableToSell = 0;
        }

        if (availableToSell >= quantityToSet || perpetual) {
            productInCart.setQuantityValue(quantityToSet);
            result.uuid = productInCart.UUID;
        } else {
            result.error = true;
            result.message = availableToSell === productQuantityInCart
                ? Resource.msg('error.alert.max.quantity.in.cart', 'product', null)
                : Resource.msg('error.alert.selected.quantity.cannot.be.added', 'product', null);
        }
    } else {
        var productLineItem;
        productLineItem = addLineItem(
            currentBasket,
            product,
            quantity,
            childProducts,
            optionModel,
            defaultShipment,
            formData
        );

        result.uuid = productLineItem.UUID;
    }
    return result;
}

Object.assign(base, {
    addProductToCart: addProductToCart,
    addLineItemAttributes: addLineItemAttributes
});

module.exports = base;
