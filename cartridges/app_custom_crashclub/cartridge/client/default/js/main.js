'use strict';

// Extend base functionality
window.jQuery = require('jquery');
window.$ = require('jquery');

// Import selective CKC modules (mirrors CKC main.js without executing CKC wrapper itself)
var processInclude = require('base/util');

$(document).ready(function () {
    // CKC shared components
    processInclude(require('app_custom_ckc/components/menu'));
    processInclude(require('base/components/cookie'));
    processInclude(require('base/components/consentTracking'));
    processInclude(require('app_custom_ckc/components/footer'));
    processInclude(require('app_custom_ckc/components/miniCart'));
    processInclude(require('base/components/collapsibleItem'));
    processInclude(require('app_custom_ckc/components/search'));
    processInclude(require('app_custom_ckc/components/clientSideValidation'));
    processInclude(require('base/components/countrySelector'));
    processInclude(require('app_custom_ckc/components/currencySelector'));
    processInclude(require('base/components/toolTip'));
    processInclude(require('app_custom_ckc/components/header'));
    processInclude(require('app_custom_ckc/components/carousel'));
    processInclude(require('app_custom_ckc/suggestions/suggestion'));
    processInclude(require('app_custom_ckc/customDropDown/customDropDown'));
    processInclude(require('app_custom_ckc/product/base'));
    processInclude(require('app_custom_ckc/experience/components/findUsSection'));
    processInclude(require('app_custom_ckc/experience/components/ourLocations'));
    processInclude(require('app_custom_ckc/experience/components/initAutoScroll'));
    processInclude(require('app_custom_ckc/components/requestPrice'));
    processInclude(require('plugin_buynow/buyNow/pdp'));
    processInclude(require('app_custom_ckc/components/formsLogic'));
    processInclude(require('app_custom_ckc/product/addtocart'));
    processInclude(require('app_custom_ckc/cart/myDayVoucher'));
    processInclude(require('app_custom_ckc/components/einsteinCarousel'));
    processInclude(require('app_custom_ckc/product/servicebilityCheck'));
    processInclude(require('app_custom_ckc/components/button'));
    processInclude(require('app_custom_ckc/loginModal'));
    processInclude(require('app_custom_ckc/login'));
});

require('base/thirdParty/bootstrap');
require('base/components/spinner');
require('slick-carousel');
require('app_custom_ckc/voiceSearch');
require('app_custom_ckc/thirdParty/bootstrapDatePicker');
