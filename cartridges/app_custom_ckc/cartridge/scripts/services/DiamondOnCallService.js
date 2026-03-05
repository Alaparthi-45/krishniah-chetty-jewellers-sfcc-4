'use strict';

/**
 * DiamondOnCall Service
 * Service integration for DiamondOnCall API
 */

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');

var log = Logger.getLogger('DiamondOnCall', 'DiamondOnCallService');

/**
 * DiamondOnCall Authentication Service - Get Bearer Token
 */
var authService = LocalServiceRegistry.createService('int.diamondoncall.auth', {
    /**
     * Create request for authentication
     * @param {dw.svc.Service} svc - Service instance
     * @param {Object} params - Request parameters
     * @returns {string} - Request body
     */
    createRequest: function (svc, params) {
        var credential = svc.getConfiguration().getCredential();
        var baseUrl = credential.getURL();

        svc.setURL(baseUrl + '/TESTMODE/testAPILogin');
        svc.setRequestMethod('POST');
        svc.addHeader('Content-Type', 'application/json');

        var apiKey = params.apikey || credential.custom.apiKey || '9c0730c475df4862c0062db91327a697';

        var requestPayload = {
            apikey: apiKey
        };

        var requestBody = JSON.stringify(requestPayload);
        log.debug('DiamondOnCall Auth Request: {0}', requestBody);

        return requestBody;
    },

    /**
     * Parse response from auth service
     * @param {dw.svc.Service} svc - Service instance
     * @param {dw.net.HTTPClient} httpClient - HTTP client
     * @returns {Object} - Parsed response
     */
    parseResponse: function (svc, httpClient) {
        var responseText = httpClient.text;
        log.debug('DiamondOnCall Auth Response: {0}', responseText);

        try {
            var response = JSON.parse(responseText);
            return {
                success: response.success || false,
                token: response.token || null,
                error: response.error || null
            };
        } catch (e) {
            log.error('Error parsing auth response: {0}', e.message);
            return {
                success: false,
                token: null,
                error: 'Failed to parse response'
            };
        }
    },

    /**
     * Filter log message
     * @param {string} msg - Log message
     * @returns {string} - Filtered message
     */
    filterLogMessage: function (msg) {
        return msg;
    }
});

/**
 * DiamondOnCall Diamond Detail Service - Get Product Details
 */
var diamondDetailService = LocalServiceRegistry.createService('int.diamondoncall.detail', {
    /**
     * Create request for diamond detail
     * @param {dw.svc.Service} svc - Service instance
     * @param {Object} params - Request parameters with stockId and token
     * @returns {string} - Request body
     */
    createRequest: function (svc, params) {
        var credential = svc.getConfiguration().getCredential();
        var baseUrl = credential.getURL();

        svc.setURL(baseUrl + '/feed/diamonddetail');
        svc.setRequestMethod('POST');
        svc.addHeader('Content-Type', 'application/json');

        if (params.token) {
            svc.addHeader('Authorization', 'Bearer ' + params.token);
        }

        var requestPayload = {
            StockID: params.stockId
        };

        var requestBody = JSON.stringify(requestPayload);
        log.debug('DiamondOnCall Detail Request for StockID: {0}', params.stockId);

        return requestBody;
    },

    /**
     * Parse response from diamond detail service
     * @param {dw.svc.Service} svc - Service instance
     * @param {dw.net.HTTPClient} httpClient - HTTP client
     * @returns {Object} - Parsed response
     */
    parseResponse: function (svc, httpClient) {
        var responseText = httpClient.text;
        log.debug('DiamondOnCall Detail Response: {0}', responseText);

        try {
            var response = JSON.parse(responseText);
            return {
                success: response.success || false,
                data: response.data || null,
                error: response.error || null
            };
        } catch (e) {
            log.error('Error parsing detail response: {0}', e.message);
            return {
                success: false,
                data: null,
                error: 'Failed to parse response'
            };
        }
    },

    /**
     * Filter log message
     * @param {string} msg - Log message
     * @returns {string} - Filtered message
     */
    filterLogMessage: function (msg) {
        return msg;
    }
});

/**
 * Get authentication token
 * @param {string} apikey - API key
 * @returns {Object} - Service result with token
 */
function getAuthToken(apikey) {
    try {
        var result = authService.call({
            apikey: apikey
        });

        if (result.ok && result.object && result.object.success) {
            return {
                success: true,
                token: result.object.token
            };
        }

        log.error('DiamondOnCall auth failed: {0}', result.errorMessage || 'Unknown error');
        return {
            success: false,
            error: result.errorMessage || 'Authentication failed'
        };
    } catch (e) {
        log.error('DiamondOnCall auth exception: {0}', e.message);
        return {
            success: false,
            error: e.message
        };
    }
}

/**
 * Get diamond details by stock ID
 * @param {string} stockId - Stock ID
 * @param {string} token - Bearer token
 * @returns {Object} - Service result with diamond data
 */
function getDiamondDetail(stockId, token) {
    try {
        var result = diamondDetailService.call({
            stockId: stockId,
            token: token
        });

        if (result.ok && result.object && result.object.success) {
            return {
                success: true,
                data: result.object.data
            };
        }

        log.error('DiamondOnCall detail failed: {0}', result.errorMessage || 'Unknown error');
        return {
            success: false,
            error: result.errorMessage || 'Failed to get diamond details'
        };
    } catch (e) {
        log.error('DiamondOnCall detail exception: {0}', e.message);
        return {
            success: false,
            error: e.message
        };
    }
}

module.exports = {
    getAuthToken: getAuthToken,
    getDiamondDetail: getDiamondDetail
};
