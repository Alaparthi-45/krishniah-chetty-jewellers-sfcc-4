'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
// var Logger = require('dw/system/Logger');

/**
 * Initialize the Authentication Service
 */
var authService = LocalServiceRegistry.createService('int.diamondoncall.auth', {
    createRequest: function (svc, params) {
        svc.setRequestMethod('POST');
        svc.addHeader('Content-Type', 'application/json');
        svc.setURL(svc.getURL() + '/TESTMODE/testAPILogin');
        // API Key should be configured in the service profile or site preference
        // For this implementation, we expect it passed in params or retrieved from config
        var apiKey = params.apiKey || svc.getConfiguration().getCredential().getPassword();

        return JSON.stringify({
            apikey: apiKey
        });
    },
    parseResponse: function (svc, client) {
        return client.text;
    },
    filterLogMessage: function (msg) {
        return msg; // Be careful not to log sensitive tokens in production
    }
});

/**
 * Initialize the Product Feed Service
 */
var feedService = LocalServiceRegistry.createService('int.diamondoncall.detail', {
    createRequest: function (svc, params) {
        svc.setRequestMethod('POST');
        svc.addHeader('Content-Type', 'application/json');
        svc.setURL(svc.getURL() + '/feed/naturaldiamonds');
        if (params.token) {
            svc.addHeader('Authorization', 'Bearer ' + params.token);
        }

        // Remove token from params before sending body
        var requestBody = {};
        Object.keys(params).forEach(function (key) {
            if (key !== 'token') {
                requestBody[key] = params[key];
            }
        });

        return JSON.stringify(requestBody);
    },
    parseResponse: function (svc, client) {
        return client.text;
    },
    filterLogMessage: function (msg) {
        return msg;
    }
});

module.exports = {
    authService: authService,
    feedService: feedService
};
