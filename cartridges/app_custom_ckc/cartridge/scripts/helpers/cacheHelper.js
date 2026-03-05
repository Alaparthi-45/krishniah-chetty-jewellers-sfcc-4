
'use strict';

var CacheMgr = require('dw/system/CacheMgr');
var Logger = require('dw/system/Logger');
var authTokenLogger = Logger.getLogger('authTokenLogger', 'authTokenLogger');
var salesLeadService = require('*/cartridge/scripts/services/salesLeadService');

/**
 * Token creation logic.
 * @returns {string|null} OCAPI admin token or null if not available
 */
function createOcapiAdminToken() {
    var ocapiService = require('*/cartridge/scripts/services/ocapi');
    var authResult = ocapiService.getAuthToken().call();
    if (authResult && authResult.object && authResult.object.text) {
        try {
            var authResponseObj = JSON.parse(authResult.object.text);
            if (authResponseObj && authResponseObj.access_token) {
                return authResponseObj.access_token;
            }
        } catch (e) {
            Logger.error('Exception in Ocapi token createrequest - {0}', e.message);
            return JSON.stringify({ error: 'Request creation failed' });
        }
    }
    return null;
}

/**
 * Generates a CRM authentication token using OAuth credentials.
 *
 * @param {Object} CRMAuthCredentials - CRM authentication credentials.
 * @returns {string|null} CRM access token.
 */
function generateCRMAuthToken(CRMAuthCredentials) {
    var response;
    try {
        if (!empty(CRMAuthCredentials)) {
            var generateToken = 'grant_type=' + CRMAuthCredentials.crmAuthGrant_Type + '&client_id=' + CRMAuthCredentials.crmAuthclientID + '&client_secret=' + CRMAuthCredentials.crmAuthSecretKey;
            var crmAuthToken = salesLeadService.generateAuthToken(generateToken);
            var result = crmAuthToken.call();

            if (result.status === 'OK') {
                if (result.object.statusCode === 200) {
                    response = JSON.parse(result.object.text);
                } else {
                    response = '';
                }
            } else {
                authTokenLogger.error('Error generating token: ' + result.errorMessage);
            }
            return response.access_token;
        }
    } catch (error) {
        authTokenLogger.error('Error setting cookie: ' + error.message);
    }
    return response;
}

/**
 * Gets the OCAPI admin token from cache, or creates and stores it if not present.
 * @returns {string|null} OCAPI admin token or null if not available
 */
function getOcapiAdminToken() {
    var cache = CacheMgr.getCache('OCAPIAdminToken');
    var token = cache.get('OCAPIAdminToken');
    if (!token) {
        token = createOcapiAdminToken();
        if (token) {
            cache.put('OCAPIAdminToken', token);
        }
    }
    return token;
}

/**
 * Returns a CRM auth token from cache or generates a new one if not available.
 *
 * @param {Object} CRMAuthCredentials - CRM authentication credentials.
 * @returns {string|null} CRM authentication token.
 */
function getCRMAuthToken(CRMAuthCredentials) {
    var cache = CacheMgr.getCache('CRMAUTHToken');
    var token = cache.get('CRMAUTHToken');
    if (!token) {
        token = generateCRMAuthToken(CRMAuthCredentials);
        if (token) {
            cache.put('CRMAUTHToken', token);
        }
    }
    return token;
}

/**
 * Gets an OCI admin access token.
 * @returns {string|null} Access token, error JSON, or null.
 */
function createOciAdminToken() {
    var ociService = require('*/cartridge/scripts/services/ociservice');
    var authResult = ociService.getAuthToken().call();
    if (authResult && authResult.object && authResult.object.text) {
        try {
            var authResponseObj = JSON.parse(authResult.object.text);
            if (authResponseObj && authResponseObj.access_token) {
                return authResponseObj.access_token;
            }
        } catch (e) {
            Logger.error('Exception in OCIAdmin token createrequest - {0}', e.message);
            return JSON.stringify({ error: 'Request creation failed' });
        }
    }
    return null;
}

/**
 * Creates and returns an OCI admin access token by calling the OCI service.
 * @function createOciAdminToken
 * @returns {string|null} The access token if successful, otherwise null.
 */
function getOciAdminToken() {
    var cache = CacheMgr.getCache('OCIAdminToken');
    var token = cache.get('OCIAdminToken');
    if (!token) {
        token = createOciAdminToken();
        if (token) {
            cache.put('OCIAdminToken', token);
        }
    }
    return token;
}

module.exports = {
    getOcapiAdminToken: getOcapiAdminToken,
    getOciAdminToken: getOciAdminToken,
    getCRMAuthToken: getCRMAuthToken
};
