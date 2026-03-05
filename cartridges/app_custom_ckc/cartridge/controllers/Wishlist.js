'use strict';

var server = require('server');
server.extend(module.superModule);

/**
 * Adds multiple products to the customer's wishlist and removes them from the basket.
 * This endpoint is typically used in Selective Checkout flows where the user moves
 * selected product line items (PLIs) from the cart to a wishlist.
 *
 * **Flow:**
 * 1. Parses the request body to get an array of product objects (pid, quantity, uuid, etc.).
 * 2. Invokes the `moveToWishlistAndremovePLIs` helper to perform the move operation.
 * 3. If basket items were removed, recalculates basket totals and returns the updated CartModel.
 * 4. Responds with a JSON object indicating success or error.
 *
 * @function AddProducts
 * @memberof Cart
 * @param {dw.system.Request} req - The HTTP request object containing the body with product data.
 * @param {dw.system.Response} res - The HTTP response object used to return JSON output.
 * @param {function} next - The callback function to pass control to the next middleware.
 *
 */
server.append('Show', function (req, res, next) {
    var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');
    var WishlistModel = require('*/cartridge/models/productList');
    var Resource = require('dw/web/Resource');
    var URLUtils = require('dw/web/URLUtils');
    var PAGE_SIZE_ITEMS = Number.MAX_SAFE_INTEGER;

    var list = productListHelper.getCurrentOrNewList(req.currentCustomer.raw, {
        type: 10
    });

    var wishlistModel = new WishlistModel(list, {
        type: 'wishlist',
        publicView: false,
        pageSize: PAGE_SIZE_ITEMS,
        pageNumber: 1
    }).productList;

    // Calculate item count as string without decimals
    var itemCount = '0';
    if (wishlistModel && wishlistModel.items && wishlistModel.items.length) {
        itemCount = String(Math.floor(wishlistModel.items.length));
    }

    // Build breadcrumbs
    var breadcrumbs = [
        {
            htmlValue: Resource.msg('breadcrumb.home', 'wishlist', null),
            url: URLUtils.home().toString()
        },
        {
            htmlValue: Resource.msg('breadcrumb.wishlist', 'wishlist', null),
            url: URLUtils.url('Wishlist-Show').toString()
        }
    ];

    res.render('wishlist/ckcWishlist', {
        wishlist: wishlistModel,
        itemCount: itemCount,
        breadcrumbs: breadcrumbs
    });
    next();
});

server.post('AddProducts', function (req, res, next) {
    var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');
    var result = { error: false };
    var body = req.body;
    if (!body) {
        res.json(result);
        next();
        return;
    }

    var pidObj = JSON.parse(body) || [];
    selectiveCheckoutHelper.moveToWishlistAndremovePLIs(req, pidObj);

    if (result.removedBasketItem) {
        var txn = require('dw/system/Transaction');
        var BasketMgr = require('dw/order/BasketMgr');

        const CartModel = require('*/cartridge/models/cart');
        const basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

        var currentBasket = BasketMgr.getCurrentBasket();
        txn.wrap(function () {
            basketCalculationHelpers.calculateTotals(currentBasket);
        });
        result.basket = new CartModel(currentBasket);
    }

    res.json(result);
    next();
});

server.get('EmptyCart', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
    var WishlistModel = require('*/cartridge/models/productList');
    var rateProtectionHelper = require('*/cartridge/scripts/helpers/rateProtectionHelper.js');
    var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');
    var PAGE_SIZE_ITEMS = Number.MAX_SAFE_INTEGER;
    var continueShopping = preferenceHelper.getCustomPreference('continueShopping');
    var basket = BasketMgr.getCurrentBasket();
    var rppPlans = rateProtectionHelper.getCustomerPlans(basket);
    var list = productListHelper.getCurrentOrNewList(req.currentCustomer.raw, {
        type: 10
    });
    var WishlistModelIds = new WishlistModel(list, {
        type: 'wishlist',
        pageSize: PAGE_SIZE_ITEMS
    }).productList;
    var userName;
    var wishlistcount = WishlistModelIds.length;
    var authentication = req.currentCustomer.raw.authenticated;
    if (authentication) {
        userName = req.currentCustomer.profile.firstName;
    }
    var productIds = [];

    for (var i = 0; i < WishlistModelIds.items.length; i++) {
        productIds.push(WishlistModelIds.items[i].pid);
    }

    res.render('cart/emptyCart', {
        productIds: productIds,
        continueShopping: continueShopping,
        authentication: authentication,
        userName: userName,
        wishlistcount: wishlistcount,
        rppPlans: rppPlans
    });
    next();
});

module.exports = server.exports();
