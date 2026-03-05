'use strict';

var server = require('server');

server.extend(module.superModule);

var Site = require('dw/system/Site');
var URLUtils = require('dw/web/URLUtils');
var Transaction = require('dw/system/Transaction');
var BasketMgr = require('dw/order/BasketMgr');
var buyNowHelper = require('*/cartridge/scripts/helpers/buyNowHelper');

/**
 * The Cart-Show endpoint is extended to do the following tasks if the buy now journey is abandoned.
 * - Set the custom attribute isBuyNowOrder as false in basket/order level.
 * - Merge the buy now item with the original basket items. Original basket items are stored in product list.
*/
server.prepend('Show', function (req, res, next) {
    // Skip if the isBuyNowEnabled preference is disabled.
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    if (!isBuyNowEnabled) {
        return next();
    }

    Transaction.wrap(function () {
        // Merge the buy now item with original basket items.
        buyNowHelper.moveProductItemsToBasket();

        // Set the custom attribute isBuyNowOrder as false in the basket/order level for reporting purpose.
        var currentBasket = BasketMgr.getCurrentBasket();
        if (currentBasket) {
            currentBasket.custom.isBuyNowOrder = false;
        }
    });

    return next();
});

/**
 *  The Cart-AddProduct endpoint is extended to do the following tasks in case of buy now journey.
 *
 * - Set the custom attribute isBuyNowOrder in the basket/order level for reporting purpose.
 * - Move the original basket items to product list.
 * - Redirect the customer to checkout section after adding the item to basket.
 */
server.prepend('AddProduct', function (req, res, next) {
    // Skip if the isBuyNowEnabled preference is disabled.
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    if (!isBuyNowEnabled) {
        return next();
    }

    // Skip if the item was not added using "Buy Now" button from PDP.
    var isBuyNowJourney = req.form.isBuyNowJourney;
    if (isBuyNowJourney !== 'true') {
        return next();
    }

    // Skip if the basket does not exists.
    var currentBasket = BasketMgr.getCurrentOrNewBasket();
    if (!currentBasket) {
        return next();
    }

    Transaction.wrap(function () {
        // Set the custom attribute isBuyNowOrder as true in the basket/order level for reporting purpose.
        currentBasket.custom.isBuyNowOrder = true;

        // Move the original basket items to product list.
        buyNowHelper.moveProductLineItemsToProductList(currentBasket);
    });

    // Prepare redirectUrl to redirect the customer to checkout section after adding the item to basket.
    var redirectUrl = URLUtils.url('Checkout-Begin').toString();

    res.setViewData({
        isBuyNowJourney: true,
        redirectUrl: redirectUrl
    });

    return next();
});

/**
 * The Cart-MiniCart endpoint is extended to do the following tasks if the buy now journey is abandoned.
 * - Set the custom attribute isBuyNowOrder as false in basket/order level.
 * - Merge the buy now item with the original basket items. Original basket items are stored in product list.
*/
server.prepend('MiniCart', server.middleware.include, function (req, res, next) {
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    if (!isBuyNowEnabled) {
        return next();
    }

    Transaction.wrap(function () {
        // Merge the buy now item with original basket items.
        buyNowHelper.moveProductItemsToBasket();

        // Set the custom attribute isBuyNowOrder as false in the basket/order level for reporting purpose.
        var currentBasket = BasketMgr.getCurrentBasket();
        if (currentBasket) {
            currentBasket.custom.isBuyNowOrder = false;
        }
    });
    return next();
});

module.exports = server.exports();
