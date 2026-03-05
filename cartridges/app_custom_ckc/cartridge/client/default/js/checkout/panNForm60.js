'use strict';

var $body = $('body');
var toastMessageHelper = require('../utils/toastMessageHelper');
var panNForm60Form = $('#pan-n-form60-verificarion-form');

var MAX_FILE_BYTES = panNForm60Form.data('max-file-size');
var PAN_ALLOWED_TYPES = panNForm60Form.find('#panFile').data('allowed-types');
var FORM60_ALLOWED_TYPES = panNForm60Form.find('#form60File').data('allowed-types');

/**
 * Convert bytes to megabytes (2 decimal places).
 * @param {number} bytes - The size in bytes.
 * @returns {string} The size in megabytes as a string.
 */
function bytesToMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(2);
}

/* ---------------------- Error reset helpers ---------------------- */

/**
 * Clears PAN-related error states and messages in the form.
 */
function resetPanErrors() {
    $('.pan-name, .pan-number, .pan-file-input').removeClass('is-invalid');
    $('.pan-name-error, .pan-number-error, .pan-file-error').text('');
}

/**
 * Clears Form 60 file error state and message.
 */
function resetForm60Errors() {
    $('.form60-file-input').removeClass('is-invalid');
    $('.form60-file-error').text('');
}

/* ---------------------- Clear file helpers ----------------------- */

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

/**
 * Resets Form 60 file selection, preview UI, and related errors.
 */
function clearForm60FileSelection() {
    $('#form60FileBase64, #form60FileName, #form60File').val('');

    var $uploadBlock = $('.form60-file-upload');
    var $previewBlock = $('.form60-file-preview');

    $previewBlock.addClass('d-none');
    $previewBlock.find('.form60-file-thumb').attr('src', '').addClass('d-none');
    $previewBlock.find('.pdf-thumb').addClass('d-none');
    $previewBlock.find('.form60-file-name').text('');

    $uploadBlock.removeClass('d-none');

    resetForm60Errors();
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
        $errorEl.text(panNForm60Form.data('file-size-exceeds'));
        return false;
    }

    $input.removeClass('is-invalid');
    $errorEl.text('');
    return true;
}

/* ---------------------- Client-side validation ------------------- */

/**
 * Performs client-side validation for PAN details and file upload.
 *
 * @returns {boolean} True if all PAN fields are valid; otherwise false.
 */
function validatePanClientSide() {
    var isValid = true;

    var $nameInput = $('.pan-name');
    var $numberInput = $('.pan-number');
    var $fileError = $('.pan-file-error');

    resetPanErrors();

    var nameVal = $.trim($nameInput.val());
    var numberVal = $.trim($numberInput.val()).toUpperCase();
    $numberInput.val(numberVal);

    var base64File = $('#panFileBase64').val();

    // Skip validation for readonly fields (already submitted PAN)
    var isNameReadonly = $nameInput.prop('readonly');
    var isNumberReadonly = $numberInput.prop('readonly');
    var hasExistingFile = base64File && base64File.length > 0;

    // 1. Name mandatory + alphabets + spaces (skip if readonly)
    if (!isNameReadonly && !nameVal) {
        isValid = false;
        $nameInput.addClass('is-invalid');
        $('.pan-name-error').text(panNForm60Form.data('mandatory-error'));
    }

    // 2. PAN mandatory + PAN format (skip if readonly)
    var panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    if (!isNumberReadonly) {
        if (!numberVal) {
            isValid = false;
            $numberInput.addClass('is-invalid');
            $('.pan-number-error').text(panNForm60Form.data('mandatory-error'));
        } else if (!panRegex.test(numberVal)) {
            isValid = false;
            $numberInput.addClass('is-invalid');
            $('.pan-number-error').text($numberInput.data('valid-error'));
        }
    }

    // 3. File mandatory (skip if already has existing file from previous submission)
    if (!hasExistingFile) {
        isValid = false;
        $('.pan-file-input').addClass('is-invalid');
        $fileError.text(panNForm60Form.data('mandatory-error'));
    }

    return isValid;
}

/**
 * Performs client-side validation for Form 60 file upload.
 *
 * @returns {boolean} True if Form 60 file is valid; otherwise false.
 */
function validateForm60ClientSide() {
    var isValid = true;
    var $fileError = $('.form60-file-error');

    resetForm60Errors();

    var base64 = $('#form60FileBase64').val();
    if (!base64) {
        isValid = false;
        $('.form60-file-input').addClass('is-invalid');
        $fileError.text($fileError.data('mandatory-error'));
    }

    return isValid;
}

/* --------------------------- Events ------------------------------ */

// PAN name: only alphabets + spaces, forced uppercase
$body.on('input', '.pan-name', function () {
    if (this.readOnly) return;
    $('.pan-name-error').text('');
    this.value = this.value.replace(/^\s+|[^A-Za-z\s]/g, '').toUpperCase();
    $(this).removeClass('is-invalid');
});

// PAN number: force uppercase
$body.on('input', '.pan-number', function () {
    if (this.readOnly) return;
    $('.pan-number-error').text('');
    this.value = this.value.replace(/^\s+|/, '').toUpperCase();
    $(this).removeClass('is-invalid');
});

// Trigger file pickers
$body.on('click', '.file-trigger-pan', function () {
    if ($(this).prop('disabled')) return;
    $('#panFile').trigger('click');
});

$body.on('click', '.file-trigger-form60', function () {
    $('#form60File').trigger('click');
});

// PAN file select (JPG/PNG)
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
        var dataUrl = evt.target.result; // "data:image/jpeg;base64,..."
        var parts = dataUrl.split(',');
        var base64 = parts[1];

        $('#panFileBase64').val(base64);
        $('#panFileName').val(file.name);

        var $uploadBlock = $('.pan-file-upload');
        var $previewBlock = $('.pan-file-preview');

        $previewBlock.find('.pan-file-thumb').attr('src', dataUrl);
        $previewBlock.find('.pan-file-name').text(file.name);
        $previewBlock.find('.pan-file-size').text(bytesToMB(file.size) + ' MB');

        $uploadBlock.addClass('d-none');
        $previewBlock.removeClass('d-none');
    };

    reader.readAsDataURL(file);
});

// Form 60 file select (JPG/PNG/PDF)
$body.on('change', '#form60File', function (e) {
    var fileInput = e.target;
    var $fileError = $('.form60-file-error');

    if (!fileInput.files || !fileInput.files.length) {
        return;
    }

    var file = fileInput.files[0];

    if (!validateFileTypeAndSize(
        file,
        FORM60_ALLOWED_TYPES,
        $('.form60-file-input'),
        $fileError,
        $fileError.data('invalid-error')
    )) {
        fileInput.value = '';
        return;
    }

    var isPDF = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

    var reader = new FileReader();
    reader.onload = function (evt) {
        var dataUrl = evt.target.result; // "data:...;base64,...."
        var parts = dataUrl.split(',');
        var base64 = parts[1];

        $('#form60FileBase64').val(base64);
        $('#form60FileName').val(file.name);

        var $uploadBlock = $('.form60-file-upload');
        var $previewBlock = $('.form60-file-preview');

        if (isPDF) {
            $previewBlock.find('.pdf-thumb').removeClass('d-none');
            $previewBlock.find('.form60-file-thumb').addClass('d-none');
        } else {
            $previewBlock.find('.form60-file-thumb')
                .attr('src', dataUrl)
                .removeClass('d-none');
            $previewBlock.find('.pdf-thumb').addClass('d-none');
        }

        $previewBlock.find('.form60-file-name').text(file.name);

        $uploadBlock.addClass('d-none');
        $previewBlock.removeClass('d-none');
    };

    reader.readAsDataURL(file);
});

// Remove file selection
$body.on('click', '.pan-file-remove', function () {
    clearPanFileSelection();
});

// Remove Form 60 file selection
$body.on('click', '.form60-file-remove', function () {
    clearForm60FileSelection();
});

$('input[type="radio"][name="panOption"]').on('change', function () {
    resetPanErrors();
    resetForm60Errors();
});

/**
 * Scroll to Pan form
 */
function scrollToPanForm() {
    $('html, body').animate({
        scrollTop: panNForm60Form.offset().top - 120
    }, 400);
}

// Submit
$body.on('click', '#pan-submit', function () {
    var selected = $('input[name="panOption"]:checked').val();

    if (selected === 'PAN') {
        if (!validatePanClientSide()) {
            scrollToPanForm();
            return;
        }
    } else if (selected === 'FORM60') {
        if (!validateForm60ClientSide()) {
            scrollToPanForm();
            return;
        }
    }

    var url = panNForm60Form.data('submit-url');

    var formData = new FormData();
    var $form = $('#pan-n-form60-verificarion-form');

    // Add form fields including base64 data
    $form.find('input, select, textarea').each(function () {
        var $field = $(this);
        var fieldName = $field.attr('name');
        if ($field.attr('type') !== 'file' && fieldName) {
            if ($field.is(':radio, :checkbox') && !$field.is(':checked')) {
                return;
            }

            if (selected === 'PAN' && fieldName.indexOf('form60') > -1) {
                return;
            }

            if (selected === 'FORM60' && fieldName.indexOf('pan') > -1 && fieldName !== 'panOption') {
                return;
            }

            formData.append(fieldName, $field.val());
        }
    });

    // Add files directly
    var panFile = $('#panFile')[0].files[0];
    var form60File = $('#form60File')[0].files[0];

    if (selected === 'PAN' && panFile) {
        formData.append('panFile', panFile);
    }
    if (selected === 'FORM60' && form60File) {
        formData.append('form60File', form60File);
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'POST',
        data: formData,
        processData: false,
        contentType: false,
        success: function (response) {
            $.spinner().stop();

            if (!response || !response.success) {
                clearForm60FileSelection();
                toastMessageHelper.showNotification(response.message);
                return;
            }

            toastMessageHelper.showNotification(response.message);
        },
        error: function () {
            $.spinner().stop();
            toastMessageHelper.showNotification(response.message);
        }
    });
});

/**
 * Check if PAN/Form60 is already submitted and disable fields
 */
function checkAndDisablePanFields() {
    var panSubmitted = panNForm60Form.data('pan-submitted') === true;
    var form60Submitted = panNForm60Form.data('form60-submitted') === true;

    if (panSubmitted) {
        $('#panHolderName, #panNumber').prop('readonly', true);
        $('#panFile, .file-trigger-pan, #pan-submit').prop('disabled', true);
        $('#pan-submit').text($('.pan-block').data('already-submitted'));
        $('.pan-file-remove').remove();
    }

    if (form60Submitted) {
        $('#form60File, .file-trigger-form60, #pan-submit').prop('disabled', true);
        $('#pan-submit').text($('.pan-block').data('already-submitted'));
        $('.form60-file-remove').remove();
    }
}

// Check on page load
$(document).ready(function () {
    checkAndDisablePanFields();
});

// Re-check when checkout view updates
$('body').on('checkout:updateCheckoutView', function () {
    checkAndDisablePanFields();
});
