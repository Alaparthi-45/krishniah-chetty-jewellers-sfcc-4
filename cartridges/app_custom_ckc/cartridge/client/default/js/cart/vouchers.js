'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

/**
 * refresh order summary
 */
$('#maincontent').on('cart:refreshCartSummary', function () {
    $.ajax({
        url: 'Cart-Summary',
        method: 'GET',
        success: function (html) {
            $('.totals .cart-summary-display').html(html);

            if ($('#cartVouchersModelSection').hasClass('show')) {
                $('.order-checkout, .cart-checkout-buttons').addClass('custom-zindex');
            }
            $.spinner().stop();
        }
    });
});

$('body').on('input', '#discountVoucherCode, #couponCode, #pgvCode', function () {
    var val = this.value;

    // Block all spaces completely
    if (/\s/.test(val)) {
        this.value = val.replace(/\s/g, '');
    }
});

module.exports = function () {
    $('body').on('click', '#cartVoucherSection', function () {
        $.spinner().start();
        var url = $(this).data('url');
        var cartVouchersErrorMsg = $(this).data('cart-vouchers-error-msg');
        if (!url) return;

        $.ajax({
            url: url,
            method: 'GET',
            dataType: 'html',
            success: function (html) {
                $('#cartVouchersModelSection').html(html);
                $('#cartVouchersModelSection').modal('show');
                $('.order-checkout, .cart-checkout-buttons').addClass('custom-zindex');
                $.spinner().stop();
            },
            error: function () {
                toastMessageHelper.showNotification(null, cartVouchersErrorMsg, 'cartVouchers');
                $.spinner().stop();
            }
        });
    });

    $('#cartVouchersModelSection').on('hidden.bs.modal', function () {
        $('.order-checkout, .cart-checkout-buttons').removeClass('custom-zindex');
    });

    // Handle Discount Voucher form submit via AJAX to avoid full page refresh
    $('body').on('submit', '#discountVoucherForm', function (e) {
        e.preventDefault();

        var $form = $(this);
        var actionUrl = $form.attr('action');
        var $submitBtn = $form.find('button[type="submit"]');
        var $missingError = $form.find('.discount-voucher-error');

        if (!actionUrl) {
            toastMessageHelper.showNotification(null, 'Missing action URL.', 'cartVouchers');
            return;
        }

        if ($('#discountVoucherCode').val().trim() === '') {
            $missingError.addClass('d-inline-block');
            return;
        }

        // Disable to prevent duplicate submits
        $submitBtn.prop('disabled', true);

        $.ajax({
            url: actionUrl,
            method: 'POST',
            data: $form.serialize(),
            dataType: 'json',
            success: function (resp) {
                if (resp.success) {
                    toastMessageHelper.showNotification(null, resp.message || 'Discount applied.', 'cartVouchers');
                    // var totalPriceText = $('.total-price').text().trim();
                    // var totalPrice = parseFloat(totalPriceText.replace(/[₹,]/g, ''));
                    // var newTotal = totalPrice - resp.voucherInfo.value;
                    // $('.total-price').text('₹' + newTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 }));
                    // Optionally refresh totals if basket info present
                    if (resp.discountVoucherDetails && resp.discountVoucherDetails.length > 0) {
                        $('.discount-discount-row.applied').empty();
                        $.each(resp.discountVoucherDetails, function (index, voucher) {
                            // Create main wrapper
                            var $voucherCard = $('<div>', {
                                class: 'discount-voucher-card',
                                'data-code': voucher.voucherID,
                                'data-adjid': voucher.adjustmentUUID
                            });

                            // Left section
                            var $voucherLeft = $('<div>', { class: 'voucher-left' })
                                .append('<div class="left-circle position-absolute"></div>')
                                .append('<div class="voucher-icon"><svg class="discount-voucher-icon" height="20" width="20"><use xlink:href="#vouchers-discount-icon"></use></svg></div>');

                            // Middle section
                            var $voucherMiddle = $('<div>', { class: 'voucher-middle' })
                                .append($('<p>', { class: 'voucher-code', text: voucher.voucherID }))
                                .append($('<p>', { class: 'voucher-label', text: 'Discount Voucher' }));

                            // Right section
                            var $voucherRight = $('<div>', { class: 'voucher-right' })
                                .append('<div class="right-circle position-absolute"></div>');

                            var $valueSection = $('<div>', { class: 'voucher-value-section' })
                                .append($('<p>', { class: 'voucher-value-label', text: 'Value' }))
                                .append($('<p>', { class: 'voucher-value', text: voucher.currencySymbol + voucher.value }));

                            var $removeButton = $('<button>', {
                                type: 'button',
                                class: 'voucher-remove remove-discount-voucher',
                                'data-code': voucher.voucherID,
                                'data-adjid': voucher.adjustmentUUID,
                                'data-remove-url': voucher.removeUrl || '/on/demandware.store/Sites-SiteGenesis-Site/default/Cart-RemoveDiscountVoucher',
                                html: `<svg class="tiles-close-icon d-lg-none" height="10" width="10"><use xlink:href="#discount-tiles-close-icon"></use></svg> <svg class="tiles-close-icon d-none d-lg-block" width="10" height="13">
                                        <use xlink:href="#discount-tiles-close-icon-lg"></use>
                                        </svg>`
                            });

                            $voucherRight.append($valueSection).append($removeButton);

                            // Build complete voucher card
                            $voucherCard.append($voucherLeft).append($voucherMiddle).append($voucherRight);

                            // Append to container
                            $('.discount-discount-row.applied').append($voucherCard);
                            $('#maincontent').trigger('cart:refreshCartSummary');
                            // Update total price
                            // $('.total-price').empty().text(voucher.lineItemTotalPrice);
                            /*
                            $('.order-summary-total.d-flex.justify-content-between').after(`
                                <div class="order-summary-item" id="voucher-${voucher.adjustmentUUID}">
                                    <span class="col-8 label p-0">
                                        Product Price Adjustment<sup class="summary-prefix">™</sup><br>
                                        <p class="sub-label m-0">Plan No: ${voucher.voucherID}</p>
                                    </span>
                                    <span class="col-4 value p-0">${voucher.lineItemTotalPrice}</span>
                                </div>
                            `);
                            */
                        });
                    }
                    // Clear the input field after successful voucher apply
                    $('#discountVoucherCode').val('');
                    $missingError.removeClass('d-inline-block');
                } else {
                    var msg = (resp && (resp.message || resp.errorMessage)) || 'Unable to apply discount.';
                    toastMessageHelper.showNotification(null, msg, 'cartVouchers');
                }
            },
            error: function (error) {
                var msg = 'Voucher already applied';
                try {
                    var json = error.responseJSON;
                    if (json && (json.message || json.errorMessage)) {
                        msg = json.message || json.errorMessage;
                    }
                } catch (e2) { /* swallow */ }
                toastMessageHelper.showNotification(null, msg, 'cartVouchers');
            },
            complete: function () {
                $submitBtn.prop('disabled', false);
            }
        });
    });

    // Remove discount voucher handler
    $('body').on('click', '.remove-discount-voucher', function () {
        var $btn = $(this);
        var removeUrl = $btn.data('remove-url');
        var adjID = $btn.data('adjid');
        var voucherCode = $btn.data('code');
        if (!removeUrl || !adjID || !voucherCode) {
            toastMessageHelper.showNotification(null, 'Missing voucher identifiers.', 'cartVouchers');
            return;
        }
        $btn.prop('disabled', true);
        $.ajax({
            url: removeUrl,
            method: 'POST',
            dataType: 'json',
            data: { adjID: adjID, voucherCode: voucherCode },
            success: function (resp) {
                if (resp.result && resp.result.success) {
                    toastMessageHelper.showNotification(null, resp.result.message || 'Voucher removed.', 'cartVouchers');
                    // Find and remove the card
                    // $('.discount-discount-row.applied .discount-voucher-card').each(function () { // Future update: replace this with individual adjID-based card removal.
                    //     var $card = $(this);
                    //     if ($card.data('adjid') === adjID) {
                    //         $card.fadeOut(200, function () {
                    //             $card.remove();
                    //             $(`#voucher-${adjID}`).remove();

                    //             // Update total price after removal
                    //             // $('.total-price').empty().text(resp.totalProductValue);
                    //         });
                    //     }
                    // });

                    $('.discount-discount-row.applied .discount-voucher-card').fadeOut(200, function () {
                        $(this).remove();
                    });

                    $('.prepaid-gift-discount-row.applied .discount-voucher-card').fadeOut(200, function () {
                        $(this).remove();
                    });

                    // Remove promo code cards from the UI to keep in sync with backend
                    $('.coupon-discount-row.applied .discount-voucher-card').fadeOut(200, function () {
                        $(this).remove();
                    });

                    $('#maincontent').trigger('cart:resetLoyalityPoints', resp.basketModel);
                    $('#maincontent').trigger('cart:refreshCartSummary');
                    $('.redeemed-section, .protection-plan .benefits').removeClass('d-flex').addClass('d-none');
                    $('.redeem-btn').removeClass('d-none').prop('disabled', true);
                    $('.benefit-box').removeClass('selected');
                    $('.my-day-remove-btn').trigger('click');
                } else {
                    var msg = resp.result && resp.result.message ? resp.result.message : 'Failed to remove voucher.';
                    toastMessageHelper.showNotification(null, msg, 'cartVouchers');
                }
            },
            error: function () {
                toastMessageHelper.showNotification(null, 'Error removing voucher.', 'cartVouchers');
            },
            complete: function () {
                $btn.prop('disabled', false);
            }
        });
    });
};
