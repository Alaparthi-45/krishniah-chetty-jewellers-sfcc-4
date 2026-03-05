'use strict';

var server = require('server');
server.extend(module.superModule);
var URLUtils = require('dw/web/URLUtils');
var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');

server.append('Show', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');

    var viewData = res.getViewData();
    var isDyojBtns = req.querystring && (req.querystring.dyojTileButtons === 'true' || req.querystring.dyojTileButtons === true);
    viewData.isDyojBtns = isDyojBtns;
    var selectionType = req.querystring && req.querystring.selectionType ? String(req.querystring.selectionType) : null;
    if (selectionType) {
        viewData.selectionType = selectionType;
    }
    var currentBasket = BasketMgr.getCurrentBasket();
    var productExistsInCart = false;

    if (currentBasket && viewData.product && viewData.product.id) {
        var currentTileID = viewData.product.id;
        var allLineItems = currentBasket.getProductLineItems(currentTileID);
        productExistsInCart = allLineItems.length > 0;
    }
    var pid = viewData.product && viewData.product.id;
    var customer = req.currentCustomer.raw;
    var wishlistStatus = false;

    var sourcePrice = preferenceHelper.getCustomPreference('requestPrice') || 0;
    var showRequestPriceForInternationalCustomers = preferenceHelper.getCustomPreference('showRequestPriceForInternationalCustomers');
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var convertedPrice;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        convertedPrice = feedHelpers.priceByCurrency(sourcePrice, session.custom.currencyCode + 'PriceBook');
    } else {
        convertedPrice = sourcePrice;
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
    if (req.currentCustomer && req.currentCustomer.profile) {
        viewData.customer = {
            firstName: req.currentCustomer.profile.firstName || '',
            lastName: req.currentCustomer.profile.lastName || '',
            email: req.currentCustomer.profile.email || '',
            phone: req.currentCustomer.profile.phone || ''
        };
    }
    viewData.productExistsInCart = productExistsInCart;
    viewData.product.inWishlist = wishlistStatus;
    viewData.requestPrice = convertedPrice;
    viewData.currencyCode = currencyCode;
    viewData.showRequestPriceForInternationalCustomers = showRequestPriceForInternationalCustomers;
    viewData.isCustomizable = viewData.product.isCustomizable;

    res.setViewData(viewData);

    next();
});

server.get('ProductActionButtons', function (req, res, next) {
    var ProductFactory = require('*/cartridge/scripts/factories/product');
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var accessoriesArticleType = preferenceHelper.getCustomPreference('accessoriesArticleType');
    var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
    var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
    var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
    var BasketMgr = require('dw/order/BasketMgr');
    var plpActionButtons = {};
    plpActionButtons.validateATS = false;

    var pid = req.querystring.pid;
    var selectionType = req.querystring && req.querystring.selectionType ? String(req.querystring.selectionType) : null;
    var product = ProductFactory.get({ pid: pid, pview: 'tile' });
    var currentBasket = BasketMgr.getCurrentBasket();
    var productExistsInCart = false;
    if (currentBasket && product && product.id) {
        var allLineItems = currentBasket.getProductLineItems(product.id);
        productExistsInCart = allLineItems && allLineItems.length > 0;
    }
    if (product.articleType === accessoriesArticleType || product.articleType === giftVoucherArticleType || product.articleType === paperGoldArticleType || product.articleType === paperSilverArticleType) {
        plpActionButtons.validateATS = true;
    }
    var showRequestPriceForInternationalCustomers = preferenceHelper.getCustomPreference('showRequestPriceForInternationalCustomers');
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var sourcePrice = preferenceHelper.getCustomPreference('requestPrice') || 0;

    var convertedPrice;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        convertedPrice = feedHelpers.priceByCurrency(sourcePrice, session.custom.currencyCode + 'PriceBook');
    } else {
        convertedPrice = sourcePrice;
    }

    var customer = null;
    if (req.currentCustomer && req.currentCustomer.profile) {
        customer = {
            firstName: req.currentCustomer.profile.firstName || '',
            lastName: req.currentCustomer.profile.lastName || '',
            email: req.currentCustomer.profile.email || '',
            phone: req.currentCustomer.profile.phone || ''
        };
    }
    if (product) {
        plpActionButtons.ATS = product.ATS > 0 ? true : false; // eslint-disable-line
        plpActionButtons.isCustomizable = product.isCustomizable;
        plpActionButtons.availabilityStatusValues = product.availabilityStatusValues;
        plpActionButtons.availabilityMessage = product.availabilityMessage;
    }
    var amount;
    var guestLoginMessage;
    if (currencyCode === 'INR') {
        amount = preferenceHelper.getCustomPreference('guestLoginAmount');
        if (product && product.price && product.price.sales.value) {
            guestLoginMessage = product.price.sales.value > amount;
        }
    } else {
        amount = preferenceHelper.getCustomPreference('guestLoginAmountForiegn');
        if (product && product.price && product.price.sales.value) {
            guestLoginMessage = product.price.sales.value > amount;
        }
    }
    var registryId = session.privacy.lastCreatedRegistryId;

    if (registryId && typeof registryId === 'string' && registryId.indexOf('_') > -1) {
        var parts = registryId.split('_');
        if (parts.length >= 3) {
            registryId = parts[parts.length - 1];
        }
    }

    // Check if product exists in registry
    var productExistsInRegistry = false;
    if (registryId && typeof registryId === 'string' && product && product.id) {
        var ProductListMgr = require('dw/customer/ProductListMgr');
        var registry = ProductListMgr.getProductList(registryId);
        if (registry) {
            var items = registry.items.toArray();
            for (var i = 0; i < items.length; i++) {
                if (items[i].productID === product.id) {
                    productExistsInRegistry = true;
                    break;
                }
            }
        }
    }

    var displayButton;
    if (plpActionButtons.validateATS === false) {
        displayButton = plpActionButtons.ATS; // eslint-disable-line
    } else {
        displayButton = plpActionButtons.ATS; // eslint-disable-line
    }
    res.render('product/components/tileProductButtonSection', {
        product: product,
        plpActionButtons: plpActionButtons,
        displayButton: displayButton,
        productExistsInCart: productExistsInCart,
        requestPrice: convertedPrice,
        currencyCode: currencyCode,
        showRequestPriceForInternationalCustomers: showRequestPriceForInternationalCustomers,
        goToCartUrl: URLUtils.url('Cart-Show'),
        addToCartUrl: URLUtils.url('Cart-AddProduct'),
        customer: customer,
        guestLoginMessage: guestLoginMessage,
        guestLoginAmount: amount,
        registryId: registryId,
        productExistsInRegistry: productExistsInRegistry,
        isDyojBtns: !!((req.querystring && (req.querystring.dyojTileButtons === 'true' || req.querystring.dyojTileButtons === '1' || req.querystring.dyojTileButtons === true))),
        selectionType: selectionType
    });

    next();
});

server.get('Wishliststatus', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var pid = req.querystring.pid;
    var wishlistStatus;
    if (pid && customer) {
        var list = productListHelper.getCurrentOrNewList(customer, {
            type: 10
        });
        var config = {
            qty: 1,
            req: req,
            type: 10
        };
        wishlistStatus = productListHelper.itemExists(list, pid, config);
    }
    res.render('product/wishlisticonplp', {
        inWishlist: wishlistStatus,
        productid: pid
    });
    next();
});
module.exports = server.exports();
