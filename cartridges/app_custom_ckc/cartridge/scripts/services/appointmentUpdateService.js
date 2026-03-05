'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var appointmentServiceLogger = Logger.getLogger('appointmentService', 'appointmentService');

/**
 * Creates and configures the appointment reschedule service
 * @param {string} accessToken - CRM access token
 * @returns {Object} Service instance
 */
function getAppointmentRescheduleService(accessToken) {
    return LocalServiceRegistry.createService('crm.http.get.all.appointment.rescheduled', {
        createRequest: function (service, params) {
            service.setRequestMethod('POST');
            service.addHeader('Content-Type', 'application/json');
            service.addHeader('Authorization', 'Bearer ' + accessToken);

            return JSON.stringify(params);
        },
        parseResponse: function (service, httpClient) {
            var result;
            try {
                result = JSON.parse(httpClient.text);
            } catch (e) {
                Logger.error('AppointmentUpdateService: Failed to parse response - {0}', e.message);
                result = {
                    status: 'Failed',
                    message: 'Invalid response from server'
                };
            }
            return result;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
}

/**
 * Reschedules an appointment
 * @param {string} appointmentId - Appointment ID
 * @param {string} newAppointmentDate - New appointment date (YYYY-MM-DD)
 * @param {string} newSlot - New time slot (e.g., "10:00AM-11:00AM")
    * @param {string} newStore - Store ID where the appointment is rescheduled.
 * @param {string} accessToken - CRM access token
 * @returns {Object} Result object with status, message, and appointmentId
 */
function rescheduleAppointment(appointmentId, newAppointmentDate, newSlot, newStore, accessToken) {
    var result = {
        success: false,
        status: 'Failed',
        message: 'Unable to reschedule appointment',
        appointmentId: appointmentId
    };

    appointmentServiceLogger.debug('rescheduleAppointment called - appointmentId: {0}, date: {1}, slot: {2}', appointmentId, newAppointmentDate, newSlot);

    if (!appointmentId || !newAppointmentDate || !newSlot) {
        result.message = 'Missing required parameters';
        appointmentServiceLogger.error(
            'rescheduleAppointment: Missing parameters - appointmentId: {0}, date: {1}, slot: {2}',
            appointmentId,
            newAppointmentDate,
            newSlot
        );
        return result;
    }

    if (!accessToken) {
        result.message = 'Missing access token';
        appointmentServiceLogger.error('rescheduleAppointment: No access token provided');
        return result;
    }

    try {
        var service = getAppointmentRescheduleService(accessToken);
        var payload = {
            actionType: 'Rescheduled',
            appointmentId: appointmentId,
            newAppointmentDate: newAppointmentDate,
            newSlot: newSlot,
            newStore: newStore
        };

        appointmentServiceLogger.debug('rescheduleAppointment: Request payload - {0}', JSON.stringify(payload));
        var serviceResult = service.call(payload);
        appointmentServiceLogger.debug('rescheduleAppointment: Service status - {0}', serviceResult ? serviceResult.status : 'No response');

        if (serviceResult.ok && serviceResult.object) {
            appointmentServiceLogger.debug('rescheduleAppointment: Response data - {0}', JSON.stringify(serviceResult));
            result = serviceResult.object ? serviceResult.object : {};
        } else {
            result.message = serviceResult.errorMessage || 'Service call failed';
            appointmentServiceLogger.error('rescheduleAppointment: Service call failed - {0}', result.message);
        }
    } catch (e) {
        result.message = 'Exception occurred: ' + e.message;
        appointmentServiceLogger.error('rescheduleAppointment: Exception - {0}', e.message);
    }

    appointmentServiceLogger.debug('rescheduleAppointment: Final result - {0}', JSON.stringify(result));
    return result;
}

/**
 * Creates and configures the appointment cancel service
 * @param {string} accessToken - CRM access token
 * @returns {Object} Service instance
 */
function getAppointmentCancelService(accessToken) {
    return LocalServiceRegistry.createService('crm.http.get.all.appointment.cancel', {
        createRequest: function (service, params) {
            service.setRequestMethod('POST');
            service.addHeader('Content-Type', 'application/json');
            service.addHeader('Authorization', 'Bearer ' + accessToken);

            return JSON.stringify(params);
        },
        parseResponse: function (service, httpClient) {
            var result;
            try {
                result = JSON.parse(httpClient.text);
            } catch (e) {
                Logger.error('AppointmentCancelService: Failed to parse response - {0}', e.message);
                result = {
                    status: 'Failed',
                    message: 'Invalid response from server'
                };
            }
            return result;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
}

/**
 * Cancels an appointment
 * @param {string} appointmentId - Appointment ID
 * @param {string} accessToken - CRM access token
 * @returns {Object} Result object with status, message, and appointmentId
 */
function cancelAppointment(appointmentId, accessToken) {
    var result = {
        success: false,
        status: 'Failed',
        message: 'Unable to cancel appointment',
        appointmentId: appointmentId
    };

    appointmentServiceLogger.debug('cancelAppointment called - appointmentId: {0}', appointmentId);

    if (!appointmentId) {
        result.message = 'Missing appointment ID';
        appointmentServiceLogger.error('cancelAppointment: Missing appointmentId');
        return result;
    }

    if (!accessToken) {
        result.message = 'Missing access token';
        appointmentServiceLogger.error('cancelAppointment: No access token provided');
        return result;
    }

    try {
        var service = getAppointmentCancelService(accessToken);
        var payload = {
            actionType: 'Cancelled',
            appointmentId: appointmentId
        };

        appointmentServiceLogger.debug('cancelAppointment: Request payload - {0}', JSON.stringify(payload));
        var serviceResult = service.call(payload);
        appointmentServiceLogger.debug('cancelAppointment: Service status - {0}', serviceResult ? serviceResult.status : 'No response');

        if (serviceResult.ok && serviceResult.object) {
            var response = serviceResult.object;
            appointmentServiceLogger.debug('cancelAppointment: Response data - {0}', JSON.stringify(response));
            result.status = response.status || 'Failed';
            result.message = response.message || 'Unknown response';
            result.appointmentId = response.appointmentId || appointmentId;
            result.success = response.status === 'Success';
        } else {
            result.message = serviceResult.errorMessage || 'Service call failed';
            appointmentServiceLogger.error('cancelAppointment: Service call failed - {0}', result.message);
        }
    } catch (e) {
        result.message = 'Exception occurred: ' + e.message;
        appointmentServiceLogger.error('cancelAppointment: Exception - {0}', e.message);
    }

    appointmentServiceLogger.debug('cancelAppointment: Final result - {0}', JSON.stringify(result));
    return result;
}

module.exports = {
    rescheduleAppointment: rescheduleAppointment,
    cancelAppointment: cancelAppointment
};
