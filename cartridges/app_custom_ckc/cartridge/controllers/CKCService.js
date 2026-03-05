/*
 * CKCSService controller
 * Provides a simple ISML form to call SAP services ad-hoc and a POST endpoint
 * that forwards the JSON payload to the sapHelper and returns the response as JSON.
 */

'use strict';

var server = require('server');
var ckcServiceRunner = require('*/cartridge/scripts/ckcServiceRunner');
var URLUtils = require('dw/web/URLUtils');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');

/**
 * Render a small developer form that allows selecting Entity and Service and
 * pasting a JSON payload to send to SAP.
 */
server.get('Show', server.middleware.https, csrfProtection.generateToken, function (req, res, next) {
    res.render('ckcsService', {
        actionUrl: URLUtils.url('CKCService-SubmitService').toString()
    });
    next();
});

/**
 * Accept a POST with entity, serviceName and jsonPayload.
 * Maps a couple of well-known service names to typed helper methods and falls
 * back to a generic sap.call when needed. Returns the normalized sapHelper
 * response as JSON.
 */
server.post('SubmitService', server.middleware.https, function (req, res, next) {
    var body = req.form || {};
    var serviceName = (body.serviceName || '').trim();
    // Allow an override rawServiceId (from UI) to specify a full service id or helper name
    if (body.rawServiceId && String(body.rawServiceId).trim()) {
        serviceName = String(body.rawServiceId).trim();
    }
    var rawPayload = body.jsonPayload || '';

    var parsedPayload = null;
    try {
        parsedPayload = rawPayload ? JSON.parse(rawPayload) : {};
    } catch (e) {
        parsedPayload = rawPayload;
    }

    // Server-side validation: require a service name and a payload
    if (!serviceName || !String(serviceName).trim()) {
        res.setStatusCode(400);
        res.json({ ok: false, errorMessage: 'Missing serviceName or rawServiceId' });
        return next();
    }
    if (!rawPayload || !String(rawPayload).trim()) {
        res.setStatusCode(400);
        res.json({ ok: false, errorMessage: 'Missing jsonPayload' });
        return next();
    }

    // Delegate service execution to ckcServiceRunner which returns the service payload
    var serviceResponse = ckcServiceRunner.runService(serviceName, parsedPayload);

    // Ensure controller returns only the service response (not controller/request metadata)
    if (serviceResponse === undefined || serviceResponse === null) {
        res.json({ ok: false, object: null, errorMessage: 'No response from SAP helper' });
    } else {
        res.json(serviceResponse);
    }
    return next();
});

module.exports = server.exports();
