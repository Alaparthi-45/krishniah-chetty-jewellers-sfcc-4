'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

/**
 * Toggle discount percentage badges in cart based on combined state
 * Hide only when BOTH RPP and Loyalty are applied; otherwise show where available
 *
 * @param {boolean} rppApplied - Whether Rate Protection Plan is applied on basket
 * @param {boolean} loyaltyApplied - Whether Loyalty redemption is applied on basket
 */
function toggleDiscountPercentageUI(rppApplied) {
    var shouldHide = Boolean(rppApplied);
    if (shouldHide) {
        // Hide discount percentage across all cart items when RPP is applied
        $('.product-info .discount-price').addClass('d-none').removeClass('d-inline-flex');
    } else {
        // Show discount percentage when available, regardless of off-text content
        $('.product-info .discount-price').removeClass('d-none').addClass('d-inline-flex');
    }
}

$(document).on('submit', '.lp-controls', function (e) {
    e.preventDefault();
    var $btn = $(this).find('.btn-redeem');
    $btn.trigger('click');
});

$('.lp-input').on('input', function () {
    var sanitized = $(this).val().replace(/^0+|\D+/g, ''); // Remove leading zeros & all non-digits
    $(this).val(sanitized);
    var points = parseInt($(this).val(), 10) || 0;
    var $section = $(this).closest('.loyalty-section');

    if (points > 0) {
        $section.find('.btn-redeem').prop('disabled', false);
    } else {
        $section.find('.btn-redeem').prop('disabled', true);
    }
});

$('#maincontent').on('cart:resetLoyalityPoints', function (e, data) {
    var $section = $('.loyalty-section');
    var $btn = $('.btn-redeem');
    var $input = $section.find('.lp-input');

    $section.find('.points-applied').addClass('d-none');
    $section.find('.points-not-applied').removeClass('d-none');
    $btn.text($btn.attr('data-apply-label'));
    $input.prop('readonly', false).val('');
    $section.removeClass('applied');
    $btn.prop('disabled', true);
    // Update available points on both entities if present
    var pointsCKCJ = data.loyalityPointsCkcj;
    var pointsCKCS = data.loyalityPointsCkcs;

    $('.available-points.CKCJ').text(pointsCKCJ);
    $('.available-points.CKCS').text(pointsCKCS);
});

$(document).on('click', '.btn-redeem', function (e) {
    e.preventDefault();

    var $btn = $(this);
    var $section = $btn.closest('.loyalty-section');

    // Data bindings
    var pliId = $section.data('pli-uuid');
    var entity = $section.data('entity');
    var $input = $section.find('.lp-input');
    var $error = $section.find('.invalid-feedback');
    var applyurl = $section.data('apply-url');
    var removeurl = $section.data('remove-url');

    $error.hide().text('');
    $('body').trigger('cart:beforeUpdate');
    $.spinner().start();
    /**
     * Case 1: REMOVE points
     */
    if ($btn.text().trim().toLowerCase() === 'remove') {
        $.ajax({
            url: removeurl, // adapt if needed
            method: 'POST',
            success: function (resp) {
                if (resp && resp.success) {
                    $('#maincontent').trigger('cart:updateTotals', resp.basketModel);
                    $('#maincontent').trigger('cart:refreshCartSummary');
                    $('#maincontent').trigger('cart:resetLoyalityPoints', resp.basketModel);
                    $('#maincontent').trigger('cart:resetRPPUI');
                    // Ensure discount badges are visible again when loyalty is removed
                    if (resp.basketModel && resp.basketModel.items) {
                        resp.basketModel.items.forEach(function (item) {
                            var $itemContainer = $('.line-item-total-' + item.UUID);
                            var $offText = $itemContainer.find('.off-text');
                            var $discountPrice = $itemContainer.find('.discount-price');

                            if (item.priceTotal && item.priceTotal.percentage && Number(item.priceTotal.percentage) > 0) {
                                $offText.text(item.priceTotal.percentage + '% OFF');
                                $offText.removeClass('d-none').show();
                                $discountPrice.removeClass('d-none').addClass('d-inline-flex');
                            }
                        });
                    }
                    // If there is a cart summary discount row, ensure it is shown
                    $('.cart-summary .order-discount, .cart-summary .discount-row').removeClass('d-none');
                    $.spinner().stop();
                } else {
                    $.spinner().stop();
                    $error.text(resp.message).show();
                }
            },
            error: function () {
                // TODO: error scenario
                $error.text('Server error while removing points').show();
            }
        });
        return;
    }

    /**
     * Case 2: APPLY points
     */
    var points = Number($input.val());
    // Call server to apply points
    $.ajax({
        url: applyurl,
        method: 'POST',
        data: {
            productLineItemID: pliId,
            points: points
        },
        success: function (resp) {
            if (resp && resp.success) {
                // Update UI
                $section.find('.points-applied').removeClass('d-none');
                $section.find('.points-not-applied').addClass('d-none');

                $btn.text($btn.attr('data-remove-label'));
                $input.prop('readonly', true);
                $section.addClass('applied');

                // Update available points across entity
                var remaining = resp.loyaltyAvailablePoints;

                $('.loyalty-section[data-entity="' + entity + '"]').each(function () {
                    $(this).find('.available-points').text(remaining);
                    $('#maincontent').trigger('cart:updateTotals', resp.basketModel);
                    $('#maincontent').trigger('cart:refreshCartSummary');
                });
                // Hide or show discount percentage based on combined RPP + Loyalty state
                toggleDiscountPercentageUI(
                    resp && resp.basketModel && resp.basketModel.rppApplied
                );
                $.spinner().stop();
            } else if (resp.errorType === 'toast_msg') {
                $.spinner().stop();
                toastMessageHelper.showNotification('', resp.message);
            } else if (resp.errorType === 'normal_error') {
                $.spinner().stop();
                $error.text(resp.message).show();
            } else {
                // TODO: CAPTURE ANY OTHER ERROR
                $.spinner().stop();
                toastMessageHelper.showNotification('', resp.message);
            }
        },
        error: function () {
            // TODO: error scenario
            $error.text('Server error while applying points').show();
        }
    });
});

/**
 * Reposition the loyalty section based on viewport
 * - Mobile (<1023px): place after `.cart-item-details`
 * - Desktop (>=1023px): place inside `.item-info`
 */
function moveLoyaltySection() {
    $('.product-info').each(function () {
        var $card = $(this);
        var $loyalty = $card.find('.loyalty-section');
        var $target;

        if ($(window).width() < 1023) {
            // move outside item-info for mobile
            $target = $card.find('.cart-item-details');

            // Check if loyalty is already after the target
            if (!$loyalty.next().is($target) && !$target.next().is($loyalty)) {
                $loyalty.insertAfter($target);
            }
        } else {
            // move back inside item-info for desktop
            $target = $card.find('.item-info');

            // Check if loyalty is already inside .item-info
            if ($loyalty.parent()[0] !== $target[0]) {
                $loyalty.appendTo($target);
            }
        }
    });
}

// Run on page load
moveLoyaltySection();

// Run on window resize
$(window).resize(function () {
    moveLoyaltySection();
});
