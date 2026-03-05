
'use strict';

/**
 * @namespace Cart
 */

var server = require('server');
server.extend(module.superModule);

var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
// var Currency = require('dw/util/Currency');
var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');
var buyNowHelper = require('*/cartridge/scripts/helpers/buyNowHelper');
var Site = require('dw/system/Site');
var URLUtils = require('dw/web/URLUtils');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
var abandonedCartHelper = require('*/cartridge/scripts/helpers/abandonedCartHelper');
var myDayDiscountHelper = require('*/cartridge/scripts/helpers/myDayDiscountHelper');
var Logger = require('dw/system/Logger');
var sap = require('int_sap/cartridge/scripts/services/sapHelper');
var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');
var collections = require('*/cartridge/scripts/util/collections');
var Resource = require('dw/web/Resource');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var MINIMUM_PRICE_AFTER_APPLY_BENEFITS = 100;
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');
var giftVoucherHelpers = require('*/cartridge/scripts/helpers/giftVoucherHelpers');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
var redemptionHelper = require('*/cartridge/scripts/helpers/redemptionHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var paymentsHelper = require('*/cartridge/scripts/helpers/paymentsHelper');
var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};
var registryCartHelper = require('*/cartridge/scripts/helpers/registryCartHelper');

/**
 * Cart-Show : The Cart-Show endpoint renders the cart page with the current basket
 * @name Base/Cart-Show
 * @function
 * @memberof Cart
 * @param {middleware} - server.middleware.https
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - csrfProtection.generateToken
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.prepend(
    'Show',
    currencyUpdate,
    server.middleware.https,
    consentTracking.consent,
    csrfProtection.generateToken,
    function (req, res, next) {
        var isRegistryCart = req.querystring.registryCart === 'true';
        var myDayDiscount = null;
        var myDayDiscountApplied = false;
        var currentBasket = BasketMgr.getCurrentBasket();

        var giftRegistryListItems;
        var giftRegistryLinetItems;
        var currentbasketPoductLineItems = [];
        var currentbasketPorudctListItems = [];
        var nonRegistryList = [];
        var registryLineItemsCount = 0;
        var nonRegistryLineItemsCount = 0;

        if (currentBasket) {
            var productList = registryCartHelper.getOrCreateProductList(false);
            if (currentBasket) {
                registryCartHelper.moveProductListItemToBasket(productList, currentBasket, isRegistryCart);
            }
            var currentBasketAllLineItems = currentBasket.getAllProductLineItems().toArray();
            for (var i = 0; i < currentBasketAllLineItems.length; i++) {
                var productLineItem = currentBasketAllLineItems[i];
                // eslint-disable-next-line no-loop-func
                Transaction.wrap(function () {
                    productLineItem.custom.selectedItem = true;
                });
                if (productLineItem.custom && productLineItem.custom.isGiftRegistry === true) {
                    currentbasketPorudctListItems.push(productLineItem);
                } else {
                    currentbasketPoductLineItems.push(productLineItem);
                    nonRegistryList.push(productLineItem);
                }
            }
        }

        if (isRegistryCart && currentbasketPoductLineItems.length > 0) {
            giftRegistryLinetItems = registryCartHelper.moveProductLineItemsToProductList(isRegistryCart, currentbasketPoductLineItems, currentBasket);
        }
        if (!isRegistryCart && currentbasketPorudctListItems.length > 0) {
            giftRegistryListItems = registryCartHelper.moveRegistryItemsToProductList(currentbasketPorudctListItems, currentBasket);
        }
        if (customer.authenticated && currentBasket) {
            myDayDiscount = myDayDiscountHelper.getMyDayDiscount(currentBasket);
            myDayDiscountApplied = productPriceHelpers.hasMyDayDiscountApplied(currentBasket);
        }
        // Reset OTP flag
        var giftVouchersRemoved = req.querystring.giftVouchersRemoved === 'true';
        if (currentBasket) {
            Transaction.wrap(function () {
                currentBasket.custom.otpValidatedOnCheckout = false;
                paymentsHelper.removeCodCharge(currentBasket);
            });

            if (giftVoucherHelpers.validateAndMoveGiftVouchers(currentBasket)) {
                giftVouchersRemoved = true;
            }
            var basketAllLineItems = currentBasket.getAllProductLineItems().toArray();
            for (var plilength = 0; plilength < basketAllLineItems.length; plilength++) {
                var pli = basketAllLineItems[plilength];
                if (pli.custom.isGiftRegistry) {
                    registryLineItemsCount += 1;
                } else {
                    nonRegistryLineItemsCount += 1;
                }
            }
        }

        res.setViewData({
            myDayDiscount: myDayDiscount,
            myDayDiscountApplied: myDayDiscountApplied,
            giftVouchersRemoved: giftVouchersRemoved,
            giftRegistryListItems: giftRegistryListItems,
            giftRegistryLinetItems: giftRegistryLinetItems,
            nonRegistryList: nonRegistryList,
            isRegistryCart: isRegistryCart,
            registryLineItemsCount: registryLineItemsCount,
            nonRegistryLineItemsCount: nonRegistryLineItemsCount
        });
        next();
    }
);

/**
 * Cart-MiniCartShow Prepend : this prepends the cureuncy conversion code to the Cart-Minicart route.
 * @name Base/Cart-MiniCartShow
 * @function
 * @memberof Cart
 * @param {serverfunction} - prepend
 */
server.prepend('MiniCartShow', currencyUpdate, function (req, res, next) {
    next();
});

/**
 * @description Adds loyalty points data to the Product-Show view for authenticated customers.
 *
 * - Checks if the customer is logged in.
 * - Retrieves basket items grouped by entity (CKCS, CKCJ).
 * - Calls SAP services to get loyalty points for each entity.
 * - Adds points totals to `viewData`.
 *
 * @route Cart-Show
 *
 * @param {dw.system.Request} req - Request object with customer info.
 * @param {dw.system.Response} res - Response object to set view data.
 * @param {function} next - Middleware callback.
 *
 * @returns {void} Updates `viewData` with:
 *   - totalLoyalityPointsCKCS
 *   - totalLoyalityPointsCKCJ
 */
server.append('Show', currencyUpdate, function (req, res, next) {
    var WishlistModel = require('*/cartridge/models/productList');
    var viewData = res.getViewData();
    var currentBasket = BasketMgr.getCurrentBasket();
    var wishlistCount = 0;
    var wishlistStatus = false;
    var pid = req.querystring.pid;
    var pickUpAtShowRoomHolidays = {};
    var tokenCreated;
    var getCustomObject = CustomObjectMgr.getCustomObject('PersonalizationServices', 'GiftWrap');
    var bowPreviewImagePath = (getCustomObject && 'bowPreviewImagePath' in getCustomObject.custom) ? getCustomObject.custom.bowPreviewImagePath.URL : '';

    // Remove invalid coupon line items
    if (currentBasket) {
        Transaction.wrap(function () {
            var couponLineItems = currentBasket.getCouponLineItems();
            collections.forEach(couponLineItems, function (couponLineItem) {
                if (couponLineItem.statusCode === 'NO_APPLICABLE_PROMOTION') {
                    currentBasket.removeCouponLineItem(couponLineItem);
                }
            });
        });
    }
    var currencyCode = currentBasket && currentBasket.currencyCode ? currentBasket.currencyCode : 'INR';
    var isRegistryCart = req.querystring.registryCart === 'true';
    var productList = viewData.listItems;
    if (isRegistryCart) {
        registryCartHelper.moveRigistryProductstoList(productList, isRegistryCart);
    }
    var list = productListHelper.getCurrentOrNewList(req.currentCustomer.raw, { type: 10 });
    var WishlistModelIds = new WishlistModel(list, {
        type: 'wishlist',
        pageSize: Number.MAX_SAFE_INTEGER
    }).productList;

    var productIds = [];

    for (var ids = 0; ids < WishlistModelIds.items.length; ids++) {
        productIds.push(WishlistModelIds.items[ids].pid);
    }
    if (list) {
        wishlistCount = list.items.length;
        if (pid) {
            var config = {
                qty: 1,
                req: req,
                type: 10
            };
            wishlistStatus = productListHelper.itemExists(list, pid, config);
        }
    }
    viewData.wishlistCount = wishlistCount;
    viewData.wishlistStatus = wishlistStatus;
    viewData.productIds = productIds;
    viewData.bowPreviewImagePath = bowPreviewImagePath;

    if (currentBasket && currencyCode === 'INR') {
        var CustomerMgr = require('dw/customer/CustomerMgr');
        if (currentBasket.productLineItems.length > 0) {
            tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
            pickUpAtShowRoomHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
        }
        if (customer.authenticated) {
            var profile = req.currentCustomer.raw.profile;
            var customerNo = profile.customerNo;
            var customerData = CustomerMgr.getCustomerByCustomerNumber(customerNo);

            var grouped = productPriceHelpers.groupLineItemsByEntity(currentBasket);

            Object.keys(grouped).forEach(function (entity) {
                var items = grouped[entity];
                if (items && items.length > 0 && customerData.profile.custom.erpCustomerId) {
                    var requestData = productPriceHelpers.buildRequestData(customerData, items);

                    if (!requestData) return;

                    // Products not applicable for loyality call
                    var notApplicableForLoyality = items.every(i => {
                        const c = i.product.custom || {};
                        return c.paperGold || c.paperSilver || c.giftVoucher || c.coinOrBar;
                    });

                    if (entity === 'CKCS' && !notApplicableForLoyality) {
                        var resultsCKCS = sap.getLosPointsCkcpl(requestData);
                        var totalLoyalityPointsCKCS = resultsCKCS && resultsCKCS.object && resultsCKCS.object[0] && resultsCKCS.object[0].losPoints ? resultsCKCS.object[0].losPoints : null;

                        dw.system.Transaction.wrap(function () {
                            items.forEach(function (pli) {
                                if (!pli.custom.loyaltyApplied) {
                                    pli.custom.loyaltyAvailablePoints = Number(totalLoyalityPointsCKCS);
                                    currentBasket.custom.loyalityPointsCkcs = Number(totalLoyalityPointsCKCS);
                                }
                            });
                        });

                        viewData.totalLoyalityPointsCKCS = totalLoyalityPointsCKCS;
                    }

                    if (entity === 'CKCJ' && !notApplicableForLoyality) {
                        var resultsCKCJ = sap.getLosPointsCkcj(requestData);
                        var totalLoyalityPointsCKCJ = resultsCKCJ && resultsCKCJ.object && resultsCKCJ.object[0] && resultsCKCJ.object[0].losPoints ? resultsCKCJ.object[0].losPoints : null;

                        dw.system.Transaction.wrap(function () {
                            items.forEach(function (pli) {
                                if (!pli.custom.loyaltyApplied) {
                                    pli.custom.loyaltyAvailablePoints = Number(totalLoyalityPointsCKCJ);
                                    currentBasket.custom.loyalityPointsCkcj = Number(totalLoyalityPointsCKCJ);
                                }
                            });
                        });

                        viewData.totalLoyalityPointsCKCJ = totalLoyalityPointsCKCJ;
                    }
                }
            });
        }
        var products = currentBasket.productLineItems.toArray();
        var alreadyinCart = session.custom.alreadyinProductCart ? JSON.parse(session.custom.alreadyinProductCart) : [];
        var isAlreadyInCart = false;
        if (alreadyinCart && alreadyinCart.length > 0) {
            // Check if any product in current basket matches products that were already in cart
            for (var i = 0; i < products.length; i++) {
                if (alreadyinCart.includes(products[i].productID)) {
                    isAlreadyInCart = true;
                    break;
                }
            }
        }
        viewData.isAlreadyInCart = isAlreadyInCart;
        session.custom.alreadyinProductCart = null;
        var rateProtectionHelper = require('*/cartridge/scripts/helpers/rateProtectionHelper.js');
        var rppPlans = rateProtectionHelper.getCustomerPlans(currentBasket);
        viewData.rppPlans = rppPlans;
    }
    viewData.pickUpAtShowRoomHolidays = pickUpAtShowRoomHolidays;
    viewData.ecomCouponApplied = productPriceHelpers.hasECOMCouponApplied(currentBasket);
    viewData.currencyCode = currencyCode;
    viewData.isRegistryCart = isRegistryCart;
    if (viewData.totals && viewData.totals.grandTotal && viewData.totals.totalShippingCost && currentBasket && currentBasket.adjustedShippingTotalGrossPrice) {
        viewData.totals.grandTotal = session.currency.symbol + dw.util.StringUtils.formatNumber((viewData.totals.grandTotalNumeric - currentBasket.adjustedShippingTotalGrossPrice.value), '#,##0');
        viewData.totals.totalShippingCost = {
            value: 0
        };
    }

    res.setViewData(viewData);
    next();
});

/**
 * @description Replaces the default Cart-AddProduct route.
 * Adds a product (or the next product in a batch sequence) into the current basket.
 * Supports normal products, product sets, child products with options,
 * and bonus products. Recalculates basket totals and ensures valid shipments.
 *
 * @route Cart-AddProduct
 *
 * @param {dw.system.Request} req - Current request object.
 * @param {dw.system.Response} res - Response object used to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 *
 * @returns {void} Responds with JSON containing:
 * - {string} reportingURL - Analytics reporting URL.
 * - {number} quantityTotal - Total quantity in basket.
 * - {string} message - Success or error message.
 * - {Object} cart - Serialized cart model.
 * - {Object} newBonusDiscountLineItem - Bonus product details if added.
 * - {boolean} error - Indicates if add-to-cart failed.
 * - {string} pliUUID - UUID of added product line item.
 * - {string} minicartCountOfItems - Localized item count for minicart.
 */
server.replace('AddProduct', function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var ProductLineItemsModel = require('*/cartridge/models/productLineItems');
    var cartHelper = require('*/cartridge/scripts/cart/cartHelpers');
    var alreadyinCart;
    var isRegistryFlag = req.form.isRegistry;
    var customer = req.currentCustomer.raw;
    // var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

    var currentBasket = BasketMgr.getCurrentOrNewBasket();
    if (!currentBasket) {
        res.json({ error: true, message: 'No active basket' });
        return next();
    }
    var guestLoginMessage;
    // --- Handle Buy Now logic ---
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    var isBuyNowFlow = req.form.addToCart === 'false' && isBuyNowEnabled;
    var isBuyNowJourney = req.form.isBuyNowJourney === 'true';
    var redirectUrl;
    var redirect = false;

    if (isBuyNowFlow || isBuyNowJourney) {
        Transaction.wrap(function () {
            currentBasket.custom.isBuyNowOrder = true;
            alreadyinCart = buyNowHelper.moveProductLineItemsToProductList(currentBasket);
        });
        if (alreadyinCart !== undefined) {
            session.custom.alreadyinProductCart = JSON.stringify(alreadyinCart);
        }
        redemptionHelper.clearAllBasketPaymentInstrument();
        redirect = true;
        redirectUrl = URLUtils.url('Checkout-Begin').toString();
    }

    // --- Standard Add to Cart flow ---
    var previousBonusDiscountLineItems = currentBasket.getBonusDiscountLineItems();
    var productId = req.form.pid;
    var childProducts = Object.hasOwnProperty.call(req.form, 'childProducts')
        ? JSON.parse(req.form.childProducts)
        : [];
    var options = req.form.options ? JSON.parse(req.form.options) : [];
    var quantity;
    var result;
    var pidsObj;
    var nextProductToAdd = null;
    var ProductMgr = require('dw/catalog/ProductMgr');
    var product = dw.catalog.ProductMgr.getProduct(productId);
    var localeSelected = session.custom.localeSelected || 'IN';
    var currencyCodeId = session.custom.currencyCode || 'INR';
    if (product && currencyCodeId === 'INR' && localeSelected !== 'IN') {
        if (product.custom.articleType === giftVoucherArticleType) {
            res.json({ error: true, message: Resource.msg('giftVoucher.non.in.error.message', 'checkout', null) });
            return next();
        }
        if (product.custom.articleType === paperGoldArticleType) {
            res.json({ error: true, message: Resource.msg('paperGold.non.in.error.message', 'checkout', null) });
            return next();
        }
        if (product.custom.articleType === paperSilverArticleType) {
            res.json({ error: true, message: Resource.msg('paperSilver.non.in.error.message', 'checkout', null) });
            return next();
        }
    }
    if (product) { // previous condition - (currentBasket.productLineItems.length > 0 && product)
        var productBatchIDs = product && product.custom && product.custom.productBatchIds ? product.custom.productBatchIds : [];
        if (productBatchIDs.length > 0) {
            // Get all product IDs currently in the basket
            var basketProductIDs = [];
            var allPLIs = currentBasket.productLineItems.toArray();
            allPLIs.forEach(function (pli) {
                basketProductIDs.push(pli.productID);
            });

            var productBatchQuantity = 0;
            for (var j = 0; j < productBatchIDs.length; j++) { // eslint-disable-line no-plusplus
                if (basketProductIDs.includes(productBatchIDs[j])) {
                    productBatchQuantity++; // eslint-disable-line no-plusplus
                }
            }
            if (productBatchQuantity > 0 && productBatchQuantity < productBatchIDs.length) {
                var candidateProduct = productBatchIDs[productBatchQuantity];
                if (candidateProduct && !basketProductIDs.includes(candidateProduct)) {
                    var candidateProductObj = ProductMgr.getProduct(candidateProduct);
                    if (candidateProductObj && candidateProductObj.availabilityModel) {
                        var inventoryRecord = candidateProductObj.availabilityModel.inventoryRecord;
                        var isInStock = inventoryRecord && inventoryRecord.ATS.value > 0;
                        if (isInStock) {
                            nextProductToAdd = candidateProduct;
                        }
                    }
                }
            }
        }
    }

    if (currentBasket) {
        Transaction.wrap(function () {
            if (!req.form.pidsObj) {
                quantity = parseInt(req.form.quantity, 10);
                quantity = selectiveCheckoutHelper.mergeUnselectedBeforeAdd(quantity, product);
                result = cartHelper.addProductToCart(
                    currentBasket,
                    nextProductToAdd || productId,
                    quantity,
                    childProducts,
                    options,
                    req.form
                );
                // Mark just-added PLI as gift registry if requested
                if (isRegistryFlag && result && result.uuid) {
                    var addedPLI = collections.find(currentBasket.allProductLineItems, function (pli) {
                        return pli.UUID === result.uuid;
                    });
                    if (addedPLI) {
                        try {
                            addedPLI.custom.isGiftRegistry = true;
                        } catch (e) {
                            Logger.error('Failed to set isGiftRegistry custom attribute on PLI: ' + e.message);
                        }
                    }
                }
            } else {
                // product set
                pidsObj = JSON.parse(req.form.pidsObj);
                result = {
                    error: false,
                    message: Resource.msg('text.alert.addedtobasket', 'product', null)
                };

                pidsObj.forEach(function (PIDObj) {
                    quantity = parseInt(PIDObj.qty, 10);
                    var pidOptions = PIDObj.options ? JSON.parse(PIDObj.options) : {};
                    var PIDObjResult = cartHelper.addProductToCart(
                        currentBasket,
                        nextProductToAdd || PIDObj.pid,
                        quantity,
                        childProducts,
                        pidOptions,
                        req.form
                    );
                    if (PIDObjResult.error) {
                        result.error = PIDObjResult.error;
                        result.message = PIDObjResult.message;
                    }
                    if (isRegistryFlag && PIDObjResult && PIDObjResult.uuid) {
                        var setPLI = collections.find(currentBasket.allProductLineItems, function (pli) {
                            return pli.UUID === PIDObjResult.uuid;
                        });
                        if (setPLI) {
                            try {
                                setPLI.custom.isGiftRegistry = true;
                            } catch (e) {
                                // attribute not defined on PLI; ignore
                            }
                        }
                    }
                });
            }
            if (!result.error) {
                cartHelper.ensureAllShipmentsHaveMethods(currentBasket);
                productPriceHelpers.removeAllAppliedBenefits(currentBasket);
                // basketCalculationHelpers.calculateTotals(currentBasket);
            }
        });
    }

    if (customer.authenticated) {
        abandonedCartHelper.trackAbandonedCart(currentBasket, customer);
    }
    var quantityTotal = ProductLineItemsModel.getTotalQuantity(currentBasket.productLineItems);
    var cartModel = new CartModel(currentBasket);

    var urlObject = {
        url: URLUtils.url('Cart-ChooseBonusProducts').toString(),
        configureProductstUrl: URLUtils.url('Product-ShowBonusProducts').toString(),
        addToCartUrl: URLUtils.url('Cart-AddBonusProducts').toString()
    };

    var newBonusDiscountLineItem = cartHelper.getNewBonusDiscountLineItem(
        currentBasket,
        previousBonusDiscountLineItems,
        urlObject,
        result.uuid
    );
    if (newBonusDiscountLineItem) {
        var allLineItems = currentBasket.allProductLineItems;
        collections.forEach(allLineItems, function (pli) {
            if (pli.UUID === result.uuid) {
                Transaction.wrap(function () {
                    pli.custom.bonusProductLineItemUUID = 'bonus'; // eslint-disable-line no-param-reassign
                    pli.custom.preOrderUUID = pli.UUID; // eslint-disable-line no-param-reassign
                });
            }
        });
    }

    var reportingURL = cartHelper.getReportingUrlAddToCart(currentBasket, result.error);
    var amount;
    var salePrice;
    var currencyCode = session.custom.currencyCode || 'INR';
    if (redirectUrl && isBuyNowJourney) {
        if (currencyCode === 'INR') {
            amount = preferenceHelper.getCustomPreference('guestLoginAmount');
            salePrice = (cartModel && cartModel.items && cartModel.items[0] && cartModel.items[0].price && cartModel.items[0].price.sales && cartModel.items[0].price.sales.value) || 0;
            guestLoginMessage = salePrice > amount;
        } else {
            amount = preferenceHelper.getCustomPreference('guestLoginAmountForiegn');
            salePrice = (cartModel && cartModel.items && cartModel.items[0] && cartModel.items[0].price && cartModel.items[0].price.sales && cartModel.items[0].price.sales.value) || 0;
            guestLoginMessage = feedHelpers.priceByCurrency(salePrice, session.custom.currencyCode + 'PriceBook') > amount;
        }
    }
    res.json({
        reportingURL: reportingURL,
        quantityTotal: quantityTotal,
        message: result.message,
        cart: cartModel,
        newBonusDiscountLineItem: newBonusDiscountLineItem || {},
        error: result.error,
        pliUUID: result.uuid,
        minicartCountOfItems: Resource.msgf('minicart.count', 'common', null, quantityTotal),
        isBuyNowJourney: isBuyNowJourney,
        guestLoginMessage: guestLoginMessage,
        redirect: redirect,
        redirectUrl: redirectUrl
    });

    return next();
});

/**
 * @description Replaces the default Cart-RemoveProductLineItem route.
 * Removes a product line item (PLI) from the current basket.
 * - If the product has `productBatchIds`, it removes the last-added PLI
 *   that matches the batch sequence.
 * - Otherwise, falls back to standard behavior: removes the PLI by UUID.
 * - Handles bonus products: removes qualifying bonus PLIs along with the main product.
 * - Cleans up empty shipments and recalculates basket totals.
 *
 * @route Cart-RemoveProductLineItem
 *
 * @param {dw.system.Request} req - Current request object.
 *   - `req.querystring.pid {string}` Product ID of the PLI to remove.
 *   - `req.querystring.uuid {string}` UUID of the PLI to remove.
 *
 * @param {dw.system.Response} res - Response object used to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 *
 * @returns {void} Responds with JSON:
 * - {Object} basket - Updated CartModel after removal.
 * - {string[]} toBeDeletedUUIDs - UUIDs of related bonus PLIs to remove from the frontend.
 * - {string} [errorMessage] - Localized error message if removal fails.
 */
server.replace('RemoveProductLineItem', function (req, res, next) {
    var ProductMgr = require('dw/catalog/ProductMgr');
    var CartModel = require('*/cartridge/models/cart');
    var customer = req.currentCustomer.raw;
    // var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.setStatusCode(500);
        res.json({
            error: true,
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    var isProductLineItemFound = false;
    var bonusProductsUUIDs = [];
    if (customer.authenticated) {
        abandonedCartHelper.trackAbandonedCart(currentBasket, customer);
    }

    Transaction.wrap(function () {
        if (req.querystring.pid && req.querystring.uuid) {
            var pidParam = Array.isArray(req.querystring.pid) ? req.querystring.pid[0] : req.querystring.pid;
            var product = ProductMgr.getProduct(pidParam);
            if (currentBasket && currentBasket.productLineItems.length > 0 && product) {
                var productBatchIDs = product && product.custom && product.custom.productBatchIds ? product.custom.productBatchIds : [];

                if (productBatchIDs.length > 0) {
                    // Only consider PLIs whose underlying product has productBatchIds defined
                    var allPLIs = currentBasket.productLineItems.toArray();
                    var pliCandidates = [];
                    for (var pi = 0; pi < allPLIs.length; pi++) { // eslint-disable-line no-plusplus
                        var pliCandidate = allPLIs[pi];
                        var pliProduct = pliCandidate && pliCandidate.product;
                        if (pliProduct && productBatchIDs.indexOf(pliProduct.ID) > -1) {
                            pliCandidates.push(pliCandidate);
                        }
                    }

                    if (pliCandidates.length > 0) {
                        var basketProductIDs = [];
                        for (var k = 0; k < pliCandidates.length; k++) { // eslint-disable-line no-plusplus
                            basketProductIDs.push(pliCandidates[k].productID);
                        }

                        var lastAddedPLI = pliCandidates[pliCandidates.length - 1];
                        var lastAddedProductID = lastAddedPLI ? lastAddedPLI.productID : null;
                        if (lastAddedProductID && productBatchIDs.indexOf(lastAddedProductID) > -1) {
                            var shipmentToRemoveLast = lastAddedPLI.shipment;
                            currentBasket.removeProductLineItem(lastAddedPLI);
                            if (shipmentToRemoveLast.productLineItems.empty && !shipmentToRemoveLast.default) {
                                currentBasket.removeShipment(shipmentToRemoveLast);
                            }
                            isProductLineItemFound = true;
                        }
                    }
                } else {
                    // fallback to default behaviour when product has no batch ids
                    var productLineItems = currentBasket.getAllProductLineItems(pidParam);
                    var bonusProductLineItems = currentBasket.bonusLineItems;
                    var mainProdItem;
                    for (var i = 0; i < productLineItems.length; i++) { // eslint-disable-line no-plusplus
                        var item = productLineItems[i];
                        if ((item.UUID === req.querystring.uuid)) {
                            if (bonusProductLineItems && bonusProductLineItems.length > 0) {
                                for (var j = 0; j < bonusProductLineItems.length; j++) { // eslint-disable-line no-plusplus
                                    var bonusItem = bonusProductLineItems[j];
                                    mainProdItem = bonusItem.getQualifyingProductLineItemForBonusProduct();
                                    if (mainProdItem !== null
                                        && (mainProdItem.productID === item.productID)) {
                                        bonusProductsUUIDs.push(bonusItem.UUID);
                                    }
                                }
                            }

                            var shipmentToRemove = item.shipment;
                            currentBasket.removeProductLineItem(item);
                            if (shipmentToRemove.productLineItems.empty && !shipmentToRemove.default) {
                                currentBasket.removeShipment(shipmentToRemove);
                            }
                            isProductLineItemFound = true;
                            break;
                        }
                    }
                }
            }
        }
        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
        // basketCalculationHelpers.calculateTotals(currentBasket);
    });

    if (isProductLineItemFound) {
        var basketModel = new CartModel(currentBasket);
        var basketModelPlus = {
            basket: basketModel,
            toBeDeletedUUIDs: bonusProductsUUIDs,
            redirectUrl: URLUtils.url('Cart-Show').toString()
        };
        res.json(basketModelPlus);
    } else {
        res.setStatusCode(500);
        res.json({ errorMessage: Resource.msg('error.cannot.remove.product', 'cart', null) });
    }

    return next();
});

/**
 * Cart-MyDayDiscount : Returns My Day Discount details for current basket
 * @name Cart-MyDayDiscount
 * @function
 * @memberof Cart
 * @param {returns} - json
 * @param {serverfunction} - get
 * @description Returns My Day Discount details for current basket. Sets basket custom attributes for available points and eligibility.
 */
server.get('MyDayDiscount', function (req, res, next) {
    var myDayDiscount = null;
    var myDayDiscountValidityDate = null;
    var currentBasket = BasketMgr.getCurrentBasket();
    try {
        if (currentBasket) {
            myDayDiscount = myDayDiscountHelper.getMyDayDiscount(currentBasket);
            myDayDiscountValidityDate = currentBasket.custom.myDayDiscountValidityDate ? dw.util.StringUtils.formatCalendar(new dw.util.Calendar(new Date(currentBasket.custom.myDayDiscountValidityDate)), 'dd/MM/yyyy') : null;
        }
    } catch (error) {
        Logger.error('Error in fetching My Day Discount: ' + error.message);
    }
    res.render('cart/cartMyDayDiscount', {
        myDayDiscount: myDayDiscount,
        validityDate: myDayDiscountValidityDate,
        myDayDiscountApplied: productPriceHelpers.hasMyDayDiscountApplied(currentBasket)
    });
    next();
});

/**
 * Cart-ApplyMyDayVoucher : Applies My Day Discount to the basket and returns discounted price
 * @name Cart-ApplyMyDayVoucher
 * @function
 * @memberof Cart
 * @param {serverfunction} - post
 * @param {returns} - json
 * @description Applies My Day Discount to the basket and returns discounted price details. Optionally updates basket custom attributes.
 * @param {dw.system.Request} req - Current request object.
 * @param {dw.system.Response} res - Response object used to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 * @returns {void} Responds with JSON containing discount details.
 */
server.post('ApplyMyDayVoucher', function (req, res, next) {
    var currentBasket = BasketMgr.getCurrentBasket();

    if (currentBasket && currentBasket.productLineItems.length > 0) {
        if (productPriceHelpers.hasPrepaidVoucherApplied(currentBasket)) {
            Logger.error('DiscountVoucher cannot be applied, Prepaid voucher is applied for the customer {0}', customer.profile.email);
            res.json({ success: false, errorCode: 'PREPAID_APPLIED_ERROR', message: 'Please remove the applied prepaid voucher and try again' });
            return next();
        }
        var myDayDiscountEligible = productPriceHelpers.isMyDayDiscountEligible(currentBasket);
        var productLineItems = currentBasket.productLineItems;
        for (var i = 0; i < productLineItems.length; i += 1) {
            var pli = productLineItems[i];
            var percentage = pli.custom.myDayDiscountAvailablePercentage || 0;
            if (percentage >= 0) {
                var adjustedPrice = pli.getAdjustedPrice();
                var inscriptionAmount = 0;
                var priceAdjustments = pli.getPriceAdjustments().toArray();
                for (var j = 0; j < priceAdjustments.length; j += 1) {
                    var adj = priceAdjustments[j];
                    var adjType = adj.custom && adj.custom.adjustmentType;
                    if (adjType === 'Inscription' || adj.promotionID === 'INSCRIPTION_SURCHARGE') {
                        inscriptionAmount += adj.price ? adj.price.value : 0;
                    }
                }
                var priceForDiscount = adjustedPrice.value - inscriptionAmount;
                var discountAmount = priceForDiscount * (percentage / 100);
                var discountedPrice = priceForDiscount - discountAmount;
                if (discountedPrice <= (MINIMUM_PRICE_AFTER_APPLY_BENEFITS * (1 + pli.taxRate))) {
                    res.json({ error: true, message: 'My day discount is not eligible, please add more items to avail this discount' });
                    return next();
                }
            }
        }
        if (myDayDiscountEligible) {
            var result = productPriceHelpers.applyMyDayDiscount(currentBasket);
            res.json(result);
        } else {
            res.json({ error: true, message: 'My day discount is not eligible, please remove all applied coupons, prmotions and try again' });
        }
    } else {
        res.json({ error: true, message: 'Cart is empty' });
    }
    return next();
});

/**
 * Cart-RemoveMyDayPriceAdjustments : Removes all price adjustments from all PLIs in the basket
 * @name Cart-RemoveMyDayPriceAdjustments
 * @function
 * @memberof Cart
 * @param {serverfunction} - post
 * @param {returns} - json
 */
server.post('RemoveMyDayPriceAdjustments', function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var currentBasket = BasketMgr.getCurrentBasket();
    var result = productPriceHelpers.removeAllMyDayPriceAdjustments(currentBasket);
    Transaction.wrap(function () {
        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
    });
    var basketModel = new CartModel(currentBasket);
    res.json({ result, basketModel });
    return next();
});

/**
 * @description Applies loyalty points to a specific product line item (PLI) in the current basket.
 *
 * - Retrieves the target PLI by UUID from the current basket.
 * - Applies the requested loyalty points using helper functions.
 * - Recalculates basket totals after applying points.
 * - Returns updated basket data and remaining points.
 *
 * @route Cart-ApplyLoyalty
 *
 * @param {dw.system.Request} req - Request object containing:
 *   - productLineItemID: UUID of the PLI to apply points to.
 *   - points: Number of points to apply.
 *   - availablePoints: Total available points for the entity.
 * @param {dw.system.Response} res - Response object to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 *
 * @returns {void} Responds with JSON:
 *   - success {boolean} - Indicates if points were applied successfully.
 *   - remainingPointsForEntity {number} - Points left after applying.
 *   - basketModel {Object} - Updated CartModel of the basket.
 *   - message {string} - Error message if the operation fails.
 */
server.post('ApplyLoyalty', function (req, res, next) {
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var CartModel = require('*/cartridge/models/cart');
    var currentBasket = BasketMgr.getCurrentBasket();

    var body = req.httpParameterMap;
    var pliID = body.productLineItemID ? body.productLineItemID.stringValue : null;
    var pointsToApply = body.points ? Number(body.points.stringValue) : 0;

    if (pointsToApply <= 0) {
        Logger.error('Loyalty cannot be applied, Prepaid voucher is applied for the customer {0}', customer.profile.email);
        res.json({ success: false, errorCode: 'INVALID_POINTS', message: 'Please provide valid points' });
        return next();
    }

    if (productPriceHelpers.hasVouchersApplied(currentBasket)) {
        Logger.error('Loyalty cannot be applied, voucher is applied for the customer {0}', customer.profile.email);
        res.json({ success: false, errorCode: 'PREPAID_APPLIED_ERROR', message: 'Please remove the applied voucher and try again' });
        return next();
    }

    // Find the target product line item
    var plItems = currentBasket.getAllProductLineItems().toArray();
    var targetPLI = plItems.find(function (pli) {
        return pli.UUID === pliID;
    });

    try {
        Transaction.wrap(function () {
            productPriceHelpers.applyLoyaltyPoints(targetPLI, pointsToApply);
            basketCalculationHelpers.calculateTotals(BasketMgr.getCurrentBasket());
        });

        var basketModel = new CartModel(currentBasket);
        res.json({
            success: true,
            loyaltyAvailablePoints: targetPLI.custom.loyaltyAvailablePoints,
            basketModel: basketModel
        });
    } catch (e) {
        Logger.error('Loyalty.Apply error: {0}', e.message);
        var errorType = e.type;
        res.json({
            success: false,
            errorType: errorType,
            message: e.message
        });
    }

    return next();
});

/**
 * @description Removes previously applied loyalty points from a specific product line item (PLI) in the basket.
 *
 * - Finds the target PLI by UUID from the current basket.
 * - Removes price adjustments associated with loyalty points.
 * - Resets loyalty-related custom attributes on the PLI.
 * - Restores removed points to the available points of the same entity PLIs.
 * - Recalculates basket totals and returns updated basket data.
 *
 * @route Cart-RemoveLoyalty
 *
 * @param {dw.system.Request} req - Request object containing:
 *   - productLineItemID: UUID of the PLI from which loyalty points should be removed.
 * @param {dw.system.Response} res - Response object to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 *
 * @returns {void} Responds with JSON:
 *   - success {boolean} - Indicates if points were removed successfully.
 *   - restoredPoints {number} - Number of points restored to available balance.
 *   - basketModel {Object} - Updated CartModel of the basket.
 *   - message {string} - Error message if the operation fails.
 */
server.post('RemoveLoyalty', function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');

    var currentBasket = BasketMgr.getCurrentBasket();
    try {
        Transaction.wrap(function () {
            productPriceHelpers.removeAllAppliedBenefits(currentBasket);
        });

        var basketModel = new CartModel(currentBasket);
        res.json({
            success: true,
            basketModel: basketModel
        });
    } catch (e) {
        Logger.error('Loyalty.Remove error: {0}', e.message);
        return res.json({
            success: false,
            message: e.message
        });
    }

    return next();
});

/**
 * Cart-Vouchers : Display Vouchers in Cart
 * @name Cart-Vouchers
 * @function
 * @memberof Cart
 * @param {returns} - json
 * @param {serverfunction} - get
 * @description Returns Display Vouchers details for current basket. Sets basket custom attributes for available points and eligibility.
 */
server.get('Vouchers', currencyUpdate, csrfProtection.generateToken, function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var currentBasket = BasketMgr.getCurrentBasket();
    var basketModel = new CartModel(currentBasket);
    var discountVoucherDetails = [];
    var prepaidVoucherDetails = [];
    var prepaidVouchurUrl = URLUtils.url('Cart-ApplyPrepaidGiftVoucher').toString();

    var currencyCodeINR;

    if (currentBasket) {
        var plis = currentBasket.getAllProductLineItems().iterator();
        currencyCodeINR = currentBasket.currencyCode === 'INR';
        while (plis.hasNext()) {
            var pli = plis.next();
            var adjs = pli.getPriceAdjustments().iterator();
            while (adjs.hasNext()) {
                let adj = adjs.next();
                if (adj.custom && adj.custom.adjustmentType === 'DiscountVoucher') {
                    discountVoucherDetails.push({
                        voucherTitle: adj.custom.adjustmentType,
                        value: adj.custom.discountVoucherAmountApplied.toFixed(0),
                        voucherID: adj.custom.externalAdjustmentId,
                        adjustmentUUID: adj.UUID
                    });
                }
            }
        }
        var orderAdjs = currentBasket.getPriceAdjustments().iterator();
        while (orderAdjs.hasNext()) {
            let adj = orderAdjs.next();
            if (adj.custom && adj.custom.adjustmentType === 'PrepaidVoucher') {
                prepaidVoucherDetails.push({
                    voucherTitle: adj.custom.adjustmentType,
                    value: adj.custom.prepaidVoucherAmountApplied.toFixed(0),
                    voucherID: adj.custom.externalAdjustmentId,
                    adjustmentUUID: adj.UUID
                });
            }
        }
    }
    var prepaidVoucherNumbers = currentBasket && currentBasket.custom.prepaidVoucherNumbers ? currentBasket.custom.prepaidVoucherNumbers.split(',') : [];
    res.render('cart/vouchers', {
        basketModel,
        voucher: discountVoucherDetails,
        actionUrls: basketModel.actionUrls,
        totals: basketModel.totals,
        prepaidVouchurUrl: prepaidVouchurUrl,
        prepaidVoucherNumbers: prepaidVoucherNumbers,
        prepaidVoucherDetails: prepaidVoucherDetails,
        currencySymbol: session.currency.symbol,
        isINR: currencyCodeINR
    });
    next();
});

/**
 * Cart-AddCoupon : The Cart-AddCoupon endpoint is responsible for adding a coupon to a basket
 * @name Base/Cart-AddCoupon
 * @function
 * @memberof Cart
 * @param {middleware} - server.middleware.https
 * @param {middleware} - csrfProtection.validateAjaxRequest
 * @param {querystringparameter} - couponCode - the coupon code to be applied
 * @param {querystringparameter} - csrf_token - hidden input field csrf token
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - get
 */
server.replace('AddCoupon', currencyUpdate, server.middleware.https, csrfProtection.validateAjaxRequest, function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.setStatusCode(500);
        res.json({
            error: true,
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });

        return next();
    }

    if (!currentBasket) {
        res.setStatusCode(500);
        res.json({ error: true, errorMessage: Resource.msg('error.add.coupon', 'cart', null) });
        return next();
    }
    var couponCode = req.querystring.couponCode ? req.querystring.couponCode.trim() : '';
    if (empty(couponCode)) {
        res.setStatusCode(500);
        res.json({ error: true, errorMessage: Resource.msg('error.add.coupon', 'cart', null) });
        return next();
    }
    if (productPriceHelpers.hasPrepaidVoucherApplied(currentBasket)) {
        Logger.error('AddCoupon cannot be applied, Prepaid voucher is applied for the customer {0}', customer.profile.email);
        res.json({ error: true, errorCode: 'PREPAID_APPLIED_ERROR', errorMessage: 'Please remove the applied prepaid voucher and try again' });
        return next();
    }
    if (!productPriceHelpers.isECOMCouponEligible(currentBasket)) {
        Logger.error('AddCoupon cannot be applied, Not eligible for the customer {0}', customer.profile.email);
        res.json({ error: true, errorCode: 'PREPAID_APPLIED_ERROR', errorMessage: 'Please remove the applied promotions or vouchers and try again' });
        return next();
    }
    var error = false;
    var errorMessage;
    var result = productPriceHelpers.applyECOMCoupon(currentBasket);
    if (result.ecomCouponApplied) {
        try {
            Transaction.wrap(function () {
                return currentBasket.createCouponLineItem(couponCode, true);
            });
        } catch (e) {
            error = true;
            var errorCodes = {
                COUPON_CODE_ALREADY_IN_BASKET: 'error.coupon.already.in.cart',
                COUPON_ALREADY_IN_BASKET: 'error.coupon.cannot.be.combined',
                COUPON_CODE_ALREADY_REDEEMED: 'error.coupon.already.redeemed',
                COUPON_CODE_UNKNOWN: 'error.unable.to.add.coupon',
                COUPON_DISABLED: 'error.unable.to.add.coupon',
                REDEMPTION_LIMIT_EXCEEDED: 'error.unable.to.add.coupon',
                TIMEFRAME_REDEMPTION_LIMIT_EXCEEDED: 'error.unable.to.add.coupon',
                NO_ACTIVE_PROMOTION: 'error.unable.to.add.coupon',
                default: 'error.unable.to.add.coupon'
            };

            var errorMessageKey = errorCodes[e.errorCode] || errorCodes.default;
            errorMessage = Resource.msg(errorMessageKey, 'cart', null);
        }

        if (error) {
            res.json({
                error: error,
                errorMessage: errorMessage
            });
            return next();
        }

        Transaction.wrap(function () {
            basketCalculationHelpers.calculateTotals(currentBasket);
        });
        Transaction.wrap(function () {
            var couponLineItems = currentBasket.getCouponLineItems();
            collections.forEach(couponLineItems, function (couponLineItem) {
                if (couponLineItem.statusCode === 'NO_APPLICABLE_PROMOTION') {
                    currentBasket.removeCouponLineItem(couponLineItem);
                }
            });
        });
    }

    var basketModel = new CartModel(currentBasket);
    basketModel.currencySymbol = session.currency.symbol;
    res.json(basketModel);
    return next();
});

/**
 * Cart-RemoveCouponLineItem : The Cart-RemoveCouponLineItem endpoint is responsible for removing a coupon from a basket
 * @name Base/Cart-RemoveCouponLineItem
 * @function
 * @memberof Cart
 * @param {querystringparameter} - code - the coupon code
 * @param {querystringparameter} - uuid - the UUID of the coupon line item object
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - replace
 */
server.replace('RemoveCouponLineItem', function (req, res, next) {
    // var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var CartModel = require('*/cartridge/models/cart');
    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.setStatusCode(500);
        res.json({
            error: true,
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });

        return next();
    }

    var couponLineItem;

    if (currentBasket && req.querystring.uuid) {
        couponLineItem = collections.find(currentBasket.couponLineItems, function (item) {
            return item.UUID === req.querystring.uuid;
        });

        if (couponLineItem) {
            Transaction.wrap(function () {
                currentBasket.removeCouponLineItem(couponLineItem);
                // basketCalculationHelpers.calculateTotals(currentBasket);
                currentBasket.custom.ecomCouponApplied = false;
                productPriceHelpers.removeAllAppliedBenefits(currentBasket);
            });

            var basketModel = new CartModel(currentBasket);
            res.json(basketModel);
            return next();
        }
    }

    res.setStatusCode(500);
    res.json({ errorMessage: Resource.msg('error.cannot.remove.coupon', 'cart', null) });
    return next();
});

/**
 * Cart-ShowCustomAdjustments : Display Custom Price Adjustments in Cart
 * @name Cart-ShowCustomAdjustments
 * @function
 * @memberof Cart
 * @param {returns} - json
 * @param {serverfunction} - get
 * @description Returns Custom Price Adjustments details for current basket.
 */
server.get('ShowCustomAdjustments', function (req, res, next) {
    var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
    var basket = BasketMgr.getCurrentBasket();
    var rawAdjustments = [];
    if (basket) {
        var lineItems = basket.getAllProductLineItems().toArray();
        lineItems.forEach(function (pli) {
            var priceAdjustments = pli.getPriceAdjustments().toArray();
            priceAdjustments.forEach(function (adj) {
                var adjObject = {};
                var type = adj.custom.adjustmentType;
                adjObject.productName = pli.productName;
                adjObject.productID = pli.productID;
                adjObject.adjustmentType = type;
                adjObject.amount = adj.getPrice().value;
                adjObject.externalAdjustmentId = adj.custom.externalAdjustmentId;
                adjObject.tradeMark = false;
                adjObject.formattedAmount = moneyHelpers.formatMoney(adj.getPrice());
                adjObject.description = adj.getLineItemText() || Resource.msg('label.' + type, 'cart', null);
                if (type === 'RPP') {
                    adjObject.tradeMark = true;
                    adjObject.description = Resource.msg('label.gold.advantage.advance.purchase.plan', 'cart', null);
                    adjObject.amountApplied = adj.custom.rppTotalAppliedAmount ? adj.custom.rppTotalAppliedAmount : 0;
                } else if (type === 'DiscountVoucher') {
                    adjObject.amountApplied = adj.custom.discountVoucherAmountApplied ? adj.custom.discountVoucherAmountApplied : 0;
                } else if (type === 'ERPDiscountOverride') {
                    adjObject.amountApplied = -adj.getPrice().value;
                } else if (type === 'MyDayDiscount') {
                    adjObject.amountApplied = adj.custom.myDayDiscountAmount ? adj.custom.myDayDiscountAmount : 0;
                } else if (type === 'ECOMCoupon') {
                    adjObject.amountApplied = -adj.getPrice().value;
                } else if (type === 'LoyaltyPoints') {
                    adjObject.amountApplied = adj.custom.loyaltyPointsApplied;
                    adjObject.description = Resource.msg('label.loyalty.points', 'cart', null);
                    if (pli.product.custom.entity === 'CKCS') {
                        adjObject.description = Resource.msg('label.star.club', 'cart', null);
                    } else if (pli.product.custom.entity === 'CKCJ') {
                        adjObject.description = Resource.msg('label.list.of.stars.club', 'cart', null);
                    }
                }
                rawAdjustments.push(adjObject);
            });
        });
    }
    // Group by adjustmentType and sum amountApplied
    var grouped = {};
    rawAdjustments.forEach(function (adj) {
        if (!adj.adjustmentType) return;
        if (!grouped[adj.adjustmentType]) {
            grouped[adj.adjustmentType] = {
                adjustmentType: adj.adjustmentType,
                description: adj.description,
                tradeMark: adj.tradeMark,
                externalAdjustmentId: adj.externalAdjustmentId,
                amountApplied: 0
            };
        }
        grouped[adj.adjustmentType].amountApplied += adj.amountApplied;
    });
    var adjustments = Object.keys(grouped).map(function (type) {
        return grouped[type];
    });
    res.render('cart/customAdjustments', {
        adjustments: adjustments
    });
    next();
});

/**
 * Cart-DiscountVoucher : Validates and applies a discount voucher to the current basket.
 * @name Cart-DiscountVoucher
 * @function
 * @memberof Cart
 * @param {serverfunction} - post
 * @param {returns} - json
 * @description
 *   - Reads voucherCode from the posted form.
 *   - Prevents applying a duplicate voucher already present in basket.custom.discountVoucherID.
 *   - Fetches voucher details via discountVoucherHelper.getDiscountVoucher.
 *   - Applies the voucher via productPriceHelpers.applyDiscountVoucher when result is valid (status === '1').
 *   - On failure returns a JSON error with errorCode 'DUPLICATE' or 'INVALID'.
 * @param {dw.system.Request} req - Current request; expects req.form.voucherCode {string}.
 * @param {dw.system.Response} res - Response used to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 * @returns {void} Responds with JSON:
 *   - Success: the result of productPriceHelpers.applyDiscountVoucher(currentBasket, result).
 *   - Error: { success: false, errorCode: 'DUPLICATE'|'INVALID', message: string }.
 */
server.post('DiscountVoucher', currencyUpdate, function (req, res, next) {
    var discountVoucherHelper = require('*/cartridge/scripts/helpers/discountVoucherHelper');
    var currentBasket = BasketMgr.getCurrentOrNewBasket();
    var form = req.form;
    var applyVocherResult = {};

    if (currentBasket) {
        var discountVoucherEligible = productPriceHelpers.isDiscountVoucherEligible(currentBasket);
        if (!discountVoucherEligible) {
            Logger.error('Not eligible to apply discount for the customer {0}', customer.profile.email);
            res.json({ success: false, errorCode: 'NOT_VALID_ERROR', message: 'Discount voucher is not eligible to apply' });
            return next();
        }
        if (productPriceHelpers.hasPrepaidVoucherApplied(currentBasket)) {
            Logger.error('DiscountVoucher cannot be applied, Prepaid voucher is applied for the customer {0}', customer.profile.email);
            res.json({ success: false, errorCode: 'PREPAID_APPLIED_ERROR', message: 'Please remove the applied prepaid voucher and try again' });
            return next();
        }
        var enteredCode = form && form.discountVoucherCode ? String(form.discountVoucherCode).trim() : '';
        var appliedVouchers = (currentBasket && currentBasket.custom && currentBasket.custom.appliedDiscountVoucherIDs)
            ? new dw.util.ArrayList(currentBasket.custom.appliedDiscountVoucherIDs) : new dw.util.ArrayList();
        var voucherToAdd = String(enteredCode || '');
        if (voucherToAdd && appliedVouchers.contains(voucherToAdd)) {
            Logger.error('DiscountVoucher cannot be applied, duplicate voucher {0} applied for the customer {1}', voucherToAdd, customer.profile.email);
            res.json({ success: false, errorCode: 'DUPLICATE', message: 'Voucher already applied.' });
            return next();
        }
        var discountVouchers = discountVoucherHelper.getDiscountVoucher(currentBasket, enteredCode);
        if (discountVouchers && discountVouchers.length > 0 && discountVouchers[0].status === '1') {
            applyVocherResult = productPriceHelpers.applyDiscountVouchers(currentBasket, discountVouchers);
        } else {
            Logger.error('DiscountVoucher cannot be applied, invalid vocuher voucher {0} applied for the customer {1}', JSON.stringify(discountVouchers), customer.profile.email);
            res.json({ success: false, errorCode: 'INVALID', message: discountVouchers[0].message || 'Discount voucher does not exist' });
            return next();
        }
        res.json(applyVocherResult);
        return next();
    }
    return next();
});

/**
 * Cart-RemoveDiscountVoucher : Removes a previously applied discount voucher price adjustment by its UUID.
 * @name Cart-RemoveDiscountVoucher
 * @function
 * @memberof Cart
 * @param {serverfunction} - post
 * @param {returns} - json
 * @description
 *   - Reads adjID (price adjustment UUID) and voucherCode from the posted form.
 *   - Delegates removal to discountVoucherHelper.removeDiscountVoucherByUUID for reuse and testability.
 *   - Clears related custom flags when no voucher adjustments remain.
 * @param {dw.system.Request} req - Current request; expects:
 *   - req.form.adjID {string} - UUID of the price adjustment to remove.
 *   - req.form.voucherCode {string} - Voucher code associated with the adjustment.
 * @param {dw.system.Response} res - Response used to return JSON.
 * @param {function} next - Middleware callback to continue the pipeline.
 * @returns {void} Responds with JSON:
 *   - success {boolean} - Whether the removal succeeded.
 *   - message {string} - Informational message.
 *   - removedValue {number} - Amount removed by this adjustment.
 *   - basket {Object} - Updated CartModel.
 *   - vouchersRemaining {Array<Object>} - Remaining voucher adjustments after removal.
 */
server.post('RemoveDiscountVoucher', function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var discountVoucherHelper = require('*/cartridge/scripts/helpers/discountVoucherHelper');
    var currentBasket = BasketMgr.getCurrentBasket();
    var adjID = req.form.adjID;
    var voucherCode = req.form.voucherCode;
    var result = discountVoucherHelper.removeDiscountVoucherByUUID(currentBasket, adjID, voucherCode);
    Transaction.wrap(function () {
        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
    });
    var basketModel = new CartModel(currentBasket);
    res.json({ result, basketModel: basketModel });
    return next();
});

/**
 * Cart-ApplyPrepaidGiftVoucher : Applies a Prepaid Gift Voucher to the basket and returns updated totals
 * @name Cart-ApplyPrepaidGiftVoucher
 * @function
 * @memberof Cart
 * @param {serverfunction} - post
 * @param {returns} - json
 * @description Applies a Prepaid Gift Voucher to the basket and returns updated basket totals.
 */
server.post('ApplyPrepaidGiftVoucher', currencyUpdate, server.middleware.https, function (req, res, next) {
    var currentBasket = BasketMgr.getCurrentBasket();
    var voucherNumber = req.form.prepaidGiftVoucher;
    var result = {};

    result.voucherNumber = voucherNumber;
    var customerData = customer.profile ? customer.profile.email : 'Guest ' + customer.ID;
    var appliedVouchers = currentBasket && currentBasket.custom.prepaidVoucherNumbers ? currentBasket.custom.prepaidVoucherNumbers.split(',') : [];
    if (appliedVouchers.includes(voucherNumber)) {
        Logger.error('PrepaidGiftVoucher cannot be applied, duplicate voucher {0} applied for the customer {1}', voucherNumber, customerData);
        res.json({ success: false, errorCode: 'DUPLICATE', message: Resource.msg('error.prepaid.voucher.already.applied', 'cart', null) });
        return next();
    }

    if (!productPriceHelpers.isPrepaidVoucherEligible(currentBasket)) {
        Logger.error('PrepaidGiftVoucher cannot be applied not Eligible, voucher {0} applied for the customer {1}', voucherNumber, customerData);
        res.json({ success: false, errorCode: 'Not Eligible', message: Resource.msg('error.prepaid.voucher.not.eligible.contact.support', 'cart', null) });
        return next();
    }
    result = productPriceHelpers.applyPrepaidVoucher(currentBasket, voucherNumber);
    // result.success = true;
    // result.message = Resource.msg('success.voucher.applied', 'cart', null);
    res.json(result);
    return next();
});

/**
 * @function RemovePrepaidVoucher
 * @description
 * Handles removal of a prepaid gift voucher from the current basket.
 *
 * - Validates if a current basket exists and contains items.
 * - Invokes the `removePrepaidVoucher` helper to perform the actual removal.
 * - Returns a JSON response with success status, message, and updated basket total.
 *
 * @route POST RemovePrepaidVoucher
 */
server.post('RemovePrepaidVoucher', server.middleware.https, function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var currentBasket = BasketMgr.getCurrentBasket();
    var voucherNumber = req.form.voucherNumber;
    var response = {};

    if (!currentBasket || !currentBasket.allProductLineItems || currentBasket.allProductLineItems.length === 0) {
        response.success = false;
        response.message = Resource.msg('error.no.items.in.basket', 'cart', null);
        res.json(response);
        return next();
    }

    try {
        response = productPriceHelpers.removePrepaidVoucher(currentBasket, voucherNumber);
        response.basketTotal = currentBasket.adjustedMerchandizeTotalGrossPrice.value;
        Transaction.wrap(function () {
            productPriceHelpers.removeAllAppliedBenefits(currentBasket);
        });
    } catch (e) {
        response.success = false;
        response.message = Resource.msg('error.remove.prepaid.voucher', 'cart', null);
    }
    var basketModel = new CartModel(currentBasket);
    res.json({ response, basketModel: basketModel });
    return next();
});

/**
 * Cart-UpdateQuantity Prepend : this prepends the currency conversion code to the Cart-UpdateQuantity route.
 * @name Base/Cart-MiniCartShow
 * @function
 * @memberof Cart
 * @param {serverfunction} - prepend
 */
server.prepend('UpdateQuantity', currencyUpdate, function (req, res, next) {
    next();
});

/**
 * Appends additional logic to the existing 'Cart-UpdateQuantity' route to reset loyalty points
 * whenever product quantities are updated in the current basket.
 *
 * @function
 * @name UpdateQuantity
 * @memberof Cart
 * @param {dw.system.Request} req - The current HTTP request object.
 * @param {dw.system.Response} res - The current HTTP response object.
 * @param {function} next - The callback function to pass control to the next middleware in the pipeline.
 *
 * @description
 * This route extension retrieves the current basket using the BasketMgr. If a basket exists,
 * it wraps the operation inside a transaction and resets any loyalty-related price adjustments
 * and custom attributes by calling `productPriceHelpers.removeAllAppliedBenefits(currentBasket)`.
 * The purpose is to ensure that loyalty calculations are cleared and recalculated appropriately
 * after quantity updates.
 */
server.append('UpdateQuantity', function (req, res, next) {
    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        return next();
    }

    Transaction.wrap(function () {
        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
    });

    return next();
});

server.get('AppliedVouchers', csrfProtection.generateToken, function (req, res, next) {
    var currentBasket = BasketMgr.getCurrentBasket();
    var discountVoucherDetails = [];

    if (currentBasket) {
        var plis = currentBasket.getAllProductLineItems().iterator();
        while (plis.hasNext()) {
            var pli = plis.next();
            var adjs = pli.getPriceAdjustments().iterator();
            while (adjs.hasNext()) {
                var adj = adjs.next();
                if (adj.custom && adj.custom.adjustmentType === 'DiscountVoucher') {
                    discountVoucherDetails.push({
                        voucherTitle: adj.custom.adjustmentType,
                        value: adj.custom.discountVoucherAmountApplied,
                        voucherID: adj.custom.externalAdjustmentId,
                        adjustmentUUID: adj.UUID,
                        productLineItemUUID: pli.UUID
                    });
                }
            }
        }
    }
    res.json(discountVoucherDetails);
    next();
});

/**
 * Cart-Get : The Cart-Get endpoints is responsible for returning the current basket in JSON format
 * @name Base/Cart-Get
 * @function
 * @memberof Cart
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - get
 */
server.get('Summary', currencyUpdate, function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var cartHelper = require('*/cartridge/scripts/cart/cartHelpers');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (currentBasket) {
        Transaction.wrap(function () {
            cartHelper.ensureAllShipmentsHaveMethods(currentBasket);

            basketCalculationHelpers.calculateTotals(currentBasket);
        });
    }

    var basketModel = new CartModel(currentBasket);

    res.render('cart/orderSummary', {
        totals: basketModel.totals
    });
    next();
});

server.append('Get', currencyUpdate, function (req, res, next) {
    var viewData = res.getViewData();
    var guestLoginMessage;
    var amount;
    var totalAmount;
    var currentBasket = BasketMgr.getCurrentBasket();
    var currency = session.custom.currencyCode || currentBasket.currencyCode;
    if (currency === 'INR') {
        amount = preferenceHelper.getCustomPreference('guestLoginAmount');
    } else {
        totalAmount = feedHelpers.priceByCurrency(currentBasket.totalGrossPrice.value, currency + 'PriceBook');
        amount = preferenceHelper.getCustomPreference('guestLoginAmountForiegn');
    }
    if (viewData && viewData.totals && viewData.totals.grandTotal) {
        if (totalAmount) {
            guestLoginMessage = parseFloat(totalAmount) > amount;
        } else {
            guestLoginMessage = parseFloat(viewData.totals.grandTotal.replace(/[^\d.-]/g, '')) > amount;
        }
        viewData.guestLoginMessage = guestLoginMessage;
        viewData.amount = amount;
        res.json(viewData);
    }
    return next();
});

/**
 * Cart-GenerateOTP : Generates and sends OTP for checkout verification
 * @name Cart-GenerateOTP
 * @function
 * @memberof Cart
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - post
 */
server.post('GenerateOTP', server.middleware.https, function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.json({ success: false, error: Resource.msg('error.cart.expired', 'cart', null) });
        return next();
    }

    var shipment = currentBasket.defaultShipment;
    var shippingAddress = shipment.shippingAddress;
    var phone = req.currentCustomer.profile.phone || (shippingAddress ? shippingAddress.phone : null);
    var email = null;

    if (req.currentCustomer.profile) {
        email = req.currentCustomer.profile.email;
    } else if (shippingAddress && shippingAddress.custom.email) {
        email = shippingAddress.custom.email;
    }

    var phoneDialingCode = shippingAddress ? shippingAddress.custom.mobileDialingCode : '+91';
    // Fallback to profile if not in shipment
    if (!phone && req.currentCustomer.profile) {
        phone = req.currentCustomer.profile.phoneMobile || req.currentCustomer.profile.phoneHome;
    }

    if (!phone && !email) {
        res.json({ success: false, error: Resource.msg('error.no.contact.info', 'checkout', null) });
        return next();
    }

    // Get customer name from shipping address or profile
    var customerName;
    if (shippingAddress && shippingAddress.firstName) {
        customerName = shippingAddress.firstName;
        if (shippingAddress.lastName) {
            customerName += ' ' + shippingAddress.lastName;
        }
    } else if (req.currentCustomer.profile && req.currentCustomer.profile.firstName) {
        customerName = req.currentCustomer.profile.firstName;
        if (req.currentCustomer.profile.lastName) {
            customerName += ' ' + req.currentCustomer.profile.lastName;
        }
    }

    var result = OTPHelper.handleOTPRequest({
        phone: phone,
        email: email,
        phoneDialingCode: phoneDialingCode,
        customerNo: req.currentCustomer.profile ? req.currentCustomer.profile.customerNo : null,
        customerName: customerName,
        context: 'redemption',
        req: req
    });

    if (result.success) {
        session.custom.otpSent = true;
        res.json({ success: true, message: Resource.msg('message.otp.sent', 'checkout', null) });
    } else {
        res.json({ success: false, error: result.error || Resource.msg('error.otp.send.failed', 'checkout', null) });
    }
    return next();
});

/**
 * Cart-VerifyOTP : Verifies the entered OTP
 * @name Cart-VerifyOTP
 * @function
 * @memberof Cart
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - post
 */
server.post('VerifyOTP', server.middleware.https, function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var otp = req.form.otp;

    if (!otp) {
        res.json({ success: false, error: Resource.msg('error.otp.required', 'checkout', null) });
        return next();
    }

    var validationResult = OTPHelper.validateOTP(otp);

    if (validationResult.valid) {
        var currentBasket = BasketMgr.getCurrentBasket();
        if (currentBasket) {
            Transaction.wrap(function () {
                currentBasket.custom.otpValidatedOnCheckout = true;
            });
        }
        OTPHelper.clearOTPSession();
        res.json({ success: true });
    } else {
        res.json({ success: false, error: validationResult.error });
    }
    return next();
});

/**
 * Cart-ResendOTP : Resends the OTP
 * @name Cart-ResendOTP
 * @function
 * @memberof Cart
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - post
 */
server.post('ResendOTP', server.middleware.https, function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.json({ success: false, error: Resource.msg('error.cart.expired', 'cart', null) });
        return next();
    }

    var shipment = currentBasket.defaultShipment;
    var shippingAddress = shipment.shippingAddress;
    var phone = shippingAddress ? shippingAddress.phone : null;
    var email = null;

    if (shippingAddress && shippingAddress.custom.email) {
        email = shippingAddress.custom.email;
    } else if (req.currentCustomer.profile) {
        email = req.currentCustomer.profile.email;
    }

    var phoneDialingCode = shippingAddress ? shippingAddress.custom.mobileDialingCode : '+91';

    if (!phone && req.currentCustomer.profile) {
        phone = req.currentCustomer.profile.phoneMobile || req.currentCustomer.profile.phoneHome;
    }
    if (!email && req.currentCustomer.profile) {
        email = req.currentCustomer.profile.email;
    }

    var result = OTPHelper.handleOTPRequest({
        phone: phone,
        email: email,
        phoneDialingCode: phoneDialingCode,
        context: 'checkout'
    });

    if (result.success) {
        session.custom.otpSent = true;
        res.json({ success: true, message: Resource.msg('message.otp.resent', 'checkout', null) });
    } else {
        res.json({ success: false, error: result.error });
    }
    return next();
});

module.exports = server.exports();

