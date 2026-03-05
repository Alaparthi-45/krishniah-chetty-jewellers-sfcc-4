'use strict';

$(document).ready(function () {
    $('.form-group .form-control').on('input', function () {
        if ($(this).val().length === 0) {
            $(this).siblings('.placeholder').removeClass('d-none');
        } else {
            $(this).siblings('.placeholder').addClass('d-none');
        }
    });

    $('.form-group .form-control').on('blur', function () {
        if ($(this).val().length === 0) {
            $(this).siblings('.placeholder').removeClass('d-none');
        }
    });

    $('.form-group .placeholder').on('click', function () {
        $(this).siblings('.form-control').focus();
    });
});
