'use strict';

var server = require('server');
server.extend(module.superModule);

var cache = require('*/cartridge/scripts/middleware/cache');
var BasketMgr = require('dw/order/BasketMgr');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');

server.replace('CommerceAssets_ProductTile', cache.applyPromotionSensitiveCache, function (req, res, next) {
    var URLUtils = require('dw/web/URLUtils');
    var ProductFactory = require('*/cartridge/scripts/factories/product');
    var context = JSON.parse(req.querystring.data);
    context.product = ProductFactory.get({ pview: context.pview, pid: context.productID });
    context.urls = {
        product: URLUtils.url('Product-Show', 'pid', context.product.id).relative().toString()
    };
    var currentBasket = BasketMgr.getCurrentBasket();
    var productExistsInCart;
    var wishlistStatus = false;
    var pid = context.product.id;

    var customer = req.currentCustomer.raw;

    if (currentBasket) {
        var currentTileID = context.product.id;
        var allLineItems = currentBasket.getProductLineItems(currentTileID);
        productExistsInCart = allLineItems.length > 0;
    }

    if (pid && customer) {
        var list = productListHelper.getCurrentOrNewList(customer, { type: 10 });
        var config = {
            qty: 1,
            req: req,
            type: 10
        };
        wishlistStatus = productListHelper.itemExists(list, pid, config);
    }
    context.goToCartUrl = URLUtils.url('Cart-Show');
    context.addToCartUrl = URLUtils.url('Cart-AddProduct');
    context.productExistsInCart = productExistsInCart;
    context.inWishlist = wishlistStatus;
    context.requestPrice = preferenceHelper.getCustomPreference('requestPrice');
    res.render('product/gridTile.isml', context);

    next();
});

module.exports = server.exports();
