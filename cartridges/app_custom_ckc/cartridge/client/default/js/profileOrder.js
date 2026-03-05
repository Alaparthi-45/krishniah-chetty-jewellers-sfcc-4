'use strict';

var toastMessageHelper = require('./utils/toastMessageHelper');

/**
 * Validates the `#showroom-paying-amount` input field by enforcing numeric-only input,
 * ensuring a value is provided, and checking that the value is greater than zero.
 * Error messages are read from the field's `data-required-msg` and `data-zero-msg`
 * attributes and displayed in `#showroom-paying-amount-error`.
 *
 * @function validatePayingAmount
 * @returns {boolean} Returns `true` when the input is valid; otherwise returns `false`
 * and displays the corresponding validation message.
 */
function validatePayingAmount() {
    var $field = $('#showroom-paying-amount');
    var $error = $('#showroom-paying-amount-error');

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

$('body').on('input blur', '#showroom-paying-amount', validatePayingAmount);

$('body').on('click', '.make-payment-showroom-order', function (e) {
    e.preventDefault();

    var $this = $(this);
    var advanceAmount = $this.attr('data-adv');
    var estimationAmount = $this.attr('data-est');
    var url = $this.attr('data-url');
    var entity = $this.attr('data-entity');
    var orderNo = $this.attr('data-orderno');
    $('#showroom-paying-amount').val('');
    $('#showroom-paying-amount-error').hide().text('');

    var $modal = $('#showroom-order-payment-modal');
    var $paymentBtn = $modal.find('.make-payment-btn');

    $paymentBtn.attr('data-adv', advanceAmount);
    $paymentBtn.attr('data-est', estimationAmount);
    $paymentBtn.attr('data-url', url);
    $paymentBtn.attr('data-entity', entity);
    $paymentBtn.attr('data-orderno', orderNo);

    $modal.modal('show');
});

$('body').on('click', '.estimate-final-value-btn', function (e) {
    e.preventDefault();
    var $btn = $(this);
    var $card = $btn.closest('.bill-card');

    var url = $btn.attr('data-url');
    if (!url) {
        return;
    }

    var entity = $btn.attr('data-entity');
    var pid = $btn.attr('data-pid');

    var qty = $card.find('.qty').text().trim();
    var grossWtRaw = $card.find('.gross-wt').text().trim();
    var netWtRaw = $card.find('.net-wt').text().trim();
    var dueDateRaw = $card.find('.due-date').text().trim();

    var grossWt = parseFloat(grossWtRaw) ? parseFloat(grossWtRaw).toFixed(3) : '';
    var netWt = parseFloat(netWtRaw) ? parseFloat(netWtRaw).toFixed(3) : '';

    var dueDate = dueDateRaw.replace(/\//g, '.');

    var dataObj = {
        entity: entity,
        pid: pid,
        qty: qty,
        grossWt: grossWt,
        netWt: netWt,
        dueDate: dueDate
    };

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'POST',
        data: dataObj,
        success: function (response) {
            $.spinner().stop();
            if (response.success && response.data) {
                var amountObj = response.data;
                if (amountObj.gvTotAmt) {
                    var $amountEl = $card.find('.bill-amount');
                    var oldText = $amountEl.first().text().trim();
                    var symbol = oldText.replace(/[0-9.,]/g, '');

                    var newFormatted = amountObj.gvTotAmt.toString().replace(/(\d)(?=(\d\d)+\d$)/g, '$1,');
                    $amountEl.text(symbol + newFormatted);
                }
            } else {
                toastMessageHelper.showNotification(response.message);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

$(document).ready(function () {
    $(document).on('click', '#showroom-order-payment-modal .make-payment-btn', function (e) {
        e.preventDefault();
        var $this = $(this);
        var advanceAmount = $this.attr('data-adv');
        var estimationAmount = $('#showroom-paying-amount').val() || 0;
        var url = $this.attr('data-url');
        var entity = $this.attr('data-entity');
        var orderNo = $this.attr('data-orderno');

        var dataObj = {
            advanceAmount: advanceAmount,
            estimationAmount: estimationAmount,
            orderType: 'SHOWROOM_ORDER',
            entity: entity || null,
            orderNo: orderNo || null
        };

        if (!validatePayingAmount() || !url) {
            return;
        }

        $.spinner().start();
        $.ajax({
            url: url,
            method: 'POST',
            data: dataObj,
            success: function (response) {
                $.spinner().stop();
                if (response.success) {
                    $('body').trigger('checkout:razorpaycheckout');
                }
            },
            error: function () {
                $.spinner().stop();
            }
        });
    });
});
