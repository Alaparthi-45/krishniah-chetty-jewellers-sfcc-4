'use strict';

var processInclude = require('base/util');

$(document).ready(function () {
    processInclude(require('./checkout/checkout'));
    processInclude(require('./checkout/panNForm60'));
    processInclude(require('./checkout/gstn'));
    processInclude(require('./checkout/cod'));
    processInclude(require('./carttab'));
    processInclude(require('./checkout/paymentMethods'));
    processInclude(require('./cart/vouchers'));
});
