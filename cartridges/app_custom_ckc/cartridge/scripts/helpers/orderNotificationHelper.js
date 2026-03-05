'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var Resource = require('dw/web/Resource');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

var logger = Logger.getLogger('OrderNotification', 'orderNotification');

/**
 * Create SMS service
 * @returns {dw.svc.Service} Returns service
 */
function getSMSService() {
    var SMSServiceId = preferenceHelper.getCustomPreference('SMSServiceId');
    return LocalServiceRegistry.createService(SMSServiceId, {
        createRequest: function (svc, payload) {
            svc.setRequestMethod('GET');
            svc.addHeader('Content-Type', 'application/json');
            var credential = svc.configuration.credential;
            var params = [
                'user=' + encodeURIComponent(credential.user),
                'password=' + encodeURIComponent(credential.password),
                'senderid=' + encodeURIComponent(preferenceHelper.getCustomPreference('senderid')),
                'channel=' + encodeURIComponent(preferenceHelper.getCustomPreference('channel')),
                'DCS=' + encodeURIComponent(preferenceHelper.getCustomPreference('DCS')),
                'flashsms=' + encodeURIComponent(preferenceHelper.getCustomPreference('flashsms')),
                'number=' + encodeURIComponent(payload.phone),
                'text=' + encodeURIComponent(payload.message)
            ];
            var fullURL = credential.URL + '?' + params.join('&');
            svc.setURL(fullURL);
            logger.info('SMS Request URL: {0}', fullURL);
            return '';
        },
        parseResponse: function (svc, response) {
            try {
                return JSON.parse(response.text);
            } catch (e) {
                logger.error('SMS parse error: {0}', e.message);
                return response.text;
            }
        }
    });
}

/**
 * Create WhatsApp service using DoubleTick API
 * @returns {dw.svc.Service} Returns service
 */
function getWhatsAppService() {
    var WhatsAppServiceId = preferenceHelper.getCustomPreference('getWhatsAppServiceId');
    return LocalServiceRegistry.createService(WhatsAppServiceId, {
        createRequest: function (svc, payload) {
            svc.setRequestMethod('POST');
            svc.addHeader('accept', 'application/json');
            svc.addHeader('content-type', 'application/json');
            var authKey = preferenceHelper.getCustomPreference('whatsappAuthKey');
            svc.addHeader('Authorization', authKey);
            var credential = svc.configuration.credential;
            svc.setURL(credential.URL);
            var fullPhoneNumber = payload.phoneDialingCode + payload.phone;
            var requestBody = {
                messages: [{
                    to: fullPhoneNumber,
                    content: {
                        templateName: payload.templateName,
                        language: payload.templateLanguage,
                        templateData: {
                            body: {
                                placeholders: payload.placeholders
                            }
                        }
                    }
                }]
            };
            logger.info('WhatsApp Request - Phone: {0}, Template: {1}, Placeholders: {2}', fullPhoneNumber, payload.templateName, JSON.stringify(payload.placeholders));
            return JSON.stringify(requestBody);
        },
        parseResponse: function (svc, response) {
            try {
                var parsedResponse = JSON.parse(response.text);
                logger.info('WhatsApp Response: {0}', JSON.stringify(parsedResponse));
                return parsedResponse;
            } catch (e) {
                logger.error('WhatsApp parse error: {0}', e.message);
                return response.text;
            }
        }
    });
}

/**
 * Build SMS message from properties file
 * @param {string} context - Context (orderconfirmation, paymentfailure, giftregistry, registrationcomplete)
 * @param {Object} params - Dynamic parameters (customerName, orderNumber, amount, etc.)
 * @returns {string} Built message
 */
function buildSMSMessage(context, params) {
    var message = '';
    var customerName = params.customerName || '';

    if (context === 'orderconfirmation') {
        message = Resource.msgf('SMS.orderconfirmation', 'sms', null, customerName, params.orderNumber);
    } else if (context === 'paymentfailure') {
        message = Resource.msgf('SMS.paymentfailure', 'sms', null, customerName, params.amount);
    } else if (context === 'giftregistry') {
        message = Resource.msgf('SMS.giftregistry', 'sms', null, customerName);
    } else if (context === 'registrationcomplete') {
        message = Resource.msg('SMS.registrationcomplete', 'sms', '');
    }

    return message;
}

/**
 * Common function to send notifications via SMS and WhatsApp
 * @param {Object} options - Notification options
 * @param {string} options.context - Context (orderconfirmation, paymentfailure, giftregistry, registrationcomplete)
 * @param {string} options.phone - Phone number
 * @param {string} options.phoneDialingCode - Country dialing code
 * @param {string} options.customerName - Customer name
 * @param {boolean} options.sendSMS - Send SMS notification (default: true)
 * @param {boolean} options.sendWhatsApp - Send WhatsApp notification (default: true)
 * @param {string} options.whatsappTemplateName - WhatsApp template name from site preferences
 * @param {Array} options.placeholders - WhatsApp template placeholders
 * @param {Object} options.data - Additional data (orderNumber, amount, etc.)
 * @returns {Object} { success: boolean, results: Object }
 * @example
 * // Send both SMS and WhatsApp
 * sendNotifications({
 *     context: 'orderconfirmation',
 *     phone: '9876543210',
 *     phoneDialingCode: '+91',
 *     customerName: 'John Doe',
 *     sendSMS: true,
 *     sendWhatsApp: true,
 *     whatsappTemplateName: 'order_confirmation',
 *     placeholders: ['John Doe', 'ORD123'],
 *     data: { orderNumber: 'ORD123' }
 * });
 * @example
 * // Send SMS only
 * sendNotifications({
 *     context: 'paymentfailure',
 *     phone: '9876543210',
 *     phoneDialingCode: '+91',
 *     customerName: 'Jane Smith',
 *     sendSMS: true,
 *     sendWhatsApp: false,
 *     data: { amount: '5000' }
 * });
 * @example
 * // Send WhatsApp only
 * sendNotifications({
 *     context: 'giftregistry',
 *     phone: '9876543210',
 *     phoneDialingCode: '+91',
 *     customerName: 'Alice',
 *     sendSMS: false,
 *     sendWhatsApp: true,
 *     whatsappTemplateName: 'gift_registry',
 *     placeholders: ['Alice']
 * });
 */
function sendNotifications(options) {
    var context = options.context;
    var phone = options.phone;
    var phoneDialingCode = options.phoneDialingCode || '';
    var customerName = options.customerName || '';
    var sendSMS = options.sendSMS !== false;
    var sendWhatsApp = options.sendWhatsApp !== false;
    var whatsappTemplateName = options.whatsappTemplateName;
    var placeholders = options.placeholders || [];
    var data = options.data || {};

    var fullPhone = phoneDialingCode + phone;
    var results = { sms: false, whatsapp: false };

    // Send SMS
    if (sendSMS && phone) {
        var smsMessage = buildSMSMessage(context, {
            customerName: customerName,
            orderNumber: data.orderNumber,
            amount: data.amount
        });
        if (smsMessage) {
            try {
                var smsService = getSMSService();
                var smsResult = smsService.call({ phone: fullPhone, message: smsMessage });
                results.sms = smsResult && smsResult.ok;
                logger.info('{0} SMS sent: {1}', context, results.sms);
            } catch (e) {
                logger.error('{0} SMS error: {1}', context, e.message);
            }
        }
    }

    // Send WhatsApp
    if (sendWhatsApp && phone && whatsappTemplateName) {
        try {
            var whatsappService = getWhatsAppService();
            var templateLanguage = preferenceHelper.getCustomPreference('whatsappTemplateLanguage');
            logger.info('WhatsApp - Attempting to send: Phone={0}, DialingCode={1}, Template={2}', phone, phoneDialingCode, whatsappTemplateName);
            var whatsappResult = whatsappService.call({
                phone: phone,
                phoneDialingCode: phoneDialingCode,
                templateName: whatsappTemplateName,
                templateLanguage: templateLanguage,
                placeholders: placeholders
            });
            results.whatsapp = whatsappResult && whatsappResult.ok;
            logger.info('{0} WhatsApp sent: {1}, Response: {2}', context, results.whatsapp, JSON.stringify(whatsappResult));
        } catch (e) {
            logger.error('{0} WhatsApp error: {1}', context, e.message);
        }
    } else {
        logger.warn('WhatsApp not sent - Phone: {0}, Template: {1}, SendWhatsApp: {2}', phone, whatsappTemplateName, sendWhatsApp);
    }

    return { success: results.sms || results.whatsapp, results: results };
}

module.exports = {
    sendNotifications: sendNotifications
};
