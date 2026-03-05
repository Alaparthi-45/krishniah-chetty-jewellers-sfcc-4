'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');
var serviceUrl = $('.cod-service-call').data('url');

/**
 * Processes COD payment
 */
function processCODPayment() {
    $.spinner().start();

    $.ajax({
        url: serviceUrl,
        type: 'POST',
        dataType: 'json',
        data: {
            gstinNumber: $('#gstinNumber').val() || ''
        },
        success: function (data) {
            $.spinner().stop();

            if (data.error) {
                if (data.missing && data.missing.length) {
                    $('body').trigger('checkout:validationError', [data]);
                }
                toastMessageHelper.showNotification('', data.errorMessage);

                // Redirect if cart error
                if (data.cartError && data.redirectUrl) {
                    window.location.href = data.redirectUrl;
                }

                return;
            }

            // Success - redirect to order confirmation
            if (data.continueUrl) {
                window.location.href = data.continueUrl;
            }
        },
        error: function (xhr, status, error) {
            $.spinner().stop();
            toastMessageHelper.showNotification('', error);
        }
    });
}

/**
 * Initialize COD payment handlers
 */

$('body').on('checkout:codPlaceOrder', function (e) {
    e.preventDefault();
    processCODPayment();
});
