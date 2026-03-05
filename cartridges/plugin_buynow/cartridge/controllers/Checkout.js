'use strict';

var server = require('server');

server.extend(module.superModule);

var Site = require('dw/system/Site');
var URLUtils = require('dw/web/URLUtils');

/**
 * The Checkout-Begin endpoint is extended to render coupon section in checkout since cart page will be
 * by-passed(SFRA has coupon section only in cart page) in case of buy now journey.
 */

server.append('Begin', function (req, res, next) {
    // Skip if the isBuyNowEnabled preference is disabled.
    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    if (!isBuyNowEnabled) {
        res.setViewData({
            acceptCouponsInCheckout: false
        });
        return next();
    }

    // Get necessary data to render coupon section in checkout.
    var acceptCouponsInCheckout = Site.getCurrent().getCustomPreferenceValue('acceptCouponsInCheckout');
    if (acceptCouponsInCheckout) {
        var actionUrls = {};
        actionUrls.submitCouponCodeUrl = URLUtils.url('Cart-AddCoupon').toString();
        actionUrls.removeCouponLineItem = URLUtils.url('Cart-RemoveCouponLineItem').toString();
        var viewData = res.getViewData();
        res.setViewData({
            actionUrls: actionUrls,
            totals: viewData.order.totals,
            acceptCouponsInCheckout: acceptCouponsInCheckout
        });
    } else {
        res.setViewData({
            acceptCouponsInCheckout: false
        });
    }

    return next();
});

module.exports = server.exports();
