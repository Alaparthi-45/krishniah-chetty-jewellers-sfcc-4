'use strict';

var server = require('server');

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('Show', function (req, res, next) {
    var Site = require('dw/system/Site');
    var timeslots = Site.current.getCustomPreferenceValue('tryAtHomeTimeslots') || '';
    var subheader = Site.current.getCustomPreferenceValue('tryAtHomeSubtitle') || '';
    timeslots = timeslots ? JSON.parse(timeslots) : [];
    var tryAtHomeForm = server.forms.getForm('tryAtHomeForm');
    var customerObj = req.currentCustomer.raw;
    var customer = {};
    if (customerObj && customerObj.profile) {
        customer.customerTitle = (customerObj.profile.custom && customerObj.profile.custom.customerTitle && customerObj.profile.custom.customerTitle.displayValue) || '';
        customer.firstName = customerObj.profile.firstName || '';
        customer.lastName = customerObj.profile.lastName || '';
        customer.mobileDialingCode = (customerObj.profile.custom && customerObj.profile.custom.mobileDialingCode) || '';
        customer.phone = customerObj.profile.phoneHome || '';
        customer.email = customerObj.profile.email || '';
    }
    res.render('/forms/tryAtHomeForm', {
        form: tryAtHomeForm,
        timeslots: timeslots,
        customer: customer,
        subHeaderText: subheader
    });
    next();
});

server.post('GetTimeSlots', function (req, res, next) {
    var tryAtHomeType = preferenceHelper.getCustomPreference('tryAtHomeType') || 'try at home';
    var tokenCreated;
    var tryAtHomeTimeSlots = [];
    var tryAtHomeTimeSlotsData = {};
    // Method 1: If sending JSON string in tryAtHomeTimeSlotsData parameter
    var customerPhone = req.form.customerPhone;
    var selectedDate = req.form.selectedDate;
    var customerEmail = req.form.customerEmail;
    var selectedTryAtHomeSlot = req.form.selectedTryAtHomeSlot;

    tryAtHomeTimeSlotsData.type = tryAtHomeType;
    tryAtHomeTimeSlotsData.selectedDate = selectedDate;
    tryAtHomeTimeSlotsData.customerEmail = customerEmail;
    tryAtHomeTimeSlotsData.customerPhone = customerPhone;

    if (selectedTryAtHomeSlot) {
        tryAtHomeTimeSlotsData.selectedSlot = selectedTryAtHomeSlot;
    }

    tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    tryAtHomeTimeSlots = productHelpers.getTryAtHomeTimeSlotList(tokenCreated, tryAtHomeTimeSlotsData);

    if (tryAtHomeTimeSlots.message) {
        res.json({
            success: false,
            message: tryAtHomeTimeSlots.message
        });
    } else {
        res.render('/forms/tryAtHomeSlotsFragment', { tryAtHomeTimeSlots: tryAtHomeTimeSlots, selectedSlot: tryAtHomeTimeSlotsData.selectedSlot });
    }
    return next();
});

server.post('Submit', function (req, res, next) {
    var tryAtHomeForm = server.forms.getForm('tryAtHomeForm');
    var confirmationData = {};
    var thTryAtSlot = req.form.thTryAtSlot;
    // var customerTitle = req.form.customerTitle;
    // var customerCountryCode = req.form.customerCountryCode;
    var form = tryAtHomeForm.toObject();
    if (tryAtHomeForm.valid) {
        var address = form.thaddressOne + ' ' + form.thaddressTwo + ', ' + form.thcity + ' - ' + form.thpincode;
        confirmationData = {
            address: address,
            date: form.thdate,
            slot: thTryAtSlot
        };
    }

    // res.render('product/components/tryAtShowRoom/tryAtHomeAppointmentDetailsModal', { selectedStore: selectedStore })
    res.json({
        valid: tryAtHomeForm.valid,
        form: form,
        confirmationData: confirmationData
    });
    next();
});

server.post('ConfirmSelection', function (req, res, next) {
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var confirmationData = {};
    var formData = {};
    var productID = req.form.productID;
    var address = req.form.address;
    var date = req.form.date;
    var slot = req.form.slot;
    formData = {
        address: address,
        date: date,
        slot: slot
    };
    var customerNumber = '';
    var tokenCreated;
    var customerDetails = {};
    var customerNo = '';

    var isAuthenticated = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated;
    if (isAuthenticated) {
        customerNo = req.currentCustomer && req.currentCustomer.profile && req.currentCustomer.profile.customerNo;
        var customerData = CustomerMgr.getCustomerByCustomerNumber(customerNo);
        if (customerData) {
            customerNumber = customerData.profile.custom.erpCustomerId;
        }
    }

    if (customer.authenticated && !empty(customer.profile)) {
        customerDetails.firstName = customer.profile.firstName || '';
        customerDetails.lastName = customer.profile.lastName || '';
        customerDetails.email = customer.profile.email || '';
        customerDetails.phone = customer.profile.phoneHome || '';
        customerDetails.customerNumber = customerNumber || '';
    }
    tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    var requestPayLoadObject = {
        productID: productID,
        formData: formData,
        customerDetails: customerDetails,
        token: tokenCreated
    };
    var storeAppontmentData = productHelpers.createHomeAppointmentDataObject(requestPayLoadObject);
    if (storeAppontmentData.appointmentData.status === 'SUCCESS') {
        confirmationData = {
            date: storeAppontmentData.appointmentPayload.appointment.appointmentDate,
            slot: storeAppontmentData.appointmentPayload.appointment.fromTime + ' - ' + storeAppontmentData.appointmentPayload.appointment.toTime,
            address: formData.address
        };
        res.json({
            success: true,
            confirmationData: confirmationData
        });
    } else {
        res.json({
            success: false,
            message: storeAppontmentData.appointmentData.message
        });
    }
    next();
});

module.exports = server.exports();
