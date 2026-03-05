'use strict';

var server = require('server');
var bopisHelper = require('*/cartridge/scripts/helpers/bopisHelper');
var BasketMgr = require('dw/order/BasketMgr');
var StoreMgr = require('dw/catalog/StoreMgr');
var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('Show', function (req, res, next) {
    var uuid = req.querystring.uuid;
    var stores = bopisHelper.getStores();
    var basket = BasketMgr.getCurrentBasket();
    var productLineItem = COHelpers.getProductLineItem(basket, uuid);
    var apiProduct = productLineItem.product;

    var formattedDate = bopisHelper.formattedDate(productLineItem);

    var pickupDate = formattedDate;

    var productStoreId = apiProduct.custom.storeId;
    var bopisStoreId = productLineItem.custom.bopisStoreId;

    var selectedStoreId = {};

    if (bopisStoreId) {
        selectedStoreId.storeId = bopisStoreId;
    } else if (productStoreId) {
        selectedStoreId.storeId = productStoreId;
    }

    res.render('bopisModal', {
        stores: stores,
        product: apiProduct,
        productLineItem: productLineItem,
        uuid: uuid,
        pickupDate: pickupDate,
        selectedStoreId: selectedStoreId
    });
    next();
});

server.get('GetSlots', function (req, res, next) {
    var storeID = req.querystring.storeID;
    var selectedStoreId = req.querystring.selectedStoreId || '';
    var uuid = req.querystring.uuid;
    var store = StoreMgr.getStore(storeID);

    var basket = BasketMgr.getCurrentBasket();
    var productLineItem = COHelpers.getProductLineItem(basket, uuid);

    // Determine which storeId to use for highlighting
    var selectedSlot = '';
    if (productLineItem && productLineItem.custom.bopisStoreId === selectedStoreId) {
        selectedSlot = productLineItem.custom.bopisTimeSlot;
    }

    var slotsData = [];
    if (store && store.storeHours && store.storeHours.source) {
        try {
            // Parse if source is JSON string
            slotsData = JSON.parse(store.storeHours.source);
        } catch (e) {
            slotsData = [];
        }
    }

    res.render('slotsFragment', { slotsData: slotsData, selectedSlot: selectedSlot });

    return next();
});

server.post('GetTimeSlots', function (req, res, next) {
    var tokenCreated;
    var pickUpAtShowRoomTimeSlots = [];
    var pickUpTimeSlotsData = {};
    var selectedDate = req.form.selectedDate;
    var storeID = req.form.storeID;
    var uuid = req.form.uuid;

    pickUpTimeSlotsData.storeID = storeID;
    pickUpTimeSlotsData.selectedDate = selectedDate;

    var basket = BasketMgr.getCurrentBasket();
    var productLineItem = COHelpers.getProductLineItem(basket, uuid);
    var isSameDate = bopisHelper.isSameDate(selectedDate, productLineItem.custom.bopisDate);

    // Determine which storeId to use for highlighting
    var selectedSlot = '';
    if (productLineItem && productLineItem.custom.bopisStoreId === storeID && isSameDate) {
        selectedSlot = productLineItem.custom.bopisTimeSlot;
    }

    selectedSlot = req.form.selectedSlot ? req.form.selectedSlot : selectedSlot;

    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    pickUpAtShowRoomTimeSlots = createLeadHelper.getPickUPAtShowRoomTimeSlotList(tokenCreated, pickUpTimeSlotsData);

    if (pickUpAtShowRoomTimeSlots.message) {
        res.json({
            success: false,
            message: pickUpAtShowRoomTimeSlots.message
        });
    } else {
        res.render('slotsFragment', { slotsData: pickUpAtShowRoomTimeSlots, selectedSlot: selectedSlot });
    }
    return next();
});

server.post('DeleteSelection', function (req, res, next) {
    var basket = BasketMgr.getCurrentBasket();
    var uuid = req.form.uuid;
    var productLineItem = COHelpers.getProductLineItem(basket, uuid);
    var customer = req.currentCustomer;

    var result = bopisHelper.clearSelection(productLineItem, basket, customer);

    if (result) {
        res.json({ success: true });
    } else {
        res.json({ success: false });
    }

    return next();
});

server.post('SaveSelection', function (req, res, next) {
    var basket = BasketMgr.getCurrentBasket();
    var requestData = req.form;
    var uuid = requestData.uuid;
    var storeId = requestData.storeSelect;
    var date = requestData.pickupDate;
    var slot = requestData.pickupSlot;
    var productLineItem = COHelpers.getProductLineItem(basket, uuid);

    var selectedStore = {
        storeId: storeId,
        date: date,
        slot: slot
    };

    var result = bopisHelper.saveSelection(productLineItem, selectedStore, basket);

    if (result) {
        res.json({ success: true });
    } else {
        res.json({ success: false });
    }
    return next();
});

module.exports = server.exports();
