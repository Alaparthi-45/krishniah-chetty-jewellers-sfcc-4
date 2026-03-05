'use strict';

var Logger = require('dw/system/Logger');
var orderNotificationHelper = require('*/cartridge/scripts/helpers/orderNotificationHelper');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Extract phone number and dialing code from order
 * @param {dw.order.Order} order - Order object
 * @returns {Object} { phone: string, dialingCode: string }
 */
function getPhoneFromOrder(order) {
    var phone = '';
    var dialingCode = '+91';

    var shipment = order.getDefaultShipment();
    if (shipment && shipment.shippingAddress) {
        phone = shipment.shippingAddress.phone;
        if (shipment.shippingAddress.custom && shipment.shippingAddress.custom.mobileDialingCode) {
            dialingCode = shipment.shippingAddress.custom.mobileDialingCode;
        }
    }

    if (!phone && order.billingAddress) {
        phone = order.billingAddress.phone;
        if (order.billingAddress.custom && order.billingAddress.custom.mobileDialingCode) {
            dialingCode = order.billingAddress.custom.mobileDialingCode;
        }
    }

    if (phone) {
        phone = phone.replace(/[^0-9]/g, '');
    }

    Logger.info('Phone extracted from order {0}: {1}{2}', order.orderNo, dialingCode, phone);

    return { phone: phone, dialingCode: dialingCode };
}

/**
 * Send order confirmation notifications via SMS and WhatsApp
 * @param {dw.order.Order} order - Order object
 * @returns {Object} { success: boolean, results: Object }
 */
function sendOrderConfirmationNotifications(order) {
    try {
        var phoneData = getPhoneFromOrder(order);
        var customerName = order.customerName || 'Customer';
        var orderNumber = order.orderNo || '';
        var orderDate = order.creationDate ? order.creationDate.toDateString() : '';

        // Get item list
        var items = [];
        var productLineItems = order.productLineItems;
        if (productLineItems) {
            var iterator = productLineItems.iterator();
            while (iterator.hasNext()) {
                var item = iterator.next();
                if (item && item.productName) {
                    items.push(item.productName);
                }
            }
        }
        var itemList = items.length > 0 ? items.join(', ') : 'Your items';

        // Get delivery timeline from custom preference
        var deliveryDays = preferenceHelper.getCustomPreference('orderDeliveryTimeline') || '5-7 Days';

        if (!phoneData.phone) {
            return { success: false, error: 'No phone number' };
        }

        return orderNotificationHelper.sendNotifications({
            context: 'orderconfirmation',
            phone: phoneData.phone,
            phoneDialingCode: phoneData.dialingCode,
            customerName: customerName,
            sendSMS: true,
            sendWhatsApp: true,
            whatsappTemplateName: preferenceHelper.getCustomPreference('orderConfirmationWhatsAppTemplateName'),
            placeholders: [customerName, orderNumber, orderDate, itemList, deliveryDays],
            data: { orderNumber: orderNumber }
        });
    } catch (e) {
        return { success: false, error: e.message };
    }
}

/**
 * Send payment failure notifications via SMS and WhatsApp
 * @param {dw.order.Order} order - Order object
 * @returns {Object} { success: boolean, results: Object }
 */
function sendPaymentFailureNotifications(order) {
    try {
        var phoneData = getPhoneFromOrder(order);
        var customerName = order.customerName || 'Customer';
        var amount = order.totalGrossPrice.value;

        if (!phoneData.phone) {
            return { success: false, error: 'No phone number' };
        }

        return orderNotificationHelper.sendNotifications({
            context: 'paymentfailure',
            phone: phoneData.phone,
            phoneDialingCode: phoneData.dialingCode,
            customerName: customerName,
            sendSMS: true,
            sendWhatsApp: true,
            whatsappTemplateName: preferenceHelper.getCustomPreference('paymentFailureWhatsAppTemplateName'),
            placeholders: [customerName, amount.toString()],
            data: { amount: amount }
        });
    } catch (e) {
        return { success: false, error: e.message };
    }
}

/**
 * Send registration complete notifications via SMS and WhatsApp
 * @param {dw.customer.Customer} customer - Customer object
 * @returns {Object} { success: boolean, results: Object }
 */
function sendRegistrationNotifications(customer) {
    try {
        var phone = customer.profile.phoneHome || customer.profile.phoneMobile;
        var dialingCode = customer.profile.custom.mobileDialingCode || '+91';
        var customerName = customer.profile.firstName + ' ' + (customer.profile.lastName || '');

        // Send registration welcome email
        try {
            var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
            OTPHelper.sendRegistrationWelcomeEmail(customer);
        } catch (emailError) {
            Logger.error('Failed to send registration welcome email: {0}', emailError.message);
        }

        if (!phone) {
            return { success: false, error: 'No phone number' };
        }

        phone = phone.replace(/[^0-9]/g, '');

        return orderNotificationHelper.sendNotifications({
            context: 'registrationcomplete',
            phone: phone,
            phoneDialingCode: dialingCode,
            customerName: customerName,
            sendSMS: true,
            sendWhatsApp: true,
            whatsappTemplateName: preferenceHelper.getCustomPreference('registrationWhatsAppTemplateName'),
            placeholders: [customerName],
            data: {}
        });
    } catch (e) {
        return { success: false, error: e.message };
    }
}

/**
 * Send gift registry creation notifications via SMS and WhatsApp
 * @param {dw.customer.Customer} customer - Customer object
 * @returns {Object} { success: boolean, results: Object }
 */
function sendGiftRegistryNotifications(customer) {
    try {
        var phone = customer.profile.phoneHome || customer.profile.phoneMobile;
        var dialingCode = customer.profile.custom.mobileDialingCode || '+91';
        var customerName = customer.profile.firstName + ' ' + (customer.profile.lastName || '');

        if (!phone) {
            return { success: false, error: 'No phone number' };
        }

        phone = phone.replace(/[^0-9]/g, '');

        return orderNotificationHelper.sendNotifications({
            context: 'giftregistry',
            phone: phone,
            phoneDialingCode: dialingCode,
            customerName: customerName,
            sendSMS: true,
            sendWhatsApp: true,
            whatsappTemplateName: preferenceHelper.getCustomPreference('giftRegistryWhatsAppTemplateName'),
            placeholders: [customerName],
            data: {}
        });
    } catch (e) {
        return { success: false, error: e.message };
    }
}

module.exports = {
    sendOrderConfirmationNotifications: sendOrderConfirmationNotifications,
    sendPaymentFailureNotifications: sendPaymentFailureNotifications,
    sendRegistrationNotifications: sendRegistrationNotifications,
    sendGiftRegistryNotifications: sendGiftRegistryNotifications,
    getPhoneFromOrder: getPhoneFromOrder
};
