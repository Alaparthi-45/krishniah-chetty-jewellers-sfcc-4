'use strict';

/**
 * Order cancellation client-side functionality with confirmation modals
 */

var orderCancel = {

    /**
     * Initialize order cancellation functionality
     */
    init: function () {
        this.bindEvents();
    },

    /**
     * Bind event listeners
     */
    bindEvents: function () {
        var self = this;

        // Handle radio button selection for cancel reasons
        $(document).on('change', '.cancel-reason-radio', function () {
            var selectedReason = $(this).val();
            var confirmBtn = $('.cancel-confirm-btn');

            if (selectedReason) {
                confirmBtn.prop('disabled', false).removeClass('disabled');
            } else {
                confirmBtn.prop('disabled', true).addClass('disabled');
            }
        });

        // Handle modal show event to pass data attributes
        $(document).on('show.bs.modal', '#cancelOrderModal', function (event) {
            var button = $(event.relatedTarget);
            var modal = $(this);
            var confirmBtn = modal.find('.cancel-confirm-btn');

            var orderId = button.data('order-id');
            var orderSummaryId = button.data('order-summary-id');
            var lineItemId = button.data('line-item-id');

            confirmBtn.data('order-id', orderId);
            confirmBtn.data('order-summary-id', orderSummaryId);
            confirmBtn.data('line-item-id', lineItemId);

            // Also set attributes for CSS/DOM querying if needed
            confirmBtn.attr('data-order-id', orderId);
            confirmBtn.attr('data-order-summary-id', orderSummaryId);
            confirmBtn.attr('data-line-item-id', lineItemId);

            // Reset form
            modal.find('.cancel-reason-radio').prop('checked', false);
            modal.find('.additional-comments').val('');
            confirmBtn.prop('disabled', true).addClass('disabled');
        });

        // Handle cancel confirmation button click
        $(document).on('click', '.cancel-confirm-btn', function (e) {
            e.preventDefault();

            var $btn = $(this);
            var selectedReason = $('.cancel-reason-radio:checked').val();
            var additionalComments = $('.additional-comments').val() || '';
            var orderID = $btn.data('order-id');
            var orderSummaryId = $btn.data('order-summary-id');
            var lineItemId = $btn.data('line-item-id'); // Optional for individual item cancellation

            if (!selectedReason) {
                self.showErrorModal('Please select a cancellation reason');
                return;
            }

            // Hide the cancel reason modal first
            $('#cancelOrderModal').modal('hide');

            $('#cancelOrderModal').one('hidden.bs.modal', function () {
            // Show confirmation modal
                self.showConfirmationModal({
                    reason: selectedReason,
                    comments: additionalComments,
                    orderID: orderID,
                    orderSummaryId: orderSummaryId,
                    lineItemId: lineItemId
                });
            });
        });

        // Handle final confirmation from modal
        $(document).on('click', '.confirm-cancellation-btn', function (e) {
            e.preventDefault();
            var $btn = $(this);
            var cancelData = $btn.data('cancel-data');

            self.processCancellation(cancelData);
        });

        // Modal close functionality
        $(document).on('click', '.modal .close, .modal .btn-cancel, [data-dismiss="modal"]', function () {
            $(this).closest('.modal').modal('hide');
        });
    },

    /**
     * Show confirmation modal before processing cancellation
     * @param {Object} cancelData - Cancellation data
     */
    showConfirmationModal: function (cancelData) {
        var itemType = cancelData.lineItemId ? 'item' : 'order';
        var $modal = $('.order-cancel-confirm-modal');

        // Update item type text
        $modal.find('.cancel-item-type').text(itemType);

        // Store cancel data in button
        $modal.find('.confirm-cancellation-btn').data('cancel-data', cancelData);

        // Show modal using Bootstrap method
        $modal.modal('show');
    },

    /**
     * Process the order cancellation
     * @param {Object} cancelData - Cancellation data
     */
    processCancellation: function (cancelData) {
        var self = this;

        // Show loading state

        // Prepare request data
        var requestData = {
            orderSummaryId: cancelData.orderSummaryId,
            orderID: cancelData.orderID,
            cancelReason: cancelData.reason,
            additionalComments: cancelData.comments
        };

        if (cancelData.lineItemId) {
            requestData.lineItemId = cancelData.lineItemId;
        }
        var url = $('.order-cancel-url').val();
        // Make AJAX request
        $.spinner().start();
        $.ajax({
            url: url,
            type: 'POST',
            data: requestData,
            dataType: 'json',
            success: function (response) {
                $.spinner().stop();
                // Close both modals
                $('.order-cancel-confirm-modal').modal('hide');
                $('#cancelOrderModal').modal('hide');

                if (response.success) {
                    var detailsUrl = null;
                    var containerUrl = $('.account-main-content').data('current-order-url');

                    if (containerUrl && containerUrl.indexOf(requestData.orderSummaryId) > -1) {
                        detailsUrl = containerUrl;
                    }

                    if (detailsUrl && window.loadOrderDetails) {
                        window.loadOrderDetails(detailsUrl, function () {
                            self.showSuccessModal({
                                orderNumber: response.orderNumber,
                                cancellationId: response.cancellationId,
                                message: response.message
                            });
                        });
                    }
                } else {
                    $.spinner().stop();
                    self.showErrorModal(response.error || 'Cancellation failed. Please try again.');
                }
            },
            error: function () {
                $.spinner().stop();
            }
        });
    },

    /**
     * Show success modal after cancellation
     * @param {Object} successData - Success response data
     */
    showSuccessModal: function (successData) {
        // Load the success modal template via AJAX
        $.spinner().start();
        $.get('/on/demandware.store/Sites-CKC-Site/en_IN/Order-CancelSuccessModal', function (modalHtml) {
            $.spinner().stop();
            // Remove any existing modal
            $('.order-cancel-success-modal').remove();

            // Add modal to page
            $('body').append(modalHtml);

            // Populate the modal with success data
            var $modal = $('.order-cancel-success-modal');
            $modal.find('.order-number-value').text(successData.orderNumber);

            if (successData.cancellationId) {
                $modal.find('.cancellation-id-value').text(successData.cancellationId);
                $modal.find('.cancellation-id-row').show();
            }

            if (successData.message) {
                $modal.find('.success-message').text(successData.message);
            }

            // Show modal
            $modal.modal('show');
        }).fail(function () {
            // Fallback: show a basic success message
            window.location.reload();
        });
    },

    /**
     * Show error modal
     * @param {string} errorMessage - Error message to display
     */
    showErrorModal: function (errorMessage) {
        var modalHtml = '<div class="modal fade order-cancel-error-modal" tabindex="-1" role="dialog">'
            + '<div class="modal-dialog modal-sm" role="document">'
            + '<div class="modal-content">'
            + '<div class="modal-header">'
            + '<h4 class="modal-title">Cancellation Failed</h4>'
            + '<button type="button" class="close" data-dismiss="modal" aria-label="Close">'
            + '<span aria-hidden="true">&times;</span>'
            + '</button>'
            + '</div>'
            + '<div class="modal-body text-center">'
            + '<div class="error-icon">'
            + '<i class="fa fa-times-circle text-danger" style="font-size: 48px;"></i>'
            + '</div>'
            + '<h5 class="mt-3">Cancellation Failed</h5>'
            + '<p class="mt-3 text-muted">' + errorMessage + '</p>'
            + '</div>'
            + '<div class="modal-footer justify-content-center">'
            + '<button type="button" class="btn btn-secondary" data-dismiss="modal">Close</button>'
            + '</div>'
            + '</div>'
            + '</div>'
            + '</div>';

        // Remove any existing modal
        $('.order-cancel-error-modal').remove();

        // Add modal to page
        $('body').append(modalHtml);

        // Show modal
        $('.order-cancel-error-modal').fadeIn();
    },

    /**
     * Build URL for AJAX requests
     * @param {string} action - Controller action
     * @returns {string} Complete URL
     */
    buildUrl: function (action) {
        var baseUrl = window.location.origin;
        var pathname = window.location.pathname;

        // Extract the SFCC URL structure: /on/demandware.store/Sites-{siteId}/{locale}/
        var pathParts = pathname.split('/');
        var sfccPath = '';

        if (pathParts.length >= 5 && pathParts[1] === 'on' && pathParts[2] === 'demandware.store') {
            // Reconstruct the SFCC path: /on/demandware.store/Sites-{siteId}/{locale}/
            sfccPath = '/' + pathParts[1] + '/' + pathParts[2] + '/' + pathParts[3] + '/' + pathParts[4] + '/';
        } else {
            // Fallback to basic path
            sfccPath = '/on/demandware.store/Sites-CKC-Site/en_IN/';
        }

        return baseUrl + sfccPath + action;
    }
};

// Initialize when document is ready
$(document).ready(function () {
    orderCancel.init();
});

module.exports = orderCancel;
