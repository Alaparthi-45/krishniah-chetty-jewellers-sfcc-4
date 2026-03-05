'use strict';

var wishlistProductActions = require('./wishlist/wishlistProductActions');

$(document).ready(function () {
    // Initialize after a short delay to ensure tiles are fully rendered
    setTimeout(function () {
        wishlistProductActions.init();
    }, 100);
});

// Also initialize on window load as a fallback
$(window).on('load', function () {
    wishlistProductActions.init();
});
