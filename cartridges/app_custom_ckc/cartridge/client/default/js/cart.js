'use strict';

var processInclude = require('base/util');

$(document).ready(function () {
    processInclude(require('./cart/dropdown'));
    processInclude(require('./cart/loyaltyRedemption'));
    processInclude(require('./cart/rateProtectionPlan'));
    processInclude(require('./cart/vouchers'));
    processInclude(require('./cart/prepaidGiftVoucher'));
    processInclude(require('./cart/selectiveCheckout'));
});
