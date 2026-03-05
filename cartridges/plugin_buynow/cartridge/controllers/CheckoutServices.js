'use strict';

var server = require('server');

server.extend(module.superModule);

var Site = require('dw/system/Site');
var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');

var buyNowHelper = require('*/cartridge/scripts/helpers/buyNowHelper');

/**
 * The CheckoutServices-LoginCustomer endpoint is extended to copy the items from stored basket(previous session basket)
 * to product list. This is required to make sure the customer previous basket items are not lost when the guest customer
 * basket is converted to registered customer basket after login during checkout.
 */
server.append('LoginCustomer', function (req, res, next) {
    // Skip if the isBuyNowEnabled preference is disabled.
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    if (!isBuyNowEnabled) {
        return next();
    }

    // Move the stored basket items to product list.
    var storedBasket = BasketMgr.getStoredBasket();
    if (storedBasket) {
        Transaction.wrap(function () {
            buyNowHelper.moveProductLineItemsToProductList(storedBasket);
        });
    }

    return next();
});

module.exports = server.exports();

