'use strict';

/**
 * @module utility/index.js
 * @description shoud be used in server side js files to retrive chaining properties from a base object.
 */

module.exports = {

    /**
     * @param {Object} object parent object for lookup
     * @param {string} chain lookup chain string
     * @param {Object} defaultValue default value if nothing found from chain
     * @returns {Object} last chain key value from parent object
     */
    safeGetProp: function safeGetProp(object, chain, defaultValue) {
        if (object === null || object !== Object(object)) {
            return defaultValue;
        }
        if (!chain) {
            return object;
        }
        var prop;
        var props = chain.split('.');
        for (var q = 0, len = props.length; q < len; q++) { // eslint-disable-line
            prop = props[q];
            if (prop in object && typeof object[prop] !== 'undefined' && object[prop] !== null) {
                object = object[prop]; // eslint-disable-line no-param-reassign
            } else {
                return defaultValue;
            }
        }
        return object;
    }
};
