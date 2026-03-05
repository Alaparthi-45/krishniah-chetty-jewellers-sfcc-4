'use strict';

var server = require('server');

server.extend(module.superModule);

var Site = require('dw/system/Site');

/**
 * The Product-Show endpoint is extended to pass isBuyNowEnabled preference value to the ISML.
 */

server.prepend('Show', function (req, res, next) {
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    res.setViewData({
        isBuyNowEnabled: isBuyNowEnabled
    });

    next();
});

module.exports = server.exports();
