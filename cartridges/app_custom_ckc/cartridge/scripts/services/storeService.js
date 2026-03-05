'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');

/**
 * Creates and configures a service to fetch store details from Salesforce.
 *
 * @param {string} serviceType - Service type for filtering showrooms (e.g., "Pick and Drop")
 * @param {string} authToken - Optional bearer token for Authorization header
 * @returns {Object} Service result object with {ok: boolean, object: data, errorMessage: string}
 */
function getStoreDetails(serviceType, authToken) {
    var storeDetailsService = LocalServiceRegistry.createService('int.crm.store.details.service', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var reqBody = JSON.stringify({
                    serviceType: params.serviceType || 'Pick and Drop'
                });
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Accept', 'application/json');
                // Add Authorization header when authToken is provided
                if (params.authToken) {
                    svc.addHeader('Authorization', 'Bearer ' + params.authToken);
                }
                Logger.info('Store Details Service Request URL - {0}', reqURL);
                Logger.debug('Store Details Service Request Payload - {0}', reqBody);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in Store Details Service createRequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            try {
                var result = JSON.parse(response.text);
                Logger.info('Store Details Service Response - {0}', response.text);
                return result;
            } catch (e) {
                Logger.error('Exception in Store Details Service parseResponse - {0}', e.message);
                return { success: false, data: [] };
            }
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return storeDetailsService.call({
        serviceType: serviceType || 'Pick and Drop',
        authToken: authToken || null
    });
}

module.exports = {
    getStoreDetails: getStoreDetails
};
