'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var StringUtils = require('dw/util/StringUtils');

var JWTTokenGenerate = LocalServiceRegistry.createService('bluedart.token.generation', {
    createRequest: function (svc, params) {
        var password = svc.configuration.credential.password || params.client_id;
        var user = svc.configuration.credential.user || params.client_secret;
        svc.setRequestMethod('GET');
        svc.addHeader('Content-Type', 'application/json');
        svc.addHeader('ClientID', user);
        svc.addHeader('ClientSecret', password);
        return params;
    },
    parseResponse: function (svc, result) {
        return result;
    },
    getRequestLogMessage: function (requestObj) {
        return requestObj;
    },
    getResponseLogMessage: function (responseObj) {
        return responseObj.text;
    },
    filterLogMessage: function (msg) {
        return msg;
    }
});

var deliveryAvailability = LocalServiceRegistry.createService('bluedart.http.pincode.get', {
    createRequest: function (svc, params) {
        svc.setRequestMethod('POST');
        svc.addHeader('Content-Type', 'application/json');
        svc.addHeader('JWTToken', params.blueDartJWTToken);
        return JSON.stringify(params.requestObj);
    },
    parseResponse: function (svc, result) {
        return result;
    },
    getRequestLogMessage: function (requestObj) {
        return requestObj;
    },
    getResponseLogMessage: function (responseObj) {
        return responseObj.text;
    },
    filterLogMessage: function (msg) {
        return msg;
    }
});

var internationalDeliveryAvailability = LocalServiceRegistry.createService('dhl.http.shipping.get', {
    createRequest: function (svc, params) {
        var password = svc.configuration.credential.password;
        var user = svc.configuration.credential.user;
        svc.setRequestMethod('GET');
        svc.addHeader('Content-Type', 'application/json');
        svc.addHeader('Authorization', 'Basic ' + StringUtils.encodeBase64(user + ':' + password));

        // Construct URL dynamically (you can also directly set the full URL)
        var baseURL = svc.configuration.credential.URL;
        // Alternatively, if your service configuration already has the base URL, you can just set the endpoint
        svc.setURL(baseURL + '?' + params);

        return null; // No request body for GET
    },

    parseResponse: function (svc, result) {
        return result;
    },

    getRequestLogMessage: function (requestObj) {
        return requestObj;
    },

    getResponseLogMessage: function (responseObj) {
        return responseObj.text;
    },

    filterLogMessage: function (msg) {
        return msg;
    }
});

module.exports = {
    JWTTokenGenerate: JWTTokenGenerate,
    deliveryAvailability: deliveryAvailability,
    internatinalDeliveryAvailability: internationalDeliveryAvailability
};
