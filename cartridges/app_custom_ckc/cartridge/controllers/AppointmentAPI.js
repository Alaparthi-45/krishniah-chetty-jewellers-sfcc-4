'use strict';

var server = require('server');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var appointmentUpdateService = require('*/cartridge/scripts/services/appointmentUpdateService');
var Logger = require('dw/system/Logger');
var appointmentLogger = Logger.getLogger('appointmentAPI', 'appointmentAPI');

var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

/**
 * AppointmentAPI-Reschedule : Reschedule an appointment
 * @name Custom/AppointmentAPI-Reschedule
 * @function
 * @memberof AppointmentAPI
 */
server.post('Reschedule', server.middleware.https, function (req, res, next) {
    var requestData = JSON.parse(req.form.requestData);
    var appointmentId = requestData.appointmentId;
    var rawDate = requestData.newAppointmentDate;
    var newAppointmentDate = rawDate;
    if (rawDate && rawDate.indexOf('/') > -1) {
        var parts = rawDate.split('/');
        newAppointmentDate = parts[2] + '-' + parts[1] + '-' + parts[0];
    }
    var newSlot = requestData.newSlot;
    var newStore = requestData.newStore;

    appointmentLogger.debug('Reschedule Request - appointmentId: {0}, date: {1}, slot: {2}', appointmentId, newAppointmentDate, newSlot);

    var result = {
        success: false,
        status: 'Failed',
        message: 'Unable to reschedule appointment'
    };

    try {
        if (!appointmentId || !newAppointmentDate || !newSlot) {
            result.message = 'Missing required parameters';
            appointmentLogger.error('Reschedule: Missing parameters - appointmentId: {0}, date: {1}, slot: {2}', appointmentId, newAppointmentDate, newSlot);
            res.json(result);
            return next();
        }

        var tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);

        if (!tokenCreated) {
            result.message = 'Authentication failed';
            appointmentLogger.error('Reschedule: Failed to generate CRM access token');
            res.json(result);
            return next();
        }

        appointmentLogger.debug('Reschedule: Calling service for appointmentId: {0}', appointmentId);
        result = appointmentUpdateService.rescheduleAppointment(appointmentId, newAppointmentDate, newSlot, newStore, tokenCreated);
        appointmentLogger.debug('Reschedule: Service response - {0}', JSON.stringify(result));
    } catch (e) {
        result.message = 'An error occurred: ' + e.message;
        appointmentLogger.error('Reschedule: Exception - {0}', e.message);
    }

    res.json(result);
    return next();
});

/**
 * AppointmentAPI-Cancel : Cancel an appointment
 * @name Custom/AppointmentAPI-Cancel
 * @function
 * @memberof AppointmentAPI
 */
server.post('Cancel', server.middleware.https, function (req, res, next) {
    var appointmentId = req.form.appointmentId;

    appointmentLogger.debug('Cancel Request - appointmentId: {0}', appointmentId);

    var result = {
        success: false,
        status: 'Failed',
        message: 'Unable to cancel appointment'
    };

    try {
        if (!appointmentId) {
            result.message = 'Missing appointment ID';
            appointmentLogger.error('Cancel: Missing appointmentId');
            res.json(result);
            return next();
        }

        var tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);

        if (!tokenCreated) {
            result.message = 'Authentication failed';
            appointmentLogger.error('Cancel: Failed to generate CRM access token');
            res.json(result);
            return next();
        }

        appointmentLogger.debug('Cancel: Calling service for appointmentId: {0}', appointmentId);
        result = appointmentUpdateService.cancelAppointment(appointmentId, tokenCreated);
        appointmentLogger.debug('Cancel: Service response - {0}', JSON.stringify(result));
    } catch (e) {
        result.message = 'An error occurred: ' + e.message;
        appointmentLogger.error('Cancel: Exception - {0}', e.message);
    }

    res.json(result);
    return next();
});

module.exports = server.exports();
