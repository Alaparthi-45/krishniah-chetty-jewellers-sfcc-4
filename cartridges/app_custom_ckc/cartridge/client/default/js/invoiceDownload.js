'use strict';

/**
 * Invoice Download Module
 * Handles AJAX calls for downloading order invoices
 */

/**
 * Converts base64 string to blob for file download
 * @param {string} base64Data - Base64 encoded string
 * @param {string} contentType - MIME type of the file
 * @returns {Blob} Blob object for download
 */
function base64toBlob(base64Data, contentType) {
    var sliceSize = 1024;
    var byteCharacters = atob(base64Data);
    var bytesLength = byteCharacters.length;
    var slicesCount = Math.ceil(bytesLength / sliceSize);
    var byteArrays = new Array(slicesCount);

    for (var sliceIndex = 0; sliceIndex < slicesCount; ++sliceIndex) {
        var begin = sliceIndex * sliceSize;
        var end = Math.min(begin + sliceSize, bytesLength);

        var bytes = new Array(end - begin);
        for (var offset = begin, i = 0; offset < end; ++i, ++offset) {
            bytes[i] = byteCharacters[offset].charCodeAt(0);
        }
        byteArrays[sliceIndex] = new Uint8Array(bytes);
    }
    return new Blob(byteArrays, { type: contentType });
}

/**
 * Downloads a file from blob data
 * @param {Blob} blob - Blob data
 * @param {string} fileName - Name of the file to download
 */
function downloadFile(blob, fileName) {
    var url = window.URL.createObjectURL(blob);
    var downloadLink = document.createElement('a');

    downloadLink.href = url;
    downloadLink.download = fileName;
    downloadLink.style.display = 'none';

    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);

    // Clean up the URL object
    setTimeout(function () {
        window.URL.revokeObjectURL(url);
    }, 100);
}

/**
 * Shows loading state for the invoice button
 * @param {jQuery} $button - Button element
 * @param {boolean} loading - true to show loading, false to hide
 */
function toggleLoadingState($button, loading) {
    if (loading) {
        $button.prop('disabled', true);
        $button.addClass('loading');
        // Optionally add a spinner or loading text
        if ($button.find('.loading-spinner').length === 0) {
            $button.append('<span class="loading-spinner ml-2">...</span>');
        }
    } else {
        $button.prop('disabled', false);
        $button.removeClass('loading');
        $button.find('.loading-spinner').remove();
    }
}

/**
 * Shows error message to user
 * @param {string} message - Error message to display
 */
function showErrorMessage(message) {
    // You can customize this based on your site's notification system
    if (window.showNotification) {
        window.showNotification('error', message);
    }
}

/**
 * Shows success message to user
 * @param {string} message - Success message to display
 */
function showSuccessMessage(message) {
    // You can customize this based on your site's notification system
    if (window.showNotification) {
        window.showNotification('success', message);
    }
}

/**
 * Handles invoice download AJAX request
 * @param {string} url - Invoice service URL
 * @param {jQuery} $button - Button that triggered the request
 */
function downloadInvoice(url, $button) {
    toggleLoadingState($button, true);

    $.ajax({
        url: url,
        type: 'GET',
        dataType: 'json',
        success: function (data) {
            if (data.success && data.pdfContent) {
                // Convert base64 to blob and download
                var blob = base64toBlob(data.pdfContent, data.mimeType || 'application/pdf');
                var fileName = data.fileName || 'invoice_' + Date.now() + '.pdf';

                downloadFile(blob, fileName);
                showSuccessMessage('Invoice downloaded successfully');
            } else {
                var errorMsg = data.error || 'Failed to generate invoice';
                showErrorMessage(errorMsg);
            }
        }
    });
}

/**
 * Handles invoice download AJAX request using separate query params.
 * @param {string} url - Invoice endpoint URL
 * @param {Object} data - Querystring parameters
 * @param {jQuery} $button - Button that triggered the request
 */
function downloadInvoiceWithParams(url, data, $button) {
    toggleLoadingState($button, true);

    $.ajax({
        url: url,
        type: 'POST',
        data: data,
        dataType: 'json',
        success: function (response) {
            if (response.success && response.pdfContent) {
                var blob = base64toBlob(response.pdfContent, response.mimeType || 'application/pdf');
                var fileName = response.fileName || 'invoice_' + Date.now() + '.pdf';
                downloadFile(blob, fileName);
                showSuccessMessage('Invoice downloaded successfully');
            } else {
                var errorMsg = response.error || 'Failed to generate invoice';
                showErrorMessage(errorMsg);
            }
        }
    });
}

/**
 * Initialize invoice download functionality
 */
function initInvoiceDownload() {
    var selectors = [
        '.order-invoice-link',
        '.order-invoice-vchc-charge',
        '.order-invoice-shipping-charge',
        '.order-invoice-custom-order',
        '.order-invoice-inscribe-order',
        '.past-txn-bill-download-btn'
    ].join(', ');

    $(document).on('click', selectors, function (e) {
        e.preventDefault();

        var $this = $(this);
        var url = $this.data('invoice-endpoint');
        var billId = $this.data('bill-id')
            || $this.data('shipping-id')
            || $this.data('vchc-id')
            || $this.data('advance-id')
            || $this.data('inscribe-id');
        var productId = $this.data('product-id');
        var entity = $this.attr('data-entity');

        var data = {
            orderSummaryID: $this.data('ordersummary-id'),
            orderFilter: $this.data('order-filter'),
            invoiceBillID: billId,
            productID: productId,
            orderNumber: $this.data('order-number'),
            entity: entity
        };

        // Remove undefined values to keep payload clean
        Object.keys(data).forEach(function (key) {
            if (typeof data[key] === 'undefined' || data[key] === null) {
                delete data[key];
            }
        });

        if (!data.invoiceBillID) {
            showErrorMessage('Missing invoice identifier');
            return;
        }

        if ($this.hasClass('past-txn-bill-download-btn')) {
            data.skipPid = true;
        }

        $.spinner().start();
        $.ajax({
            url: url,
            type: 'POST',
            data: data,
            dataType: 'json',
            success: function (response) {
                if (response.success && response.pdfContent) {
                    var blob = base64toBlob(response.pdfContent, response.mimeType || 'application/pdf');
                    var fileName = response.fileName || 'invoice_' + Date.now() + '.pdf';
                    downloadFile(blob, fileName);
                    $.spinner().stop();
                }
                $.spinner().stop();
            },
            error: function () {
                $.spinner().stop();
            }
        });
    });
}

$('body').on('click', '#installment-reciept-popup #download-invoice-btn', function (e) {
    e.preventDefault();
    var $this = $(this);
    var invoiceId = $this.attr('data-recieptno');
    var url = $this.attr('href');

    var data = {
        invoiceBillID: invoiceId,
        skipPid: 'true'
    };

    $.spinner().start();
    $.ajax({
        url: url,
        type: 'POST',
        data: data,
        dataType: 'json',
        success: function (response) {
            if (response.success && response.pdfContent) {
                var blob = base64toBlob(response.pdfContent, response.mimeType || 'application/pdf');
                var fileName = response.fileName || 'invoice_' + Date.now() + '.pdf';
                downloadFile(blob, fileName);
                $.spinner().stop();
            }
            $.spinner().stop();
        },
        error: function () {
            $.spinner().stop();
        }
    });
});

module.exports = {
    downloadInvoice: downloadInvoice,
    downloadInvoiceWithParams: downloadInvoiceWithParams,
    initInvoiceDownload: initInvoiceDownload
};
