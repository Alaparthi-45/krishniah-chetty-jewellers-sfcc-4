'use strict';

$(document).ready(function () {
    $('.url-copy-btn').on('click', function () {
        var shareUrl = window.location.href;
        navigator.clipboard.writeText(shareUrl);
        $(this).blur();
    });
});

