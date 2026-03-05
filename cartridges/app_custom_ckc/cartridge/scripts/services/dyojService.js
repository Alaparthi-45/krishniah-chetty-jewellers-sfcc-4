'use strict';

var Resource = require('dw/web/Resource');
var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var dyojLogger = Logger.getLogger('dyoj', 'service');

/**
 * DYOJ Lead Creation Service
 * Handles Design Your Own Jewellery lead submissions.
 */

/**
 * Returns a singleton instance of the DYOJ service.
 *
 * @returns {dw.svc.Service} DYOJ lead creation service
 */
function getDYOJService() {
    return LocalServiceRegistry.createService('int.dyoj.lead.create', {
        createRequest: function (svc, params) {
            svc.setRequestMethod('POST');
            svc.addHeader('Content-Type', 'application/json');
            svc.addHeader('Accept', 'application/json');

            if (params.authToken) {
                svc.addHeader('Authorization', 'Bearer ' + params.authToken);
            }
            dyojLogger.info(
                'DYOJ Lead Create request initiated. Payload keys: {0}',
                Object.keys(params.payload || {}).join(', ')
            );

            return JSON.stringify(params.payload || {});
        },

        /**
         * Parses HTTP response.
         *
         * @param {dw.svc.Service} svc - Service instance
         * @param {dw.net.HTTPClient} client - HTTP response client
         * @returns {Object} Parsed response object
         */
        parseResponse: function (svc, client) {
            var text = client.text || '';
            dyojLogger.info(
                'DYOJ Lead Create response status: {0}',
                client.statusCode
            );

            try {
                return JSON.parse(text);
            } catch (e) {
                dyojLogger.error(
                    'Invalid JSON response from DYOJ service: {0}',
                    e.message
                );
                return {
                    success: false,
                    message: Resource.msg(
                        'error.invalid.response.format',
                        'dyoj',
                        null
                    )
                };
            }
        },

        /**
         * Filters log messages.
         *
         * @param {string} msg - Log message
         * @returns {string} Filtered log message
         */
        filterLogMessage: function (msg) {
            return msg;
        },

        /**
         * Executes mock service call.
         *
         * @returns {Object} Mock response
         */
        mockCall: function () {
            dyojLogger.warn(
                'DYOJ Lead Create service running in mock mode'
            );

            return {
                statusCode: 200,
                statusMessage: 'OK',
                text: JSON.stringify({
                    success: true,
                    leadId: 'MOCK-' + Date.now(),
                    message: Resource.msg(
                        'mock.lead.created',
                        'dyoj',
                        null
                    )
                })
            };
        }
    });
}

/**
 * Submits customization data to DYOJ lead service.
 *
 * @param {Object} customizationData - Jewellery customization payload
 * @param {string} tokenCreated - Authorization token
 * @returns {dw.svc.Result} Service call result
 */
function submitCustomization(customizationData, tokenCreated) {
    var service = getDYOJService();
    var result;

    try {
        result = service.call({
            payload: customizationData,
            authToken: tokenCreated
        });

        if (!result || !result.ok) {
            dyojLogger.error(
                'DYOJ Lead service failed. Status: {0}, Message: {1}',
                result && result.status,
                result && result.errorMessage
            );
            return result;
        }

        if (!result.object || !result.object.success) {
            dyojLogger.warn(
                'DYOJ Lead service returned unsuccessful response.'
            );
        }

        dyojLogger.info(
            'DYOJ Lead created successfully. Lead ID: {0}',
            result.object.leadId || 'N/A'
        );

        return result;
    } catch (e) {
        dyojLogger.error(
            'Exception during DYOJ Lead service call: {0}',
            e.stack
        );

        return {
            ok: false,
            error: true,
            errorMessage: Resource.msg(
                'error.calling.service',
                'dyoj',
                null
            )
        };
    }
}

module.exports = {
    submitCustomization: submitCustomization
};
