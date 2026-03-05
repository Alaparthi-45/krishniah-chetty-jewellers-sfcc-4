'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');
var lastFile = null;

// Edit icon click
$('.account-customer-profile-img-edit').on('click', function () {
    $('#profile-image-upload').trigger('click');
});

// File input change
$('.account-sidebar-profile-avatar').on('change', '#profile-image-upload', function () {
    var fileInput = this;
    var file = fileInput.files[0];

    fileInput.value = '';

    if (!file) {
        return;
    }

    if (lastFile && file.name === lastFile.name && file.size === lastFile.size) {
        toastMessageHelper.showNotification($('#profile-image-upload').data('duplicate-error'));
        return;
    }

    // Validation
    var allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.indexOf(file.type) === -1) {
        toastMessageHelper.showNotification($('#profile-image-upload').data('invalid-error'));
        fileInput.value = '';
        return;
    }

    if (file.size > 2097152) { // 2MB
        toastMessageHelper.showNotification($('#profile-image-upload').data('size-error'));
        fileInput.value = '';
        return;
    }

    var url = $(fileInput).data('url');
    var formData = new FormData();
    formData.append('profileImage', file);

    $.spinner().start();

    $.ajax({
        url: url,
        type: 'POST',
        data: formData,
        contentType: false,
        processData: false,
        success: function (data) {
            if (data.success) {
                lastFile = file;
                // Update Avatar Image
                var $avatarContainer = $('.account-sidebar-profile-avatar');
                $avatarContainer.find('.account-sidebar-profile-avatar-initials').addClass('d-none');
                $('.non-user-img').addClass('d-none');
                $('.account-profile-image').attr('src', data.imageUrl).removeClass('d-none');
                $.spinner().stop();
                toastMessageHelper.showNotification(data.message);
            } else {
                $.spinner().stop();
                toastMessageHelper.showNotification(data.message);
            }
        },
        error: function () {
            $.spinner().stop();
        }
    });
});
