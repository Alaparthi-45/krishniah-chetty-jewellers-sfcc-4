'use strict';

var ocapi = require('*/cartridge/scripts/services/ocapi');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var Logger = require('dw/system/Logger');
var Site = require('dw/system/Site');

/**
 * Creates or updates a custom object via OCAPI Data API
 * @param {string} objectType - The Custom Object Type (e.g. 'PersonalizationServices')
 * @param {string} key - The Custom Object Key (e.g. 'InscriptionData')
 * @param {Object} data - The data to store in the custom object (e.g. { "c_myAttribute": "value" })
 * @param {string} [scope='site'] - Scope of the custom object: 'site' or 'org'
 * @returns {Object} Response from OCAPI
 */
function createOrUpdateCustomObject(objectType, key, data, scope) {
    var token = cacheHelper.getOcapiAdminToken();
    var siteId = Site.getCurrent().ID;
    var requestPath;

    if (scope === 'org') {
        requestPath = '/custom_objects/' + objectType + '/' + key;
    } else {
        requestPath = '/sites/' + siteId + '/custom_objects/' + objectType + '/' + key;
    }

    try {
        var response = ocapi.getDataService().call({
            requestPath: requestPath,
            requestMethod: 'PUT',
            token: token,
            body: JSON.stringify(data)
        });

        if (!response.ok || (response.object && response.object.statusCode >= 400)) {
            var errorMsg = response.errorMessage || (response.object ? response.object.text : 'Unknown Error');
            Logger.error('Failed to create/update custom object {0}/{1}: {2}', objectType, key, errorMsg);
            return { ok: false, errorMessage: errorMsg, response: response.object };
        }

        return { ok: true, response: response.object };
    } catch (e) {
        Logger.error('Error in createOrUpdateCustomObject: {0}', e.message);
        return { ok: false, errorMessage: e.message };
    }
}

module.exports = {
    createOrUpdateCustomObject: createOrUpdateCustomObject
};
