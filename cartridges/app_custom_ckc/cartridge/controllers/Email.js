'use strict';

var server = require('server');

/**
 * @namespace Email
 * Global email rendering entry point. Pass the body template via querystring.
 * Body templates should decorate `emails/common/globalEmailLayout`.
 */
server.get('Global', function (req, res, next) {
    var URLUtils = require('dw/web/URLUtils');

    // Body template path, e.g., emails/productEmailTemplate
    var bodyTpl = req.querystring.bodyTpl || 'emails/productEmailTemplate';

    // Common assets for global layout
    var viewData = {
        emailTitle: req.querystring.title || 'Notification',
        // Align with existing assets used elsewhere in the codebase
        logoUrl: URLUtils.staticURL('/images/emailTemplate/emailCkclogo.png'),
        footerUrl: URLUtils.staticURL('/images/emailTemplate/emailFooter.png'),
        // Social icons as per existing image set
        iconMailUrl: URLUtils.staticURL('/images/emailTemplate/email.png'),
        iconFacebookUrl: URLUtils.staticURL('/images/emailTemplate/facebook.png'),
        iconInstagramUrl: URLUtils.staticURL('/images/emailTemplate/instagram.png'),
        iconLinkedInUrl: URLUtils.staticURL('/images/emailTemplate/linkedin.png')
    };

    // Example common customer info (optional, can be overridden by the body route)
    var customer = req.currentCustomer && req.currentCustomer.profile ? req.currentCustomer.profile : null;
    viewData.customerName = customer ? (customer.firstName || 'Customer') : 'Customer';
    viewData.customerFullName = customer ? (customer.firstName + (customer.lastName ? (' ' + customer.lastName) : '')) : '';
    viewData.customerMobile = customer ? (customer.phoneMobile || customer.phoneHome || '') : '';
    viewData.customerEmail = customer ? (customer.email || '') : '';
    viewData.customerDOB = customer && customer.birthday ? customer.birthday.toDateString() : '';
    viewData.avatarUrl = URLUtils.staticURL('/images/email/avatar-placeholder.png');

    res.render(bodyTpl, viewData);
    next();
});

module.exports = server.exports();
