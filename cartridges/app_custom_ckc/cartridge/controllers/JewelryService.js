'use strict';

var server = require('server');

var Transaction = require('dw/system/Transaction');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
var URLUtils = require('dw/web/URLUtils');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers.js');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper.js');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('ShowJewelryPage', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer.authenticated) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    var tokenCreated;
    var jewelleryPageHolidays = {};
    var jewelleryValuationType = preferenceHelper.getCustomPreference('jewelleryValuationType') || 'Jewellery Valuation';
    var sortedStores = storeHelper.getSortedStores(jewelleryValuationType);
    if (sortedStores.length > 0) {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        jewelleryPageHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
    }
    res.render('JewelryService/showroomPage', {
        showroomHolidays: JSON.stringify(jewelleryPageHolidays),
        category: 'jewellery-valuation',
        storeData: sortedStores
    });
    return next();
});

server.get('CustomerFormData', function (req, res, next) {
    var appointmentSlot = req.querystring.selectedSlot || req.httpParameterMap.selectedSlot.stringValue || '';
    var appointmentDate = req.querystring.selectedDate || req.httpParameterMap.selectedDate.stringValue || '';
    var appointmentstoreID = req.querystring.storeID || req.httpParameterMap.storeID.stringValue || '';
    var Salutation = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var purposevaluationList = preferenceHelper.getCustomPreference('purposevaluation');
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
    res.render('JewelryService/customerformdata', {
        vintagecarregisterForm: vintagecarregisterForm,
        Salutation: Salutation,
        appointmentSlot: appointmentSlot,
        appointmentDate: appointmentDate,
        appointmentstoreID: appointmentstoreID,
        customerData: customerData,
        category: 'jewellery-valuation',
        Valuation: purposevaluationList
    });
    next();
});

server.post('SaveAppointmentData', function (req, res, next) {
    var formData = req.form;

    var appointmentData = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        countryCode: formData.countryCode || '',
        dropdownTitle: formData.optionalattribute || '',
        salutation: formData.salutation || '',
        slotInputTime: formData.appointmentSlot || '',
        datepickerInput: formData.appointmentDate || '',
        storeID: formData.appointmentstoreID || '',
        ShowroomName: formData.ShowroomName || '',
        whatsappOption: formData.whatsappOption || '',
        textmessage: formData.textmessage || '',
        emailOption: formData.emailOption || ''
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
        appointmentObj = CustomObjectMgr.getCustomObject('jewelryAppointmentService', appointmentID);

        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('jewelryAppointmentService', appointmentID);
        }

        appointmentObj.custom.firstName = appointmentData.firstName || '';
        appointmentObj.custom.lastName = appointmentData.lastName || '';
        appointmentObj.custom.email = appointmentData.email || '';
        appointmentObj.custom.phone = appointmentData.phone || '';
        appointmentObj.custom.countryCode = appointmentData.countryCode || '';
        appointmentObj.custom.dropdownTitle = appointmentData.dropdownTitle || '';
        appointmentObj.custom.salutation = appointmentData.salutation || '';
        appointmentObj.custom.slotInputTime = appointmentData.slotInputTime || '';
        appointmentObj.custom.datepickerInput = appointmentData.datepickerInput || '';
        appointmentObj.custom.storeID = appointmentData.storeID || '';
        appointmentObj.custom.ShowroomName = appointmentData.ShowroomName || '';
        appointmentObj.custom.emailOption = appointmentData.emailOption === 'true';
        appointmentObj.custom.whatsappOption = appointmentData.whatsappOption === 'true';
        appointmentObj.custom.textmessage = appointmentData.textmessage === 'true';
    });

    res.json({
        success: true,
        message: 'Appointment saved successfully',
        redirectUrl: URLUtils.url('JewelryService-CustomerDetailsPage').toString(),
        appointmentData: appointmentID
    });

    return next();
});

server.get('CustomerDetailsPage', function (req, res, next) {
    var appointmentID = req.querystring.appointmentData || req.httpParameterMap.appointmentData.stringValue;
    var appointmentObj;

    appointmentObj = CustomObjectMgr.getCustomObject('jewelryAppointmentService', appointmentID);
    var appointmentDetails = {
        slotInputTime: appointmentObj.custom.slotInputTime || '',
        firstName: appointmentObj.custom.firstName || '',
        lastName: appointmentObj.custom.lastName || '',
        email: appointmentObj.custom.email || '',
        phone: appointmentObj.custom.phone || '',
        salutation: appointmentObj.custom.salutation || '',
        countryCode: appointmentObj.custom.countryCode || '',
        dropdownTitle: appointmentObj.custom.dropdownTitle || '',
        storeID: appointmentObj.custom.storeID || '',
        datepickerInput: storeHelper.convertDate(appointmentObj.custom.datepickerInput) || '',
        ShowroomName: appointmentObj.custom.ShowroomName || '',
        whatsappOption: appointmentObj.custom.whatsappOption || false,
        textmessage: appointmentObj.custom.textmessage || false,
        emailOption: appointmentObj.custom.emailOption || false
    };
    res.render('JewelryService/customerDetails', {
        appointmentData: appointmentDetails,
        category: 'jewellery-valuation'
    });
    next();
});

server.get('ConfirmBooking', function (req, res, next) {
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue;
    var customerNo = '';
    var appointmentObj;
    var tokenCreated;
    var appointmentDetails = {};
    var jewelleryValuationAppointments;
    if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
        customerNo = req.currentCustomer.profile.customerNo;
    } else {
        customerNo = 'GUEST';
    }
    appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    appointmentObj = CustomObjectMgr.getCustomObject('jewelryAppointmentService', appointmentID);
    if (appointmentObj) {
        appointmentDetails = {
            firstName: appointmentObj.custom.firstName || '',
            lastName: appointmentObj.custom.lastName || '',
            email: appointmentObj.custom.email || '',
            phone: appointmentObj.custom.phone || '',
            countryCode: appointmentObj.custom.countryCode || '',
            salutation: appointmentObj.custom.salutation || '',
            dropdownTitle: appointmentObj.custom.dropdownTitle || '',
            slotInputTime: appointmentObj.custom.slotInputTime || '',
            datepickerInput: appointmentObj.custom.datepickerInput || '',
            storeID: appointmentObj.custom.storeID || '',
            ShowroomName: appointmentObj.custom.ShowroomName || '',
            appointmentID: appointmentID,
            whatsappOption: appointmentObj.custom.whatsappOption || false,
            textmessage: appointmentObj.custom.textmessage || false,
            emailOption: appointmentObj.custom.emailOption || false
        };
        var convertedDatepickerInput = storeHelper.convertDate(appointmentObj.custom.datepickerInput) || '';
        if (appointmentDetails) {
            tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
            jewelleryValuationAppointments = createLeadHelper.createJewelryAppointmentLead(appointmentDetails, tokenCreated);
        }
        if (jewelleryValuationAppointments && jewelleryValuationAppointments.success) {
            res.render('JewelryService/confirmationbooking', {
                appointmentDetails: appointmentDetails,
                convertedDatepickerInput: convertedDatepickerInput,
                category: 'jewellery-valuation'
            });
            Transaction.wrap(function () {
                CustomObjectMgr.remove(appointmentObj);
            });
        } else {
            res.render('JewelryService/appointmentError', {
                errorMessage: jewelleryValuationAppointments.errorMessage || 'Error in booking appointment. Please try again.'
            });
        }
    }

    return next();
});

module.exports = server.exports();
