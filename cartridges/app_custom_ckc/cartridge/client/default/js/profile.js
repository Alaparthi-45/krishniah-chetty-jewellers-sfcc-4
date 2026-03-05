'use strict';

var panSectionToastMsg = $('#panSectionToastMsg').val();
var socialMediaSectionToastMsg = $('#socialMediaSectionToastMsg').val();
var profileUpdateToastMsg = $('#profileUpdateToastMsg').val();
var gstnUpdateToastMsg = $('#gstnUpdateToastMsg').val();

$(document).ready(function () {
    require('./profile/profileImageUpload');
});

var $body = $('body');
var profileForm = $('#ckc-pancard-detail-form');
var toastMessageHelper = require('./utils/toastMessageHelper');
var otpCountdowns = {};

var MAX_FILE_BYTES = profileForm.data('max-file-size') || 5242880; // Default 5MB
var PAN_ALLOWED_TYPES = ['image/jpeg', 'image/png'];

/**
 * Convert bytes to megabytes (2 decimal places).
 * @param {number} bytes - The size in bytes.
 * @returns {string} The size in megabytes as a string.
 */
function bytesToMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(2);
}

/**
 * Clears PAN-related error states and messages in the form.
 */
function resetPanErrors() {
    $('.pan-name, .pan-number, .pan-file-input').removeClass('is-invalid');
    $('.pan-name-error, .pan-number-error, .pan-file-error').text('');
}

/**
 * Resets PAN file selection, preview UI, and related errors.
 */
function clearPanFileSelection() {
    $('#panFileBase64, #panFileName, #panFile').val('');

    var $uploadBlock = $('.pan-file-upload');
    var $previewBlock = $('.pan-file-preview');

    $previewBlock.addClass('d-none');
    $previewBlock.find('.pan-file-thumb').attr('src', '');
    $previewBlock.find('.pan-file-name, .pan-file-size').text('');

    $uploadBlock.removeClass('d-none');

    resetPanErrors();
}

/* -------------------- Generic file validation -------------------- */

/**
 * Validates a file's type and size against allowed constraints.
 *
 * @param {File} file - The selected file object.
 * @param {string[]} allowedTypes - List of allowed MIME types.
 * @param {jQuery} $input - jQuery-wrapped file input element.
 * @param {jQuery} $errorEl - jQuery-wrapped error message element.
 * @param {string} invalidTypeMsg - Error message for invalid type.
 * @returns {boolean} True if file is valid; otherwise false.
 */
function validateFileTypeAndSize(file, allowedTypes, $input, $errorEl, invalidTypeMsg) {
    // type check
    if (allowedTypes.indexOf(file.type) === -1) {
        $input.addClass('is-invalid');
        $errorEl.text(invalidTypeMsg);
        return false;
    }

    // size check
    if (file.size > MAX_FILE_BYTES) {
        $input.addClass('is-invalid');
        $errorEl.text(profileForm.data('file-size-exceeds'));
        return false;
    }

    $input.removeClass('is-invalid');
    $errorEl.text('');
    return true;
}

/**
 * Validates a PAN input field and toggles error state.
 * Clears the error message if the field has a value.
 * Displays the missing-error message and adds 'is-invalid' if empty.
 * @param {HTMLElement} el - The input element to validate.
 */
function validatePanFields(el) {
    if ($(el).val().length > 0) {
        $(el).closest('.form-group').find('.invalid-feedback').text('');
        $(el).closest('.is-invalid').removeClass('is-invalid');
    } else {
        $(el).closest('.form-group').find('.invalid-feedback').text($(el).data('missing-error'));
        $(el).closest('.form-group').addClass('is-invalid');
    }
}

$body.on('input', '.pan-name', function () {
    this.value = this.value.replace(/[^A-Za-z\s]/g, '').toUpperCase();
    validatePanFields($(this));
});

$body.on('input', '.pan-number', function () {
    this.value = this.value.toUpperCase();
    validatePanFields(this);
});

$body.on('click', '.file-trigger-pan', function () {
    $('#panFile').trigger('click');
});

$body.on('click', '.pan-file-remove', function () {
    clearPanFileSelection();
});

$body.on('change', '#panFile', function (e) {
    var fileInput = e.target;
    var $errorMsg = $('.pan-file-error');

    if (!fileInput.files || !fileInput.files.length) {
        return;
    }

    var file = fileInput.files[0];

    if (!validateFileTypeAndSize(
        file,
        PAN_ALLOWED_TYPES,
        $('.pan-file-input'),
        $errorMsg,
        $errorMsg.data('invalid-error')
    )) {
        fileInput.value = '';
        return;
    }

    var reader = new FileReader();
    reader.onload = function (evt) {
        var dataUrl = evt.target.result;
        var parts = dataUrl.split(',');
        if (!parts || parts.length < 2) {
            $errorMsg.text('Invalid file data.');
            return;
        }

        var meta = parts[0];
        var base64 = parts[1];

        var mimeMatch = meta.match(/data:(.*);base64/);
        var mime = mimeMatch && mimeMatch[1] ? mimeMatch[1] : file.type;

        $('#panFileBase64').val(base64);
        $('#panFileName').val(file.name);

        var $uploadBlock = $('.pan-file-upload');
        var $previewBlock = $('.pan-file-preview');

        $previewBlock.find('.pan-file-thumb').attr('src', 'data:' + mime + ';base64,' + base64);
        $previewBlock.find('.pan-file-name').text(file.name);
        $previewBlock.find('.pan-file-size').text(bytesToMB(file.size) + ' MB');

        $uploadBlock.addClass('d-none');
        $previewBlock.removeClass('d-none');
    };

    reader.readAsDataURL(file);
});

$(document).on('profile:edit', function () {
    var actionURL = $('.profile-update-url').data('url');
    $.ajax({
        url: actionURL,
        type: 'get',
        success: function (response) {
            if (response.success) {
                if (response.customer) {
                    $('.erp-customer-request-btn').removeClass('d-none');
                }
                $('.profile-edit-class').removeClass('d-none');
                $('.ckc-profile-update-forms').html(response.profile);
            }
        }
    });
});

$(document).ready(function () {
    const params = new URLSearchParams(window.location.search);
    if (params.get('page') === 'profile') {
        $(document).trigger('profile:edit');
    }
});

$(document).on('click', '#profile-dob, #erp-customer-dob', function (e) {
    e.preventDefault();

    var $dateInput;
    if (this.id === 'erp-customer-dob') {
        $dateInput = $('#erp-customer-dob');
    } else {
        $dateInput = $('#profile-dob');
    }

    if (!$dateInput.data('datepicker')) {
        $.fn.datepicker.dates.en.daysMin = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        $dateInput.datepicker({
            format: 'dd/mm/yyyy',
            language: 'en',
            autoclose: true,
            todayHighlight: false,
            endDate: new Date(),
            weekStart: 1,
            container: '.date-picker-dob',
            maxViewMode: 2
        });

        $dateInput.on('changeDate', function (event) {
            var selected = event.format();
            $(this).val(selected).trigger('input');
        });

        var existingValue = $dateInput.val();
        if (existingValue) {
            $dateInput.datepicker('update', existingValue);
        }

        // Remove prev/next button text
        $dateInput.on('show', function () {
            $('.table-condensed .prev').text('');
            $('.table-condensed .next').text('');
        });
    }

    $dateInput.datepicker('show');
});

/**
 * Validates a profile form field and applies error handling.
 * Cleans name fields, checks required fields, and updates UI errors.
 * Uses field ID to apply specific validation rules.
 * @param {jQuery} $field - Field to validate
 * @returns {boolean} Validation result
 */
function validateProfileFields($field) {
    var value = $field.val();
    var isValid = true;
    var errorMsg = '';
    var cleanedValue;
    if ($field.attr('id') === 'profile-firstname' || $field.attr('id') === 'profile-lastname') {
        cleanedValue = value.replace(/[^A-Za-z\s]/g, '');
        cleanedValue = cleanedValue.replace(/^\s+/, '');
        if (cleanedValue !== value) {
            $field.val(cleanedValue);
        }
        value = cleanedValue;

        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value.trim()) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    } else if ($field.attr('id') === 'panHolderName' || $field.attr('id') === 'panNumber') {
        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value.trim()) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    } else if ($field.attr('id') === 'profile-email') {
        cleanedValue = value.replace(/[^A-Za-z0-9@._-]/g, '');
        if (cleanedValue !== value) $field.val(cleanedValue);

        value = cleanedValue.trim();

        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        var emailPattern = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
        if (isValid && value && !emailPattern.test(value)) {
            isValid = false;
            errorMsg = $field.data('pattern-mismatch');
        }
    } else if ($field.attr('id') === 'profile-phone') {
        cleanedValue = value.replace(/[^0-9]/g, '');
        if (cleanedValue !== value) $field.val(cleanedValue);
        value = cleanedValue;

        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        var requiredLength = parseInt($field.attr('data-phonelength'), 10)
            || parseInt($field.attr('maxlength'), 10)
            || 10;

        var countryCode = $field.attr('data-countrycode');

        if (countryCode === '+91' && value.length > 0) {
            if (!/^[6-9]/.test(value)) {
                $field.val('');
                value = '';
                isValid = false;
                errorMsg = $field.data('format-error');
            }
        }
        if (isValid && value.length !== requiredLength) {
            isValid = false;
            errorMsg = 'Enter valid ' + requiredLength + '-digit phone number';
        }
    } else {
        value = value.trim();
        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    }
    var $errorDiv;
    $errorDiv = $field.closest('.form-group').find('.invalid-feedback');

    if (!isValid) {
        $field.addClass('is-invalid');
        $errorDiv.text(errorMsg);
        if ($field.attr('id') === 'profile-firstname') {
            $('.ckc-saluatation-wrapper .salutation-name-wrapper').addClass('is-error');
            $('#profile-firstname').closest('.form-group').find('.invalid-feedback.mt-14').removeClass('mt-14');
        } else if ($field.attr('id') === 'profile-phone') {
            $('.ckc-phone-input-wrapper .phone-input-wrapper').addClass('is-error');
        }
    } else {
        $field.removeClass('is-invalid');
        if ($field.attr('id') === 'profile-firstname') {
            $('.ckc-saluatation-wrapper .salutation-name-wrapper').removeClass('is-error');
            $('#profile-firstname').closest('.form-group').find('.invalid-feedback').addClass('mt-14');
        } else if ($field.attr('id') === 'profile-phone') {
            $('.ckc-phone-input-wrapper .phone-input-wrapper').removeClass('is-error');
        }
        $errorDiv.text('');
    }

    return isValid;
}

$('body').on('input change', '#ckc-edit-profile-form input', function () {
    validateProfileFields($(this));
});

/**
 * Attaches an input event handler to clean user input using a regex.
 * Replaces disallowed characters and updates validation error message.
 * Uses event delegation within `.profile-edit-class`.
 * @param {string} inputSelector - Selector for target input field
 * @param {RegExp} regex - Regex pattern to remove invalid characters
 */
function attachInputCleaner(inputSelector, regex) {
    $('.profile-edit-class').on('input', inputSelector, function () {
        this.value = this.value.replace(regex, '');
        if (!$(this).val()) {
            $(this).closest('.form-group').find('.invalid-feedback').text($(this).data('missing-error'));
        } else {
            $(this).closest('.form-group').find('.invalid-feedback').text('');
        }
    });
}

$('.profile-edit-class').on('keydown', '#profile-dob, #erp-customer-dob', function (e) {
    e.preventDefault();
});

attachInputCleaner('#profile-company-name', /^\s+/g);
attachInputCleaner('#profile-gst', /[^a-zA-Z0-9]/g);
attachInputCleaner('#profile-gst-holder', /[^A-Za-z\s]/g);

$('.profile-edit-class').on('click', '.go-back-a-btn', function (e) {
    e.preventDefault();
    var actionURL = $(this).data('url');
    $.ajax({
        url: actionURL,
        type: 'get',
        success: function (response) {
            if (response.success) {
                $('#ckc-edit-profile-form').html(response.profile);
            }
        }
    });
});

$('.profile-edit-class').on('click', '.ckc-gst-profile-edit-btn', function (e) {
    e.preventDefault();
    $(this).addClass('d-none');
    $('.ckc-gst-edit-actions').removeClass('d-none');
    $('#profile-company-name, #profile-gst, #profile-gst-holder').removeAttr('readonly');
});

$('.profile-edit-class').on('click', '.ckc-pan-profile-back-a-btn', function (e) {
    e.preventDefault();
    var actionURL = $(this).data('url');
    $.ajax({
        url: actionURL,
        type: 'get',
        success: function (response) {
            if (response.success) {
                $('#ckc-pancard-detail-form').html(response.panForm);
            }
        }
    });
});

$('body').on('click', '#ckc-edit-profile-form .profile-gender-dropdown-value', function (e) {
    e.preventDefault();
    var selectedGender = $(this).data('value');
    $('#profile-gender-selected').val(selectedGender); // hidden input
});

$('.profile-edit-class').on('click', '.ckc-black-edit-btn', function (e) {
    e.preventDefault();
    $('#ckc-edit-profile-form input').not('#profileState, #profileCity').removeAttr('readonly');
    $(this).addClass('d-none');
    $('.ckc-profile-button-container, .ckc-saluatation-wrapper, .ckc-phone-input-wrapper, .gender-dropdown-individual, .ckc-profile-country-drop-down-section').removeClass('d-none');
    $('.ckc-profile-dropdown').not('.customer-type-dropdown .ckc-profile-dropdown').removeClass('ckc-profile-dropdown');
});

$('.profile-edit-class').on('click', '.ckc-pan-profile-edit-btn', function (e) {
    e.preventDefault();
    $(this).addClass('d-none');
    $('.label-file-upload').addClass('d-none');
    $('#panHolderName, #panNumber').removeAttr('readonly');
    $('.ckc-pan-profile-edit-actions').removeClass('d-none');
    $('#panHolderName, #panNumber').each(function () {
        if ($(this).val() === '---') {
            $(this).val('');
        }
    });
    if (!$('#panHolderName').val()) {
        $('.pan-file-upload').removeClass('d-none');
    }

    $('.file-trigger-pan, .pan-image-close-button, .verifyPanBtn').removeAttr('disabled');
    $('.pan-file-remove').removeClass('cursor-default');
});

$('.profile-edit-class').on('click', '.ckc-gst-back-btn', function (e) {
    e.preventDefault();
    var actionURL = $(this).data('url');
    $.ajax({
        url: actionURL,
        type: 'get',
        success: function (response) {
            if (response.success) {
                $('#ckc-edit-gst-form').html(response.gstForm);
            }
        }
    });
});

/**
 * Starts an OTP resend countdown timer and toggles timer/resend button visibility.
 * @param {string} resendSelector - jQuery selector for resend OTP button.
 * @param {string} timerSelector - jQuery selector for countdown timer display.
 * @param {timeWrapper} timeWrapper - A selector string wrapper
 * @returns {void}
 */
function startOtpTimer(resendSelector, timerSelector, timeWrapper) {
    var defaultDuration = 4 * 60 + 59;
    var $timer = $(timerSelector);
    var $resend = $(resendSelector);
    var configuredDurationRaw = parseInt($timer.data('otp-timer'), 10); // otptimelimit (ms)
    var configuredDurationSeconds = null;
    if (configuredDurationRaw > 0) {
        configuredDurationSeconds = configuredDurationRaw;
        if (configuredDurationRaw >= 1000) {
            configuredDurationSeconds = Math.floor(configuredDurationRaw / 1000);
        }
    }
    var duration = (configuredDurationSeconds && configuredDurationSeconds > 0) ? configuredDurationSeconds : defaultDuration;

    // Clear only this specific timer
    if (otpCountdowns[timerSelector]) {
        clearInterval(otpCountdowns[timerSelector]);
        delete otpCountdowns[timerSelector];
    }

    $(timeWrapper).removeClass('d-none');
    $timer.removeClass('d-none');
    $resend.addClass('d-none');

    var endTime = Date.now() + duration * 1000;
    /**
     * Updates OTP countdown display and restores resend button when timer ends.
     * @returns {void}
     */
    function updateDisplay() {
        var remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        var min = Math.floor(remaining / 60);
        var sec = remaining % 60;

        $timer.text(
            +(min < 10 ? '0' + min : min)
            + ':'
            + (sec < 10 ? '0' + sec : sec)
        );

        if (remaining <= 0) {
            clearInterval(otpCountdowns[timerSelector]);
            delete otpCountdowns[timerSelector];

            $(timeWrapper).addClass('d-none');
            $timer.addClass('d-none');
            $resend.removeClass('d-none');

            $resend.off('click').on('click', function () {
                startOtpTimer(resendSelector, timerSelector, timeWrapper);
            });
        }
    }

    updateDisplay();
    otpCountdowns[timerSelector] = setInterval(updateDisplay, 1000);
}

$(document).on('submit', '#ckc-edit-profile-form', function (e) {
    e.preventDefault();
    var allValid = true;

    $(this).find('input').each(function () {
        if (!validateProfileFields($(this))) {
            allValid = false;
        }
    });

    if (!allValid) {
        var $firstError = $('#ckc-edit-profile-form').find('.is-invalid:visible').first();
        if ($firstError.length) {
            $('html, body').animate({
                scrollTop: $firstError.offset().top - 300
            }, 400);
            $firstError.focus();
        }
        return;
    }

    var actionURL = $(this).attr('action');
    var formData = $(this).serialize();

    $.spinner().start();
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            $.spinner().stop();
            if (response.success) {
                toastMessageHelper.showNotification(profileUpdateToastMsg);
                $('#ckc-edit-profile-form').html(response.profile);
                $('.account-customer-city').text(response.city);
                $('.account-customer-name-content').text(response.firstName + ' ' + response.lastName);
                $('.user-message').text('Hi! ' + response.firstName[0] + response.lastName[0]);
                if ((response.otpFormRequired.phone || response.otpFormRequired.email) && !response.otpFormRequired.success) {
                    toastMessageHelper.showNotification(response.otpFormRequired.message || 'ECOM Coupon applied successfully.');
                } else if (response.otpFormRequired && response.otpFormRequired.success) {
                    if ((response.otpFormRequired && response.otpFormRequired.phone && response.otpFormRequired.emailAddress) || (response.otpFormRequired && response.otpFormRequired.channels.length > 2)) {
                        $('.profile-single-otp-screen').addClass('d-none');
                        $('.profile-otp-screens').removeClass('d-none');
                        $('#verification-profile-otp-modal .modal-body .profile-otp-screens').html(response.otpFormRequired.otpForm);
                        startOtpTimer('#resend-otp-email', '.dual-otp-timer', '#otpTimerEmail');
                    } else {
                        $('.profile-otp-screens').addClass('d-none');
                        $('.profile-single-otp-screen').removeClass('d-none');
                        $('#verification-profile-otp-modal .modal-body .profile-single-otp-screen').html(response.otpFormRequired.otpForm);
                        startOtpTimer('#profile-resend-otp-container', '.profile-timer', '#otpTimerProfile');
                    }
                    $('#verification-profile-otp-modal').modal('show');
                }
            }
            if (response.errorMessage) {
                $('#ckc-edit-profile-form').find('.form-error').text(response.errorMessage);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

/**
 * Validates PAN holder name, PAN format, and uploaded file (Base64).
 * @returns {boolean} True if all PAN fields are valid.
 */
function PanValidations() {
    var isValid = true;
    var $nameInput = $('#panHolderName');
    var $numberInput = $('.pan-number');

    resetPanErrors();

    var nameVal = $.trim($nameInput.val());
    var numberVal = $.trim($numberInput.val()).toUpperCase();
    $numberInput.val(numberVal);

    var base64File = $('#panFileBase64').val();
    if (!nameVal) {
        isValid = false;
        $nameInput.addClass('is-invalid');
        $('.pan-name-error').text($nameInput.data('missing-error') || profileForm.data('mandatory-error'));
    }

    var panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    if (!numberVal) {
        isValid = false;
        $numberInput.addClass('is-invalid');
        $('.pan-number-error').text($numberInput.data('missing-error') || profileForm.data('mandatory-error'));
    } else if (!panRegex.test(numberVal)) {
        isValid = false;
        $numberInput.addClass('is-invalid');
        $('.pan-number-error').text($numberInput.data('valid-error'));
    }

    if (!base64File) {
        isValid = false;
        $('.pan-file-input').addClass('is-invalid');
        $('.pan-file-error').text($('.pan-file-error').data('missing-error'));
    }
    return isValid;
}

$('.profile-edit-class').on('submit', '#ckc-pancard-detail-form', function (e) {
    e.preventDefault();
    var isValid = true;
    isValid = PanValidations();
    if (!isValid) {
        var $firstError = $('#ckc-pancard-detail-form').find('.is-invalid:visible').first();
        if ($firstError.length) {
            $('html, body').animate({
                scrollTop: $firstError.offset().top - 300
            }, 400);

            $firstError.focus();
        }
        return;
    }

    var actionURL = $(this).attr('action');
    var formData = $(this).serialize();

    $.spinner().start();
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            $.spinner().stop();
            if (response.success) {
                $('#ckc-pancard-detail-form').html(response.panForm);
                toastMessageHelper.showNotification(panSectionToastMsg);
            } else if (response.panVerifyFail) {
                $('.pan-number-error').text(response.message);
            } else if (response.panUploadFail) {
                $('.pan-file-error').text(response.message);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

$('.profile-edit-class').on('submit', '#ckc-edit-gst-form', function (e) {
    e.preventDefault();

    if (!$('#profile-gst').val() || (!$('#profile-company-name').val() && !$('#company-section').hasClass('d-none'))
        || (!$('#profile-gst-holder').val() && !$('#gst-holder-name-section').hasClass('d-none'))) {
        var $firstError = $('#ckc-edit-gst-form').find('.invalid-feedback').filter(function () {
            return $.trim($(this).text()).length > 0;
        }).first();
        if ($firstError.length) {
            $('html, body').animate({
                scrollTop: $firstError.offset().top - 300
            }, 400);

            $firstError.focus();
        }
        return;
    }

    var actionURL = $(this).attr('action');
    var formData = $(this).serialize();

    $.spinner().start();
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            $.spinner().stop();
            if (response.success) {
                $('#ckc-edit-gst-form').html(response.gstForm);
                toastMessageHelper.showNotification(gstnUpdateToastMsg);
            } else {
                $('#profile-gst').closest('.form-group').find('.invalid-feedback').text($('#profile-gst').data('missmatch-error'));
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

$(document).on('click', '.profile-dialing-code-drop-section .custom-option-value', function () {
    $('#profile-phone').val('');
    $('#profile-phone').attr('maxlength', $(this).data('phonelength')).attr('data-countrycode', $(this).data('countrycode'));
    $('#customerDialingCode').val($(this).data('countrycode'));
});

$(document).on('click', '.salutation-dropdown .custom-option-value', function () {
    $('#customerTitle').val($(this).data('id'));
});

$(document).on('click', '.erp-salutation-dropdown .custom-option-value', function () {
    $('#erpCustomerTitle').val($(this).text().trim());
});

$(document).on('click', '.erp-profile-dialing-code-drop-section .custom-option-value', function () {
    const countryCode = $(this).data('countrycode');
    const phoneLength = $(this).data('phonelength');

    const $wrapper = $(this).closest('.erp-profile-dialing-code-drop-section');
    const $phoneInput = $('#profile-phone');
    $wrapper.find('.selected-value').text(countryCode);

    $phoneInput
        .val('')
        .attr('maxlength', phoneLength)
        .attr('data-countrycode', countryCode)
        .attr('data-phonelength', phoneLength);

    $wrapper.find('.custom-option-value').removeClass('selected');
    $(this).addClass('selected');

    $wrapper.find('.custom-option-values').hide();
});

/**
 * Cleans and validates ERP profile fields (name, email, phone, PAN).
 * @param {JQuery} $field - jQuery field element to validate.
 * @returns {boolean} True if field is valid, else false.
 */
function validateErpProfileFields($field) {
    var value = $field.val();
    var isValid = true;
    var errorMsg = '';
    var cleanedValue;

    if ($field.attr('id') === 'erp-profile-firstname' || $field.attr('id') === 'erp-profile-lastname') {
        cleanedValue = value.replace(/[^A-Za-z\s]/g, '');
        cleanedValue = cleanedValue.replace(/^\s+/, '');
        if (cleanedValue !== value) {
            $field.val(cleanedValue);
        }
        value = cleanedValue;

        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value.trim()) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    } else if ($field.attr('type') === 'email') {
        cleanedValue = value.replace(/[^A-Za-z0-9@._-]/g, '');
        if (cleanedValue !== value) $field.val(cleanedValue);

        value = cleanedValue.trim();

        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        var emailPattern = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
        if (isValid && value && !emailPattern.test(value)) {
            isValid = false;
            errorMsg = $field.data('invalid-error');
        }
    } else if ($field.attr('id') === 'panHolderName' || $field.attr('id') === 'panNumber') {
        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value.trim()) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    } else if ($field.attr('id') === 'erp-customer-dob') {
        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value.trim()) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    } else if ($field.attr('type') === 'tel') {
        cleanedValue = value.replace(/[^0-9]/g, '');
        if (cleanedValue !== value) $field.val(cleanedValue);
        value = cleanedValue;

        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }

        var requiredLength = parseInt($field.attr('data-phonelength'), 10)
            || parseInt($field.attr('maxlength'), 10)
            || 10;

        var countryCode = $field.attr('data-countrycode');

        if (countryCode === '+91' && value.length > 0) {
            if (!/^[6-9]/.test(value)) {
                $field.val('');
                value = '';
                isValid = false;
                errorMsg = $field.data('format-error');
            }
        }

        if (isValid && value.length !== requiredLength) {
            isValid = false;
            errorMsg = 'Enter valid ' + requiredLength + '-digit phone number';
        }
    } else {
        value = value.trim();
        if (($field.prop('required') || $field.closest('.form-group').hasClass('required')) && !value) {
            isValid = false;
            errorMsg = $field.data('missing-error');
        }
    }
    var $errorDiv;
    $errorDiv = $field.closest('.form-group').find('.invalid-feedback');

    if (!isValid) {
        $field.addClass('is-invalid');
        $errorDiv.text(errorMsg);
        if ($field.attr('id') === 'erp-profile-firstname') {
            $('#erp-profile-update-form .erp-salutation-name-wrapper').addClass('is-error');
        } else if ($field.attr('id') === 'erp-profile-phone') {
            $('#erp-profile-update-form .phone-input-wrapper').addClass('is-error');
        }
    } else {
        $field.removeClass('is-invalid');
        $errorDiv.text('');
        if ($field.attr('id') === 'erp-profile-firstname') {
            $('#erp-profile-update-form .erp-salutation-name-wrapper').removeClass('is-error');
        } else if ($field.attr('id') === 'erp-profile-phone') {
            $('#erp-profile-update-form .phone-input-wrapper').removeClass('is-error');
        }
    }

    return isValid;
}

$('.profile-edit-class').on('click', '.erp-customer-social-profiles', function () {
    var $inputs = $(this).closest('.ckc-customer-social-profiles').find('input');
    $inputs.each(function () {
        if ($.trim($(this).val()) === '---') {
            $(this).val('');
        }
        $(this).removeAttr('readonly');
    });
    $('.erp-customer-social-profiles').addClass('d-none');
    $('.erp-socialprofile-sumbit-btns').removeClass('d-none');
});

$('.profile-edit-class').on('submit', '#ckc-customer-social-profile-form', function (e) {
    e.preventDefault();
    var url = $(this).attr('action');
    var formData = $(this).serialize();

    $.spinner().start();
    $.ajax({
        url: url,
        type: 'post',
        data: formData,
        success: function (response) {
            $.spinner().stop();
            if (response.success) {
                $('#ckc-customer-social-profile-form').html(response.socialProfileForm);
                toastMessageHelper.showNotification(socialMediaSectionToastMsg);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

/**
 * Hides ERP toggle section helpers and clears only the fields that should reset.
 * Preserves checked checkboxes/radios so returning users do not lose their choice.
 * @param {jQuery} $wrapper - Section wrapper referenced by data-target
 */
function resetErpToggleFields($wrapper) {
    $wrapper.find('input, textarea, select').each(function () {
        var $field = $(this);

        if ($field.is(':checkbox, :radio')) return;

        var defaultValue = $field.data('value');
        $field.val(defaultValue !== undefined ? defaultValue : '');
        $field.removeClass('is-invalid');
    });

    $wrapper.find('.custom-drop-down-section').each(function () {
        var $section = $(this);
        var $label = $section.find('.selected-value');
        var $options = $section.find('.custom-option-value');

        if ($section.attr('id') === 'erp-country-group') {
            var countryName = $section.data('country-name');
            var countryCode = $section.data('countrycode');

            $label.text(countryName);

            $options.removeClass('selected');
            $options.filter(function () {
                return (
                    $(this).data('country-name') === countryName
                    || $(this).data('countrycode') === countryCode
                );
            }).addClass('selected');
        } else if ($section.hasClass('erp-profile-dialing-code-drop-section')) {
            var dialCode = $section.data('countrycode');
            var phoneLength = $section.data('phonelength');

            $label.text(dialCode);

            $options.removeClass('selected');
            $options.filter(function () {
                return $(this).data('countrycode') === dialCode;
            }).addClass('selected');

            $('#profile-phone')
                .val($('#profile-phone').data('value'))
                .attr({
                    maxlength: phoneLength,
                    'data-countrycode': dialCode,
                    'data-phonelength': phoneLength
                });
        } else {
            var value = $section.data('value');
            var display = $section.find('.custom-drop-down').data('display');

            $label.text(display);

            $options.removeClass('selected');
            $options.filter(function () {
                return $(this).data('id') === value;
            }).addClass('selected');
        }
    });

    $wrapper.find('.invalid-feedback').text('');
}

$('body').on('hidden.bs.modal', '#erp-customer-request-modal', function () {
    var $modal = $(this);

    $modal.find('.erp-toggle-checkbox').prop('checked', false);

    $modal.find('.erp-toggle-checkbox').each(function () {
        var target = $(this).data('target');
        var $wrapper = $(target);

        if (!$wrapper.length) return;

        $wrapper.addClass('d-none');
        $wrapper.find('input, textarea, select').prop('disabled', true);

        resetErpToggleFields($wrapper);
    });
});

$('body').on('change', '.erp-toggle-checkbox', function () {
    var $checkbox = $(this);
    var target = $checkbox.data('target');
    var $fieldWrapper = $(target);
    var isChecked = $checkbox.is(':checked');
    var $fields = $fieldWrapper.find('input, textarea, select');

    if ($fieldWrapper.attr('id') === 'erp-phone-group') {
        $('#erpCustomerDialingCode').prop('disabled', !isChecked);
    }
    if ($fieldWrapper.attr('id') === 'erp-firstname-group') {
        $('#erpCustomerTitle').prop('disabled', !isChecked);
    }
    if ($fieldWrapper.attr('id') === 'erp-address-group') {
        $('#erpProfileCountry').prop('disabled', !isChecked);
    }

    if (isChecked) {
        $fieldWrapper.removeClass('d-none');
        $fields.prop('disabled', false);
        return;
    }

    $fieldWrapper.addClass('d-none');
    $fields.prop('disabled', true);

    resetErpToggleFields($fieldWrapper);
});

$('.profile-edit-class').on('input', '#erp-profile-update-form input, #erp-pan-upload input', function () {
    validateErpProfileFields($(this));
});

$('.profile-edit-class').on('submit', '#erp-profile-update-form', function (e) {
    e.preventDefault();
    var isValid = true;
    var $form = $(this);
    if ($form.find('.erp-toggle-checkbox:checked').length < 1) {
        toastMessageHelper.showNotification($('#customerRequestToastMsg').val());
        return;
    }

    $form.find('.is-invalid').removeClass('is-invalid');
    $form.find('.invalid-feedback').text('');

    $form.find('.erp-toggle-checkbox:checked').each(function () {
        var $group = $($(this).data('target'));
        if (!$group.length) {
            return;
        }

        $group.find('input:enabled').each(function () {
            if (!validateErpProfileFields($(this))) {
                isValid = false;
            }
        });
    });

    if (!isValid) {
        var $firstError = $form.find('.is-invalid:visible').first();
        if ($firstError.length) {
            var $modalBody = $form.closest('.erp-profile-update-form-modal-body');
            $($modalBody).animate({
                scrollTop: $modalBody.scrollTop()
                           + $firstError.offset().top
                           - $modalBody.offset().top - 100
            }, 400);
            $firstError.focus();
        }
        return;
    }

    var url = $form.attr('action');
    var formData = $form.serialize();
    $.spinner().start();
    $.ajax({
        url: url,
        type: 'post',
        data: formData,
        success: function (response) {
            if (response.success && !response.message) {
                $('#erp-customer-request-modal').modal('hide');
                $('#erp-customer-request-success').modal('show');
            } else if (response.message) {
                $('#erp-customer-request-modal').modal('hide');
                $('#erp-customer-request-fail').modal('show');
            } else if (response.redirectUrl) {
                window.location.href = response.redirectUrl;
            } else {
                $('.erp-request-service-error').text(response.error).removeClass('d-none').addClass('d-block');
            }
            $.spinner().stop();
        }
    });
});

$('body').on('click', '.erp-customer-request-btn', function (e) {
    e.preventDefault();
    var url = $(this).data('url');

    $.ajax({
        url: url,
        type: 'get',
        success: function (response) {
            if (response.success) {
                $('#erp-profile-update-form').html(response.profileRequestForm);
                $('#erp-customer-request-modal').modal('show');
            } else {
                window.location.href = response.redirectUrl;
            }
        }
    });
});

$('.profile-edit-class').on('click', '.erp-profile-dial-code-value', function () {
    $('#erpCustomerDialingCode').val($(this).data('countrycode'));
    $('#erp-profile-phone').val('');
    $('#erp-profile-phone').attr('maxlength', $(this).data('phonelength'));
    $('#erp-profile-phone').attr('data-phonelength', $(this).data('phonelength'));
});

$('.profile-edit-class').on('click', '.erp-customer-cancel-btn', function (e) {
    e.preventDefault();
    $('#erp-customer-request-modal').modal('hide');
});

$('.profile-edit-class').on('click', '.erp-pan-upload-edit', function (e) {
    e.preventDefault();
    $('#panHolderName, #panNumber').val('');
    $('#panHolderName, #panNumber').prop('readonly', false);
    $('#panChooseBtn, .file-trigger-pan, .erp-pancard-sumbit-btns, .pan-image-close-button').removeClass('d-none').removeAttr('disabled');
    $('.pan-file-preview, .label-file-upload, .erp-pan-upload-edit').addClass('d-none');
});

$('.profile-edit-class').on('click', '.ckc-erp-pan-back-a-btn', function (e) {
    e.preventDefault();
    var actionURL = $(this).data('url');
    $.ajax({
        url: actionURL,
        type: 'get',
        success: function (response) {
            if (response.success) {
                $('#erp-pan-upload').html(response.panForm);
            }
        }
    });
});

$('.profile-edit-class').on('submit', '#erp-pan-upload', function (e) {
    e.preventDefault();
    var isValid = true;
    isValid = PanValidations();

    if (!isValid) {
        var $firstError = $('#erp-pan-upload').find('.is-invalid:visible').first();
        if ($firstError.length) {
            $('html, body').animate({
                scrollTop: $firstError.offset().top - 200
            }, 400);

            $firstError.focus();
        }
        return;
    }

    var actionURL = $(this).attr('action');
    var formData = $(this).serialize();

    $.spinner().start();
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            $.spinner().stop();
            if (response.success) {
                $('#erp-pan-upload').html(response.panForm);
                toastMessageHelper.showNotification(panSectionToastMsg);
            } else if (response.panVerifyFail) {
                $('.pan-number-error').text(response.message);
            } else if (response.panUploadFail) {
                $('.pan-file-error').text(response.message);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

$('.profile-edit-class').on('click', '.ckc-erp-socialprofile-back-btn', function () {
    var actionURL = $(this).data('url');
    $.ajax({
        url: actionURL,
        type: 'get',
        success: function (response) {
            if (response.success) {
                $('#ckc-customer-social-profile-form').html(response.socialProfileForm);
            }
        }
    });
});

$('.profile-edit-class').on('submit', '#profile-otp-verification-multiple-form', function (e) {
    e.preventDefault();
    var actionURL = $(this).attr('action');
    var mobileOtp = $('#phoneOtp1,#phoneOtp2,#phoneOtp3,#phoneOtp4,#phoneOtp5,#phoneOtp6').map(function () { return this.value; }).get().join('');
    var emailOtp = $('#emailOtp1,#emailOtp2,#emailOtp3,#emailOtp4,#emailOtp5,#emailOtp6').map(function () { return this.value; }).get().join('');
    $('#phoneOtpHidden').val(mobileOtp);
    $('#emailOtpHidden').val(emailOtp);

    if (mobileOtp.length < 6 && emailOtp.length < 6) {
        $('.otp-missing-error-phone').removeClass('d-none');
        $('.otp-missing-error-email').removeClass('d-none');
        return;
    } if (mobileOtp.length < 6) {
        $('.otp-missing-error-phone').removeClass('d-none');
        return;
    } if (emailOtp.length < 6) {
        $('.otp-missing-error-email').removeClass('d-none');
        return;
    }

    var formData = $(this).serialize();
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            if (response.success) {
                $('#verification-profile-otp-modal').modal('hide');
                $('.account-customer-email').text(response.email);
                $(document).trigger('profile:edit');
                toastMessageHelper.showNotification('Otp verified successfully');
            } else if (!response.otpValidation.isWithinTimeLimitForEmail && !response.otpValidation.isWithinTimeLimitForPhone) {
                $('.error-otp-message-phone, .error-otp-message-email').removeClass('d-none').text('Your OTP has expired. Please resend OTP to try again.');
            } else if (!response.otpValidation.isWithinTimeLimitForEmail) {
                $('.error-otp-message-email').removeClass('d-none').val('Your OTP has expired. Please resend OTP to try again.');
            } else if (!response.otpValidation.isWithinTimeLimitForPhone) {
                $('.error-otp-message-phone').removeClass('d-none').val('Your OTP has expired. Please resend OTP to try again.');
            } else if (!response.otpValidation.isEmailOtpMatch && !response.otpValidation.isPhoneOtpMatch) {
                $('.error-otp-message-phone, .error-otp-message-email').removeClass('d-none').text('Invalid OTP');
            } else if (!response.otpValidation.isEmailOtpMatch) {
                $('.error-otp-message-email').removeClass('d-none').val('Invalid OTP');
            } else {
                $('.error-otp-message-phone').removeClass('d-none').val('Invalid OTP');
            }
        }
    });
});

$('.profile-edit-class').on('submit', '#profile-otp-verification-form', function (e) {
    e.preventDefault();
    var actionURL = $(this).attr('action');

    var otp = $('#otp-input1,#otp-input2,#otp-input3,#otp-input4,#otp-input5,#otp-input6').map(function () { return this.value; }).get().join('');
    $('#otpType').val(otp);

    if (otp.length < 6) {
        $('.otp-missing-error').removeClass('d-none');
        return;
    }

    var formData = $(this).serialize();
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            if (response.success) {
                $('#verification-profile-otp-modal').modal('hide');
                if (response.email) {
                    $('.account-customer-email').text(response.email);
                }
                toastMessageHelper.showNotification($('.otpVerifiedToastMsg').val());
                $(document).trigger('profile:edit');
            } else {
                $('.error-otp-message').removeClass('d-none').text('Invalid OTP');
            }
        }
    });
});

/**
 * Sets the active OTP input and removes active state from others.
 * @param {JQuery} $otpInput - Current OTP input element.
 * @returns {void}
 */
function setActive($otpInput) {
    $('.otp-input').removeClass('active');
    $('.otp-input-class').removeClass('active');

    // Add active to current input and its wrapper
    $otpInput.addClass('active');
    $otpInput.closest('.otp-input-class').addClass('active');
}

// When user clicks on any OTP box → activate it
$('.profile-edit-class').on('focus click', '.otp-input', function () {
    setActive($(this));
});

// When typing → move next & also set active
$('.profile-edit-class').on('input', '.otp-input', function () {
    $('.error-otp-message, .otp-missing-error').addClass('d-none');
    var currentInput = $(this);
    if (currentInput.attr('id') === 'phoneOtp1' || currentInput.attr('id') === 'phoneOtp2' || currentInput.attr('id') === 'phoneOtp3'
        || currentInput.attr('id') === 'phoneOtp4' || currentInput.attr('id') === 'phoneOtp5' || currentInput.attr('id') === 'phoneOtp6') {
        $('#error-phone-otp, .otp-missing-error-phone').addClass('d-none');
    } else {
        $('#error-email-otp, .otp-missing-error-email').addClass('d-none');
    }
    var val = currentInput.val();

    setActive(currentInput); // Apply active on input

    if (/^[0-9]$/.test(val)) {
        currentInput.closest('.otp-input-class')
            .next()
            .find('.otp-input')
            .focus();
    } else {
        currentInput.val('');
    }
});

// On backspace → move back & set active
$('.profile-edit-class').on('keydown', '.otp-input', function (e) {
    var currentInput = $(this);

    if (e.key === 'Backspace' && currentInput.val() === '') {
        var prevWrapper = currentInput.closest('.otp-input-class').prev();
        var prevInput = prevWrapper.find('.otp-input');

        if (prevInput.length) {
            prevInput.focus();
            setActive(prevInput);
        } else {
            setActive(currentInput);
        }
    }
});

$(document).on('click', function (e) {
    if (!$(e.target).closest('.otp-input-class').length) {
        $('.otp-input').removeClass('active');
        $('.otp-input-class').removeClass('active');
    }
});

$('.profile-edit-class').on('click', '#resend-otp-phone, #resend-otp-email, #profile-resend-otp-container', function () {
    var actionURL = $(this).data('url');
    var formData;
    if ($(this).attr('id') === 'profile-resend-otp-container') {
        var $form = $('#profile-otp-verification-form');
        formData = $form.serialize();
    } else {
        formData = $('#profile-otp-verification-multiple-form').serialize();
    }
    $.ajax({
        url: actionURL,
        type: 'post',
        data: formData,
        success: function (response) {
            if (response.success) {
                toastMessageHelper.showNotification(response.message || 'OTP resent successfully.');
            }
        }
    });
});

$('.ckc-profile-update-forms').on('shown.bs.modal', '#verification-profile-otp-modal', function () {
    if (!$('.profile-single-otp-screen').hasClass('d-none')) {
        $('.profile-single-otp-screen #otp-input1').focus();
    } else {
        $('.profile-otp-screens #phoneOtp1').focus();
    }
});
