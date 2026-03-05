'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var StringUtils = require('dw/util/StringUtils');

// var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Calls a registered service by ID with optional request data.
 *
 * @param {string} serviceID - The service ID registered in BM (Business Manager).
 * @param {*} requestData - Optional data to send with the request.
 * @param {*} username - Service User name to Authorise the service.
 * @param {*} password - Service Password to Authorise the service.
 * @param {*} serviceMethod - Service method to make the call example:- GET, POST e.t.c.,
 * @returns {{ ok: boolean, object: *, errorMessage: string }} - The result object.
 */
function callService(serviceID, requestData, username, password, serviceMethod) {
    var result = {
        ok: false,
        object: null,
        errorMessage: ''
    };
    var svcResponse;

    if (!serviceID || typeof serviceID !== 'string') {
        result.errorMessage = 'Invalid or missing service ID.';
        return result;
    }

    try {
        var service = LocalServiceRegistry.createService(serviceID, {
            createRequest: function (svc, params) {
                // can make constant username and password from preference values
                // var username = preferenceHelper.getCustomPreference('serviceAuthUserName');
                // var password = preferenceHelper.getCustomPreference('serviceAuthUserPassword');

                // Setting request method if method is available.
                if (serviceMethod && typeof serviceMethod === 'string') {
                    svc.setRequestMethod(serviceMethod);
                }

                // Encode credentials in Base64 and setting to service.
                if (username && typeof username === 'string' && password && typeof password === 'string') {
                    var credentials = StringUtils.encodeBase64(username + ':' + password);
                    // Set headers with Authorization.
                    svc.addHeader('Authorization', 'Basic ' + credentials);
                }

                // Set headers
                svc.addHeader('Content-Type', 'application/json');

                return params;
            },
            parseResponse: function (svc, client) {
                // Parse and return the response
                return client.text;
            },
            mockCall: function (svc, params) {
                // Optional: Return mock data for development
                var mockResponse = {
                    status: 'success',
                    echoedParams: params,
                    object: svc.getConfiguration().getCredential().custom.mockData
                };

                // svc.setMockResult(mockResponse);

                return {
                    statusCode: 200,
                    statusMessage: 'OK',
                    text: mockResponse
                };
            },
            filterLogMessage: function (data) {
                try {
                    return JSON.parse(data);
                } catch (ex) {
                    return data;
                }
            }
        });

        svcResponse = service.call(requestData);

        if (svcResponse) {
            result.ok = true;
            result.object = svcResponse;
        } else {
            result.errorMessage = svcResponse.errorMessage || 'Unknown service error';
            Logger.error('Service {0} failed: {1}', serviceID, result.errorMessage);
        }
    } catch (e) {
        result.errorMessage = e.message;
        Logger.error('Service {0} exception: {1}', serviceID, e.stack);
    }

    return result;
}

module.exports = {
    callService: callService
};
