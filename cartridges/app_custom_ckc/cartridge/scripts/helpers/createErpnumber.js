'use strict';

var Logger = require('dw/system/Logger');
var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var erpLogger = Logger.getLogger('AstroLeadLogger', 'AstroLeadLogger');

/**
 * Creates ERP customer if not already available on profile.
 * Returns ERP Customer ID.
 *
 * @param {Object} req - Request object
 * @param {Object} custRequest - ERP customer payload
 * @returns {string|null} ERP Customer ID
 */
function getOrCreateERPCustomer(req, custRequest) {
    if (!req || !req.currentCustomer || !req.currentCustomer.raw || !req.currentCustomer.raw.profile) {
        return null;
    }

    var customerProfile = req.currentCustomer.raw.profile;
    if (customerProfile.custom.erpCustomerId) {
        return customerProfile.custom.erpCustomerId;
    }

    if (!custRequest) {
        return null;
    }

    try {
        var serviceResponse = sapHelper.createCustomer(custRequest);
        if (!serviceResponse || !serviceResponse.object || !serviceResponse.object.length || !serviceResponse.object[0].custid) {
            erpLogger.error('ERP Customer creation failed. Response: {0}', JSON.stringify(serviceResponse));
            return null;
        }
        var custId = serviceResponse.object[0].custid;
        customerProfile.custom.erpCustomerId = custId;

        return custId;
    } catch (e) {
        erpLogger.error('Exception while creating ERP customer: {0}', e.message);
        return null;
    }
}

/**
 * Returns selected store details based on the customer's selected store ID.
 *
 * @param {Array} storeDetails - List of available store objects.
 * @param {Object} customerData - Customer data containing selected store ID and personal details.
 * @returns {Object} Selected store details with customer information, or empty object if not found.
 */
function getSelectedStoreDetails(storeDetails, customerData) {
    if (!storeDetails || !storeDetails.length) {
        return {};
    }

    var selectedStore = null;
    var selectedShowroomID = customerData.storeid;

    for (var storeid = 0; storeid < storeDetails.length; storeid++) {
        if (storeDetails[storeid].storeData && storeDetails[storeid].storeData.ID === selectedShowroomID) {
            selectedStore = storeDetails[storeid].storeData;
            break;
        }
    }

    if (!selectedStore) {
        return {};
    }

    return {
        ID: selectedStore.ID,
        name: selectedStore.name,
        address1: selectedStore.address1,
        address2: selectedStore.address2,
        city: selectedStore.city,
        stateCode: selectedStore.stateCode,
        postalCode: selectedStore.postalCode,
        countryCodeValue: selectedStore.countryCode,
        firstName: customerData.firstName,
        lastName: customerData.lastName,
        email: customerData.email,
        phone: customerData.phone
    };
}

module.exports = {
    getOrCreateERPCustomer: getOrCreateERPCustomer,
    getSelectedStoreDetails: getSelectedStoreDetails
};
