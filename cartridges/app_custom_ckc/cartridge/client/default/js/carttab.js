'use strict';

$(document).ready(function () {
    $(document).on('click', '.tab-arrow', function (e) {
        e.preventDefault();
        $(document).trigger('razorpay:select');
        window.history.back();
    });
});

/**
 * @fileoverview
 * This script dynamically adjusts the bottom margin of the cart page footer
 * based on the number of cart items and the window width.
 *
 * - If the window width is below 1024px and at least one item is in the cart,
 *   it adds a 120px bottom margin to `.cart-page-footer`.
 * - Otherwise, it resets the margin.
 */

$(document).ready(function () {
    /**
     * Updates the bottom margin of the cart footer based on viewport width and cart count.
     *
     * @function updateCartFooterMargin
     * @description
     * - Checks the current window width.
     * - Reads the cart item count from the `.carttile-count` element.
     * - Applies or removes a bottom margin on `.cart-page-footer` accordingly.
     */
    function updateCartFooterMargin() {
        if ($('.cart-checkout-buttons').length) {
            if ($(window).width() < 1024) {
                $('.cart-page-footer').css('margin-bottom', '220px');
            } else {
                $('.cart-page-footer').css('margin-bottom', '');
            }
        }
    }
    updateCartFooterMargin();

    /**
     * Event listener: Updates footer margin on window resize.
     *
     * @event window#resize
     * @description
     * Recalculates and applies the appropriate footer margin whenever
     * the browser window is resized.
     */
    $(window).on('resize', function () {
        updateCartFooterMargin();
    });
});
