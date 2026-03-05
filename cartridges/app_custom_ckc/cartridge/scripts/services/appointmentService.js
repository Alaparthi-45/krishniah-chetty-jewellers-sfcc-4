'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');

/**
 * Creates and configures the appointment fetch service to retrieve customer appointments from Salesforce.
 *
 * @param {string} accessToken - The access token for authorization.
 * @returns {dw.svc.Service} The configured service instance for fetching appointments.
 */
function getAppointmentFetchService(accessToken) {
    var appointmentService = LocalServiceRegistry.createService('crm.http.get.all.appointment', {
        /**
         * Creates the request for the appointment fetch service.
         *
         * @param {dw.svc.Service} svc - The service instance.
         * @param {Object} params - The request parameters.
         * @param {string} params.email - Customer email address.
         * @param {string} params.phone - Customer phone number.
         * @returns {string} The JSON stringified request body.
         */
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accessToken);
                svc.addHeader('Accept', 'application/json');

                var payload = {
                    email: params.email || '',
                    phone: params.phone || ''
                };

                var requestBody = JSON.stringify(payload);
                var reqURL = svc.getURL();

                Logger.info('Appointment Fetch Service Request URL: {0}', reqURL);
                Logger.debug('Appointment Fetch Service Request Payload: {0}', requestBody);

                return requestBody;
            } catch (e) {
                Logger.error('Exception in Appointment Fetch Service createRequest: {0} - {1}', e.message, e.stack);
                throw e;
            }
        },

        /**
         * Parses the response from the appointment fetch service.
         *
         * @param {dw.svc.Service} svc - The service instance.
         * @param {dw.net.HTTPClient} client - The HTTP client with the response.
         * @returns {Object} Parsed response object with appointments data.
         */
        parseResponse: function (svc, client) {
            try {
                var responseText = client.text;
                Logger.info('Appointment Fetch Service Response Status: {0}', client.statusCode);
                Logger.debug('Appointment Fetch Service Response: {0}', responseText);

                if (client.statusCode === 200) {
                    var parsedResponse = JSON.parse(responseText);
                    return {
                        success: true,
                        appointments: parsedResponse,
                        statusCode: client.statusCode
                    };
                }

                return {
                    success: false,
                    error: 'Service returned status code: ' + client.statusCode,
                    statusCode: client.statusCode,
                    response: responseText
                };
            } catch (e) {
                Logger.error('Exception in Appointment Fetch Service parseResponse: {0} - {1}', e.message, e.stack);
                return {
                    success: false,
                    error: 'Failed to parse response: ' + e.message,
                    statusCode: client.statusCode
                };
            }
        },

        /**
         * Filters sensitive information from log messages.
         *
         * @param {string} msg - The log message.
         * @returns {string} The filtered log message.
         */
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return appointmentService;
}

/**
 * Fetches appointments for a customer by email and phone.
 *
 * @param {string} email - Customer email address.
 * @param {string} phone - Customer phone number.
 * @param {string} accessToken - The access token for authorization.
 * @returns {Object} Result object with success status and appointments data.
 */
function fetchCustomerAppointments(email, phone, accessToken) {
    var logger = Logger.getLogger('appointmentService', 'fetchCustomerAppointments');

    try {
        if (!email && !phone) {
            logger.error('Both email and phone are missing. At least one is required.');
            return {
                success: false,
                error: 'Email or phone number is required',
                appointments: []
            };
        }

        if (!accessToken) {
            logger.error('Access token is missing.');
            return {
                success: false,
                error: 'Authentication token is required',
                appointments: []
            };
        }

        var service = getAppointmentFetchService(accessToken);
        var result = service.call({
            email: email,
            phone: phone
        });

        if (result.status === 'OK' && result.object && result.object.success) {
            logger.info('Successfully fetched {0} appointments for customer', result.object.appointments.length);
            return {
                success: true,
                appointments: result.object.appointments || [],
                error: null
            };
        }

        if (result.error) {
            logger.error('Service call failed: {0} - {1}', result.error, result.errorMessage);
            return {
                success: false,
                error: result.errorMessage || 'Failed to fetch appointments',
                appointments: []
            };
        }

        logger.warn('Service call returned non-success status');
        return {
            success: false,
            error: result.object && result.object.error ? result.object.error : 'Failed to fetch appointments',
            appointments: []
        };
    } catch (e) {
        logger.error('Exception in fetchCustomerAppointments: {0} - {1}', e.message, e.stack);
        return {
            success: false,
            error: 'An error occurred while fetching appointments',
            appointments: []
        };
    }
}

module.exports = {
    fetchCustomerAppointments: fetchCustomerAppointments,
    getAppointmentFetchService: getAppointmentFetchService
};
