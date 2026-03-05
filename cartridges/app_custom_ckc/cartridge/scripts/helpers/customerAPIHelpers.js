'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var logger = require('dw/system/Logger').getLogger('profileLogger');

/**
 * Creates an ERP customer profile update service instance with auth headers.
 * @param {string} accesstoken - Bearer access token for API authorization.
 * @returns {dw.svc.Service} Configured service object for customer profile update.
 */
function updateErpCustomerProfile(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('profile.update.customer', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                logger.debug('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Builds customer update payload for ERP profile API.
 * @param {Object} customerData - Customer profile data.
 * @returns {Object} ERP customer update payload.
 */
function createCustomerUpdatePayload(customerData) {
    var payload = {
        customerId: customerData.customerId,
        customerTitle: customerData.customerTitle || '',
        firstName: customerData.firstname || '',
        lastName: customerData.lastname || '',
        dateOfBirth: customerData.dateOfBirth || '',
        email: customerData.email || '',
        mobileDialingCode: customerData.mobileDialingCode || '',
        phone: customerData.phone || '',
        address1: customerData.address1 || '',
        address2: customerData.address2 || '',
        city: customerData.city || '',
        postalCode: customerData.pincode || '',
        state: customerData.state || '',
        country: customerData.country || '',
        otherQueries: customerData.otherQueries || ''
    };
    return payload;
}

module.exports = {
    updateErpCustomerProfile: updateErpCustomerProfile,
    createCustomerUpdatePayload: createCustomerUpdatePayload
};
