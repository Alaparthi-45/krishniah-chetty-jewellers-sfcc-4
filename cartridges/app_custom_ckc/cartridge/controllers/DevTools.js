
'use strict';

/**
 * @namespace DevTools
 */

var server = require('server');
var customObjectHelper = require('*/cartridge/scripts/helpers/customObjectHelper');

/**
 * DevTools-ApplyRPP : Applies Rate Protection Plan (RPP) to the current basket
 * @name DevTools-ApplyRPP
 * @function
 * @memberof DevTools
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.get('ApplyRPP', server.middleware.https, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
    var currentBasket = BasketMgr.getCurrentBasket();
    if (!currentBasket) {
        res.json({ error: true, message: 'No active basket found.' });
        return next();
    }
    // Example RPP plan object, replace with real data as needed
    var rateProtectionPlan = {
        planId: req.form.planId || 'RPP001',
        cashBenefit: Number(req.form.cashBenefit) || 100,
        quantityBenefit: Number(req.form.quantityBenefit) || 100,
        installment: Number(req.form.installment) || 1100,
        totalAmount: Number(req.form.totalAmount) || 1200
    };
    var benefitType = req.form.benefitType || 'cash';
    try {
        // categoryPromotionPriceAdjustment.removeCategoryPromotionPriceAdjustments(currentBasket);
        productPriceHelpers.applyRateProtectionPlan(currentBasket, rateProtectionPlan, benefitType);
        // categoryPromotionPriceAdjustment.applyCategoryPromotionPriceAdjustments(currentBasket);
        res.json({ success: true, message: 'RPP applied successfully.' });
    } catch (e) {
        res.json({ error: true, message: e.message, stack: e.stack });
    }
    return next();
});

server.get('RPP', server.middleware.https, function (req, res, next) {
    var RPPHelper = require('*/cartridge/scripts/helpers/RPPHelper');
    var grossPrice = 124050.05; // includes 3% GST
    var gstRate = 0.03;
    var plans = [
        { IG: 3000, B: 50 }, // Plan 1
        { IG: 0, B: 0 } // Plan 2
    ];

    var result = RPPHelper.applyRPP(grossPrice, gstRate, plans);
    res.json(result);
    return next();
});

server.get('RPP2ERP', server.middleware.https, function (req, res, next) {
    var RPPHelper = require('*/cartridge/scripts/helpers/RPPHelper');
    var grossPrice = 124050.05; // includes 3% GST
    var gstRate = 0.03;
    var plans = [
        { IG: 3000, B: 50 }, // Plan 1
        { IG: 0, B: 0 } // Plan 2
    ];
    var currentBasket = dw.order.BasketMgr.getCurrentBasket();
    var result = RPPHelper.applyRPPThenERPDiscount(currentBasket);
    res.json(result);
    return next();
});

server.get('RPPSequential', server.middleware.https, function (req, res, next) {
    var RPPHelper = require('*/cartridge/scripts/helpers/RPPHelper');
    var grossPrice = 124050.05; // includes 3% GST
    var gstRate = 0.03;
    var plans = [
        { IG: 3000, B: 50 }, // Plan 1
        { IG: 0, B: 0 } // Plan 2
    ];
    var totalBenefit = 50;
    var totalInstallmentGross = 3000;
    var currentBasket = dw.order.BasketMgr.getCurrentBasket();
    var result = RPPHelper.applyRPPSequential(currentBasket.productLineItems, totalBenefit, totalInstallmentGross, gstRate);
    var HookMgr = require('dw/system/HookMgr');
    dw.system.Transaction.wrap(function () {
        HookMgr.callHook('dw.order.calculateTax', 'calculateTax', currentBasket);
    });
    res.json(result);
    return next();
});

/**
 * DevTools-GetGSTRate : Returns GST rate for a given product ID
 * @name DevTools-GetGSTRate
 * @function
 * @memberof DevTools
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.get('GetGSTRate', server.middleware.https, function (req, res, next) {
    var ProductMgr = require('dw/catalog/ProductMgr');
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
    var productId = req.querystring.productId;
    if (!productId) {
        res.json({ error: true, message: 'Missing productId parameter.' });
        return next();
    }
    var product = ProductMgr.getProduct(productId);
    if (!product) {
        res.json({ error: true, message: 'Product not found for ID: ' + productId });
        return next();
    }
    var listPricebookPrice = product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices');
    var salePricebookPrice = product.getPriceModel().getPriceBookPrice('ckc-inr-sale-prices');
    var hsnCode = product.custom && product.custom.hsnCode ? product.custom.hsnCode : null;
    var discountPercent = 0;
    if ( listPricebookPrice.available && salePricebookPrice.available  && listPricebookPrice.value > salePricebookPrice.value ) {
        discountPercent = productPriceHelpers.getPercentageDiscount(listPricebookPrice, salePricebookPrice);
    }
    if (!hsnCode) {
        res.json({ error: true, message: 'HSN code not found for product: ' + productId });
        return next();
    }
    var gstRate = productPriceHelpers.getGSTPercentage(hsnCode);
    res.json(
        {
            productId: productId,
            listPricebookPrice: listPricebookPrice.value,
            salePricebookPrice: salePricebookPrice.value,
            discountPercent: discountPercent,
            gstRate: gstRate
        }
    );
    return next();
});

/**
 * DevTools-Current : Show current basket details in a table format
 */
server.get('Current', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var basket = BasketMgr.getCurrentBasket();
    if (!basket) {
        res.render('basket', { basket: null, error: 'No active basket found.' });
        return next();
    }
    res.render('basket', { Basket: basket });
    return next();
});

/**
 * DevTools-RemoveAllBenefits : RemoveAllBenefits
 */
server.get('RemoveAllBenefits', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var basket = BasketMgr.getCurrentBasket();
    if (!basket) {
        res.render('basket', { basket: null, error: 'No active basket found.' });
        return next();
    }
    if (basket) {
       var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
       productPriceHelpers.removeAllAppliedBenefits(basket);
    }
    res.json({ success: true, message: 'Benefits removed.' });
    return next();
});

server.get('PrepaidCheck', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var basket = BasketMgr.getCurrentBasket();
    if (!basket) {
        res.render('basket', { basket: null, error: 'No active basket found.' });
        return next();
    }
    var prepaid = false;
    if (basket) {
       var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
       prepaid = productPriceHelpers.isPrepaidVoucherEligible(basket);
    }
    res.json({ success: true, prepaid: prepaid });
    return next();
});

server.get('BotToken', function (req, res, next) {
    var botExternalLoginHelper = require('*/cartridge/scripts/account/botExternalLoginHelper');
    var loginID = req.querystring.id;
    if (!empty(loginID)) {
        var authenticatedKey = botExternalLoginHelper.encryptString(loginID);
        var encryptedkey = encodeURIComponent(authenticatedKey.value);
        res.json({
            encryptedkey: encryptedkey,
            authenticatedKey: authenticatedKey.value
        });
    } else {
        res.json({ error: true, message: 'Missing Bot Token ID parameter.' });
    }
    return next();
});

server.get('CreateInscriptionData', function (req, res, next) {
    var objectType = 'PersonalizationServices';
    var key = 'Inscription1';

    // Example data payload - attributes must be prefixed with 'c_' for custom attributes in OCAPI
    // Note: Ensure these attributes exist in the Custom Object definition in Business Manager
    var payload = {
        c_displayName: 'Inscription Service',
        c_description: 'Personalize your jewelry with custom text or images'
    };

    var result = customObjectHelper.createOrUpdateCustomObject(objectType, key, payload, 'org');

    
    res.json({
        success: result.ok,
        siteId: require('dw/system/Site').getCurrent().ID
    });

    next();
});

server.get('CreateJobApplicationData', function (req, res, next) {
    var objectType = 'JobApplicationData';
    var key = 'mobile';

    // Example data payload - attributes must be prefixed with 'c_' for custom attributes in OCAPI
    // Note: Ensure these attributes exist in the Custom Object definition in Business Manager
    var payload = {
        c_displayName: 'Job Form Appliation Data Store Service',
        c_description: 'Store the job form data'
    };

    var result = customObjectHelper.createOrUpdateCustomObject(objectType, key, payload, 'org');
    
    res.json({
        success: result.ok,
        siteId: require('dw/system/Site').getCurrent().ID
    });

    next();
});

module.exports = server.exports();
