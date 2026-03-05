'use strict';

var Logger = require('dw/system/Logger');
var diamondServices = require('~/cartridge/scripts/services/initDiamondFeedServices');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Authenticates with the external API and returns the token.
 * @returns {string|null} The JWT token or null if failed.
 */
function getAuthToken() {
    var service = diamondServices.authService;

    // API Key retrieved from Site Preferences
    var apiKey = preferenceHelper.getCustomPreference('diamondOnCallAPIKey');

    if (!apiKey) {
        Logger.error('DiamondFeedAPI', 'Missing Site Preference: diamondOnCallAPIKey');
        return null;
    }

    var result = service.call({ apiKey: apiKey });

    if (result.status === 'OK' && result.object) {
        try {
            var response = JSON.parse(result.object);
            if (response.token) {
                return response.token;
            }
        } catch (e) {
            Logger.error('DiamondFeedAPI', 'Error parsing auth response: ' + e.message);
        }
    } else {
        Logger.error('DiamondFeedAPI', 'Auth service failed: ' + result.errorMessage);
    }

    return null;
}

module.exports = {
    getAuthToken: getAuthToken
};
