'use strict';

var server = require('server');

var Transaction = require('dw/system/Transaction');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper.js');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers.js');
var URLUtils = require('dw/web/URLUtils');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('Store', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer.authenticated) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    var tokenCreated;
    var storePickupDropdateHolidays = {};
    var pickUpDropType = preferenceHelper.getCustomPreference('pickUpDropType') || 'Pick and Drop';
    var sortedStores = storeHelper.getSortedStores(pickUpDropType);
    if (sortedStores.length > 0) {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        storePickupDropdateHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
    }
    res.render('storepick', {
        storeData: sortedStores,
        storePickupDropHolidays: JSON.stringify(storePickupDropdateHolidays)
    });

    return next();
});

/**
 * SaveAppointment endpoint - Handles appointment form submission
 */
server.post('SaveAppointment', function (req, res, next) {
    var formData = req.form;
    var appointmentData = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        salutation: formData.salutation || '',
        address1: formData.address1 || '',
        address2: formData.address2 || '',
        pinCode: formData.pincode || '',
        city: formData.city || '',
        textmessage: formData.textmessage || false,
        whatsappOption: formData.whatsappOption || false,
        emailOption: formData.emailOption || false,
        pickupconfirmation: formData.pickupconfirmation || false,
        termsAccepted: formData.termandcontitions || false,
        storeName: formData.storeName || '',
        storeID: formData.storeID || '',
        rideoptionselected: formData.rideoptionselected || '',
        selecttime: formData.selecttime || '',
        selectdate: formData.selectdate || '',
        countrycode: formData.countrycode || ''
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
        appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('StorePickupAppointment', appointmentID);
        }
        var pinCodeInt = parseInt(appointmentData.pinCode, 10) || 0;
        appointmentObj.custom.firstName = appointmentData.firstName || '';
        appointmentObj.custom.lastName = appointmentData.lastName || '';
        appointmentObj.custom.email = appointmentData.email || '';
        appointmentObj.custom.phone = appointmentData.phone || '';
        appointmentObj.custom.salutation = appointmentData.salutation || '';
        appointmentObj.custom.address1 = appointmentData.address1 || '';
        appointmentObj.custom.address2 = appointmentData.address2 || '';
        appointmentObj.custom.pinCode = pinCodeInt || 0;
        appointmentObj.custom.city = appointmentData.city || '';
        appointmentObj.custom.storeName = appointmentData.storeName || '';
        appointmentObj.custom.storeID = appointmentData.storeID || '';
        appointmentObj.custom.rideoptionselected = appointmentData.rideoptionselected || '';
        appointmentObj.custom.textmessage = appointmentData.textmessage === "true"; // eslint-disable-line
        appointmentObj.custom.whatsappOption = appointmentData.whatsappOption === "true"; // eslint-disable-line
        appointmentObj.custom.emailOption = appointmentData.emailOption === "true"; // eslint-disable-line
        appointmentObj.custom.pickupconfirmation = appointmentData.pickupconfirmation === "true"; // eslint-disable-line
        appointmentObj.custom.termsCondition = appointmentData.termsAccepted === "true"; // eslint-disable-line
        appointmentObj.custom.appointmentTime = appointmentData.selecttime || '';
        appointmentObj.custom.appointmentDate = appointmentData.selectdate || '';
        appointmentObj.custom.countrycode = appointmentData.countrycode || '';
    });
    res.json({
        success: true,
        message: 'Appointment saved successfully',
        appointmentID: appointmentID,
        secondUrl: URLUtils.url('Storepickup-UpdateConfirmPage').toString(),
        rideoptionSelected: appointmentData.rideoptionselected || ''
    });

    return next();
});

server.get('UpdateConfirmPage', function (req, res, next) {
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue;
    var rideoptionSelected = req.querystring.rideoptionSelected || req.httpParameterMap.rideoptionSelected.stringValue;
    var appointmentObj = null;
    var appointmentData = {};

    if (appointmentID) {
        appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

        if (appointmentObj) {
            appointmentData = {
                address1: appointmentObj.custom.address1 || '',
                address2: appointmentObj.custom.address2 || '',
                pinCode: appointmentObj.custom.pinCode || '',
                city: appointmentObj.custom.city || '',
                textmessage: appointmentObj.custom.textmessage ? true : false, // eslint-disable-line
                whatsappOption: appointmentObj.custom.whatsappOption ? true : false, // eslint-disable-line
                emailOption: appointmentObj.custom.emailOption ? true : false, // eslint-disable-line
                pickupconfirmation: appointmentObj.custom.pickupconfirmation ? true : false, // eslint-disable-line
                storeName: appointmentObj.custom.storeName || '',
                storeID: appointmentObj.custom.storeID || '',
                rideoptionselected: appointmentObj.custom.rideoptionselected || '',
                upadateaddress1: appointmentObj.custom.upadateaddress1 || '',
                upadateaddress2: appointmentObj.custom.upadateaddress2 || '',
                upadatepinCode: appointmentObj.custom.upadatepinCode || '',
                upadatecity: appointmentObj.custom.upadatecity || ''
            };
        }
    }

    res.render('pickupappointment/pickupaddresspage', {
        appointmentData: appointmentData,
        appointmentID: appointmentID,
        rideoptionSelected: rideoptionSelected
    });

    return next();
});

server.get('ShowForm', function (req, res, next) {
    var guestAddressForm = server.forms.getForm('pickupRegisterForm');
    var appointmentID;
    var Salutation = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var rideOption = req.httpParameterMap.rideoptionselected.stringValue;
    guestAddressForm.clear();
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

    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    }

    Transaction.wrap(function () {
        var appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);
        if (appointmentObj) {
            CustomObjectMgr.remove(appointmentObj);
        }
    });

    res.render('pickupappointment/pickupappointmentform', {
        formObj: guestAddressForm,
        rideoptionselected: rideOption,
        Salutation: Salutation,
        customerData: customerData
    });

    return next();
});

server.get('GetEditAddressForm', function (req, res, next) {
    var guestAddressForm = server.forms.getForm('pickupRegisterForm');
    guestAddressForm.clear();
    var appointmentID;

    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    }

    var appointmentObj = null;
    var appointmentData = {};
    if (appointmentID) {
        appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

        if (appointmentObj) {
            appointmentData = {
                upadateaddress1: appointmentObj.custom.upadateaddress1 || '',
                upadateaddress2: appointmentObj.custom.upadateaddress2 || '',
                upadatepinCode: appointmentObj.custom.upadatepinCode || '',
                upadatecity: appointmentObj.custom.upadatecity || ''
            };
        }
    }

    res.render('pickupappointment/editableaddress', {
        formObj: guestAddressForm,
        appointmentData: appointmentData
    });

    return next();
});

server.post('UpdateAddress', function (req, res, next) {
    var appointmentID;
    var formData = req.form;
    var customerNo = '';
    if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
        customerNo = req.currentCustomer.profile.customerNo;
    } else {
        customerNo = 'GUEST';
    }
    appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';

    var appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

    Transaction.wrap(function () {
        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('StorePickupAppointment', appointmentID);
        }
        var pinCodeInt = parseInt(formData.upadatepincode, 10) || 0;
        appointmentObj.custom.upadateaddress1 = formData.upadateaddress1 || '';
        appointmentObj.custom.upadateaddress2 = formData.upadateaddress2 || '';
        appointmentObj.custom.upadatepinCode = pinCodeInt || 0;
        appointmentObj.custom.upadatecity = formData.upadatecity || '';
    });

    res.json({
        success: true,
        message: 'Address updated successfully',
        appointmentID: appointmentID
    });

    return next();
});

server.get('GetConfirmationPage', function (req, res, next) {
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue;
    // var pickupDate = req.querystring.pickupDate || req.httpParameterMap.pickupDate.stringValue;
    // var pickupTime = req.querystring.pickupTime || req.httpParameterMap.pickupTime.stringValue;
    var storeAddress = req.querystring.storeAddress || req.httpParameterMap.storeAddress.stringValue;

    var appointmentObj = null;
    var appointmentData = {};
    var tokenCreated;
    var pickDropAppointments;
    if (appointmentID) {
        appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

        if (appointmentObj) {
            appointmentData = {
                firstName: appointmentObj.custom.firstName || '',
                lastName: appointmentObj.custom.lastName || '',
                email: appointmentObj.custom.email || '',
                phone: appointmentObj.custom.phone || '',
                salutation: appointmentObj.custom.salutation || '',
                address1: appointmentObj.custom.address1 || '',
                address2: appointmentObj.custom.address2 || '',
                pinCode: appointmentObj.custom.pinCode || '',
                city: appointmentObj.custom.city || '',
                textmessage: appointmentObj.custom.textmessage || false,
                whatsappOption: appointmentObj.custom.whatsappOption || false,
                emailOption: appointmentObj.custom.emailOption || false,
                pickupconfirmation: appointmentObj.custom.pickupconfirmation || false,
                storeName: appointmentObj.custom.storeName || '',
                storeID: appointmentObj.custom.storeID || '',
                rideoptionselected: appointmentObj.custom.rideoptionselected || '',
                upadateaddress1: appointmentObj.custom.upadateaddress1 || '',
                upadateaddress2: appointmentObj.custom.upadateaddress2 || '',
                upadatepinCode: appointmentObj.custom.upadatepinCode || '',
                upadatecity: appointmentObj.custom.upadatecity || '',
                termsAccepted: appointmentObj.custom.termsCondition || false,
                appointmentTime: appointmentObj.custom.appointmentTime || '',
                appointmentDate: appointmentObj.custom.appointmentDate || '',
                addeddropaddress: appointmentObj.custom.addeddropaddress || '',
                addedpickupaddress: appointmentObj.custom.addedpickupaddress || '',
                countrycode: appointmentObj.custom.countrycode || ''
            };
        }
        var convertedDatepickerInput = storeHelper.convertDate(appointmentData.appointmentDate) || '';
        if (appointmentObj && appointmentData) {
            tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
            pickDropAppointments = createLeadHelper.createPickUPDropAppointmentLead(appointmentData, tokenCreated);
        }
        if (pickDropAppointments && pickDropAppointments.success) {
            res.render('pickupappointment/pickupcomfirmation', {
                appointmentData: appointmentData,
                storeAddress: storeAddress,
                convertedDatepickerInput: convertedDatepickerInput
            });
            Transaction.wrap(function () {
                CustomObjectMgr.remove(appointmentObj);
            });
        }
    } else {
        res.render('pickupappointment/pickupcomfirmation', {
            appointmentData: {}
        });
    }
    return next();
});

server.post('SavePickupDropAddress', function (req, res, next) {
    var formData = req.form;
    var appointmentID = formData.appointmentID;

    if (!appointmentID) {
        res.json({
            success: false,
            message: 'Appointment ID is required'
        });
        return next();
    }

    var appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

    Transaction.wrap(function () {
        appointmentObj.custom.addedpickupaddress = formData.pickupAddress || '';
        appointmentObj.custom.addeddropaddress = formData.dropAddress || '';
    });

    res.json({
        success: true,
        message: 'Addresses saved successfully'
    });

    return next();
});

server.post('CancelAppointment', function (req, res, next) {
    var appointmentID = req.form.appointmentID;

    if (!appointmentID) {
        res.json({
            success: false,
            message: 'Appointment ID is required'
        });
        return next();
    }

    var appointmentObj = CustomObjectMgr.getCustomObject('StorePickupAppointment', appointmentID);

    if (!appointmentObj) {
        res.json({
            success: false,
            message: 'Appointment not found'
        });
        return next();
    }

    Transaction.wrap(function () {
        CustomObjectMgr.remove(appointmentObj);
    });

    res.json({
        success: true,
        message: 'Appointment cancelled successfully'
    });

    return next();
});

module.exports = server.exports();
