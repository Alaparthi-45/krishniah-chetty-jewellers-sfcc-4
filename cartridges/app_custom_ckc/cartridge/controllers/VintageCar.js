'use strict';

var server = require('server');

var Transaction = require('dw/system/Transaction');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
var URLUtils = require('dw/web/URLUtils');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers.js');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('ShowVintageCar', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer.authenticated) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    var tokenCreated;
    var vintageCarpagedateHolidays = {};
    var allStores = [];
    var vintageCarType = preferenceHelper.getCustomPreference('vintageCarType') || 'Vintage Car';
    allStores = storeHelper.getSortedStores(vintageCarType);
    if (allStores.length > 0) {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        vintageCarpagedateHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
    }
    res.render('astralAppointments/vintageCarpage', {
        vintageCarpagedateHolidays: JSON.stringify(vintageCarpagedateHolidays),
        storeData: allStores
    });
    return next();
});

server.get('VintageFormdata', function (req, res, next) {
    var appointmentSlot = req.querystring.appointmentSlot || req.httpParameterMap.appointmentSlot.stringValue || '';
    var appointmentDate = req.querystring.appointmentDate || req.httpParameterMap.appointmentDate.stringValue || '';
    var Salutation = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var vintagecarregisterForm = server.forms.getForm('vintagecarregisterForm');
    var customerData = {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        customerTitle: ''
    };
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
        var profile = req.currentCustomer.raw.profile;
        customerData.firstName = profile.firstName || '';
        customerData.lastName = profile.lastName || '';
        customerData.email = profile.email || '';
        customerData.phone = profile.phoneHome || '';
        customerData.customerTitle = profile.custom.customerTitle.displayValue || profile.custom.customerTitle;
    }

    res.render('astralAppointments/vintagecarFormDetails', {
        vintagecarregisterForm: vintagecarregisterForm,
        Salutation: Salutation,
        appointmentSlot: appointmentSlot,
        appointmentDate: appointmentDate,
        customerData: customerData
    });
    next();
});

server.post('SubmitVintageCarForm', function (req, res, next) {
    var formData = req.form;

    var appointmentData = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        countryCode: formData.countryCode || '',
        salutation: formData.salutation || '',
        city: formData.city || '',
        pincode: formData.pincode || '',
        address2: formData.address2 || '',
        address1: formData.address1 || '',
        optionattribute: formData.optionattribute || '',
        State: formData.State,
        slotInputTime: formData.slotInput,
        datepickerdate: formData.datepickerInput
    };

    var appointmentObj;
    var appointmentID;

    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    } else {
        appointmentID = formData.appointmentID;
    }

    Transaction.wrap(function () {
        appointmentObj = CustomObjectMgr.getCustomObject('VintageAppointmentDetails', appointmentID);

        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('VintageAppointmentDetails', appointmentID);
        }

        var pinCodeInt = parseInt(formData.pincode, 10) || 0;
        appointmentObj.custom.firstName = appointmentData.firstName || '';
        appointmentObj.custom.lastName = appointmentData.lastName || '';
        appointmentObj.custom.email = appointmentData.email || '';
        appointmentObj.custom.phone = appointmentData.phone || '';
        appointmentObj.custom.address2 = appointmentData.address2 || '';
        appointmentObj.custom.address1 = appointmentData.address1 || '';
        appointmentObj.custom.pincode = pinCodeInt || '';
        appointmentObj.custom.optionattribute = appointmentData.optionattribute || '';
        appointmentObj.custom.salutation = appointmentData.salutation || '';
        appointmentObj.custom.countryCode = appointmentData.countryCode || '';
        appointmentObj.custom.city = appointmentData.city || '';
        appointmentObj.custom.State = appointmentData.State || '';
        appointmentObj.custom.slotInputTime = appointmentData.slotInputTime || '';
        appointmentObj.custom.datepickerInput = appointmentData.datepickerdate || '';
    });

    res.json({
        success: true,
        message: 'Appointment saved successfully',
        appointmentID: appointmentID,
        redirectUrl: URLUtils.url('VintageCar-VintageFocusPage').toString()
    });

    return next();
});

server.get('VintageFocusPage', function (req, res, next) {
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue || '';
    res.render('astralAppointments/vintageFocusPage', {
        appointmentID: appointmentID
    });
    next();
});

server.get('VintageConfirmationPage', function (req, res, next) {
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue;
    var emailOption = req.querystring.emailOption || req.httpParameterMap.emailOption.stringValue || 'false';
    var whatsappOption = req.querystring.whatsappOption || req.httpParameterMap.whatsappOption.stringValue || 'false';
    var textmessage = req.querystring.textmessage || req.httpParameterMap.textmessage.stringValue || 'false';
    var appointmentObj;
    var tokenCreated;
    var vintageCarAppointmentResult;
    var appointmentDetails;
    if (appointmentID) {
        Transaction.wrap(function () {
            appointmentObj = CustomObjectMgr.getCustomObject('VintageAppointmentDetails', appointmentID);
            if (appointmentObj) {
                appointmentObj.custom.emailOption = emailOption === 'true';
                appointmentObj.custom.whatsappOption = whatsappOption === 'true';
                appointmentObj.custom.textmessage = textmessage === 'true';
            }
        });

        appointmentObj = CustomObjectMgr.getCustomObject('VintageAppointmentDetails', appointmentID);
    }
    if (appointmentObj) {
        appointmentDetails = {
            slotInputTime: appointmentObj.custom.slotInputTime || '',
            firstName: appointmentObj.custom.firstName || '',
            lastName: appointmentObj.custom.lastName || '',
            email: appointmentObj.custom.email || '',
            phone: appointmentObj.custom.phone || '',
            address1: appointmentObj.custom.address1 || '',
            address2: appointmentObj.custom.address2 || '',
            state: appointmentObj.custom.State || '',
            emailOption: appointmentObj.custom.emailOption || false,
            whatsappOption: appointmentObj.custom.whatsappOption || false,
            textmessage: appointmentObj.custom.textmessage || false,
            salutation: appointmentObj.custom.salutation || '',
            countryCode: appointmentObj.custom.countryCode || '',
            pincode: appointmentObj.custom.pincode || '',
            city: appointmentObj.custom.city || '',
            appointmentDate: appointmentObj.custom.datepickerInput || '',
            optionalText: appointmentObj.custom.optionattribute || ''
        };
    }
    var convertedDatepickerInput = storeHelper.convertDate(appointmentDetails.appointmentDate) || '';
    if (appointmentDetails) {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        vintageCarAppointmentResult = createLeadHelper.createVintageCarRequest(appointmentDetails, tokenCreated);
    }
    if (vintageCarAppointmentResult && vintageCarAppointmentResult.success) {
        res.render('astralAppointments/vintageComfirmationPage', {
            appointmentDetails: appointmentDetails,
            vintageCarAppointmentResult: vintageCarAppointmentResult,
            convertedDatepickerInput: convertedDatepickerInput
        });
    } else {
        res.render('astralAppointments/vintageAppointmentErrorPage');
    }
    Transaction.wrap(function () {
        CustomObjectMgr.remove(appointmentObj);
    });
    next();
});

module.exports = server.exports();
