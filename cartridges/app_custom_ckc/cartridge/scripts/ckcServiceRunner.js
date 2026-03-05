/*
 * ckcServiceRunner
 * Encapsulates the logic to invoke SAP helper methods or generic service calls
 * and returns the raw service response payload (not controller/request metadata).
 */

'use strict';

var Logger = require('dw/system/Logger');
var sap = require('int_sap/cartridge/scripts/services/sapHelper');

/**
 * Normalize a service name/string into a service id usable by sap.call
 * If the provided name already contains 'int.sap' returns it as-is.
 * @param {string} svcName - the service name or helper identifier to normalize
 * @returns {string} normalized service id suitable for sap.call
 */
function normalizeServiceId(svcName) {
    var svc = String(svcName || '').toLowerCase();
    return svc.indexOf('int.sap') === -1 ? 'int.sap.' + svc : svc;
}

/**
 * Run a SAP helper or generic service and return only the service response.
 * Tries to call an exported helper function first (sap[serviceName]),
 * otherwise falls back to sap.call(serviceId, payload).
 * The return value is the service payload (e.g., response.object[0]) when available,
 * or the raw response object from the helper.
 *
 * @param {string} serviceName - helper name or full service id
 * @param {*} payload - parsed JSON payload or raw data
 * @returns {*} service response payload (e.g. response.object[0]) or the raw helper response on failure
 */
function runService(serviceName, payload) {
    try {
        var responseObj = null;

        if (serviceName && sap[serviceName] && typeof sap[serviceName] === 'function') {
            responseObj = sap[serviceName](payload);
        } else {
            var svcId = normalizeServiceId(serviceName);
            responseObj = sap.call(svcId, payload);
        }

        // Prefer returning the decoded service payload if present
        if (responseObj && typeof responseObj === 'object') {
            if (Array.isArray(responseObj.object) && responseObj.object.length > 0) {
                return responseObj.object[0];
            }
            // Some helpers return { ok: true, object: {...} }
            if (responseObj.object && !Array.isArray(responseObj.object)) {
                return responseObj.object[0];
            }
        }

        // Fallback: return whatever the helper returned
        return responseObj;
    } catch (e) {
        Logger.error('ckcServiceRunner.runService error: {0}', e.message);
        return { ok: false, object: null, errorMessage: String(e) };
    }
}

module.exports = {
    runService: runService
};
