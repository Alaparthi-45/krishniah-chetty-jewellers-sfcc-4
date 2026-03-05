'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var StringUtils = require('dw/util/StringUtils');

/**
 * Executes a generic API request using the SFCC Service Framework
 * @param {Object} params - The parameters for the request
 * @param {string} params.url - The endpoint URL
 * @param {string} params.method - The HTTP method (GET, POST, etc.)
 * @param {string} params.authType - The authentication type (None, Basic, Bearer)
 * @param {string} params.authToken - The token or credentials
 * @param {string} params.username - Basic auth username
 * @param {string} params.password - Basic auth password
 * @param {Object} params.headers - Custom headers
 * @param {string} params.body - Request body
 * @returns {Object} The response object
 */
function execute(params) {
    var service = LocalServiceRegistry.createService('custom.api.tester', {
        createRequest: function (svc, args) {
            svc.setURL(args.url);
            svc.setRequestMethod(args.method);

            // Handle Headers
            if (args.headers) {
                var headers = args.headers;
                Object.keys(headers).forEach(function (key) {
                    svc.addHeader(key, headers[key]);
                });
            }

            // Handle Auth
            if (args.authType === 'Bearer' && args.authToken) {
                svc.addHeader('Authorization', 'Bearer ' + args.authToken);
            } else if (args.authType === 'Basic') {
                // If username/password provided directly
                if (args.username && args.password) {
                    var authString = StringUtils.encodeBase64(args.username + ':' + args.password);
                    svc.addHeader('Authorization', 'Basic ' + authString);
                } else if (args.authToken) {
                    // If provided as a pre-encoded string or token
                    svc.addHeader('Authorization', 'Basic ' + args.authToken);
                }
            }

            // Handle Body
            if (args.body && (args.method === 'POST' || args.method === 'PUT' || args.method === 'PATCH')) {
                return args.body;
            }
            return null;
        },
        parseResponse: function (svc, client) {
            return {
                statusCode: client.statusCode,
                statusMessage: client.statusMessage,
                text: client.text,
                headers: client.responseHeaders
            };
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    var result = service.call(params);

    if (result.isOk()) {
        return {
            success: true,
            data: result.object
        };
    }

    return {
        success: false,
        error: result.errorMessage,
        data: result.object // May contain partial response
    };
}

module.exports = {
    execute: execute
};
