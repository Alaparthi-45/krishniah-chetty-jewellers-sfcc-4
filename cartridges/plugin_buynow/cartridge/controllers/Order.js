'use strict';

var server = require('server');

server.extend(module.superModule);

var Site = require('dw/system/Site');
var Transaction = require('dw/system/Transaction');

var buyNowHelper = require('*/cartridge/scripts/helpers/buyNowHelper');

/**
 * The Order-Confirm endpoint is extended to restore original basket items after the order is placed with buy now journey.
 */
server.prepend('Confirm', function (req, res, next) {
    // Skip if the isBuyNowEnabled preference is disabled.
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    if (!isBuyNowEnabled) {
        return next();
    }

    // Restore original basket items.
    Transaction.wrap(function () {
        buyNowHelper.moveProductItemsToBasket();
    });

    return next();
});

module.exports = server.exports();
