'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

/**
* Validates a single input or textarea field.
* Displays an error message if the field is empty, using the message
* from its `data-missing` attribute. Removes the message if the field is valid.
*
* @param {jQuery} $input - The jQuery-wrapped input or textarea element to validate
* @returns {boolean} isValidInput - Returns true if the field is valid, false otherwise
*/
function validateField($input) {
    var value = $input.val().trim();
    var missingMsg = $input.data('missing');
    var $errorDiv = $input.closest('.input-field-group, .description-message').next('.error-message');
    var isValidInput;

    if (value === '') {
        $errorDiv.text(missingMsg).removeClass('d-none').addClass('d-block');
        $input.addClass('is-invalid');
        isValidInput = false;
    } else {
        $errorDiv.text('').addClass('d-none').removeClass('d-block');
        $input.removeClass('is-invalid');
        isValidInput = true;
    }

    return isValidInput;
}

var giftFrom = '';
var giftTo = '';
var giftMessage = '';
$(document).on('click', '#giftWrap-btn', function (e) {
    e.preventDefault();

    var pid = $(this).data('pid');
    var uuid = $(this).data('uuid');
    var url = $(this).data('url');

    $.ajax({
        url: url,
        method: 'GET',
        data: { pid: pid, uuid: uuid },
        dataType: 'json',
        success: function (data) {
            var modalId = '#staticBackdrop-' + uuid;
            if (data && data.modalHtml) {
                $(modalId).modal('hide');
                if (!$(modalId).length > 0) {
                    $('body').append(data.modalHtml);
                }
                $(modalId).modal('show');
            }

            if (data && data.dataobj) {
                giftFrom = data.dataobj.giftwrapfrom || '';
                giftTo = data.dataobj.giftwrapto || '';
                giftMessage = data.dataobj.giftwrapmessage || '';
            }
            var $parent = $(modalId);
            $parent.find('input[name="from"]').val(giftFrom);
            $parent.find('input[name="to"]').val(giftTo);
            $parent.find('textarea[name="message"]').val(giftMessage);
            $parent.find('.error-message').addClass('d-none').removeClass('d-block');
        },
        error: function () {
            toastMessageHelper.showNotification('something went wrong. Please try again later.');
        }
    });
});

$(document).on('click', '.gift-wrap-save, .gift-wrap-delete', function () {
    var $parent = $(this).closest('.gift-wrap-modal');
    var $cardmodal = $(this).attr('data-lineitemid');
    var isSave = $(this).hasClass('gift-wrap-save');
    var isDelete = $(this).hasClass('gift-wrap-delete');
    var giftWrapid = $parent.find('#giftWrap-id').val();
    var isValid = true;
    if (isSave) {
        $parent.find('.form-input').each(function () {
            if (!validateField($(this))) {
                isValid = false;
            }
        });

        if (!isValid) {
            const firstInvalid = $parent.find('.form-input.is-invalid').first();

            if (firstInvalid.length) {
                const scrollTarget = firstInvalid.closest('.form-group');

                $('.giftwrap-modal').animate({
                    scrollTop: scrollTarget.position().top - 50
                }, 800);
            }
            return;
        }
    }

    if (isDelete) {
        var fromVal = $parent.find('input[name="from"]').val().trim();
        var toVal = $parent.find('input[name="to"]').val().trim();
        var messageVal = $parent.find('textarea[name="message"]').val().trim();

        if (fromVal === '' && toVal === '' && messageVal === '') {
            $('.accordion .collapse.show').removeClass('show');
            $parent.find('.accordion-button').addClass('collapsed');
            $('.closewrap').trigger('click');
            return;
        }
        var hasAnyValue = fromVal !== '' || toVal !== '' || messageVal !== '';
        var isGiftNotSaved = !$('.gift-wrap-save').hasClass('giftsaved') || !giftWrapid;
        if (hasAnyValue && isGiftNotSaved) {
            $('.accordion .collapse.show').removeClass('show');
            $parent.find('.accordion-button').addClass('collapsed');
            $('.closewrap').trigger('click');
            return;
        }
        $parent.find('input[name="from"], input[name="to"], textarea[name="message"]').val('');
    }

    var from = $parent.find('#from').val();
    var to = $parent.find('#to').val();
    var url = $parent.find('#url').val();
    var uuid = $parent.find('#uuid').val();
    var paramessage = $parent.find('#paramessage').val();

    var giftobject = {
        frommessage: from,
        tomessage: to,
        paramessage: paramessage,
        uuid: uuid,
        giftWrapid: giftWrapid,
        giftwrapsave: isSave,
        giftwrapdelete: !isSave
    };

    var $btnparent = $('#item-' + uuid).find('.giftWrap-btn');

    $.spinner().start();
    $.ajax({
        url: url,
        type: 'POST',
        data: giftobject,
        dataType: 'json',
        success: function (response) {
            if (isSave) {
                $($cardmodal).find('.image-bow').removeClass('d-none');
                $parent.find('.gift-wrap-delete').addClass('active');
                $parent.find('.gift-wrap-save').addClass('giftsaved');
                $('.accordion .collapse.show').removeClass('show');
                $parent.find('.accordion-button').addClass('collapsed');
                $btnparent.addClass('giftwrapsaved');
            } else {
                $($cardmodal).find('.image-bow').addClass('d-none');
                $parent.find('.gift-wrap-delete').removeClass('active');
                $parent.find('.gift-wrap-save').removeClass('giftsaved');
                $('.accordion .collapse.show').removeClass('show');
                $parent.find('.accordion-button').addClass('collapsed');
                $btnparent.removeClass('giftwrapsaved');
            }
            $('.closewrap').trigger('click');
            $.spinner().stop();
            toastMessageHelper.showNotification(response.message);
        },
        error: function () {
            toastMessageHelper.showNotification('Something went wrong. Please try again.');
            $.spinner().stop();
        }
    });
});

$(document).on('click', '.suggestionlist ul li', function () {
    var suggestion = $(this).text();
    var $parent = $(this).closest('.gift-wrap-modal');
    $parent.find('.paramessage').val(suggestion);
    $('.suggestionlist ul li').removeClass('selected');
    $(this).addClass('selected');
});

$(document).on('click', '.closewrap', function (e) {
    if (!e.originalEvent) {
        return;
    }

    var $parent = $(this).closest('.gift-wrap-modal');
    var giftWraped = $parent.find('#giftWraped').val() === 'true';

    if (!$parent.find('.gift-wrap-delete').hasClass('active') && !giftWraped) {
        $parent.find('input[name="from"], input[name="to"], textarea[name="message"]').val('');
        $('.accordion .collapse.show').removeClass('show');
        $parent.find('.accordion-button').addClass('collapsed');
        $parent.find('.suggestionlist ul li').removeClass('selected');
        $parent.find('.form-input').each(function (index) {
            const input = $(this);
            var value = input.val().trim();

            const feedbackDiv = input.closest('.form-group').find('.error-message').eq(index);

            if (value === '') {
                feedbackDiv.text('').addClass('d-none').removeClass('d-block');
                input.addClass('is-invalid');
            }
        });
    } else {
        $('.accordion .collapse.show').removeClass('show');
        $parent.find('.accordion-button').addClass('collapsed');
    }
});

var isAnimating = false;
$(document).on('click', '.see-order-summarybtn', function () {
    if (isAnimating) return;
    const target = $('.cart-order-summary');
    const targetTop = target.offset().top - 150;
    const currentScroll = $(window).scrollTop();
    if (Math.abs(currentScroll - targetTop) > 30) {
        isAnimating = true;
        $('html, body').animate(
            { scrollTop: targetTop },
            300,
            function () {
                isAnimating = false;
            }
        );
    }
});

$(window).on('wheel touchmove', function () {
    if (isAnimating) {
        $('html, body').stop();
        isAnimating = false;
    }
});

$(document).ready(function () {
    $('.suggestionlist ul li').on('click', function () {
        $(this).siblings().removeClass('selected');
        $(this).addClass('selected');
    });
});

$(document).on('input', '#from, #to, .paramessage', function () {
    var $parent = $(this).closest('.gift-wrap-modal');
    var $currentField = $(this);
    var maxlimit = $('#maxlimit').val();
    var fromVal = $parent.find('input[name="from"]').val().trim();
    var toVal = $parent.find('input[name="to"]').val().trim();
    var msgVal = $parent.find('textarea[name="message"]').val().trim();
    var totalWords = fromVal.split(/\s+/).filter(Boolean).length
        + toVal.split(/\s+/).filter(Boolean).length
        + msgVal.split(/\s+/).filter(Boolean).length;
    var charaterlimit = $('#charaterlimit').val();
    var maxWords = parseInt(charaterlimit, 10);

    if (totalWords > maxWords) {
        if (!$currentField.data('shown')) {
            toastMessageHelper.showNotification(maxlimit);
            $currentField.data('shown', true);
        }
        var oldValue = $currentField.data('oldValue') || '';
        $currentField.val(oldValue);
    } else {
        $currentField.data('oldValue', $currentField.val());
        $currentField.data('shown', false);
    }
});

$(document).on('input', '#from, #to, .paramessage', function () {
    var $input = $(this);
    var value = $input.val();
    var cleanedValue = value.replace(/[^a-zA-Z\s]/g, '');
    cleanedValue = cleanedValue.split('').filter(function (ch) {
        return ch.charCodeAt(0) <= 127;
    }).join('');
    cleanedValue = cleanedValue.replace(/\s+/g, ' ');
    if (value !== cleanedValue) {
        $input.val(cleanedValue);
    }
});

$(document).on('input', '#from, #to, .paramessage', function () {
    validateField($(this));
});

$('body').on('hidden.bs.modal', '.gift-wrap-modal', function () {
    var $parent = $(this);
    if (!$('.gift-wrap-save').hasClass('giftsaved')) {
        $parent.find('input[name="from"], input[name="to"], textarea[name="message"]').val('');
        $('.accordion .collapse.show').removeClass('show');
        $parent.find('.accordion-button').addClass('collapsed');
        $parent.find('.form-input').each(function (index) {
            const input = $(this);
            var value = input.val().trim();

            const feedbackDiv = input.closest('.form-group').find('.error-message').eq(index);

            if (value === '') {
                feedbackDiv.text('').addClass('d-none').removeClass('d-block');
                input.addClass('is-invalid');
            }
        });
    } else {
        $('.accordion .collapse.show').removeClass('show');
        $parent.find('.accordion-button').addClass('collapsed');
    }
});
