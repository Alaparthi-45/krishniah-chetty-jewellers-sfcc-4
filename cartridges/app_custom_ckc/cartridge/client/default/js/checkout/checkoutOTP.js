'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

var otpTimer;

/**
 * Formats seconds as mm:ss.
 * @param {number} totalSeconds - Total seconds remaining.
 * @returns {string} Formatted time string in mm:ss format.
 */
function formatTimeMMSS(totalSeconds) {
    var safeSeconds = Math.max(0, parseInt(totalSeconds, 10) || 0);
    var min = Math.floor(safeSeconds / 60);
    var sec = safeSeconds % 60;
    return (min < 10 ? '0' + min : String(min)) + ':' + (sec < 10 ? '0' + sec : String(sec));
}

/**
 * Starts the OTP timer.
 * @returns {void} No return value.
 */
function startOtpTimer() {
    var defaultDuration = 4 * 60 + 59; // Align with login modal default
    var configuredDurationRaw = parseInt($('#checkoutOtpTimerReset').data('otp-timer'), 10); // otptimelimit (ms)
    var configuredDurationSeconds = null;
    if (configuredDurationRaw > 0) {
        configuredDurationSeconds = configuredDurationRaw;
        if (configuredDurationRaw >= 1000) {
            configuredDurationSeconds = Math.floor(configuredDurationRaw / 1000);
        }
    }
    var duration = (configuredDurationSeconds && configuredDurationSeconds > 0) ? configuredDurationSeconds : defaultDuration;
    var endTime = Date.now() + duration * 1000;
    $('#checkoutOtpTimerReset').removeClass('d-none');
    $('#checkout-reset-otp-container').addClass('d-none');

    clearInterval(otpTimer);

    /**
     * Updates the checkout OTP countdown display.
     * @returns {void} No return value.
     */
    function updateDisplay() {
        var remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        $('#checkoutOtpTimerReset').text('Resend OTP in ' + formatTimeMMSS(remaining));
        if (remaining <= 0) {
            clearInterval(otpTimer);
            $('#checkoutOtpTimerReset').addClass('d-none');
            $('#checkout-reset-otp-container').removeClass('d-none');
        }
    }

    updateDisplay();
    otpTimer = setInterval(updateDisplay, 1000);
}

/**
 * Initializes OTP input fields
 */
function initializeOTPInputs() {
    // Clear inputs
    $('.otp-input').val('');
    $('#checkoutOtpHidden').val('');

    $('.otp-input').off('keyup').on('keyup', function (e) {
        var key = e.which || e.keyCode;
        var $this = $(this);

        if (key === 8 || key === 46) { // Backspace or Delete
            $this.parent().prev().find('.otp-input').focus();
        } else if ($this.val().length === 1) {
            $this.parent().next().find('.otp-input').focus();
        }

        var otp = '';
        $('#checkout-otp-verification-form .otp-input').each(function () {
            otp += $(this).val();
        });
        $('#checkoutOtpHidden').val(otp);
    });
}

$('#ckc-checkout-otp-modal').on('shown.bs.modal', function () {
    const otpInput = $('#checkoutOtpInput1');

    const tryFocus = () => {
        if (otpInput.is(':visible')) {
            otpInput.focus();
        }
    };

    // If modal has a fade animation, wait for it to finish
    $('#ckc-checkout-otp-modal .modal-dialog').one('transitionend', tryFocus);
    tryFocus();
});

/**
 * Initiates OTP generation
 */
function initiateOTP() {
    var $otpUrls = $('#otp-urls');
    var urls = {
        generate: $otpUrls.data('generate')
    };

    var failSendOtp = $otpUrls.data('otp-fail');
    var errorSendOtp = $otpUrls.data('otp-error');

    $.ajax({
        url: urls.generate,
        method: 'POST',
        success: function (data) {
            if (data.success) {
                $('#ckc-checkout-otp-modal').modal('show');
                $('.ckc-reset-otp-missing-error').addClass('d-none');
                $('.reset-error-otp-message').addClass('d-none');
                startOtpTimer();
                initializeOTPInputs();
            } else {
                toastMessageHelper.showNotification(data.error || failSendOtp);
            }
        },
        error: function () {
            toastMessageHelper.showNotification(errorSendOtp);
        }
    });
}

// Listen for successful shipping validation before showing OTP
$('body').on('checkout:shippingValidated', function () {
    var isOtpRequired = $('#otp-urls').data('otp-required');
    var isOtpValidated = $('.submit-shipping').data('otp-validated');
    if (isOtpRequired && !isOtpValidated) {
        initiateOTP();
    }
});

$(document).ready(function () {
    var $otpUrls = $('#otp-urls');
    var urls = {
        verify: $otpUrls.data('verify'),
        resend: $otpUrls.data('resend')
    };
    var failSendOtp = $otpUrls.data('otp-fail');

    // Handle OTP Submit
    $('#checkout-otp-verification-form').on('submit', function (e) {
        e.preventDefault();
        var otp = $('#checkoutOtpHidden').val();

        if (otp.length !== 6) {
            $('#checkout-error-otp-message').addClass('d-none');
            $('.ckc-reset-otp-missing-error').removeClass('d-none');
            return;
        }

        $('.ckc-reset-otp-missing-error').addClass('d-none');

        $.ajax({
            url: urls.verify,
            method: 'POST',
            data: { otp: otp },
            success: function (data) {
                if (data.success) {
                    $('#ckc-checkout-otp-modal').modal('hide');
                    // Set flag and trigger next stage
                    $('.submit-shipping').data('otp-validated', true);
                    // Trigger the next stage transition
                    $('.next-step-button .submit-shipping').trigger('click');
                } else {
                    $('#checkout-error-otp-message').removeClass('d-none');
                }
            },
            error: function () {
                $('#checkout-error-otp-message').removeClass('d-none').text('Verification failed');
            }
        });
    });

    // Handle Resend
    $('#checkout-reset-otp-container').on('click', function () {
        $.ajax({
            url: urls.resend,
            method: 'POST',
            success: function (data) {
                if (data.success) {
                    startOtpTimer();
                    $('#checkout-error-otp-message').addClass('d-none');
                } else {
                    toastMessageHelper.showNotification(data.error || failSendOtp);
                }
            }
        });
    });
});
