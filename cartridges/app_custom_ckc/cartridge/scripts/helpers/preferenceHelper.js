'use strict';

var Site = require('dw/system/Site');
var Logger = require('dw/system/Logger');

/**
 * Gets a custom site preference safely.
 *
 * @param {string} prefName - The custom preference ID to fetch.
 * @returns {*} - Returns the preference value or null if not found or invalid.
 */
function getCustomPreference(prefName) {
    try {
        if (!prefName || typeof prefName !== 'string') {
            return null;
        }

        var site = Site.getCurrent();

        if (!site || typeof site.getCustomPreferenceValue !== 'function') {
            return null;
        }

        var preferenceValue = site.getCustomPreferenceValue(prefName);

        // Return null if preference is undefined or empty
        if (typeof preferenceValue === 'undefined' || preferenceValue === null) {
            return '';
        }

        return preferenceValue;
    } catch (e) {
        Logger.error('Error getting preference {0}: {1}', prefName, e.message);
        return null;
    }
}

module.exports = {
    getCustomPreference: getCustomPreference
};
