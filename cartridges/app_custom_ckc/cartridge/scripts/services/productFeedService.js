'use strict';

var Logger = require('dw/system/Logger');
var diamondServices = require('~/cartridge/scripts/services/initDiamondFeedServices');

/**
 * Fetches products from the external feed.
 * @param {string} token - The JWT token.
 * @param {Object} params - Query parameters (page, filters).
 * @returns {Object|null} The product feed response or null if failed.
 */
function getProducts(token, params) {
    var service = diamondServices.feedService;

    // Add token to params for the service callback to use
    var serviceParams = params || {};
    serviceParams.token = token;

    var result = service.call(serviceParams);

    if (result.status === 'OK' && result.object) {
        try {
            return JSON.parse(result.object);
        } catch (e) {
            Logger.error('DiamondFeedAPI', 'Error parsing feed response: ' + e.message);
        }
    } else {
        Logger.error('DiamondFeedAPI', 'Feed service failed: ' + result.errorMessage);
    }

    return null;
}

module.exports = {
    getProducts: getProducts
};
