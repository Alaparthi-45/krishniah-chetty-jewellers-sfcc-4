'use strict';

/**
 * Validates whether a pincode is invalid for a given country.
 *
 * @param {string} pincode - The pincode to validate.
 * @param {string} countryCode - The ISO country code (e.g., 'IN').
 * @param {string} countryRegex - The regex string to validate the pincode format for the country.
 * @returns {boolean} Returns `true` if the pincode is invalid, otherwise `false`.
 */
function isInvalidPincode(pincode, countryCode, countryRegex) {
    if (!pincode) return true;
    var regex = new RegExp(countryRegex);
    if (countryCode === 'IN') {
        // India: must be exactly 6 digits, not all same
        var fancyPinRegex = /^(\d)\1{5}$/;
        return !regex.test(pincode) || fancyPinRegex.test(pincode);
    }
    return !regex.test(pincode);
}

/**
 * Checks if the delivery pincode input is valid and triggers the delivery check action.
 * - Gets the value from the pincode input field.
 * - Checks if the input has a value and meets the minimum length.
 * - If valid, simulates a click on the delivery check button.
 */
function handleDeliveryCheck() {
    const pincodeInputField = $('.delivery-check-input');
    const prefilledPincode = pincodeInputField.val();
    const minLength = pincodeInputField.attr('minlength') || 6;
    if (prefilledPincode && prefilledPincode.length >= minLength) {
        $('.delivery-check-cta').trigger('click');
    }
}

/**
 * Updates the placeholder text of the postal code input field
 * based on the selected country.
 *
 * If the country is India ('IND'), it applies the domestic placeholder.
 * Otherwise, it applies the international placeholder.
 *
 * @param {string} selectedCountry - The ISO country code.
 */
function updatePostalCodePlaceholder(selectedCountry) {
    if (selectedCountry === 'IND') {
        $('#postalCode').attr('placeholder', $('.delivery-check-input').data('placeholder-domestic')); // Domestic
    } else {
        $('#postalCode').attr('placeholder', $('.delivery-check-input').data('placeholder-international')); // International
    }
}

$(document).ready(function () {
    $('.delivery-check-cta').on('click', function (e) {
        e.preventDefault();
        var pincode;
        const inputEl = $('.delivery-check').find('.delivery-check-input')[0];
        const $selectedOption = $('#deliveryCountrySelector option:selected');
        const countryCode = $selectedOption.data('id');
        const countryRegex = $selectedOption.data('regex');
        if (!inputEl) return;
        const isValueMissing = inputEl.validity.valueMissing;
        const isRangeError = inputEl.validity.tooLong || inputEl.validity.tooShort;
        const $btn = $(this);
        let errorMsg = '';

        var nonServiceDescMsg = $('.non-serviceable-label').data('desc-msg');

        if (isRangeError) {
            errorMsg = $btn.data('pattern-mismatch');
        } else if (isValueMissing) {
            errorMsg = $btn.data('missing-error');
        }

        var invalidPincodeLable = $('.delivery-check-input').data('invalid-message-domestic');

        let message = `<span class="invalid-feedback invalid-pincode d-block">${invalidPincodeLable}</span>`;

        if (errorMsg) {
            countryCode = $('.delivery-check').find('.delivery-check-input').data('isocode');
            const inputType = $('.delivery-check').find('.delivery-check-input').data('checkfield');
            let suffix = '';
            if (inputType === 'pincode') {
                suffix = countryCode === 'IN' ? ' pincode' : ' zipcode';
            } else {
                suffix = ' city';
            }
            const fullMsg = errorMsg + suffix;

            let attrName = '';
            pincode = $('.delivery-check-input').val().replace(/\s+/g, '');
            if (pincode.length <= 5) {
                $('.delivery-check-input').addClass('is-invalid');
                $('.delivery-status').html(message);
            } else {
                $('.delivery-check-input').removeClass('is-invalid');
            }
            $('.delivery-check').find('.delivery-check-input').attr(attrName, fullMsg).addClass('is-invalid');
            $('.delivery-check').find('.delivery-status').empty();
            $('.delivery-status').html(message);
        } else {
            if (!$('.delivery-check-form').attr('action')) return;
            pincode = $('.delivery-check-input').val().replace(/\s+/g, '');
            if (isInvalidPincode(pincode, countryCode, countryRegex)) {
                $('.delivery-status').html(message);
                return;
            }

            var url = $('.delivery-check-form').attr('action') + '?' + $('.delivery-check-form').serialize();
            $.ajax({
                url: url,
                type: 'GET',
                data: {
                    countryCode: countryCode
                },
                success: function (data) {
                    message = '';
                    let serviceableMessage = '';
                    if (data.success) {
                        if ($('.cart-page').length) {
                            $('.non-serviceable-label').empty().addClass('d-none').removeClass('d-flex');
                        }
                        message = `
                            <span class="normal-message expected-label">${data.message}</span>
                            <span class="success-message expected-date">${data.deliveryDate}</span>`;
                    } else {
                        if ($('.cart-page').length && data.isDeliveryAvailable === false) {
                            serviceableMessage = `
                            <span class="success-message expected-date">${data.serviceableMessage}</span>
                            <span class="desc">${nonServiceDescMsg}</span>`;
                        }
                        message = `<span class="invalid-feedback not-serviceable d-inline">${data.message}</span>`;
                    }

                    $('.delivery-check').find('.delivery-status').empty().append(message);
                    if (serviceableMessage) {
                        $('.cart-page').find('.non-serviceable-label').addClass('d-flex').empty()
                            .append(serviceableMessage);
                    }

                    // Non servicable selective checkout
                    $('body').trigger('selectiveCheckout:nonServiceable', data.isDeliveryAvailable);
                },
                error: function () {
                }
            });
        }
    });

    $('#deliveryCountrySelector option').each(function () {
        if ($(this).is(':selected')) {
            $(this).attr('selected', 'selected');
        } else {
            $(this).removeAttr('selected');
        }
    });

    $('#deliveryCountrySelector').on('change', function () {
        $('#deliveryCountrySelector option').removeAttr('selected');
        $(this).find('option:selected').attr('selected', 'selected');
        var selectedCountry = $('#deliveryCountrySelector').val();
        updatePostalCodePlaceholder(selectedCountry);
        $('.delivery-check-input').val('');
        $('.delivery-status').html('');
        if (selectedCountry !== 'IND') {
            $('.available-location').addClass('d-none');
        } else {
            $('.available-location').removeClass('d-none');
        }
    });

    $('.delivery-check-input').on('input', function () {
        $('.delivery-status').html('');
        var $input = $(this);
        var selectedOption = $('#deliveryCountrySelector option:selected');
        var countryRegex = selectedOption.data('regex');
        var minLength = selectedOption.data('min-length');
        var maxLength = selectedOption.data('max-length');

        $input.attr('minlength', minLength).attr('maxlength', maxLength);

        if (!countryRegex) return;

        $input.attr('minlength', minLength).attr('maxlength', maxLength);

        var regexRegexPattern = countryRegex.replace(/\{(\d+)\}/, '{0,$1}');
        var relRegex = new RegExp(regexRegexPattern);

        var inputVal = $input.val();

        if (!relRegex.test(inputVal)) {
            $input.val(inputVal.slice(0, -1));
        }
    });

    // TO update min-length, max-length, placeholder based on preselected country
    var $selectedCountry = $('.custom-option-value.delivery-check-country.selected');
    if ($selectedCountry.length) {
        // Get the data attributes
        var minLen = $selectedCountry.data('min-length');
        var maxLen = $selectedCountry.data('max-length');
        // Update the postal code input attributes
        var $input = $('#postalCode');
        $input.attr('minlength', minLen);
        $input.attr('maxlength', maxLen);
        updatePostalCodePlaceholder($selectedCountry);
    }

    handleDeliveryCheck();

    $('.delivery-check-country').on('click', function () { // Handle custom option selection
        var selectedText = $(this).text();
        var selectedValue = $(this).data('id');

        $(this).closest('.delivery-check-drop-down')
            .find('.selected-value').text(selectedText); // Update selected country

        $('#deliveryCountrySelector') // Updates hidden select
            .val(selectedValue)
            .trigger('change'); // trigger existing logic
    });

    var selectedText = $('#deliveryCountrySelector option:selected').text();
    $('.delivery-check-drop-down .selected-value').text(selectedText);
});

$('#check-availability-btn').on('click', function () {
    $('#availability-modal').modal('show');
});

$(window).on('resize load', function () {
    var $page = $('.page');
    var action = $page.data('action'); // gets the value of data-action
    var $modal = $('#availability-modal');

    // Run this logic only if data-action="Product-Show"
    if (action === 'Product-Show') {
        if ($(window).width() >= 1024) {
            if ($modal.hasClass('show')) {
                $modal.modal('hide');
            }
            $modal.removeClass('modal');
            $modal.addClass('d-block');
        } else {
            $modal.addClass('modal');
            $modal.removeClass('d-block');

            $modal.on('hidden.bs.modal', function () {
                if ($('.delivery-status').find('.invalid-pincode').length > 0) {
                    $('.delivery-status').empty();
                }
            });
        }
    } else if (action === 'Cart-Show') {
        $modal.removeClass('modal').addClass('d-block');
    }
});

/**
 * Moves the non-serviceable message to different locations
 * depending on the current viewport width.
 *
 * For mobile (<1023px), it moves the message after `.cart-item-details`.
 * For desktop (>=1023px), it appends it inside `.item-info`.
 *
 * @function moveNonServiceableMsg
 * @returns {void}
 */
function moveNonServiceableMsg() {
    $('.product-info').each(function () {
        var $card = $(this);
        var $nonServiceableLabel = $card.find('.non-serviceable-label');
        var $target;

        if ($(window).width() < 1023) {
            $target = $card.find('.cart-item-details');
        } else {
            $target = $card.find('.item-info');
        }
        $nonServiceableLabel.appendTo($target);
    });
}

moveNonServiceableMsg();

$(window).resize(function () {
    moveNonServiceableMsg();
});
