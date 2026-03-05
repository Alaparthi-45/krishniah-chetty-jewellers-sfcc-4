'use strict';

/*
 * Temporarily relax JSDoc enforcement for this factory: the code documents
 * behaviour inline and a large number of small helper functions exist.
 * Disabling the JSDoc rules keeps lint actionable for real problems.
 */
/* eslint-disable valid-jsdoc, require-jsdoc */

/**
 * Generic factory for creating SAP REST services using LocalServiceRegistry.
 *
 * Contract
 * - Input: service ID (string), options { method: 'GET'|'POST'|..., headers: Object }
 * - Output: a callable service via svc.call(payload)
 * - Payload: object will be JSON.stringified automatically for JSON requests
 * - Errors: returns ServiceResult; use result.ok and result.errorMessage
 */

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var StringUtils = require('dw/util/StringUtils');

/**
 * Creates a LocalServiceRegistry HTTP service for SAP.
 * The returned service follows the dw.svc.Service contract and will
 * - set headers (Content-Type/Accept)
 * - optionally set Authorization header from BM credentials or supplied config
 * - stringify object payloads to JSON (unless passed as string)
 * - parse JSON responses when possible
 *
 * @param {string} serviceID - Service ID configured in BM (Administration > Operations > Services).
 * @param {{ method?: string, headers?: Object, mockResponseText?: string, urlPath?: string, query?: Object, contentType?: string, accept?: string, username?: string, password?: string }} [config]
 * @returns {dw/svc/HTTPService}
 */
function createSAPService(serviceID, config) {
    var optionsConfig = config || {};

    return LocalServiceRegistry.createService(serviceID, {
        /**
         * Build the HTTP request. LocalServiceRegistry will call this before sending.
         * - payload: may be object or string. Objects are JSON.stringified.
         */
        createRequest: function (service, payload) {
            // Default to POST if not provided
            var httpMethod = optionsConfig.method || 'POST';
            service.setRequestMethod(httpMethod);

            // Content-Type and Accept headers default to JSON; callers can override
            var contentTypeHeader = optionsConfig.contentType || 'application/json';
            var acceptHeader = optionsConfig.accept || 'application/json';
            service.addHeader('Content-Type', contentTypeHeader);
            service.addHeader('Accept', acceptHeader);

            // Apply any custom headers from optionsConfig.headers
            if (optionsConfig.headers) {
                Object.keys(optionsConfig.headers).forEach(function (headerName) {
                    service.addHeader(headerName, optionsConfig.headers[headerName]);
                });
            }

            // Basic Auth from credential if present (avoids duplicating in profiles)
            try {
                var credential = service.getConfiguration().getCredential();
                var hasAuthHeader = optionsConfig.headers && (optionsConfig.headers.Authorization || optionsConfig.headers.authorization);
                var basicToken;
                if (credential && credential.user && credential.password && !hasAuthHeader) {
                    basicToken = StringUtils.encodeBase64(credential.user + ':' + credential.password);
                    service.addHeader('Authorization', 'Basic ' + basicToken);
                } else if (config.username && config.password && typeof config.username === 'string' && config.password && typeof config.password === 'string') {
                    // Encode provided credentials and add Authorization header
                    basicToken = StringUtils.encodeBase64(config.username + ':' + config.password);
                    service.addHeader('Authorization', 'Basic ' + basicToken);
                }
            } catch (error) {
                // If credentials are not accessible, continue without header; non-fatal
                Logger.debug('SAP Service[{0}] credential header setup skipped: {1}', serviceID, error && error.message);
            }

            // Optionally override/extend request URL with path and query params
            try {
                var baseUrl = service.getURL ? service.getURL() : null;
                if (optionsConfig.hostUrl) {
                    baseUrl = optionsConfig.hostUrl + baseUrl;
                    service.setURL(baseUrl);
                }
                if (baseUrl && (optionsConfig.urlPath || optionsConfig.query)) {
                    var composedUrl = baseUrl;
                    if (optionsConfig.urlPath) {
                        // Ensure single slash join
                        var joiner = composedUrl.charAt(composedUrl.length - 1) === '/' ? '' : '/';
                        var path = String(optionsConfig.urlPath);
                        if (path.charAt(0) === '/') { path = path.substring(1); }
                        composedUrl = composedUrl + joiner + path;
                    }
                    if (optionsConfig.query && typeof optionsConfig.query === 'object') {
                        var queryParts = [];
                        Object.keys(optionsConfig.query).forEach(function (paramName) {
                            var value = optionsConfig.query[paramName];
                            if (value !== undefined && value !== null) {
                                queryParts.push(encodeURIComponent(paramName) + '=' + encodeURIComponent(String(value)));
                            }
                        });
                        if (queryParts.length) {
                            composedUrl = composedUrl + (composedUrl.indexOf('?') > -1 ? '&' : '?') + queryParts.join('&');
                        }
                    }
                    if (service.setURL) {
                        service.setURL(composedUrl);
                    }
                }
            } catch (urlComposeError) {
                Logger.warn('SAP Service[{0}] URL compose failed: {1}', serviceID, urlComposeError && urlComposeError.message);
            }

            // Serialize payload for JSON requests. If payload is a string, assume caller provided serialized content.
            if (payload === null || payload === undefined) {
                return null;
            }

            if (typeof payload === 'string') {
                return payload; // already serialized by caller
            }

            try {
                return JSON.stringify(payload);
            } catch (stringifyError) {
                // Fallback: log and send plain string representation
                Logger.error('SAP Service[{0}] payload JSON stringify failed: {1}', serviceID, stringifyError && stringifyError.message);
                return String(payload);
            }
        },

        /**
         * Parse response body into JSON when possible, otherwise return raw text
         */
        parseResponse: function (service, client) {
            var responseText = client.text;
            if (!responseText) {
                return null;
            }
            // Try to parse JSON when content-type indicates JSON; otherwise return raw text
            try {
                var contentTypeHeaderValue = null;
                try { contentTypeHeaderValue = client.getResponseHeader && client.getResponseHeader('Content-Type'); } catch (headerError) { /* ignore */ }
                if (contentTypeHeaderValue && typeof contentTypeHeaderValue === 'string' && contentTypeHeaderValue.toLowerCase().indexOf('application/json') > -1) {
                    return JSON.parse(responseText);
                }
                // If no content-type header but body looks like JSON, attempt parse
                if (responseText && (responseText.charAt(0) === '{' || responseText.charAt(0) === '[')) {
                    return JSON.parse(responseText);
                }
            } catch (parseError) {
                Logger.warn('SAP Service[{0}] response JSON parse failed: {1}', serviceID, parseError && parseError.message);
            }
            return responseText;
        },

        /**
         * Filter log message to mask common PII fields before they are stored in service logs.
         * This is a best-effort string replacement and should be extended if new PII fields are added.
         */
        filterLogMessage: function (message) {
            // Attempt to mask PII fields in logs (email, mobile, names)
            try {
                var dataObj = typeof message === 'string' ? JSON.parse(message) : message;
                var dataJSON = JSON.stringify(dataObj);
                // Mask common PII fields
                dataJSON = dataJSON
                    .replace(/"EmailId"\s*:\s*"(.*?)"/gi, '"EmailId":"***"')
                    .replace(/"MobileNo"\s*:\s*"(.*?)"/gi, '"MobileNo":"***"')
                    .replace(/"FirstName"\s*:\s*"(.*?)"/gi, '"FirstName":"***"')
                    .replace(/"LastName"\s*:\s*"(.*?)"/gi, '"LastName":"***"');
                return dataJSON;
            } catch (maskError) {
                // If masking fails, return original message to avoid losing logs
                return message;
            }
        },

        /**
         * mockCall is used by LocalServiceRegistry when testing or when the service is configured to use a mock.
         * It returns a minimal ServiceResult-like object with statusCode, statusMessage and text.
         */
        mockCall: function (service) {
            return {
                statusCode: 200,
                statusMessage: 'OK',
                text: service.getConfiguration().getCredential().custom.mockData
            };
        }
    });
}

module.exports = {
    createSAPService: createSAPService
};
