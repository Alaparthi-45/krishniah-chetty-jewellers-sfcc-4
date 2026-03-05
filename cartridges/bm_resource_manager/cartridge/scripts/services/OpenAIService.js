/**
 * Service wrapper for OpenAI service. Primary usage is calling OpenAI service for translations
 */
'use strict';

const SERVICE_NAME = 'resourcemanager.http.openai';

const LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
const Logger = require('dw/system/Logger');
const System = require('dw/system/System');

function getOpenAIService() {
    return LocalServiceRegistry.createService(SERVICE_NAME, {
        createRequest: function (service, params) {
            service.setRequestMethod(params.method);

            var requestURL = params.URL + params.route;
            service.setURL(requestURL);

            if (params.headers) {
                Object.keys(params.headers).forEach(function (key) {
                    service.addHeader(key, params.headers[key]);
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
 * @param {Object} serviceResponse OpenAI response object
 * @returns {string | Object} Returns an error message if the return status is not 'OK', the parsed response errorText if present, or the parsed response text if no errors are found.
 */
function processResponse(serviceResponse) {
    var logger = Logger.getLogger('OpenAIService.processResponse');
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
 * Calls OpenAI endpoint to translate
 * @param {Object} body of the request
 * @returns {Object} result of the service call
 */
function translate(body) {
    const service = getOpenAIService();
    const credentials = service.getConfiguration().getCredential();

    const response = service.call({
        method: 'POST',
        URL: `https://${credentials.URL}`,
        route: '/v1/completions',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${credentials.custom.apiKey}`
        },
        body: body
    });

    return processResponse(response);
}

module.exports = {
    translate: translate
};
