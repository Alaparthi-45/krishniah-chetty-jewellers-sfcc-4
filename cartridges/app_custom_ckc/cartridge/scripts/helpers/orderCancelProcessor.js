'use strict';

/* eslint-disable */
/**
 * Order Cancel Processor Helper
 * Handles the complete order cancellation workflow
 */

var Logger = require('dw/system/Logger').getLogger('orderCancel', 'orderCancel');
var Resource = require('dw/web/Resource');
var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');
var orderCancelHelpers = require('*/cartridge/scripts/helpers/orderCancelHelpers');

/**
 * Process order cancellation request
 * @param {Object} omsCancelRequest - Cancel request object containing:
 *   - orderSummaryId: Order summary ID
 *   - orderID: Order ID
 *   - cancelReason: Reason for cancellation
 *   - additionalComments: Additional comments
 *   - lineItemId: Line item ID (optional for individual item cancellation)
 * @returns {Object} Service response with success/error details
 */
function processOrderCancellation(omsCancelRequest) {
    try {
        Logger.debug('Processing cancellation request: {0}', JSON.stringify(omsCancelRequest));

        // Get order details from SOM
        var orderSummaryResult = orderHelpers.getOrderDetails(omsCancelRequest.orderSummaryId);

        // Find the specific line item for cancellation
        var targetItem = null;
        if (omsCancelRequest.lineItemId || omsCancelRequest.productId) {
            // Individual item cancellation - find specific line item
            if (orderSummaryResult && orderSummaryResult.orderedStatusGroupItems
                && orderSummaryResult.orderedStatusGroupItems.length > 0) {
                var orderItems = orderSummaryResult.orderedStatusGroupItems[0].orderItems.orderItems;
                if (orderItems && orderItems.length > 0) {
                    for (var j = 0; j < orderItems.length; j++) {
                        var item = orderItems[j];
                        if (item.sfccProductId === item.ID) {
                            if (item.sfccProductId === omsCancelRequest.lineItemId || omsCancelRequest.productId) {
                                targetItem = item;
                                break;
                            }
                        }
                    }
                }
            } else if (orderSummaryResult && orderSummaryResult.inProgressStatusGroupItems
                && orderSummaryResult.inProgressStatusGroupItems.length > 0) {
                var inProgressItems = orderSummaryResult.inProgressStatusGroupItems[0].orderItems.orderItems;
                if (inProgressItems && inProgressItems.length > 0) {
                    for (var k = 0; k < inProgressItems.length; k++) {
                        var inProgressItem = inProgressItems[k];
                        if (inProgressItem.ID === omsCancelRequest.lineItemId || omsCancelRequest.productId) {
                            targetItem = inProgressItem;
                            break;
                        }
                    }
                }
            }
        }

        if (!targetItem) {
            Logger.error('No cancellable items found for order: {0}', omsCancelRequest.orderID || omsCancelRequest.orderNumber);
            return {
                success: false,
                error: Resource.msg('error.no.cancellable.items', 'order', null)
            };
        }

        // Prepare cancellation data
        var lineItems = orderCancelHelpers.prepareLineItemsForCancellation(
            targetItem,
            omsCancelRequest.cancelReason,
            omsCancelRequest.additionalComments
        );

        var orderData = {
            orderNumber: omsCancelRequest.orderID || omsCancelRequest.orderNumber,
            lineItems: lineItems
        };

        // Validate cancellation request
        var validation = orderCancelHelpers.validateCancellationRequest(orderData);
        if (!validation.valid) {
            Logger.error('Validation failed for order {0}: {1}', omsCancelRequest.orderID || omsCancelRequest.orderNumber, validation.error);
            return {
                success: false,
                error: validation.error
            };
        }

        // Process cancellation
        Logger.debug('Processing cancellation for order: {0}', omsCancelRequest.orderID || omsCancelRequest.orderNumber);
        var cancelResult = orderCancelHelpers.cancelOrderComplete(orderData);

        if (cancelResult.success) {
            Logger.debug('Order cancellation successful: {0}', omsCancelRequest.orderID || omsCancelRequest.orderNumber);
            return {
                success: true,
                orderNumber: cancelResult.orderNumber,
                cancellationId: cancelResult.cancellationId,
                message: Resource.msg('success.order.cancelled', 'order', null)
            };
        }
    } catch (e) {
        Logger.error('Exception in processOrderCancellation for order {0}: {1}', omsCancelRequest.orderID || omsCancelRequest.orderNumber, e.message);
        return {
            success: false,
            error: Resource.msg('error.cancel.general', 'order', null),
            errorCode: 'UNEXPECTED_ERROR'
        };
    }
}

/**
 * Process order cancellation request
 * @param {Object} omsCancelRequest - Cancel request object containing:
 *   - orderSummaryId: Order summary ID
 *   - orderID: Order ID
 *   - cancelReason: Reason for cancellation
 *   - additionalComments: Additional comments
 *   - lineItemId: Line item ID (optional for individual item cancellation)
 * @returns {Object} Service response with success/error details
 */
function processOrderAppointmentCancellation(omsCancelRequest) {
    try {
        var cancelResult = orderCancelHelpers.cancelOrderComplete(omsCancelRequest);

        if (cancelResult.success) {
            Logger.debug('Order cancellation successful: {0}', omsCancelRequest.orderID);
            return {
                success: true,
                orderNumber: cancelResult.orderNumber,
                cancellationId: cancelResult.cancellationId,
                message: Resource.msg('success.order.cancelled', 'order', null)
            };
        }
    } catch (e) {
        Logger.error('Exception in processOrderCancellation for order {0}: {1}', omsCancelRequest.orderID, e.message);
        return {
            success: false,
            error: Resource.msg('error.cancel.general', 'order', null),
            errorCode: 'UNEXPECTED_ERROR'
        };
    }
}

module.exports = {
    processOrderCancellation: processOrderCancellation,
    processOrderAppointmentCancellation: processOrderAppointmentCancellation
};
