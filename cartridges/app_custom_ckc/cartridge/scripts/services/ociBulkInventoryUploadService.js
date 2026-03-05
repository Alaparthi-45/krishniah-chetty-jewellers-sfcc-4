'use strict';

/**
 * OCI bulk inventory upload service.
 *
 * Implements multipart/form-data upload using LocalServiceRegistry with a custom `execute` that
 * delegates to dw.net.HTTPClient.sendMultiPart().
 */

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var HTTPRequestPart = require('dw/net/HTTPRequestPart');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');

var log = Logger.getLogger('oci-bulk-inventory', 'oci-bulk-inventory');

/**
 * Returns true if a value is non-empty after trimming.
 * @param {*} value - any
 * @returns {boolean} True when value has text
 */
function hasText(value) {
    return value !== null && value !== undefined && String(value).replace(/^\s+|\s+$/g, '') !== '';
}

/**
 * Create OCI multipart upload service.
 *
 * The service ID must exist in BM (Administration > Operations > Services).
 * The URL can be maintained in the service profile; callers may override by passing `args.url`.
 *
 * @param {string} serviceId - BM service id
 * @returns {dw.svc.HTTPService} http service
 */
function getService(serviceId) {
    return LocalServiceRegistry.createService(serviceId, {
        /**
         * @param {dw.svc.HTTPService} svc - service
         * @param {Object} args - request args
         * @returns {Object} request object for execute()
         */
        createRequest: function (svc, args) {
            var token = cacheHelper.getOciAdminToken();
            var csvFile = args && args.csvFile;
            var fileFieldName = 'fileUpload';
            var fields = (args && args.fields) ? args.fields : null;
            var timeoutMillis = args && args.timeoutMillis;

            svc.setRequestMethod('POST');

            if (timeoutMillis) {
                svc.getClient().setTimeout(timeoutMillis);
            }

            if (hasText(token)) {
                // Keep the intent visible at service level (comm logs can still be filtered).
                svc.addHeader('Authorization', 'Bearer ' + String(token));
            }

            svc.addHeader('Accept', '*/*');

            var parts = [];

            if (fields) {
                var fieldKeys = Object.keys(fields);
                for (var i = 0; i < fieldKeys.length; i++) {
                    var key = fieldKeys[i];
                    if (hasText(key)) {
                        var value = fields[key];
                        if (value === null || value === undefined) {
                            value = '';
                        }
                        parts.push(new HTTPRequestPart(String(key), String(value), 'UTF-8'));
                    }
                }
            }

            // Use the simplest File-part constructor to avoid any server-side parsing issues
            // with explicit content-type/encoding.
            parts.push(new HTTPRequestPart(String(fileFieldName), csvFile));

            // Returning HTTPRequestPart[] lets the platform send multipart/form-data with the correct boundary.
            return parts;
        },

        /**
         * @param {dw.svc.HTTPService} svc - service
         * @param {dw.net.HTTPClient} client - client
         * @returns {dw.net.HTTPClient} client
         */
        parseResponse: function (svc, client) {
            return client;
        },

        /**
         * Avoid leaking bearer tokens in comm logs.
         * @param {string} msg - log message
         * @returns {string} filtered log message
         */
        filterLogMessage: function (msg) {
            try {
                return String(msg).replace(/Bearer\s+[^\s]+/g, 'Bearer ***');
            } catch (e) {
                return msg;
            }
        },

        mockCall: function () {
            log.warn('Mock call used for OCI bulk inventory upload service');
            return {
                statusCode: 200,
                statusMessage: 'OK',
                text: ''
            };
        }
    });
}

/**
 * Upload CSV using the configured BM service.
 *
 * @param {dw.io.File} csvFile - CSV file
 * @param {Object} options - options
 * @param {string} options.serviceId - BM service id
 * @param {string} [options.url] - optional URL override (otherwise use BM service URL)
 * @param {string} options.accessToken - OAuth bearer token
 * @param {string} [options.fileFieldName] - ignored (file field name is always "fileUpload")
 * @param {Object} [options.fields] - additional string fields
 * @param {number} [options.timeoutMillis] - http timeout
 * @returns {{ok: boolean, statusCode: number, statusMessage: string, text: string, errorText: string}} Result object
 */
function uploadCsv(csvFile) {
    var result = {
        ok: false,
        statusCode: 0,
        statusMessage: '',
        text: '',
        errorText: ''
    };

    var service = getService('int-oci-inventory-bulk-upload-csv');

    var serviceResult;
    try {
        serviceResult = service.call({
            csvFile: csvFile
        });
    } catch (e) {
        result.errorText = e && e.message ? String(e.message) : String(e);
        return result;
    }

    if (!serviceResult) {
        result.errorText = 'Service result is empty';
        return result;
    }

    if (serviceResult.object) {
        result.statusCode = serviceResult.object.getStatusCode();
        result.statusMessage = serviceResult.object.getStatusMessage();
        result.text = serviceResult.object.getText();
        result.errorText = serviceResult.object.getErrorText();
        result.ok = result.statusCode >= 200 && result.statusCode < 300;
        return result;
    }

    // If SFCC considers the call non-OK, it may still provide response details in errorMessage.
    if (typeof serviceResult.error !== 'undefined') {
        result.statusCode = serviceResult.error;
    }
    if (serviceResult.errorMessage) {
        result.errorText = String(serviceResult.errorMessage);
    } else {
        result.errorText = 'Service call failed';
    }

    return result;
}

module.exports = {
    uploadCsv: uploadCsv,
    hasText: hasText
};
