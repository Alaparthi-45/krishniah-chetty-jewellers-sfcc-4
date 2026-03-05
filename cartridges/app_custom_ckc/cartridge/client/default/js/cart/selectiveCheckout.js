'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

// Global reusable DOM variables
var $cartDetails = $('.cartdetails');
var $togglePLISelect = $cartDetails.find('.toggle-pli-select');
var $checkedEnabledPLIs = $cartDetails.find('.toggle-pli-select:checked:not(:disabled)');
var $enabledPLIs = $cartDetails.find('.toggle-pli-select:not(:disabled)');
var $uncheckedEnabledPLIs = $cartDetails.find('.toggle-pli-select:not(:checked):not(:disabled)');

var BasketToPLURL = $('.toggle-pli-unselect-url').data('url');
var PLsToBasketURL = $('.toggle-pli-select-url').data('url');

var $giftVoucherMsg = $('.gift-vouchers-removed-msg');
if ($giftVoucherMsg.length > 0) {
    toastMessageHelper.showNotification('', $giftVoucherMsg.val());
}

/**
 * Syncs checkbox checked state with the HTML checked attribute.
 * This fixes browser back navigation issues where the attribute exists but :checked returns false.
 *
 * @return {void}
 */
function syncCheckboxStates() {
    $('.toggle-pli-select').each(function () {
        var $checkbox = $(this);
        // Sync the property with the attribute
        if ($checkbox.attr('checked') === 'checked') {
            $checkbox.prop('checked', true);
        } else {
            $checkbox.prop('checked', false);
        }
    });
}

/**
 * Gets the cart count details from the DOM or returns default values.
 * @returns {Object} The cart count object.
 */
function getCartCount() {
    const countDom = $('.cart-count').data() || {
        instockCount: 0,
        nonserviceCount: 0,
        outofstockCount: 0,
        selectedCount: 0
    };

    return countDom;
}

/**
 * Sends an AJAX POST request to the specified URL with the given product details.
 *
 * @param {string} url - The URL to send the request to.
 * @param {Object} productDetails - The details of the product to send in the request.
 * @param {string} type - The type of operation, either 'select' or 'unselect', determining which container to append items to.
 * @return {void}
 */
function togglePLIsToProductList(url, productDetails) {
    $.spinner().start();
    $('body').trigger('cart:beforeUpdate');
    $.ajax({
        type: 'POST',
        url: url,
        data: JSON.stringify(productDetails),
        contentType: 'application/json',
        success: function (resp) {
            if (productDetails && productDetails.length) {
                $('#maincontent').trigger('cart:updateTotals', resp.basketModel);
            }
            $('#maincontent').trigger('cart:plicheckboxChange');
            window.location.reload();
        },
        error: function () {
            $.spinner().stop();
        }
    });
}

/**
 * Attaches a change event listener to elements with the class 'toggle-pli-select'.
 * When the checkbox is toggled, it retrieves the data-url from elements with the
 * class 'toggle-pli-unselect-url' and 'toggle-pli-select-url'. It also retrieves
 * the 'pid' and 'uuid' data from the checkbox.
 *
 * If the checkbox is checked, it calls the 'togglePLIsToProductList' function
 * with the 'PLsToPLIURL' and an array containing the data.
 *
 * If the checkbox is not checked, it calls the 'togglePLIsToProductList' function
 * with the 'PLIsToPLURL' and an array containing the data.
 *
 * Finally, it starts and stops a spinner.
 *
 * @return {void}
 */
function togglePLISelect() {
    $('body').on('change', '.toggle-pli-select', function () {
        var $checkbox = $(this);
        var data = {
            pid: $checkbox.data('pid'),
            uuid: $checkbox.data('uuid')
        };
        if ($checkbox.data('storeid')) {
            data.storeId = $checkbox.data('storeid');
            data.deliveryOption = $checkbox.data('deliveryoption');
        }

        const isPLISelected = $checkbox.is(':checked');
        if (isPLISelected) {
            togglePLIsToProductList(PLsToBasketURL, [data]);
        } else {
            togglePLIsToProductList(BasketToPLURL, [data]);
        }
    });
}

/**
 * Helper to toggle multiple PLIs at once.
 *
 * @param {string} selector - The selector for PLIs.
 * @param {boolean} checkedState - Whether to check or uncheck the PLIs.
 * @param {string} url - The endpoint to send the data to.
 */
function togglePLIs(selector, checkedState, url) {
    const data = [];
    const $pli = $(selector);

    // Apply checked state and build payload
    $pli.each(function (ind, el) {
        $(el).prop('checked', checkedState);
        data.push({ pid: $(el).data('pid'), uuid: $(el).data('uuid') });
    });

    togglePLIsToProductList(url, data);
}

/**
 * Toggles the selection of PLIs (Product Line Items) based on the state of the global toggle checkbox.
 *
 * @return {void} This function does not return anything.
 */
function togglePLIsSelect() {
    $('.global-toggle-pli-select').on('change', function (e) {
        e.preventDefault();
        const totalPLI = $enabledPLIs.length;
        const totalSeletedPLI = $checkedEnabledPLIs.length;

        if (totalPLI !== 0 && totalSeletedPLI > 0) {
            // Case: All selected → unselect them
            togglePLIs($checkedEnabledPLIs, false, BasketToPLURL);
        } else {
            // Case: Not all selected → select remaining
            togglePLIs($uncheckedEnabledPLIs, true, PLsToBasketURL);
        }
    });
}

/**
 * Attaches a click event handler to the '.global-delete-plis' element that triggers the deletion of selected product line items.
 * If no items are selected, displays a global toast message.
 *
 * @return {void} This function does not return anything.
 */
$('.global-delete-plis').on('click', function () {
    const selectedItems = $checkedEnabledPLIs;
    if (!selectedItems.length) {
        return;
    }

    const actionmsg = $('.global-delete-plis').data('actionmsg').replace('{0}', `${selectedItems.length} ${selectedItems.length > 1 ? 'items' : 'item'}`);
    $('#removeProductModal .delete-confirmation-header .modal-title').text(`Remove Item${selectedItems.length > 1 ? 's' : ''}`);
    $('#removeProductModal .modal-body .body-text').empty().text(`${actionmsg}`);
    $('#removeProductModal').data({ globalDelete: true });
    $('#removeProductModal').modal('show');
});

$('body').on('selectiveCheckout:nonServiceable', function (e, isDeliveryAvailable) {
    var data = [];

    if (isDeliveryAvailable) {
        $togglePLISelect.prop('disabled', false);
        $('#cart-global-check-box').prop('disabled', false);
    } else {
        $togglePLISelect.each(function (ind, el) {
            var $card = $(el).closest('.basket-line-items .card.product-info');

            if ($card.find('.non-serviceable-label').length > 0) {
                data.push({
                    pid: $(el).data('pid'),
                    uuid: $(el).data('uuid')
                });
            }
        });
        if (data.length > 0) {
            togglePLIsToProductList(BasketToPLURL, data);
        }

        $('.product-list-items .card.product-info').each(function () {
            var $card = $(this);
            if ($card.find('.non-serviceable-label').length > 0) {
                var $checkbox = $card.find('input[type="checkbox"]');
                $checkbox.prop('checked', false);
                $checkbox.prop('disabled', true);
            }
        });

        $('#cart-global-check-box').prop('disabled', true);
    }
    var CheckedProducts = $('.basket-line-items .card.product-info').length;
    // var unCheckedProducts = $('.product-list-items .card.product-info').length;
    // var nonServiceAbleProducts = $('.card.product-info .non-serviceable-label .success-message').length;
    // var serviceableProducts = $('.card.product-info:has(.non-serviceable-label:not(:has(.success-message)))').length;
    // var ineligibleProducts = $('.card.product-info:not(:has(.non-serviceable-label))').length;

    if (CheckedProducts > 0) {
        $('.proceed-to-checkout-btn').removeAttr('disabled');
    } else {
        $('.proceed-to-checkout-btn').attr('disabled', true);
    }
});

$(document).on('cart:moveToWishlist', function (e, data) {
    if (!data) return;
    const items = JSON.parse(data);
    $.spinner().start();
    var url = $('.move-plis-to-wishlist').data('actionurl');
    $.ajax({
        type: 'POST',
        url: url,
        data: data,
        contentType: 'application/json',
        success: function (resp) {
            var $wishlistBtn = $('.global-move-plis-to-wishlist');
            var actionmsg = 'Moved {0} to Wishlist';
            if ($wishlistBtn.length && $wishlistBtn.data('successmsg')) {
                actionmsg = $wishlistBtn.data('successmsg');
            }
            actionmsg = actionmsg.replace('{0}', `${items.length} ${items.length > 1 ? 'items' : 'item'}`);
            toastMessageHelper.showNotification('', actionmsg);
            if (resp.removedBasketItem && resp.basket) {
                $('#maincontent').trigger('cart:updateTotals', resp.basket);
            }
            $('#maincontent').trigger('cart:plicheckboxChange');
            $.spinner().stop();
            window.location.reload();
        },
        error: function () {
            $.spinner().stop();
            var $wishlistBtn = $('.global-move-plis-to-wishlist');
            var errorMsg = 'Unable to move {0} to wishlist';
            if ($wishlistBtn.length && $wishlistBtn.data('errormsg')) {
                errorMsg = $wishlistBtn.data('errormsg');
            }
            errorMsg = errorMsg.replace('{0}', `${items.length} ${items.length > 1 ? 'items' : 'item'}`);
            toastMessageHelper.showNotification('error', errorMsg);
        }
    });
});
$(document).on('click', '.global-move-plis-to-wishlist svg', function () {
    if ($('#isAuthenticated').val() !== 'true') {
        $('#ckc-login-modal').modal('show');

        var $wrap = $('.ckc-login-countrycode-drop-down');
        $wrap.find('.custom-option-value.active, .custom-option-value.selected').removeClass('active selected');
        var $defaultOption = $wrap.find('.custom-option-value[data-id="+91"]');
        $defaultOption.addClass('active selected');
        $wrap.find('.custom-drop-down-login .selected-value').text($defaultOption.data('id')).addClass('active');
        $('#loginInput').addClass('w-100 border-left border-1').removeClass('country-code-field');

        $('.country-select-wrap').addClass('d-none');
        $('#loginInput').addClass('w-100');
        $('.login-modal-missing-error, .login-modal-customer-exists-error, .login-modal-result, .login-mobile-country-miss-match-error, #register-form-modal, .ckc-password-register-content, .ckc-register-form-content').addClass('d-none');
    } else {
        var $currentlyChecked = $('.cartdetails .toggle-pli-select:checked:not(:disabled)');
        const selectedPLICount = $currentlyChecked.length;

        if (selectedPLICount === 0) {
            return;
        }

        var actionmsg = $(this).data('actionmsg').replace('{0}', `${selectedPLICount} ${selectedPLICount > 1 ? 'items' : 'item'}`);
        $('#addWishlistModal .modal-body .body-text').empty().text(actionmsg);
        $('#addWishlistModal').modal('show');
    }
});

$(document).on('click', '#cart-movetowishlist', function () {
    var data = [];
    var $currentlyChecked = $('.cartdetails .toggle-pli-select:checked:not(:disabled)');

    $currentlyChecked.each(function (ind, el) {
        data.push({
            pid: $(el).data('pid'),
            uuid: $(el).data('uuid'),
            quantity: $(el).data('quantity')
        });
    });

    if (data.length > 0) {
        $(document).trigger('cart:moveToWishlist', JSON.stringify(data));
    }
});

/**
 * Initializes the selective checkout functionality.
 *
 * @return {void}
 */
function init() {
    // Sync checkbox states on page load (fixes browser back navigation)
    syncCheckboxStates();

    $(document).on('cart:deleteMultiplePLI', function (e, data) {
        if (!data) return;

        var url = $('.global-delete-plis').data('actionurl');
        $.spinner().start();
        $.ajax({
            type: 'POST',
            url,
            data: data,
            contentType: 'application/json',
            success: function () {
                window.location.reload();
            },
            error: function () {
                window.location.reload();
            }
        });
    });

    $(document).on('cart:deleteMultipleProductlist', function (e, data) {
        if (!data) return;

        var url = $('.oos-removeItems').data('actionurl');
        $.spinner().start();
        $.ajax({
            type: 'POST',
            url,
            data: data,
            contentType: 'application/json',
            success: function () {
                $('.oos-checkout-products').remove();
                $('.cart-count').attr('data-outofstock-count', '0');
                window.location.reload();
            },
            error: function () {
                window.location.reload();
            }
        });
    });

    $('#maincontent').on('cart:plicheckboxChange', function () {
        var cartCount = getCartCount();
        cartCount.nonserviceCount = $('.non-deliverable-cart-product').length;
        cartCount.instockCount = $togglePLISelect.length;
        cartCount.selectedCount = $checkedEnabledPLIs.length;

        const totalSelectedPLI = parseInt(cartCount.selectedCount, 10);
        const totalPLI = parseInt(cartCount.instockCount, 10);
        const oosCount = parseInt(cartCount.outofstockCount, 10);

        $('.selected-item-count').text(totalSelectedPLI);
        let selectedCountHeading = $('.cart-select-items-heading .total-item-count');

        if (totalPLI === 0 && oosCount === 0) {
            $('.non-empty-cart-header').addClass('d-none');
            $('.cart-empty-page').removeClass('d-none');
            $('.mobile-order-summary').addClass('cart-empty');
        } else if (totalPLI === 0 && oosCount > 0) {
            $('.non-empty-cart-header').removeClass('d-none');
            $('.cart-empty-page, .in-stock-checkout-products').addClass('d-none');
            $('.mobile-order-summary').removeClass('cart-empty');
        } else {
            $('.in-stock-checkout-products, .non-empty-cart-header').removeClass('d-none');
            $('.cart-empty-page').addClass('d-none');
            $('.mobile-order-summary').removeClass('cart-empty');
        }

        if (totalSelectedPLI > 1) {
            selectedCountHeading.text(`/${totalPLI} Items selected`);
        } else {
            selectedCountHeading.text(`/${totalPLI} Item selected`);
        }

        if (totalSelectedPLI > 0) {
            $('.global-toggle-pli-select').prop('indeterminate', true);
            $('.global-toggle-pli-select').removeClass('unchecked').prop('checked', true).removeAttr('data-unchecked');
            $('.global-delete-plis').parent().removeClass('d-none');
        } else {
            $('.global-toggle-pli-select').prop('indeterminate', false);
            $('.global-toggle-pli-select').addClass('unchecked').prop('checked', false).attr('data-unchecked', 'true');
            $('.global-delete-plis').parent().addClass('d-none');
        }
    });
}

// $('.checkout-continue.checkout-btn a').on('click', function (e) {
//     var zeroSelectedMsg = $(this).data('min-selected-length');
//     var selectedItems = $checkedEnabledPLIs.length;

//     if (selectedItems === 0) {
//         e.preventDefault();
//         toastMessageHelper.showNotification('', zeroSelectedMsg);
//         // return false;
//     }
// });

module.exports = {
    init,
    togglePLISelect,
    togglePLIsSelect
};
