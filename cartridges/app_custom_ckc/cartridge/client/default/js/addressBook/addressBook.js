'use strict';

var addressUtils = require('../utils/addressUtils');
var toastMessageHelper = require('../utils/toastMessageHelper');

var $addedSuccessfullyMsg = $('#added-successfully-msg').val();
var $addedDeletedMsg = $('#added-deleted-msg').val();
var $addedEditedMsg = $('#added-edited-msg').val();
var $errorAddingMsg = $('#error-adding-msg').val();
var $errorEditingMsg = $('#error-editing-msg').val();
var $errorDeletingMsg = $('#error-deleting-msg').val();
var pincodeTimer = null;

/**
 * Validates a guest checkout field using contextual rules (name, email, phone, or generic required checks).
 * @param {JQuery} $field - The input/select element wrapped in jQuery whose value should be validated.
 * @returns {boolean} True when the field value complies with its rules; otherwise false with feedback applied.
 */
function validateField($field) {
    var value = $field.val();
    var isValid = true;
    var errorMsg = '';
    var id = $field.attr('id');

    /* ===============================
       FIELD TYPE DETECTION (ISML IDs)
    =============================== */

    var isFirstNameField = id === 'firstName';
    var isLastNameField = id === 'lastName';
    var isNameField = isFirstNameField || isLastNameField;

    var isPhoneField = id === 'phone';
    var isEmailField = id === 'emailAddress';
    var isPincodeField = id === 'postalCode';

    var cleanedValue;
    var $selectedCountry;

    if (isNameField) {
        cleanedValue = value.replace(/[^A-Za-z\s]/g, '').replace(/^\s+/, '');
        if (cleanedValue !== value) $field.val(cleanedValue);

        value = cleanedValue;

        if (
            ($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value.trim()
        ) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        var namePattern = /^[A-Za-z][A-Za-z\s]*$/;
        if (isValid && value && !namePattern.test(value)) {
            isValid = false;
            errorMsg = $field.data('invalid-error') || 'Enter valid name';
        }
    } else if (isEmailField) {
        cleanedValue = value.replace(/[^A-Za-z0-9@._-]/g, '');
        if (cleanedValue !== value) $field.val(cleanedValue);

        value = cleanedValue.trim();

        if (
            ($field.prop('required') || $field.closest('.form-group').hasClass('required'))
            && !value
        ) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        var emailPattern = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
        if (isValid && value && !emailPattern.test(value)) {
            isValid = false;
            errorMsg = $field.data('pattern-mismatch');
        }
    } else if (isPhoneField) {
        $selectedCountry = $field
            .closest('.address-form-container, #addressModal')
            .find('.ckc-country-drop-down-section .custom-option-value.selected');

        var countryCode = $selectedCountry.attr('data-countrycode') || $field.attr('data-countrycode');

        var requiredLength = parseInt(
            $selectedCountry.attr('data-phonelength'),
            10
        ) || 10;

        $field.attr('maxlength', requiredLength);

        cleanedValue = value.replace(/[^0-9]/g, '');
        if (cleanedValue !== value) $field.val(cleanedValue);
        value = cleanedValue;

        if (value.length > requiredLength) {
            value = value.substring(0, requiredLength);
            $field.val(value);
        }

        if (
            ($field.prop('required') || $field.closest('.form-group').hasClass('required'))
            && !value
        ) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        // India (+91) rule
        if (isValid && countryCode === '+91' && value.length > 0) {
            if (!/^[6-9]/.test(value)) {
                $field.val('');
                isValid = false;
                errorMsg = $field.data('format-error');
            }
        }

        if (isValid && value.length !== requiredLength) {
            isValid = false;
            errorMsg = 'Enter valid ' + requiredLength + '-digit phone number';
        }
    } else if (isPincodeField) {
        $selectedCountry = $field
            .closest('.address-form-container, #addressModal')
            .find('.ckc-country-drop-down-section .custom-option-value.selected');

        var pinRegexStr = $selectedCountry.attr('data-pincoderegex');
        var pinRegex = pinRegexStr ? new RegExp(pinRegexStr) : null;

        var disallowedRegex = addressUtils.buildDisallowedRegex(pinRegexStr);
        if (disallowedRegex) {
            cleanedValue = value.replace(disallowedRegex, '');
            if (cleanedValue !== value) $field.val(cleanedValue);
            value = cleanedValue;
        }

        var lengthInfo = addressUtils.getMinMaxLengthFromRegex(pinRegexStr);
        var minLength = lengthInfo.min;
        var maxLength = lengthInfo.max;

        if (maxLength && value.length > maxLength) {
            value = value.substring(0, maxLength);
            $field.val(value);
        }

        if (
            ($field.prop('required') || $field.closest('.form-group').hasClass('required'))
            && !value
        ) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        if (
            isValid
            && value
            && ((minLength && value.length < minLength)
                || (maxLength && value.length > maxLength))
        ) {
            isValid = false;
            errorMsg = $field.data('invalid-error') || 'Enter valid pincode';
        }

        if (isValid && value && pinRegex && !pinRegex.test(value)) {
            isValid = false;
            errorMsg = $field.data('invalid-error') || 'Enter valid pincode';
        }
    } else {
        value = value.trim();
        if (
            ($field.prop('required') || $field.closest('.form-group').hasClass('required'))
            && !value
        ) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    }

    var $errorDiv;

    if (isPhoneField) {
        var $wrapper = $field.closest('.ckc-phone-group');
        $errorDiv = $wrapper.find('.invalid-feedback');

        $wrapper.toggleClass('phone-error', !isValid);
    } else {
        $errorDiv = $field.siblings('.invalid-feedback');

        if (isFirstNameField) {
            var $nameWrapper = $field.closest('.name-title-wrapper');
            $errorDiv = $nameWrapper.find('.invalid-feedback');
            $nameWrapper.toggleClass('firstname-error', !isValid);
        }
    }

    if (!isValid) {
        $field.addClass('is-invalid');
        $errorDiv.text(errorMsg);
    } else {
        $field.removeClass('is-invalid');
        $errorDiv.text('');
    }

    return isValid;
}

/**
 * Fetches the city/state for the supplied postal code using Google Geocoding API
 * and populates the address form fields.
 *
 * Reads the Google API key from the hidden input `#google-maps-api-key`.
 * Updates `#city` and `#state` (clears them first) and triggers `input` events when values are set.
 *
 * @param {string} pincode - Postal/ZIP code entered by the shopper.
 * @param {string} country - Country identifier appended to the lookup (for example `IN`).
 */
function fetchPlace(pincode, country) {
    var googleApiKey = $('#google-maps-api-key').val();
    var apiUrl = 'https://maps.googleapis.com/maps/api/geocode/json?address=' + pincode + ',' + country + '&key=' + googleApiKey;

    $.getJSON(apiUrl, function (data) {
        $('#city').val('');
        $('#state').val('');

        if (data.status === 'OK' && data.results.length) {
            var result = data.results[0];
            var city = '';
            var state = '';

            result.address_components.forEach(function (component) {
                if (component.types.includes('locality')) {
                    city = component.long_name;
                }
                if (component.types.includes('administrative_area_level_1')) {
                    state = component.long_name;
                }
            });

            if (city) $('#city').val(city).trigger('input');
            if (state) $('#state').val(state).trigger('input');
        }
    });
}

// Validate on input change
$('body').on('input change blur', '#addressBook input', function () {
    validateField($(this));
});

// Fetch city and state based on pincode
$('body').on('input', '#customerAddressModal #postalCode', function () {
    var pincode = $(this).val().trim();

    var country = $('#country').attr('data-countryname');

    if (pincode.length < 4) {
        $('#city').val('');
        $('#state').val('');
        return;
    }

    clearTimeout(pincodeTimer);
    pincodeTimer = setTimeout(function () {
        fetchPlace(pincode, country);
    }, 400);
});

// Country selection change
$('body').on(
    'click',
    '#customerAddressModal .custom-drop-down-section .country-value',
    function () {
        var $countryOption = $(this);
        var $modal = $('#customerAddressModal');
        var address = $modal.find('.address-section');

        var country = $countryOption.data('id');
        var prevCountry = $modal.find('.country-code').val();

        if (country === prevCountry) {
            return;
        }

        address.val('');
        var hasStates = $countryOption.data('hasstates') === true;
        var hasPostal = $countryOption.data('haspostal') === true;

        var phoneRegExp = $countryOption.data('regexp');
        var countryName = $countryOption.data('countryname');
        var dialCode = $countryOption.data('countrycode');
        var phoneMaxLength = $countryOption.data('phonelength');

        var $phoneInput = $modal.find('.phone-input');
        var $dialCodeInput = $modal.find('.mobile-dialing-code');

        $modal.find('.country-code')
            .val(country)
            .attr('data-countryname', countryName);

        $dialCodeInput.val(dialCode);

        $phoneInput
            .attr({
                maxlength: phoneMaxLength,
                'data-phonelength': phoneMaxLength,
                pattern: phoneRegExp,
                'data-countrycode': dialCode
            })
            .val('');

        $modal.find('.city-section, .state-section, .pincode-section').val('');

        var $stateGroup = $modal.find('.state-section').closest('.form-group');

        $stateGroup.toggleClass('d-none', !hasStates)
            .toggleClass('required', hasStates);

        if (!hasStates) {
            $stateGroup.find('input').val('');
        }

        var $postalGroup = $modal.find('.pincode-section').closest('.form-group');

        $postalGroup.toggleClass('d-none', !hasPostal)
            .toggleClass('required', hasPostal);

        if (!hasPostal) {
            $postalGroup.find('input').val('');
        }
    }
);

// Title selection change
$('body').on('click', '#customerAddressModal .custom-drop-down-section .title-code-option', function () {
    var code = $(this).attr('data-code');
    $('#customerAddressModal .title-code').val(code);
});

// Open delete address modal
$('body').on('click', '#addressBook .address-delete-btn', function () {
    var deleteUrl = $(this).attr('data-action-url');
    $('#deleteAddress').attr('data-delete-url', deleteUrl);
    $('#deleteAddressModal').modal('show');
});

module.exports = {
    // Open add address modal
    addAddress: function () {
        $('body').on('click', '#addressBook .add-new-btn', function () {
            $('#customerAddressModal').html('');
            var addressFormUrl = $(this).attr('data-add-address-url');

            $.spinner().start();
            $.ajax({
                url: addressFormUrl,
                method: 'GET',
                success: function (data) {
                    $('#customerAddressModal').html(data);
                    $('#customerAddressModal').modal('show');
                    $.spinner().stop();
                },
                error: function () {
                    $.spinner().stop();
                }
            });
        });
    },

    // Open edit address modal
    editAddress: function () {
        $('body').on('click', '#addressBook .address-edit-btn', function () {
            $('#customerAddressModal').html('');
            // var addressId = $(this).attr('data-address-id');
            var addressFormUrl = $(this).attr('data-action-url');
            $.spinner().start();
            $.ajax({
                url: addressFormUrl,
                method: 'GET',
                success: function (data) {
                    $('#customerAddressModal').html(data);
                    $('#customerAddressModal').modal('show');
                    $.spinner().stop();
                },
                error: function () {
                    $.spinner().stop();
                }
            });
        });
    },

    // Delete address
    deleteAddress: function () {
        $('body').on('click', '#addressBook #deleteAddress', function () {
            var deleteAddressUrl = $(this).attr('data-delete-url');
            $.spinner().start();
            $.ajax({
                url: deleteAddressUrl,
                method: 'get',
                success: function () {
                    $('#deleteAddressModal').modal('hide');
                    toastMessageHelper.showNotification(
                        $addedDeletedMsg || 'Address deleted successfully'
                    );
                    setTimeout(function () {
                        window.location.reload();
                    }, 500);
                    $.spinner().stop();
                },
                error: function () {
                    $.spinner().stop();
                    toastMessageHelper.showNotification(
                        $errorDeletingMsg || 'Error deleting address. Please try again.'
                    );
                }
            });
        });
    },

    // Submit address form
    submitAddressForm: function () {
        $('body').on('submit', '#addressForm', function (e) {
            e.preventDefault();
            var isEditedMode = $('#isEditedMode').val() === 'true';
            var allValid = true;

            $(this).find('input').each(function () {
                if (!validateField($(this))) {
                    allValid = false;
                }
            });

            if (allValid) {
                var formData = $(this).serialize();

                var url = $(this).data('action-url');
                $.spinner().start();
                $.ajax({
                    url: url,
                    method: 'POST',
                    data: formData,
                    success: function (data) {
                        if (data.success) {
                            $('#customerAddressModal').modal('hide');
                            toastMessageHelper.showNotification(
                                isEditedMode ? $addedEditedMsg || 'Address edited successfully' : $addedSuccessfullyMsg || 'Address added successfully'
                            );
                            setTimeout(function () {
                                window.location.reload();
                            }, 500);
                        }
                        $.spinner().stop();
                    },
                    error: function () {
                        $.spinner().stop();
                        toastMessageHelper.showNotification(
                            isEditedMode ? $errorEditingMsg || 'Error editing address. Please try again.' : $errorAddingMsg || 'Error adding address. Please try again.'
                        );
                    }
                });
            }
        });
    }
};
