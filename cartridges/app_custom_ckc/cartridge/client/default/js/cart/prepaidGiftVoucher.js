'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

$(document).ready(function () {
    // Toggle PGV form
    $('.prepaid-gift-voucher-title').click(function (e) {
        e.preventDefault();
        $('.prepaid-gift-voucher-form').toggle();
    });

    // Submit PGV form
    $('body').on('submit', '.prepaid-gift-voucher-form', function (e) {
        e.preventDefault();

        var $form = $(this);
        var $button = $form.find('.prepaid-gift-voucher-btn');
        var $messageContainer = $form.find('.pgv-message-container');
        var $missingError = $form.find('.pgv-missing-error');

        if ($('#pgvCode').val().trim() === '') {
            $missingError.addClass('d-inline-block');
            return;
        }

        $messageContainer.removeClass('text-success text-danger').text('');
        $button.prop('disabled', true);

        $.ajax({
            url: $form.attr('action'),
            type: $form.attr('method') || 'POST',
            data: $form.serialize(),
            success: function (response) {
                if (response.success) {
                    $('.prepaid-gift-voucher .prepaid-gift-voucher-amount').text(response.totalPrepaidVoucherAmountApplied);
                    $('.checktotal .grand-total').text(response.basketTotalAfterVoucher);

                    if (response.prepaidVoucherDetails && response.prepaidVoucherDetails.length > 0) {
                        $('.prepaid-gift-discount-row.applied').empty();
                        $.each(response.prepaidVoucherDetails, function (index, voucher) {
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
                                .append($('<p>', { class: 'voucher-label', text: 'PREPAID GIFT VOUCHER' }));

                            // Right section
                            var $voucherRight = $('<div>', { class: 'voucher-right' })
                                .append('<div class="right-circle position-absolute"></div>');

                            var $valueSection = $('<div>', { class: 'voucher-value-section' })
                                .append($('<p>', { class: 'voucher-value-label', text: 'Value' }))
                                .append($('<p>', { class: 'voucher-value', text: voucher.currencySymbol + voucher.value }));

                            var $removeButton = $('<button>', {
                                type: 'button',
                                class: 'voucher-remove remove-prepaid-voucher',
                                'data-code': voucher.voucherID,
                                'data-adjid': voucher.adjustmentUUID,
                                'data-remove-url': voucher.removeUrl || '/on/demandware.store/Sites-SiteGenesis-Site/default/Cart-RemovePrepaidVoucher',
                                html: `<svg class="tiles-close-icon d-lg-none" height="10" width="10"><use xlink:href="#discount-tiles-close-icon"></use></svg> <svg class="tiles-close-icon d-none d-lg-block" width="10" height="13">
                                        <use xlink:href="#discount-tiles-close-icon-lg"></use>
                                        </svg>`
                            });

                            $voucherRight.append($valueSection).append($removeButton);

                            // Build complete voucher card
                            $voucherCard.append($voucherLeft).append($voucherMiddle).append($voucherRight);

                            // Append to container
                            $('.prepaid-gift-discount-row.applied').append($voucherCard);
                        });
                    }
                    $('#maincontent').trigger('cart:refreshCartSummary');
                    // Clear the input field after successful voucher apply
                    $('#pgvCode').val('');
                    $missingError.removeClass('d-inline-block');
                }

                $button.prop('disabled', false);

                // Show toast
                if (response.success) {
                    toastMessageHelper.showNotification('success', response.message || '');
                } else {
                    toastMessageHelper.showNotification('error', response.message || '');
                }
            },
            error: function () {
                $button.prop('disabled', false);
                toastMessageHelper.showNotification('error', 'Something went wrong. Please try again.');
            }
        });
    });

    // Remove prepaid gift voucher handler
    $('body').on('click', '.remove-prepaid-voucher', function () {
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
                if (resp.response && resp.response.success) {
                    toastMessageHelper.showNotification(null, resp.response.message || 'Voucher removed.', 'cartVouchers');
                    // Find and remove the card
                    // $('.prepaid-gift-discount-row.applied .discount-voucher-card').each(function () { // Future update: replace this with individual adjID-based card removal.
                    //     var $card = $(this);
                    //     if ($card.data('adjid') === adjID) {
                    //         $card.fadeOut(200, function () {
                    //             $card.remove();
                    //             $(`#voucher-${adjID}`).remove();

                    //             // Update total price after removal
                    //             // $('.total-price').empty().text(resp.totalProductValue);
                    //         });
                    //     }
                    //     $('.redeemed-section').removeClass('d-flex').addClass('d-none');
                    //     $('.redeem-btn').removeClass('d-none').prop('disabled', true);
                    //     $('.benefit-box ').removeClass('selected');
                    // });

                    $('.prepaid-gift-discount-row.applied .discount-voucher-card').fadeOut(200, function () {
                        $(this).remove();
                    });

                    $('.discount-discount-row.applied .discount-voucher-card').fadeOut(200, function () {
                        $(this).remove();
                    });

                    $('.coupon-discount-row.applied .discount-voucher-card').fadeOut(200, function () {
                        $(this).remove();
                    });

                    $('.redeemed-section').removeClass('d-flex').addClass('d-none');
                    $('.redeem-btn').removeClass('d-none').prop('disabled', true);
                    $('.benefit-box ').removeClass('selected');

                    // hide remove button and show apply button for MyDay voucher
                    $('.my-day-remove-btn').addClass('d-none');
                    $('.my-day-add-btn').removeClass('d-none');

                    $('#maincontent').trigger('cart:resetLoyalityPoints', resp.basketModel);
                } else {
                    var msg = resp.response && resp.response.message ? resp.response.message : 'Failed to remove voucher.';
                    toastMessageHelper.showNotification(null, msg, 'cartVouchers');
                }
                $('#maincontent').trigger('cart:refreshCartSummary');
            },
            error: function () {
                toastMessageHelper.showNotification(null, 'Error removing voucher.', 'cartVouchers');
            },
            complete: function () {
                $btn.prop('disabled', false);
            }
        });
    });

    // Open remove PGV modal
    // $('body').on('click', '.remove-prepaid-voucher', function () {
    //     var voucherNumber = $(this).data('voucher');
    //     $('#removePgvModal').modal('show');
    //     $('.pgv-to-remove').text('Voucher: ' + voucherNumber);
    //     $('.confirm-remove-pgv').data('voucher', voucherNumber);
    // });

    // Confirm remove PGV
    // $('body').on('click', '.confirm-remove-pgv', function () {
    //     var url = $(this).data('action');
    //     var voucherNumber = $(this).data('voucher');

    //     $.ajax({
    //         url: url,
    //         type: 'POST',
    //         data: { voucherNumber: voucherNumber },
    //         success: function (response) {
    //             if (response.success) {
    //                 window.location.reload();
    //             } else {
    //                 toastMessageHelper.showNotification('error', response.message || '');
    //             }
    //         },
    //         error: function () {
    //             toastMessageHelper.showNotification('error', 'Error removing prepaid voucher.');
    //         }
    //     });
    // });
});
