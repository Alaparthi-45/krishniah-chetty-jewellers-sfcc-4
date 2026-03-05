'use strict';

var Logger = require('dw/system/Logger');
/**
 * Get Auth token service
 * @returns {Object} - Auth token service
 */
function getAuthToken() {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('oci.internal.auth', {
        createRequest: function (service) {
            var cred = service.getConfiguration().getCredential();
            var baseURL = service.getURL();
            service.setURL(baseURL);
            service.addHeader('Content-Type', 'application/x-www-form-urlencoded');
            service.setRequestMethod('POST');
            var data = 'grant_type=client_credentials&client_id=' + cred.user + '&client_secret=' + cred.password;
            return data;
        },
        parseResponse: function (service, result) {
            return result;
        }
    });
}

/**
 * Creates an OCI upload ID service.
 * @param {string} accesstoken - OCI access token.
 * @returns {dw.svc.Service} Configured service instance.
 */
function getUploadID(accesstoken) {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('int-oci-inventory-location-graph', {
        createRequest: function (svc) {
            try {
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqURL;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
}

/**
 * Creates OCI batch inventory update service.
 * @param {Object} ociBatchUpdated - Payload for batch update.
 * @param {string} accesstoken - OCI access token.
 * @returns {dw.svc.Service} Configured service instance.
 */
function getOCIBatchInventoryUpdated(ociBatchUpdated, accesstoken) {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('int-oci-inventory-batch', {
        createRequest: function (svc) {
            try {
                svc.setRequestMethod('POST');
                var ociInventoryUpdate = JSON.stringify(ociBatchUpdated);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return ociInventoryUpdate;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
}

/**
 * Creates order cancellation service.
 * @param {Object} cancelPayload - Order cancellation payload.
 * @param {string} orderNumber - Order number to cancel.
 * @returns {dw.svc.Service} Configured service instance.
 */
function cancelOrder(cancelPayload, orderNumber) {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('oms.http.order.cancel', {
        createRequest: function (svc, accesstoken) {
            try {
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL() + '/services/apexrest/order/cancel/' + encodeURIComponent(orderNumber);
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Order cancellation request URL - {0}', reqURL);
                Logger.info('Order cancellation payload - {0}', JSON.stringify(cancelPayload));

                return JSON.stringify(cancelPayload);
            } catch (e) {
                Logger.error('Exception in order cancellation createRequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('Order cancellation service response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
}

module.exports = {
    getAuthToken: getAuthToken,
    getUploadID: getUploadID,
    getOCIBatchInventoryUpdated: getOCIBatchInventoryUpdated,
    cancelOrder: cancelOrder
};
