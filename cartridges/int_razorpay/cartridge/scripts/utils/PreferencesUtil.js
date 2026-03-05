'use strict';

/* API includes */
var Site = require('dw/system/Site');

/* Global variables */
var currentSite = Site.getCurrent();

/* API includes */
var Logger = require('dw/system/Logger');
var Log = Logger.getLogger('util.JsonUtils');

/**
 * General wrapper for JSON.parse(...) with error catching
 * @param {string} jsonString - JSON object in string
 * @return {Object} - Parsed JSON object
 */
function parse(jsonString) {
    var parsed = {};

    if (!empty(jsonString)) {
        try {
            parsed = JSON.parse(jsonString);
        } catch (e) {
            Log.error('JSON object parse failed. Error {0}', e);
            return {};
        }
    }

    return parsed;
}

/**
 * General wrapper for getCustomPreferenceValue(...)
 * @param {string} key - ID of the preference
 * @return {MultiData} value - Value of the site preference
 */
function getValue(key) {
    var value = null;

    if (!empty(key)) {
        value = currentSite.getCustomPreferenceValue(key);
    }

    return value;
}

/**
 * General wrapper for getCustomPreferenceValue(...) with parsing into JSON
 * @param {string} key - ID of the preference
 * @return {Object} value - Parsed into JSON site preference
 */
function getJsonValue(key) {
    var value = getValue(key);

    if (!empty(value)) {
        value = parse(value);
    }

    return value;
}
module.exports = {
    getValue: getValue,
    getJsonValue: getJsonValue
};
