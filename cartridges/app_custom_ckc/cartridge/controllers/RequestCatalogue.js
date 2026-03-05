'use strict';

var server = require('server');

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

/**
 * Handles Request Catalog form submission.
 * Generates CRM auth token, creates catalog lead, and returns JSON response.
 *
 * @param {dw.system.Request} req - Server request object.
 * @param {dw.system.Response} res - Server response object.
 * @param {Function} next - Next middleware function.
 */
server.post('Submit', function (req, res, next) {
    var formData = req.form;
    var firstName = formData.firstName;
    var lastName = formData.lastName;
    var email = formData.email;
    var phone = formData.phone;
    var title = formData.title;
    var message = formData.message;
    var countryCode = formData.countryCode;

    var tokenCreated;
    var requestCatalogDataResponse;
    var formobject = {
        firstName: firstName,
        lastName: lastName,
        email: email,
        phone: phone,
        title: title,
        message: message,
        countryCode: countryCode
    };

    if (!empty(formobject)) {
        tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
        requestCatalogDataResponse = productHelpers.getRequestCatalog(tokenCreated, formobject);
    }
    if (requestCatalogDataResponse && requestCatalogDataResponse.success === true && requestCatalogDataResponse.duplicate === false) {
        res.json({
            success: true,
            successmessage: 'Catalogue request submitted successfully.',
            formobject: formobject
        });
    } else {
        res.json({
            success: false,
            errormessage: requestCatalogDataResponse.message,
            formobject: formobject
        });
    }

    next();
});

server.get('Show', function (req, res, next) {
    var Salutation = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var currentCustomer = req.currentCustomer.raw;

    var customerOBJ = {};

    if (currentCustomer && currentCustomer.authenticated && currentCustomer.profile) {
        customerOBJ = {
            customerTitle: (currentCustomer.profile && currentCustomer.profile.custom && currentCustomer.profile.custom.customerTitle) ? currentCustomer.profile.custom.customerTitle : '',
            firstName: (currentCustomer.profile && currentCustomer.profile.firstName) ? currentCustomer.profile.firstName : '',
            lastName: (currentCustomer.profile && currentCustomer.profile.lastName) ? currentCustomer.profile.lastName : '',
            customerEmail: (currentCustomer.profile && currentCustomer.profile.email) ? currentCustomer.profile.email : '',
            mobileDialingCode: (currentCustomer.profile && currentCustomer.profile.custom && currentCustomer.profile.custom.mobileDialingCode) ? currentCustomer.profile.custom.mobileDialingCode : '',
            customerPhone: (currentCustomer.profile && (currentCustomer.profile.phoneMobile || currentCustomer.profile.phoneHome)) ? (currentCustomer.profile.phoneMobile || currentCustomer.profile.phoneHome) : ''
        };
    }

    res.render('components/requestCatalogueModal', {
        Salutation: Salutation,
        customerOBJ: customerOBJ
    });
    next();
});

module.exports = server.exports();
