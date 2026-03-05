'use strict';

const toastMessageHelper = require('./utils/toastMessageHelper');

$('.weeding-detail-first-section .delete-icon').on('click', function (e) {
    e.preventDefault();
    var url = $(this).data('url');
    $('#wedding-registry-delete-modal .registry-delete-btn').attr('data-url', url);
    $('#wedding-registry-delete-modal').modal('show');
});

$('.wedding-registry-delete-modal .registry-delete-btn').on('click', function (e) {
    e.preventDefault();
    var url = $(this).data('url');

    $.ajax({
        url: url,
        type: 'GET',
        success: function (response) {
            if (response.success) {
                window.location.reload();
            }
        }
    });
});

$('.wedding-detail-section-wrapper').on('click', function (e) {
    e.preventDefault();
    if ($(e.target).closest('.sharing-url-link').length) {
        window.location.href = $('.sharing-url-link').attr('href');
        return;
    }
    if ($(e.target).closest('.delete-icon, .sharing-url-section').length || $(e.target).closest('.manage-registry-sharing-icon').length) {
        return;
    }
    var url = $(this).data('url');
    window.location.href = url;
});

$('.manage-registry-sharing-icon').on('click', function () {
    var url = $(this).data('url');
    $('.manage-registry-share-url').val(url);
    $('#manage-registry-share-modal').modal('show');
    $('.registry-whatsapp-share-url').attr('href', 'https://api.whatsapp.com/send?text=' + encodeURIComponent(url));
    $('.registry-email-share-url').attr('href', 'https://mail.google.com/mail/?view=cm&fs=1&body=' + encodeURIComponent(url));
    $('.registry-instagram-share-url').attr('href', 'https://www.instagram.com/?url=' + encodeURIComponent(url));
    $('.registry-facebook-share-url').attr('href', 'https://www.facebook.com/share.php?u=' + encodeURIComponent(url));
});

$(document).ready(function () {
    $('.share-manage-registry-url').on('click', function () {
        var shareUrl = $('.manage-registry-share-url').val();
        navigator.clipboard.writeText(shareUrl);
        $(this).blur();
        toastMessageHelper.showNotification($('.toast-success-message').val());
    });
});
