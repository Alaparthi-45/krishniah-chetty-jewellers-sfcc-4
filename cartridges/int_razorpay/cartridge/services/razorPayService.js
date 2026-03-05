'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var StringUtils = require('dw/util/StringUtils');

/**
 * verify getrazorpayPreferences
 * @param {string} endpoint endpoinit
 * @param {string} requestMethod  reqmethod
 * @returns {Object} a the partricualr preference
 */
function getRazorpayService(endpoint, requestMethod) {
    var razorpayService = LocalServiceRegistry.createService('int_razorpay.http.service', {

        createRequest: function (svc, params) {
            svc.setRequestMethod(requestMethod);
            var merchantId;
            var merchantSecretKey;
            merchantId = svc.configuration.credential.user;
            merchantSecretKey = svc.configuration.credential.password;
            var formBody = JSON.stringify(params);
            var userpassword = merchantId + ':' + merchantSecretKey;
            var baseURL = svc.configuration.credential.URL;
            svc.setURL(baseURL + endpoint);
            svc.setAuthentication('NONE');
            svc.addHeader('Authorization', 'Basic' + StringUtils.encodeBase64(userpassword));
            svc.addHeader('Content-Type', 'application/json');
            return formBody;
        },
        parseResponse: function (svc, response) {
            return response;
        }
    });

    return razorpayService;
}

module.exports = {
    getRazorpayService: getRazorpayService
};
