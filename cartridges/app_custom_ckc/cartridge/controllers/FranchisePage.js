'use strict';

var server = require('server');
var Logger = require('dw/system/Logger');
var franchiseLogger = Logger.getLogger('FranchisePage', 'FranchisePage');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var Site = require('dw/system/Site');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers.js');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('Show', function (req, res, next) {
    var form = server.forms.getForm('franchisePageForm');

    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;

    res.render('experience/components/ckc_assets/franchisePageForm', { form: form, salutationOptions: salutationOptions });
    next();
});

server.post('Submit', function (req, res, next) {
    var customerTitle = req.httpParameterMap.customerTitle.stringValue;
    var firstName = req.httpParameterMap.fname.stringValue || req.httpParameterMap.firstName.stringValue;
    var lastName = req.httpParameterMap.lname.stringValue || req.httpParameterMap.lastName.stringValue;
    var countryCode = req.httpParameterMap.countryCode.stringValue;
    var phone = req.httpParameterMap.phone.stringValue;
    var email = req.httpParameterMap.email.stringValue;
    var city = req.httpParameterMap.city.stringValue || req.httpParameterMap.cityName.stringValue;
    var landline = req.httpParameterMap.landline.stringValue || req.httpParameterMap.landlinenumber.stringValue;

    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');

    try {
        var uploadResult = fileUploadHelper.uploadToLibrary(req, 'franchise_request');

        if (!uploadResult.success) {
            res.json({
                success: false,
                message: 'No file uploaded or invalid file format.'
            });
            return next();
        }

        var host = Site.getCurrent().getHttpsHostName();
        var uploadedFileURL = 'https://' + host + '/on/demandware.servlet/webdav/Sites/Libraries/CKC/default/companyProfile/' + uploadResult.fileName;

        var requestPayloadData = {
            customerTitle: customerTitle,
            firstName: firstName,
            lastName: lastName,
            countryCode: countryCode,
            phone: phone,
            email: email,
            city: city,
            landline: landline || '',
            uploadedFileURL: uploadedFileURL,
            file: uploadResult.fileName
        };

        var tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
        var franchiseRequestResult = createLeadHelper.createFranchiseRequest(requestPayloadData, tokenCreated);
        if (franchiseRequestResult.success === true && franchiseRequestResult.duplicate === false) {
            res.json({
                success: true,
                message: franchiseRequestResult.message || 'Franchise request created successfully.'
            });
        } else {
            res.json({
                success: false,
                message: franchiseRequestResult.message || 'Failed to create franchise request.'
            });
        }
    } catch (e) {
        franchiseLogger.error('Company profile upload failed: ' + e.message);
        res.json({ success: false, message: 'Error while uploading file.' });
    }

    return next();
});

module.exports = server.exports();
