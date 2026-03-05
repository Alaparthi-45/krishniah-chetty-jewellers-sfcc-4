'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

var $form = $('#gstn-form');

var $gstnName = $('#gstnHolderName');
var $gstinNumber = $('#gstinNumber');

var $gstnNameError = $('.js-gstn-holder-name-error');
var $gstinNumberError = $('.js-gstin-number-error');

var gstnVerifyUrl = $form.attr('action');

var $submitBtn = $form.find('#submit-gstn');

// Name: alphabets, numerals, spaces, & and . ; length 3–100
var gstnNamePattern = /^[A-Za-z0-9&.\s]{3,100}$/;

// GSTIN: 15 chars, typical Indian GSTIN format (example: 29AAECP2371C1ZL)
var gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/**
 * Clears GSTN-related validation errors on the Payment page.
 *
 * - Removes the `is-invalid` class from GSTN name and number inputs.
 * - Hides the corresponding error message elements and resets their text.
 */
function clearErrors() {
    $gstnName.add($gstinNumber).removeClass('is-invalid');
    $gstnNameError.add($gstinNumberError).addClass('d-none').text('');
}

/**
 * Client-side validation only.
 * Returns:
 * - false if both GSTIN and name are empty,
 * - true if GSTIN is empty (section optional),
 * - true if GSTIN + name follow basic rules,
 * - false if any validation fails.
 *
 * @returns {boolean} Whether the GSTN section input is considered valid.
 */
function validateGstnClientSide() {
    clearErrors();
    var nameVal = $gstnName.val() || '';
    var gstinVal = $gstinNumber.val() || '';

    if (!nameVal && !gstinVal) {
        return false;
    }

    // If GSTIN is empty → section is optional, no validation
    if (!gstinVal) {
        return true;
    }

    var ok = true;

    // GSTN Holder Name becomes mandatory when GSTIN is entered
    if (!nameVal) {
        ok = false;
        $gstnName.addClass('is-invalid');
        $gstnNameError.removeClass('d-none').text($gstnNameError.data('required-field'));
    } else if (!gstnNamePattern.test(nameVal)) {
        ok = false;
        $gstnName.addClass('is-invalid');
        $gstnNameError.removeClass('d-none').text($gstnNameError.data('invalid-field'));
    }

    // GSTIN pattern validation
    if (!gstinPattern.test(gstinVal)) {
        ok = false;
        $gstinNumber.addClass('is-invalid');
        $gstinNumberError.removeClass('d-none').text($gstinNumberError.data('invalid-field'));
    }

    return ok;
}

/**
 * Enables/disables the GSTIN submit button based on whether GSTIN has a value.
 *
 * - Disables when GSTIN is empty.
 * - Enables when at least 1 character is entered.
 *
 * @function updateGstinSubmitState
 * @returns {void}
 */
function updateGstinSubmitState() {
    var gstinVal = $gstinNumber.val() || '';
    if ($submitBtn.length) {
        $submitBtn.prop('disabled', gstinVal.length < 1);
    }
}

updateGstinSubmitState();

$gstinNumber.on('input', function () {
    this.value = this.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    $gstinNumber.removeClass('is-invalid');
    updateGstinSubmitState();
});

$gstnName.on('input', function () {
    this.value = this.value.replace(/^\s+|[^A-Za-z0-9 &.]/g, '').toUpperCase();
    $gstnName.removeClass('is-invalid');
});

$(document).on('submit', '#gstn-form', function (e) {
    e.preventDefault();

    var ok = validateGstnClientSide();
    if (!ok) {
        return;
    }

    $.spinner().start();
    $.ajax({
        url: gstnVerifyUrl,
        method: 'POST',
        data: $form.serialize(),

        success: function (response) {
            $.spinner().stop();
            toastMessageHelper.showNotification('', response.message);
        }
    });
});
