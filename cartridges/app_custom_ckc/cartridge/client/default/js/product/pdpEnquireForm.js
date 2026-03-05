'use strict';

var $productEnquireForm = $('#productenquireform');
var $customerSubmitResponse = $('#customersubmitresponse');
var $allReadyHaveResponse = $('#allreadyhaveresponse');
var $form = $('#pdp-enquire-form');

/**
 * Marks the customer title dropdown section in the enquiry form as invalid.
 *
 * Adds the `is-invalid` CSS class to the element matched by
 * `.enquireform-customer-title-wrapper .custom-drop-down-section` within `$form`.
 *
 * @function addInvalidToTitle
 * @returns {void}
 */
function addInvalidToTitle() {
    $form.find('.enquireform-customer-title-wrapper .custom-drop-down-section').addClass('is-invalid');
}

/**
 * Removes the validation error styling from the customer title dropdown section
 * within the enquire form by removing the `is-invalid` CSS class.
 *
 * @function removeInvalidFromTitle
 * @returns {void}
 */
function removeInvalidFromTitle() {
    $form.find('.enquireform-customer-title-wrapper .custom-drop-down-section').removeClass('is-invalid');
}

/**
 * Validates the PDP enquire mobile input and toggles the dropdown error state.
 *
 * @returns {boolean} true when the mobile number is valid.
 */
function validatePdpMobileInput() {
    var $mobileInput = $form.find('.input-mobile');
    var numericValue = $mobileInput.val().replace(/\D/g, '');
    var selectedCode = $form.find('#select-country-code').text();
    let maxLength = $('.pdp-enquiry-form-input.input-mobile').attr('maxlength');
    var hasTenDigits = numericValue.length === parseInt(maxLength, 10);
    var hasValidStart = selectedCode !== '+91' || !/^[0-5]/.test(numericValue);
    var isValid = hasTenDigits && hasValidStart;

    if (isValid) {
        $mobileInput.removeClass('is-invalid');
        $form.find('.enquire-customer-phone .custom-drop-down-section').removeClass('is-invalid');
    } else {
        $mobileInput.addClass('is-invalid');
        $form.find('.enquire-customer-phone .custom-drop-down-section').addClass('is-invalid');
    }

    return isValid;
}

/**
 * Resets the customer title dropdown to a given title or defaults to the first option.
 *
 * - Selects the option that matches the provided `customerTitle`.
 * - If no title is provided or no match is found, selects the first available option.
 * - Updates both the visible selected value and the hidden input field.
 * - Safely exits if required DOM elements are not present.
 *
 * @function resetCustomerTitle
 * @param {string} [customerTitle] - Customer title to be selected (e.g., "Mr", "Ms").
 * @returns {void}
 */
function resetCustomerTitle(customerTitle) {
    var enquireFormCustomerTitle = customerTitle || '';
    var $nameSection = $('.enquire-customer-firstname');
    if (!$nameSection.length) return;

    var $dropdown = $nameSection.find('.custom-drop-down-section');
    if (!$dropdown.length) return;

    var $options = $dropdown.find('.custom-option-value');
    if (!$options.length) return;

    var $display = $dropdown.find('.selected-value').first();
    var $hiddenInput = $nameSection.find('input[name="customerTitle"]');

    var $targetOption;

    // If customerTitle is passed → select matching option
    if (enquireFormCustomerTitle) {
        $targetOption = $options.filter(function () {
            var title = $(this).attr('data-title') || $(this).text().trim();
            return title === enquireFormCustomerTitle;
        }).first();
    }

    // If NOT passed or not found → select FIRST <li>
    if (!$targetOption || !$targetOption.length) {
        $targetOption = $options.first();
    }

    var nextTitle = $targetOption.attr('data-title') || $targetOption.text().trim();
    var nextCode = $targetOption.attr('data-code');

    // Reset selection
    $options.removeClass('selected');
    $targetOption.addClass('selected');

    // Update visible text
    if ($display.length) {
        $display.text(nextTitle);
    }

    // Update hidden field
    if ($hiddenInput.length && nextCode) {
        $hiddenInput.val(nextCode);
    }
}

/**
 * Resets the country code selection UI to a default value.
 *
 * If a `countryCode` is provided, the function selects the first matching option
 * within `.enquire-customer-phone` having `.custom-option-value[data-id="<countryCode>"]`.
 * If no `countryCode` is provided (or it is falsy), it selects the first available
 * `.custom-option-value` option.
 *
 * When a valid default option is found, the function:
 * - Updates the displayed selected code text in `.selected-value` and `.country-selected-value`
 *   and marks it as active.
 * - Clears existing selection classes from options and applies selection classes to the default.
 * - Hides the dropdown option lists (`.custom-option-values` and `.country-dropdown-options`).
 *
 * @function resetCountryCodeToDefault
 * @param {string} [countryCode=''] - Optional country code (e.g., "+91") to set as the selected default.
 *                                   If omitted or falsy, the first available option is selected.
 * @returns {void}
 */
function resetCountryCodeToDefault(countryCode) {
    var enquireFormCountryCode = countryCode || '';
    var $container = $('.enquire-customer-phone');
    var $defaultOption;

    // If countryCode is passed → use it
    if (enquireFormCountryCode) {
        $defaultOption = $container
            .find('.custom-option-value[data-id="' + enquireFormCountryCode + '"]')
            .first();
    } else { // Else → pick FIRST option from the list
        $defaultOption = $container.find('.custom-option-value').first();
    }

    if ($defaultOption.length) {
        var defaultCode = $defaultOption.data('id');

        // Update display
        $container.find('.selected-value, .country-selected-value')
            .text(defaultCode)
            .addClass('active');

        // Reset selected states
        $container.find('.custom-option-value, .country-option-item')
            .removeClass('selected');

        $defaultOption.addClass('selected');
        $container.addClass('selected');

        // Hide dropdown
        $container.find('.custom-option-values, .country-dropdown-options').hide();
    }
}

$(document).ready(function () {
    $('body').on('click', '#pdp-enquire-form .custom-drop-down-section .title-code-option', function () {
        var code = $(this).attr('data-code');
        var title = $(this).attr('data-title');
        $('#pdp-enquire-form .title-code').val(code);
        $('#pdp-enquire-form .title-code').attr('data-customertitle', title);
    });

    $form.find('.pdp-enquiry-form-input').on('blur', function () {
        var $input = $(this);

        if ($input.val().trim() === '') {
            $input.addClass('is-invalid');
            if ($input.hasClass('input-mobile')) {
                $form.find('.enquire-customer-phone .custom-drop-down-section').addClass('is-invalid');
            }

            if ($input.hasClass('first-name-input')) {
                addInvalidToTitle();
            }
        } else {
            $input.removeClass('is-invalid');
            if ($input.hasClass('input-mobile')) {
                validatePdpMobileInput();
            }
        }
    });

    $form.find('.pdp-enquiry-form-input').on('input', function () {
        var $input = $(this);

        // First/Last name sanitization
        if ($input.hasClass('first-name-input') || $input.hasClass('last-name-input')) {
            let nameVal = $input.val();

            // Prevent first space
            if (nameVal.startsWith(' ')) {
                $input.val('');
                $input.addClass('is-invalid');
                if ($input.hasClass('first-name-input')) {
                    addInvalidToTitle();
                }
                return;
            }

            // Allow only letters and spaces
            nameVal = nameVal.replace(/[^a-zA-Z\s]/g, '');

            // Prevent consecutive spaces
            if (/\s{2,}$/.test(nameVal)) {
                nameVal = nameVal.slice(0, -1);
            }

            $input.val(nameVal);
        }

        // Mobile input sanitization and restriction
        if ($input.hasClass('input-mobile')) {
            var sanitizedValue = $input.val().replace(/[^0-9+]/g, '');
            var selectedCode = $('.enquire-customer-phone .selected-value.active').text();
            // Prevent starting digits 0-5 only for +91
            if (selectedCode === '+91' && /^[0-5]/.test(sanitizedValue)) {
                $input.val('');
                validatePdpMobileInput();
                return;
            }
            $input.val(sanitizedValue);
        }

        // Message input sanitization
        if ($input.hasClass('input-message')) {
            let val = $input.val();

            // Prevent first space
            if (val.startsWith(' ')) {
                $input.val('');
                $input.addClass('is-invalid');
                return;
            }

            // Block more than one consecutive space
            if (/\s{2,}$/.test(val)) {
                $input.val(val.slice(0, -1));
                return;
            }
        }

        if ($input.val().trim() !== '') {
            $input.removeClass('is-invalid');

            if ($input.hasClass('input-mobile')) {
                $form.find('.enquire-customer-phone .custom-drop-down-section').removeClass('is-invalid');
            }

            if ($input.hasClass('first-name-input')) {
                removeInvalidFromTitle();
            }
        } else {
            $input.addClass('is-invalid');

            if ($input.hasClass('input-mobile')) {
                $form.find('.enquire-customer-phone .custom-drop-down-section').addClass('is-invalid');
            }

            if ($input.hasClass('first-name-input')) {
                addInvalidToTitle();
            }
        }
    });

    // Reset mobile on country change
    $form.find('.enquire-customer-phone .custom-option-value').on('click', function () {
        $('.input-mobile').val('');
        $('.input-mobile').removeClass('is-invalid').siblings('.placeholder').removeClass('d-none');
        $('.enquire-customer-phone').find('.custom-drop-down-section').removeClass('is-invalid');

        var phoneLength = $(this).data('phonelength');
        $('#pdp-enquire-form').find('#input-mobile').attr('maxlength', phoneLength);
    });

    // Updated phone input rule
    $('#input-mobile').on('input', function () {
        var $this = $(this);
        var selectedCode = $('.enquire-customer-phone .selected-value.active').text();
        var val = $this.val().replace(/\D/g, '');
        let maxLength = $('.pdp-enquiry-form-input.input-mobile').attr('maxlength');

        // If +91 → don't allow starting digits 0–5
        if (selectedCode === '+91' && /^[0-5]/.test(val)) {
            val = val.replace(/^[0-5]+/, '');
        }

        // Limit to maxLength digits
        val = val.substring(0, maxLength);
        $this.val(val);
    });

    $productEnquireForm.on('hidden.bs.modal', function () {
        resetCustomerTitle();
        resetCountryCodeToDefault();
    });

    // Submit button validation
    $('body').on('click', '.pdp-enquiry-form-submit', function () {
        validatePdpMobileInput();

        if ($('.first-name-input').val().trim() === '') {
            addInvalidToTitle();
        }
    });
});

module.exports = {
    handleEnquireFormModal: function () {
        $('body').on('click', '.ckc-enquire-btn', function () {
            $form[0].reset();
            $form.find('.is-invalid').removeClass('is-invalid');
            $form.find('.placeholder').removeClass('d-none');
            $productEnquireForm.modal('show');
            var isAuthenticated = $('#pdp-enquire-form .isAuthenticated').val() === 'true';
            if (isAuthenticated) {
                $form.find('.pdp-enquiry-form-input').each(function () {
                    var $input = $(this);
                    if ($input.val().trim() !== '') {
                        $input.siblings('.placeholder').addClass('d-none');
                    }
                });
                var customerTitle = $form.find('.title-code').data('customertitle');
                var countryCode = $form.find('.mobile-dialing-code').val();
                resetCustomerTitle(customerTitle); // prefill customer title
                resetCountryCodeToDefault(countryCode); // prefill country code
            }

            var phoneLength = $('#pdp-enquire-form .phone-input-field').find('.custom-option-value.custom-option-login.selected').data('phonelength');
            $('#pdp-enquire-form .input-mobile').attr('maxlength', phoneLength);
        });
        $('body').on('click', '.close-pdp-enquiry-modal', function () {
            $productEnquireForm.modal('hide');
            $productEnquireForm.attr('aria-hidden', 'true');
            $form[0].reset();
            $form.find('.is-invalid').removeClass('is-invalid');
        });
    },
    submitEnquireFormModal: function () {
        $('#pdp-enquire-form').on('submit', function (e) {
            e.preventDefault();
            var $this = $(this);
            var $mobileField = $this.find('#input-mobile');
            var mobileInput = $mobileField.val().trim();
            var phoneLength = parseInt($mobileField.attr('maxlength'), 10);

            if (phoneLength && mobileInput.length !== phoneLength) {
                $mobileField.addClass('is-invalid');
                return;
            }
            var url = $this.data('url');
            var pid = $this.data('pid');
            var formData = $this.serialize() + '&pid=' + encodeURIComponent(pid) + '&countryCode=' + encodeURIComponent($form.find('#select-country-code').text()) + '&title=' + $form.find('.title-code').attr('data-customertitle');
            $.spinner().start();
            $.ajax({
                url: url,
                type: 'post',
                dataType: 'json',
                data: formData,
                success: function (data) {
                    $.spinner().stop();
                    $productEnquireForm.modal('hide');
                    if (data.success === true) {
                        $customerSubmitResponse.modal();
                    } else {
                        $allReadyHaveResponse.modal();
                        setTimeout(function () {
                            $allReadyHaveResponse.modal('hide');
                        }, 5000);
                    }
                },
                error: function () {
                    $.spinner().stop();
                    $productEnquireForm.modal('hide');
                }
            });
        });
    }
};
