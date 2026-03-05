'use strict';

var customEmailHelper = require('*/cartridge/scripts/helpers/customEmailHelper');
var Logger = require('dw/system/Logger');
var logger = Logger.getLogger('OrderEmailHelper', 'orderEmailLog');

/**
 * Send payment failure email
 * @param {dw.order.Order} order - Order object
 * @returns {void}
 */
function sendPaymentFailureEmail(order) {
    try {
        if (!order) {
            logger.error('Payment failure email - Order is null');
            return;
        }

        var customerName = order.getCustomerName() || 'Valued Customer';
        var customerEmail = order.getCustomerEmail();
        var amount = order.getTotalGrossPrice() ? order.getTotalGrossPrice().value : 0;

        if (!customerEmail) {
            logger.error('Payment failure email - Missing customer email for order: {0}', order.getOrderNo() || 'unknown');
            return;
        }

        customEmailHelper.sendCustomEmail('mail/paymentFailureEmail', {
            customerEmail: customerEmail,
            customerName: customerName,
            amount: amount,
            context: 'payment-failure'
        });

        logger.info('Payment failure email sent successfully - Order: {0}', order.getOrderNo() || 'unknown');
    } catch (e) {
        logger.error('Failed to send payment failure email - Order: {0}, Error: {1}', order ? order.getOrderNo() : 'unknown', e.message);
    }
}

/**
 * Send order confirmation email
 * @param {dw.order.Order} order - Order object
 * @returns {void}
 */
function sendOrderConfirmationEmail(order) {
    try {
        if (!order) {
            logger.error('Order confirmation email - Order is null');
            return;
        }

        var customerName = order.getCustomerName() || 'Valued Customer';
        var customerEmail = order.getCustomerEmail();
        var orderNumber = order.getOrderNo() || '';
        var orderDate = order.getCreationDate() ? order.getCreationDate().toDateString() : '';
        var items = [];

        if (!customerEmail) {
            logger.error('Order confirmation email - Missing customer email for order: {0}', orderNumber);
            return;
        }

        var productLineItems = order.getProductLineItems();
        if (productLineItems) {
            var iterator = productLineItems.iterator();
            while (iterator.hasNext()) {
                var item = iterator.next();
                if (item && item.getProductName()) {
                    items.push(item.getProductName());
                }
            }
        }

        var deliveryTimeline = '5-7 business days';

        logger.info('Sending order confirmation email - Order: {0}, Email: {1}', orderNumber, customerEmail);

        customEmailHelper.sendCustomEmail('mail/orderConfirmationEmail', {
            customerEmail: customerEmail,
            customerName: customerName,
            orderNumber: orderNumber,
            orderDate: orderDate,
            items: items.length > 0 ? items.join(', ') : 'N/A',
            deliveryTimeline: deliveryTimeline,
            context: 'order-confirmation'
        });

        logger.info('Order confirmation email sent successfully - Order: {0}', orderNumber);

        // Send WhatsApp and SMS notifications
        try {
            var notificationIntegration = require('*/cartridge/scripts/helpers/notificationIntegration');
            var notificationResult = notificationIntegration.sendOrderConfirmationNotifications(order);
            if (notificationResult.success) {
                logger.info(
                    'Order confirmation notifications sent - Order: {0}, SMS: {1}, WhatsApp: {2}',
                    orderNumber,
                    notificationResult.results.sms,
                    notificationResult.results.whatsapp
                );
            } else {
                logger.warn(
                    'Order confirmation notifications failed - Order: {0}, Error: {1}',
                    orderNumber,
                    notificationResult.error || 'Unknown error'
                );
            }
        } catch (notifError) {
            logger.error(
                'Failed to send order confirmation notifications - Order: {0}, Error: {1}',
                orderNumber,
                notifError.message
            );
        }
    } catch (e) {
        logger.error('Failed to send order confirmation email - Order: {0}, Error: {1}', order ? order.getOrderNo() : 'unknown', e.message);
    }
}

module.exports = {
    sendPaymentFailureEmail: sendPaymentFailureEmail,
    sendOrderConfirmationEmail: sendOrderConfirmationEmail
};
