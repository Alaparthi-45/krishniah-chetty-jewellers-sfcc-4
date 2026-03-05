'use strict';

/**
 * Fetches store details from service, sorts alphabetically, and wraps them.
 * Service type is fetched from preferences.
 * Returns stores wrapped in {storeData: store} format for template compatibility.
 *
 * @param {string} serviceType - The type of service to retrieve stores for (e.g., "retail", "wholesale").
 * @returns {Array<Object>} Sorted and wrapped array of store objects
 */
function getSortedStores(serviceType) {
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
    var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
    var storeService = require('*/cartridge/scripts/services/storeService');
    var Logger = require('dw/system/Logger');
    var stores = [];

    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    var tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);

    try {
        var result = storeService.getStoreDetails(serviceType, tokenCreated);
        if (!result || !result.ok) {
            Logger.error('Service returned null/undefined result in getStores');
            return [];
        }

        if (result.ok && result.object) {
            var responseData = result.object;
            if (responseData.success && responseData.data && Array.isArray(responseData.data)) {
                var StoreMgr = require('dw/catalog/StoreMgr');
                responseData.data.forEach(function (item) {
                    if (item && item.showroomCode) {
                        var storeObj = StoreMgr.getStore(item.showroomCode);
                        if (storeObj) {
                            var isOnlineStore = storeObj.custom && storeObj.custom.isOnlineStore === true;
                            if (!isOnlineStore) {
                                stores.push(storeObj);
                            }
                        }
                    }
                });
            }
        }
    } catch (e) {
        Logger.error('Exception in getStores - {0} | Stack: {1}', e.message, e.stack || 'N/A');
        return [];
    }

    // Sort stores alphabetically by store name
    stores.sort(function (storeOne, storeTwo) {
        var firstName = storeOne && storeOne.name ? storeOne.name.toLowerCase() : '';
        var secondName = storeTwo && storeTwo.name ? storeTwo.name.toLowerCase() : '';
        return firstName.localeCompare(secondName);
    });

    // Wrap stores in storeData object for template compatibility
    var wrappedStores = stores.map(function (store) {
        return {
            storeData: store
        };
    });

    return wrappedStores;
}

/**
 * Convert date from DD/MM/YYYY to formatted string like "January 1st 2025"
 * @param {string} dateStr - Date string in DD/MM/YYYY format
 * @returns {string} - Formatted date string
 */
function convertDate(dateStr) {
    if (!dateStr) return '';
    var parts = dateStr.split('/');
    var day = parseInt(parts[0], 10);
    var month = parseInt(parts[1], 10);
    var year = parseInt(parts[2], 10);

    var monthNames = [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];

    var getSuffix = function (d) {
        if (d > 3 && d < 21) return 'th';
        switch (d % 10) {
            case 1: return 'st';
            case 2: return 'nd';
            case 3: return 'rd';
            default: return 'th';
        }
    };

    return monthNames[month - 1] + ' ' + day + getSuffix(day) + ' ' + year;
}

module.exports = {
    getSortedStores: getSortedStores,
    convertDate: convertDate
};
