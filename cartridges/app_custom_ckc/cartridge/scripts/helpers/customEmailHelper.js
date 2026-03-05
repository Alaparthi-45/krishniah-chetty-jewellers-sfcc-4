'use strict';

var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var Logger = require('dw/system/Logger');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var logger = Logger.getLogger('CustomEmailHelper', 'customEmailLog');

/**
 * Send custom email
 * @param {string} template - Email template path
 * @param {Object} data - Email data
 * @param {Object} req - Request object
 * @returns {void}
 */
function sendCustomEmail(template, data, req) {
    try {
        if (!template || !data) {
            logger.error('Missing required parameters - template: {0}', template);
            return;
        }

        var emailHelpers = require('*/cartridge/scripts/helpers/emailHelpers');
        var subjectKey;

        switch (data.context) {
            case 'reset':
                subjectKey = 'email.reset.subject';
                break;
            case 'payment-failure':
                subjectKey = 'email.payment.failure.subject';
                break;
            case 'registration':
                subjectKey = 'email.registration.subject';
                break;
            case 'order-confirmation':
                subjectKey = 'email.order.confirmation.subject';
                break;
            case 'gift-registry':
                subjectKey = 'email.gift.registry.subject';
                break;
            case 'redemption':
                subjectKey = 'email.redeem.otp.subject';
                if (req && req.currentCustomer && req.currentCustomer.profile) {
                    data.customerEmail = req.currentCustomer.profile.email;
                    data.customerName = ((req.currentCustomer.profile.firstName || '') + ' ' + (req.currentCustomer.profile.lastName || '')).trim() || 'Valued Customer';
                }
                break;
            default:
                subjectKey = 'email.otp.subject';
        }

        if (!data.customerEmail) {
            logger.error('Missing customer email for context: {0}', data.context || 'unknown');
            return;
        }

        var supportEmail = preferenceHelper.getCustomPreference('customerServiceEmail') || 'ecomm@ckcjewellers.com';
        var supportPhone = preferenceHelper.getCustomPreference('customerServicePhone') || '+91 80-40001869';

        var viewData = {
            emailTitle: data.emailTitle || Resource.msg(subjectKey, 'email', null) || 'Notification',
            logoUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/email/ckclogo.jpg'),
            footerUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/email/emailFooter.png'),
            iconYoutubeUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/homepage/footer/social-icons/youtube.jpg'),
            iconFacebookUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/homepage/footer/social-icons/facebook.jpg'),
            iconInstagramUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/homepage/footer/social-icons/instagram.jpg'),
            iconPinterestUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/homepage/footer/social-icons/pinterest.jpg'),
            iconLinkedInUrl: URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'images/homepage/footer/social-icons/linkedin.jpg'),
            customerEmail: data.customerEmail,
            customerName: data.customerName || 'Valued Customer',
            otp: data.otp || '',
            amount: data.amount || 0,
            orderNumber: data.orderNumber || '',
            orderDate: data.orderDate || '',
            items: data.items || '',
            deliveryTimeline: data.deliveryTimeline || '',
            supportEmail: supportEmail,
            supportPhone: supportPhone
        };

        var subject = data.subject || Resource.msg(subjectKey, 'email', null) || 'Notification';
        if (data.context === 'order-confirmation' && data.orderNumber) {
            subject = Resource.msgf(subjectKey, 'email', null, data.orderNumber) || subject;
        }

        emailHelpers.sendEmail({
            to: data.customerEmail,
            subject: subject,
            from: data.from || supportEmail
        }, template, viewData);

        logger.info('Email sent successfully - Context: {0}, To: {1}', data.context || 'default', data.customerEmail);
    } catch (e) {
        logger.error('Failed to send email - Context: {0}, Error: {1}', data ? data.context : 'unknown', e.message);
    }
}

module.exports = {
    sendCustomEmail: sendCustomEmail
};
