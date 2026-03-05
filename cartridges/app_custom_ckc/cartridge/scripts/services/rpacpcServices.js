'use strict';

var Logger = require('dw/system/Logger');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var sapFactory = require('*/cartridge/scripts/services/sapServiceFactory');

/**
 * Generic call function for RPACPC services
 * @param {string} serviceID - Service ID
 * @param {Object} payload - Payload object
 * @param {Object} opts - Options
 * @returns {Object} - Service result
 */
function call(serviceID, payload, opts) {
    /** @type {dw.svc.HTTPService} */
    var httpService = sapFactory.createSAPService(serviceID, {
        method: (opts && opts.method) || 'POST',
        headers: (opts && opts.headers) || null
    });

    try {
        // LocalServiceRegistry service call. The factory returns a service that
        // will handle serialization, headers and response parsing.
        var result = httpService.call(payload);
        if (result && result.ok) {
            return { ok: true, object: result.object };
        }
        // Service returned non-ok result; normalize for callers
        return { ok: false, object: null, errorMessage: (result && result.errorMessage) };
    } catch (e) {
        // Capture unexpected exceptions and return an error object instead of throwing
        var msg = String(e);
        Logger.error('SAP service [{0}] failed: {1}', serviceID, msg);
        return { ok: false, object: null, errorMessage: msg };
    }
}

/**
 * Verify PAN
 * @param {Object} payload - Payload
 * @returns {Object} - Result
 */
function verifyPAN(payload) {
    const gstToken = preferenceHelper.getCustomPreference('gstToken') ? JSON.parse(preferenceHelper.getCustomPreference('gstToken')) : '';
    var opts = {
        headers: {
            Token: gstToken && gstToken.Token ? gstToken.Token : '',
            SecretKey: gstToken && gstToken.SecretKey ? gstToken.SecretKey : ''
        }
    };
    return call('RPACPC_PAN_Verification', payload, opts);
}

/**
 * Builds the request payload for PAN verification API.
 *
 * @param {Object} form - Form data containing PAN details.
 * @param {string} form.panNumber - PAN number of the customer.
 * @param {string} form.panHolderName - Name of the PAN holder.
 * @returns {Object} Payload object for PAN verification.
 */
function buildPanVerifyPayload(form) {
    var panNumber = form.panNumber;
    var panHolderName = form.panHolderName;

    var payload = {
        pan_id: panNumber,
        name: panHolderName,
        date_of_birth: '34-06-1990',
        consent: 'Y',
        consent_text: 'I hear by declare my consent agreement for fetching my information via RPACPC API'
    };

    return payload;
}

module.exports = {
    verifyPAN,
    buildPanVerifyPayload
};
