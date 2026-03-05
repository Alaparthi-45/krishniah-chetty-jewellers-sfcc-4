'use strict';

/**
 * Initialize COD payment handlers
 */

var $submitPayment = $('.submit-payment');

$(document).on('click', '.submit-payment', function (e) {
    e.preventDefault();
    var grandTotalValue = parseFloat($('#grandTotalValue').val());
    var prepaidVoucherApplied = $('#prepaidVoucherApplied').val() === 'true';

    if (grandTotalValue === 0 && prepaidVoucherApplied) {
        $('body').trigger('checkout:zeroAmountPrepaidVoucherPlaceOrder');
        return;
    }

    var selected = $('input[name="paymentOption"]:checked').val();

    if (selected === 'RAZORPAY') {
        $('body').trigger('checkout:razorpaycheckout');
    } else if (selected === 'COD') {
        $('body').trigger('checkout:codPlaceOrder');
    }
});

$('body').on('checkout:zeroAmountPrepaidVoucherPlaceOrder', function () {
    var url = $('#zeroAmountPrepaidVoucherPlaceOrderUrl').val();
    $.spinner().start();
    $.ajax({
        url: url,
        method: 'POST',
        success: function (data) {
            $.spinner().stop();
            if (data.error) {
                if (data.cartError) {
                    window.location.href = data.redirectUrl;
                } else if ($('.error-message').length) {
                    $('.error-message').text(data.errorMessage).show();
                }
            } else {
                window.location.href = data.continueUrl;
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

$('input[type="radio"][name="paymentOption"]').on('change', function () {
    var selectedVal = $(this).val();
    if (selectedVal === 'RAZORPAY') {
        $submitPayment.text($submitPayment.data('razorpay-label'));
    } else if (selectedVal === 'COD') {
        $submitPayment.text($submitPayment.data('cod-label'));
    }

    // Apply/remove COD charges on selection change
    var codChargeUrl = $('.cod-charge-service-call').data('url');
    if (!codChargeUrl) {
        return;
    }

    $.spinner().start();
    $.ajax({
        url: codChargeUrl,
        method: 'POST',
        dataType: 'json',
        data: {
            paymentOption: selectedVal,
            csrf_token: $('input[name="csrf_token"]').val()
        },
        success: function (data) {
            if (data && data.cartError && data.redirectUrl) {
                window.location.href = data.redirectUrl;
                return;
            }

            if (data && typeof data.grandTotalNumeric !== 'undefined') {
                $('#grandTotalValue').val(data.grandTotalNumeric);
            }
            if (data && typeof data.grandTotal !== 'undefined') {
                $('.checkout-timer-parent .locker-content .price-content span').text(data.grandTotal);
            }
            if (data && typeof data.prepaidVoucherApplied !== 'undefined') {
                $('#prepaidVoucherApplied').val(String(data.prepaidVoucherApplied));
            }

            $('#maincontent').trigger('cart:refreshCartSummary');
        }
    });
});

// Initial sync (in case COD is preselected)
$(function () {
    var $selected = $('input[type="radio"][name="paymentOption"]:checked');
    if ($selected.length) {
        $selected.trigger('change');
    }
});

var $termsConsent = $('.terms-consent');
var $termsCheckbox = $('#terms-consent-checkbox');
var termsUrl = $termsCheckbox.data('terms-url');

/**
 * Updates the terms consent flag in session via AJAX.
 *
 * @param {boolean} accepted - True to set consent, false to unset consent.
 * @param {Function} [onSuccess] - Callback executed when server responds with success.
 * @returns {void}
 */
function updateTermsSession(accepted, onSuccess) {
    $.spinner().start();

    $.ajax({
        url: termsUrl,
        method: 'POST',
        data: {
            accepted: accepted
        },
        success: function (response) {
            $.spinner().stop();

            if (!response || !response.success) {
                return;
            }

            if (typeof onSuccess === 'function') {
                onSuccess(response);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
}

$termsConsent.on('click', function (e) {
    e.preventDefault();

    // If already accepted -> user is trying to uncheck
    if ($termsCheckbox.prop('checked')) {
        updateTermsSession(false, function () {
            $termsCheckbox.prop('checked', false);
        });
        return;
    }

    // Not accepted -> open modal
    $('#terms-modal').modal('show');
});

$('#agree-btn').on('click', function () {
    updateTermsSession(true, function () {
        $termsCheckbox.prop('checked', true);
        $('.terms-consent .invalid-feedback').removeClass('d-block');
        $('#terms-modal').modal('hide');
    });
});

/**
 * Clears all checkout validation UI errors (terms, GSTN, PAN/Form60).
 * Removes `.is-invalid` and hides any `.invalid-feedback` messages.
 *
 * @returns {void}
 */
function clearCheckoutValidationErrors() {
    // Terms
    $('.terms-consent .invalid-feedback').removeClass('d-block');

    // GSTN
    $('#gstn-form .invalid-feedback').removeClass('d-block').text('');
    $('#gstn-form .is-invalid').removeClass('is-invalid');

    // PAN / FORM60
    $('.pan-block .invalid-feedback, .form60-block .invalid-feedback').removeClass('d-block').text('');
}

/**
 * Smooth-scrolls the page to the given jQuery element.
 *
 * @param {jQuery} $el - Target element to scroll to.
 * @returns {void}
 */
function scrollToSection($el) {
    if (!$el || !$el.length) return;

    $('html, body').animate({
        scrollTop: $el.offset().top - 120
    }, 400);
}

$('body').on('checkout:validationError', function (e, data) {
    clearCheckoutValidationErrors();

    var missing = (data && data.missing) ? data.missing : [];
    var firstTarget = null;

    // 1) PAN / FORM60
    if (missing.indexOf('panOrForm60') > -1) {
        var $panForm = $('#pan-n-form60-verificarion-form');
        var selected = $('input[name="panOption"]:checked').val();

        if (selected === 'PAN') {
            $('#panHolderName, #panNumber, .pan-file-input').addClass('is-invalid');
            $('.pan-block .invalid-feedback').addClass('d-block').text($panForm.data('pan-mandatory'));
        } else if (selected === 'FORM60') {
            $('.form60-block .invalid-feedback').addClass('d-block').text($panForm.data('form60-mandatory'));
        }

        firstTarget = firstTarget || $panForm;
    }

    // 2) Terms
    if (missing.indexOf('terms') > -1) {
        var $termsSection = $('.terms-and-conditions').first();
        if (!$termsSection.length) $termsSection = $('.terms-consent');

        $('.terms-consent .invalid-feedback').addClass('d-block');

        firstTarget = firstTarget || $termsSection;
    }

    // 3) GSTN
    if (missing.indexOf('gstn') > -1) {
        var $gstnSection = $('#gstn-form');
        $gstnSection.find('.invalid-feedback').addClass('d-block').text($gstnSection.data('required-field'));

        // adjust selector to your input id/name
        $gstnSection.find('input[name="gstinNumber"], #gstinNumber').addClass('is-invalid');

        firstTarget = firstTarget || $gstnSection;
    }

    scrollToSection(firstTarget);
});
