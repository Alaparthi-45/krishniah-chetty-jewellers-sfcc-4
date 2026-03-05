'use strict';

/**
 * Validates the `#paying-amount` input field by enforcing numeric-only input,
 * ensuring a value is provided, and checking that the value is greater than zero.
 * Error messages are read from the field's `data-required-msg` and `data-zero-msg`
 * attributes and displayed in `#paying-amount-error`.
 *
 * @function validatePayingAmount
 * @returns {boolean} Returns `true` when the input is valid; otherwise returns `false`
 * and displays the corresponding validation message.
 */
function validatePayingAmount() {
    var $field = $('#paying-amount');
    var $error = $('#paying-amount-error');

    var value = $field.val();
    var isValid = true;
    var errorMsg = '';

    // Get messages from data attributes
    var requiredMsg = $field.attr('data-required-msg');
    var zeroMsg = $field.attr('data-zero-msg');

    // Digits-only enforcement (replace non-digits with '')
    var cleanedValue = value.replace(/[^0-9]/g, '');
    if (cleanedValue !== value) {
        $field.val(cleanedValue);
    }
    value = cleanedValue;

    // Required validation
    if (!value) {
        isValid = false;
        errorMsg = requiredMsg;
    }

    // Must be greater than 0
    if (isValid && parseInt(value, 10) <= 0) {
        isValid = false;
        errorMsg = zeroMsg;
    }

    // Show / Hide error
    if (!isValid) {
        $error.text(errorMsg).show();
        return false;
    }

    $error.hide().text('');
    return true;
}

$('body').on('input blur', '#paying-amount', validatePayingAmount);

$('body').on('click', '.bill-paynow-link', function (e) {
    e.preventDefault();

    var $this = $(this);
    var orderNo = $this.data('order-no');
    var dueAmount = $this.data('dueamount');
    var adavanceAmount = $this.data('adavanceamount');
    var orderDate = $this.data('orderdate');
    var serviceName = $this.data('servicename');
    var url = $this.data('url');
    $('#paying-amount').val('');
    $('#paying-amount-error').hide().text('');

    if (!orderNo) {
        return;
    }

    var $modal = $('#inspection-bill-payment-modal');
    var $paymentBtn = $modal.find('.make-payment-btn');

    $paymentBtn.attr('data-order-no', orderNo);
    $paymentBtn.attr('data-dueamount', dueAmount);
    $paymentBtn.attr('data-adavanceamount', adavanceAmount);
    $paymentBtn.attr('data-orderdate', orderDate);
    $paymentBtn.attr('data-servicename', serviceName);
    $paymentBtn.attr('data-url', url);

    $modal.modal('show');
});

$('body').on('click', '#inspection-bill-payment-modal .make-payment-btn', function (e) {
    e.preventDefault();
    var $this = $(this);
    var orderNo = $this.attr('data-order-no');
    var dueAmount = $('#paying-amount').val();
    var adavanceAmount = $this.attr('data-adavanceamount');
    var orderDate = $this.attr('data-orderdate');
    var serviceName = $this.attr('data-servicename');
    var url = $this.attr('data-url');

    if (!validatePayingAmount() || !orderNo || !url) {
        return;
    }

    $.spinner().start();
    $.ajax({
        url: url,
        type: 'POST',
        dataType: 'json',
        data: {
            orderNo: orderNo,
            dueAmount: dueAmount,
            orderDate: orderDate,
            adavanceAmount: adavanceAmount,
            serviceName: serviceName
        },
        success: function (data) {
            $.spinner().stop();
            if (data && data.error) {
                return;
            }
            if (data && data.success) {
                $('body').trigger('checkout:razorpaycheckout');
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});
