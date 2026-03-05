'use strict';

var server = require('server');
var bopisHelper = require('*/cartridge/scripts/helpers/bopisHelper');
var ProductMgr = require('dw/catalog/ProductMgr');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
var BasketMgr = require('dw/order/BasketMgr');
var CustomerMgr = require('dw/customer/CustomerMgr');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('Show', function (req, res, next) {
    var stores = bopisHelper.getStores();
    var productId = req.querystring.pid;
    var product = ProductMgr.getProduct(productId);
    var customer = req.currentCustomer.raw;
    var customerName = {};
    if (customer && customer.profile) {
        customerName.firstName = customer.profile.firstName || '';
        customerName.lastName = customer.profile.lastName || '';
    }
    res.render('product/components/tryAtShowRoom/tryAtShowroomModal', { stores: stores, product: product, customerName: customerName });
    next();
});

/**
 * Gets available Try-At-Showroom time slots based on customer and store details.
 *
 * @param {dw.system.Request} req - The request object containing form data.
 * @param {dw.system.Response} res - The response object used to render the template.
 * @param {Function} next - Callback to proceed to the next middleware.
 * @returns {Function} next - Moves to the next middleware in the pipeline.
 */
server.post('GetTimeSlots', function (req, res, next) {
    var tokenCreated;
    var tryAtShowRoomTimeSlots = [];
    var showroomTimeSlotsData = {};
    // Method 1: If sending JSON string in showroomTimeSlotsData parameter
    var customerPhone = req.form.customerPhone;
    var selectedDate = req.form.selectedDate;
    var customerEmail = req.form.customerEmail;
    var storeID = req.form.storeID;
    var tasSelectedValue = req.form.tasSelectedValue;

    if (tasSelectedValue) {
        showroomTimeSlotsData.selectedSlot = tasSelectedValue;
    }

    showroomTimeSlotsData.storeID = storeID;
    showroomTimeSlotsData.selectedDate = selectedDate;
    showroomTimeSlotsData.customerEmail = customerEmail;
    showroomTimeSlotsData.customerPhone = customerPhone;

    tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    tryAtShowRoomTimeSlots = productHelpers.getTryAtShowRoomTimeSlotList(tokenCreated, showroomTimeSlotsData);

    if (tryAtShowRoomTimeSlots.message) {
        res.json({
            success: false,
            message: tryAtShowRoomTimeSlots.message
        });
    } else {
        res.render('slotsFragment', { slotsData: tryAtShowRoomTimeSlots, selectedSlot: showroomTimeSlotsData.selectedSlot });
    }
    return next();
});

/**
 * Handle Try-At-Showroom selection save.
 * Accepts store, date, slot, product and customer details.
 * Creates CRM Auth Token, prepares appointment payload and renders
 * appointment confirmation or error modal based on the response.
 *
 * @param {dw.system.Request} req - The request object containing form data.
 * @param {dw.system.Response} res - The response renderer.
 * @param {Function} next - The next middleware callback.
 * @returns {Function} next - Continues the middleware chain.
 */
server.post('SaveSelection', function (req, res, next) {
    var storeId = req.form.storeSelect;
    var selectedDate = req.form.tryAtDate;
    var selectedSlot = req.form.tryAtSlot;
    var storeList = bopisHelper.getStores();
    var selectedStore = {};
    for (var i = 0; i < storeList.length; i++) {
        var store = storeList[i];
        if (storeId === store.ID) {
            selectedStore.imgUrl = store.getImage().getHttpsURL();
            selectedStore.location = store.name;
            selectedStore.date = selectedDate;
            selectedStore.slot = selectedSlot;
            selectedStore.storeId = storeId;
            break;
        }
    }
    res.render('product/components/tryAtShowRoom/tryAtShowroomAppointmentDetailsModal', { selectedStore: selectedStore });
    return next();
});

/**
 * Gets available Try-At-Showroom time slots based on customer and store details.
 *
 * @param {dw.system.Request} req - The request object containing form data.
 * @param {dw.system.Response} res - The response object used to render the template.
 * @param {Function} next - Callback to proceed to the next middleware.
 * @returns {Function} next - Moves to the next middleware in the pipeline.
 */
server.post('AstroOnlineTimeSlots', function (req, res, next) {
    var tokenCreated;
    var tryAtShowRoomTimeSlots = [];
    var showroomTimeSlotsData = {};
    var customerPhone = req.form.customerPhone;
    var selectedDate = req.form.selectedDate;
    var customerEmail = req.form.customerEmail;
    var tasSelectedValue = req.form.tasSelectedValue;

    if (tasSelectedValue) {
        showroomTimeSlotsData.selectedSlot = tasSelectedValue;
    }

    showroomTimeSlotsData.selectedDate = selectedDate;
    showroomTimeSlotsData.customerEmail = customerEmail;
    showroomTimeSlotsData.customerPhone = customerPhone;

    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    tryAtShowRoomTimeSlots = productHelpers.getAstroOnlineTimeSlotList(tokenCreated, showroomTimeSlotsData);

    if (tryAtShowRoomTimeSlots.message) {
        res.json({
            success: false,
            message: tryAtShowRoomTimeSlots.message
        });
    } else {
        res.render('account/astroOnlineSlots', { slotsData: tryAtShowRoomTimeSlots, selectedSlot: showroomTimeSlotsData.selectedSlot });
    }
    return next();
});

server.post('ConfirmSelection', function (req, res, next) {
    var basket = BasketMgr.getCurrentBasket();
    var location = req.form.location;
    var date = req.form.date;
    var slot = req.form.slot;
    var storeId = req.form.storeID;
    var imgUrl = req.form.imgUrl;
    var productId = req.form.productID;
    var uuid = req.form.uuid;
    var isPickUpFromShowroom = req.form.isPickUpFromShowroom;

    var productLineItem;
    if (isPickUpFromShowroom === 'true') {
        productLineItem = COHelpers.getProductLineItem(basket, uuid);
    }

    var isBopisSelectionSaved = false;

    var selectedStore = {
        location: location,
        date: date,
        slot: slot,
        storeId: storeId,
        imgUrl: imgUrl
    };
    var customer = req.currentCustomer.raw;
    var tokenCreated;
    var customerNumber;
    var customerDetails = {};
    var isAuthenticated = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated;
    if (isAuthenticated) {
        var customerNo = req.currentCustomer && req.currentCustomer.profile && req.currentCustomer.profile.customerNo;
        var erpCustomer = CustomerMgr.getCustomerByCustomerNumber(customerNo);

        if (erpCustomer && erpCustomer.profile && erpCustomer.profile.custom && erpCustomer.profile.custom.erpCustomerId) {
            customerNumber = erpCustomer.profile.custom.erpCustomerId;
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
        storeId: storeId,
        date: date,
        slot: slot,
        productId: productId,
        customerDetails: customerDetails,
        token: tokenCreated,
        isPickUpFromShowroom: isPickUpFromShowroom
    };
    var storeAppontmentData = productHelpers.createStoreAppointmentDataObject(requestPayLoadObject);
    if (storeAppontmentData.status === 'SUCCESS' && !empty(selectedStore)) {
        if (isPickUpFromShowroom === 'true') {
            isBopisSelectionSaved = bopisHelper.saveSelection(productLineItem, selectedStore);
        }
        res.json({
            success: true,
            selectedStore: selectedStore,
            isBopisSelectionSaved: isBopisSelectionSaved
        });
    } else {
        res.json({
            success: false,
            message: storeAppontmentData.message
        });
    }
    return next();
});

/**
 * Gets available Try-At-Showroom time slots based on customer and store details.
 *
 * @param {dw.system.Request} req - The request object containing form data.
 * @param {dw.system.Response} res - The response object used to render the template.
 * @param {Function} next - Callback to proceed to the next middleware.
 * @returns {Function} next - Moves to the next middleware in the pipeline.
 */
server.post('GetAvailableSlots', function (req, res, next) {
    var tokenCreated;
    var vintageCarTimeslots = [];
    var AvailableTimeSlots = {};
    // Method 1: If sending JSON string in showroomTimeSlotsData parameter
    var customerPhone = req.form.customerPhone;
    var selectedDate = req.form.selectedDate;
    var customerEmail = req.form.customerEmail;
    var tasSelectedValue = req.form.tasSelectedValue;

    if (tasSelectedValue) {
        AvailableTimeSlots.selectedSlot = tasSelectedValue;
    }

    AvailableTimeSlots.selectedDate = selectedDate;
    AvailableTimeSlots.customerEmail = customerEmail;
    AvailableTimeSlots.customerPhone = customerPhone;

    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    vintageCarTimeslots = productHelpers.getVintagecarTimeSlotList(tokenCreated, AvailableTimeSlots);

    if (vintageCarTimeslots.message) {
        res.json({
            success: false,
            message: vintageCarTimeslots.message
        });
    } else {
        res.render('account/AvailableTimeSlots', { slotsData: vintageCarTimeslots, selectedSlot: AvailableTimeSlots.selectedSlot });
    }
    return next();
});

module.exports = server.exports();
