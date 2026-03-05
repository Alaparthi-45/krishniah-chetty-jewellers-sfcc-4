/**
 * Service wrapper for OCAPI service. Primary usage is launching Jobs on user interaction
 */
'use strict';

const PUBLISH_JOB_ID = 'ResourceManager.Publish';
const SERVICE_NAME = 'resourcemanager.http.ocapi';

const FALLBACK_OCAPI_VERSION = 'v21_2';

const LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
const Logger = require('dw/system/Logger');
const System = require('dw/system/System');

function getOCAPIService() {
    return LocalServiceRegistry.createService(SERVICE_NAME, {
        createRequest: function (service, params) {
            service.setRequestMethod(params.method);

            var requestURL = params.URL == null ? System.instanceHostname + params.route : params.URL + params.route;
            service.setURL(requestURL);

            if (params.headers) {
                Object.keys(params.headers).forEach(function (key) {
                    service.addHeader(key, params.headers[key]);
                });
            }
            if (params.params) {
                Object.keys(params.params).forEach(function (key) {
                    service.addParam(key, params.params[key]);
                });
            }

            // Need to check for object because stringify will escape quotes and invalidate login request
            var payload = params.body === null || params.body === '' || typeof params.body === 'string' ? params.body : JSON.stringify(params.body);
            return payload;
        },
        parseResponse: function (service, response) {
            return response;
        },
        mockCall: function () {
            return {
                statusCode: 200,
                statusMessage: 'Success'
            };
        },
        filterLogMessage: function (msg) {
            return msg.replace('headers', 'Sensitive headers');
        }
    });
}

/**
 * Parse response text or return error message
 * @param {Object} serviceResponse OCAPI response object
 * @returns {string | Object} Returns an error message if the return status is not 'OK', the parsed response errorText if present, or the parsed response text if no errors are found.
 */
function processResponse(serviceResponse) {
    var logger = Logger.getLogger('OCAPIService.processResponse');
    var response = null;

    if (!serviceResponse.ok) {
        response = serviceResponse.errorMessage;
        logger.error(response);
    } else if (serviceResponse.object.errorText) {
        response = JSON.parse(serviceResponse.object.errorText);
    } else {
        response = JSON.parse(serviceResponse.object.text);
    }
    return response;
}

/**
 * Calls OCAPI endpoint to execute Publish Bundle job
 * @param {Object} params additional URL parameters
 * @param {Object} body of the request
 * @returns {Object} result of the service call
 */
function executeJob(params, body) {
    var service = getOCAPIService(params);
    var credentials = service.getConfiguration().getCredential();

    var ocapiVersion = credentials.custom.ocapiVersion || FALLBACK_OCAPI_VERSION;

    var serviceParams = {
        method: 'POST',
        // Use instance hostname instead of hostname from service credentials
        URL: 'https://' + System.instanceHostname,
        route: '/s/-/dw/data/' + ocapiVersion + '/jobs/' + PUBLISH_JOB_ID + '/executions',
        headers: { 'Content-Type': 'application/json' },
        params: params == null ? {} : params,
        body: body
    };

    // Get OCAPI access token
    var tokenResponse = getToken();

    serviceParams.headers.Authorization = 'Bearer ' + tokenResponse.access_token;
    var result = processResponse(service.call(serviceParams));
    session.custom.publishExecutionId = result.id;

    return result;
}

function getJobStatus(executionId) {
    var id = executionId || session.custom.publishExecutionId;
    var service = getOCAPIService();
    var credentials = service.getConfiguration().getCredential();

    var ocapiVersion = credentials.custom.ocapiVersion || FALLBACK_OCAPI_VERSION;

    var serviceParams = {
        method: 'GET',
        // Use instance hostname instead of hostname from service credentials
        URL: 'https://' + System.instanceHostname,
        route: '/s/-/dw/data/' + ocapiVersion + '/jobs/' + PUBLISH_JOB_ID + '/executions/' + id,
        headers: { 'Content-Type': 'application/json' }
    };

    // Get OCAPI access token
    var tokenResponse = getToken();

    serviceParams.headers.Authorization = 'Bearer ' + tokenResponse.access_token;
    var result = processResponse(service.call(serviceParams));

    return result;
}

/**
 * Get OCAPI Oauth 2.0 token using 'client_credentials' grant_type.
 * @returns {{ access_token: string }} OCAPI auth token
 */
function getToken() {
    var Encoding = require('dw/crypto/Encoding');
    var Bytes = require('dw/util/Bytes');
    var logger = Logger.getLogger('OCAPIService.login');

    var service = getOCAPIService();
    var credentials = service.getConfiguration().getCredential();

    var clientId = credentials.custom.apiKey;
    var clientPassword = credentials.custom.apiSecret;

    var b64AuthCredentials = Encoding.toBase64(new Bytes(clientId + ':' + clientPassword, 'UTF-8'));
    var grantType = 'client_credentials';

    var params = {
        method: 'POST',
        URL: 'https://account.demandware.com',
        route: '/dw/oauth2/access_token',
        headers: {
            Authorization: 'Basic ' + b64AuthCredentials,
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: 'grant_type=' + Encoding.toURI(grantType)
    };

    var result = processResponse(service.call(params));
    if (!result.access_token) {
        throw Error('Login failed, check service credentials.');
    }
    return result;
}

module.exports = {
    executeJob: executeJob,
    getJobStatus: getJobStatus,
    getToken: getToken
};
