'use strict';

var toastHelper = require('../utils/toastMessageHelper');

/**
 * Wishlist Product Actions
 * Handles Add to Cart and Remove from Wishlist functionality
 */

/**
 * Show wishlist remove button and unhide it from the tile
 */
function AddWishlistButtons() {
    var $productTiles = $('.wishlist-products-grid .product-tile');

    if ($productTiles.length === 0) {
        return;
    }

    $productTiles.each(function () {
        var $tile = $(this);
        var $removeBtn = $tile.find('.wishlist-remove-btn');

        // Unhide existing remove button from tile
        if ($removeBtn.length > 0) {
            $removeBtn.removeClass('d-none');
        }
    });
}

/**
 * Handle Remove from Wishlist button click
 */
function handleRemoveFromWishlist() {
    // Handle click and touch events for better mobile support
    $(document).on('click touchend', '.wishlist-remove-btn', function (e) {
        // Prevent default action (navigation) and stop propagation
        e.preventDefault();
        e.stopPropagation();

        // Handle only one event type per interaction to avoid double firing
        if (e.type === 'touchend') {
            $(this).data('touched', true);
        } else if (e.type === 'click' && $(this).data('touched')) {
            $(this).data('touched', false);
            return;
        }

        var $button = $(this);
        var $tile = $button.closest('.product-tile');
        var pid = $button.data('pid');
        var removeUrl = $button.data('remove-url') || '/on/demandware.store/Sites-CKC-Site/en_IN/Wishlist-RemoveProduct';

        // Add pid as query parameter
        var urlWithParams = removeUrl + '?pid=' + encodeURIComponent(pid);

        $button.prop('disabled', true);

        $.ajax({
            url: urlWithParams,
            type: 'GET',
            dataType: 'json',
            success: function (response) {
                if (response && response.success !== false && !response.error) {
                    // Remove tile from DOM with animation
                    $tile.closest('.col-6, .col-lg-4').fadeOut(300, function () {
                        $(this).remove();
                        if ($('.wishlist-products-grid .product').length === 0) {
                            window.location.reload();
                        }
                    });
                    toastHelper.productAddRemoveNotification($('.wishlist-main-content').data('remove-success-msg') || 'Product removed from wishlist');
                } else {
                    $button.prop('disabled', false);
                    var errorMsg = (response && response.message) ? response.message : ($('.wishlist-main-content').data('remove-error-msg') || 'Error removing product');
                    toastHelper.productAddRemoveNotification(errorMsg);
                }
            }
        });
    });
}

/**
 * Handle disabled customize button clicks
 */
function handleDisabledCustomizeButton() {
    // Prevent clicks on button wrapper containing disabled customize button
    $(document).on('click', '.button-wrapper', function (e) {
        var $disabledBtn = $(this).find('button.sold-out[disabled], button[disabled].sold-out, button.add-to-cart[disabled]');
        if ($disabledBtn.length > 0) {
            e.preventDefault();
            e.stopPropagation();
        }
    });
}

/**
 * Handle Request Price button clicks
 */
function handleRequestPriceButton() {
    $(document).on('click', '.request-price-btn', function (e) {
        e.preventDefault();
        e.stopPropagation();

        $('#price-request-modal').modal('show');
    });
}

module.exports = {
    init: function () {
        AddWishlistButtons();
        handleRemoveFromWishlist();
        handleDisabledCustomizeButton();
        handleRequestPriceButton();
    }
};
