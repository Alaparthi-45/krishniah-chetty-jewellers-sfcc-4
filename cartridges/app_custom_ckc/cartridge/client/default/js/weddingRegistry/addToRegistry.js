'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

$(document).ready(function () {
    $('body').on('click', '.registry-copy-url-btn', function () {
        var registryShowUrl = $(this).data('url');
        $.ajax({
            url: registryShowUrl,
            type: 'GET',
            contentType: 'application/json',
            success: function (response) {
                window.location.href = response.redirectUrl;
            }
        });
    });

    // On add-to-registry click
    $('body').on('click', '.add-to-registry-btn', function (event) {
        event.preventDefault();
        var $addButton = $(this);
        var productId = $addButton.data('pid');
        var addToRegistryUrl = $addButton.data('url');

        $.ajax({
            url: addToRegistryUrl,
            method: 'POST',
            data: { pid: productId, qty: 1 },
            success: function (response) {
                if (response.success) {
                    $addButton.addClass('d-none');
                    $addButton.closest('.gift-registry-section').find('.remove-registry-wrapper').removeClass('d-none');
                    window.location.reload();
                }
            }
        });
    });

    // On remove-from-registry click
    $('body').on('click', '.remove-to-registry-btn', function (event) {
        event.preventDefault();
        var $removeButton = $(this);
        var productId = $removeButton.data('pid');
        var removeFromRegistryUrl = $removeButton.data('url');

        $.ajax({
            url: removeFromRegistryUrl,
            method: 'POST',
            data: { pid: productId },
            success: function (response) {
                if (response.success) {
                    $removeButton.closest('.remove-registry-wrapper').addClass('d-none');
                    $removeButton.closest('.gift-registry-section').find('.add-to-registry-btn').removeClass('d-none');
                    $('#registry-message-modal').modal('show');
                    $('.modal-registry-title').text(response.modalTitle);
                    $('.registry-modal-message').html(response.modalMessage);
                } else {
                    $('#registry-message-modal').modal('show');
                    $('.modal-registry-title').text('Error');
                    $('.registry-modal-message').html(response.msg);
                }
            }
        });
    });

    $('body').on('click', '.show-all-registry-btn', function () {
        var registryItemsUrl = $('.show-registry-items').val();
        $.ajax({
            url: registryItemsUrl,
            method: 'GET',
            success: function (html) {
                $('#registryModal .modal-body').html(html);
                var itemsCount = $('#registryModal .modal-body .registry-item').length;
                $('#registryModal .modal-header .registry-modal-heading').text('My Registry (' + itemsCount + ')');
                $('#registryModal').modal('show');
            }
        });
    });

    $('body').on('click', '.close-modal', function () {
        $('.registry-modal').remove();
    });

    $('body').on('click', '.save-registry-modal-btn', function (e) {
        e.preventDefault();
        var url = $(this).data('url');
        if (!url) { return; }
        $.ajax({
            url: url,
            type: 'POST'
        }).always(function () {
            $('#exit-registry-confirm-modal').modal('hide');
            $('#ready-to-share-modal').modal('show');
        });
    });

    // Reload the page once after the ReadyToShare modal is closed
    $('#ready-to-share-modal').one('hidden.bs.modal', function () {
        window.location.reload();
    });

    $('body').on('click', '.exit-registry-modal-btn', function () {
        var $btn = $(this);
        var clearUrl = $btn.data('url');
        $.ajax({
            url: clearUrl,
            method: 'POST',
            success: function (response) {
                if (response.success) {
                    $('#registryModal').modal('hide');
                    window.location.reload();
                }
            }
        });
    });
});

$(document).ready(function () {
    $('.share-wedding-registry-url').on('click', function () {
        var shareUrl = $('.registry-share-url').val();
        navigator.clipboard.writeText(shareUrl);
        $(this).blur();
        toastMessageHelper.showNotification($('#toast-success-message').val());
    });
});
