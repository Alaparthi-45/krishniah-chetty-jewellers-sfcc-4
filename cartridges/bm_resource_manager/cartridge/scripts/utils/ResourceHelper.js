'use strict';

/**
 * Functions to read and write ResourceBundle files
 *  * @module scripts/ResourceHelper
 */

const Logger = require('dw/system/Logger');
const CUSTOM_OBJECT_TYPE = 'ResourceBundle';
const UI_LOCALE = request.getLocale();

const intervals = [
    { label: 'year', seconds: 31536000 },
    { label: 'month', seconds: 2592000 },
    { label: 'day', seconds: 86400 },
    { label: 'hour', seconds: 3600 },
    { label: 'minute', seconds: 60 },
    { label: 'second', seconds: 1 }
];

/**
 * Get the time since date in an "x days ago" format
 * @param {Date} date
 * @returns {string} A string that indicates how much time has passed
 */
function timeSince(date) {
    let seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    seconds = seconds > 0 ? seconds : 1;
    const interval = intervals.find((i) => i.seconds <= seconds);
    const count = seconds > 0 ? Math.floor(seconds / interval.seconds) : 1;

    const formatOptions = { year: 'numeric', month: 'long', day: 'numeric' };
    const onDate = seconds >= 86400 ? 'on ' + date.toLocaleDateString('en-US', formatOptions) : '';

    return `${count} ${interval.label}${count !== 1 ? 's' : ''} ago ${onDate}`;
}

/**x
 * Returns the OpenAI translation request body based on the provided prompt.
 * @param {string} prompt - The prompt to translate.
 * @returns {Object} A JSON object with the model, prompt, temperature, max_tokens, frequency_penalty, and
 * presence_penalty.
 */
function getTranslateRequestBody(prompt) {
    const Site = require('dw/system/Site');
    const MAX_TOKENS = Site.current.getCustomPreferenceValue('maxTokens') || 4096;

    return {
        model: 'text-davinci-003',
        prompt: prompt,
        temperature: 0.3,
        max_tokens: MAX_TOKENS,
        frequency_penalty: 0.0,
        presence_penalty: 0.0
    };
}

/**
 * The function cleans up a JSON string by removing leading/trailing whitespace, initial colon and any
 * whitespace after it, and any </code> tag at the end, and optionally replaces single quotes with
 * double quotes.
 * @param input - The input string that needs to be cleaned up, which is expected to be a JSON
 * string.
 * @returns the cleaned up JSON string.
 */
function cleanUpJSONString(input) {
    // Remove leading and trailing whitespace
    input = input.trim();
    // Remove the initial colon and any whitespace or newlines after it
    input = input.replace(/^:\s*/g, '');
    // Remove any </code> tag at the end
    input = input.replace(/<\/code>$/, '');

    return input;
}

/**
 * Will take the given object, then sort the keys alphabetically
 * @param {Object} object The given object
 * @returns {Object} A new alphabetically sorted object
 */
function sortObjectAlphabetically(object) {
    return Object.keys(object)
        .sort()
        .reduce((result, key) => {
            result[key] = object[key];
            return result;
        }, {});
}

/**
 * Gets the base ISO 639 language code, which is the language used for default locale.
 * @returns {string} The base language used.
 */
function getBaseLanguage() {
    const Site = require('dw/system/Site');
    const Locale = require('dw/util/Locale');

    // The locale used as the default locale
    const defaultLocale = Locale.getLocale(Site.current.defaultLocale);
    const baseLanguage = Site.current.getCustomPreferenceValue('baseLanguageCode');

    return baseLanguage || defaultLocale.language;
}

/**
 * Retrieves 'ResourceBundle' Custom Object and returns keys as hashmap
 * @param {string} name The name of the bundle to retrieve
 * @param {string} locale The name of the locale to retrieve
 * @returns {Object} Object containing bundle name, displayName and keys as hashmap
 */
function getBundle(name, locale) {
    if (!name) {
        return null;
    }

    const bundle = {
        name: name
    };

    // Set desired locale to retrieve CO in the correct language
    request.setLocale(locale);

    try {
        const CustomObjectMgr = require('dw/object/CustomObjectMgr');
        const customObject = CustomObjectMgr.getCustomObject(CUSTOM_OBJECT_TYPE, name);

        if (!empty(customObject)) {
            const resourceObj = JSON.parse(customObject.custom.JSON) || {};
            const arrayOfResources = Object.keys(resourceObj).reduce((result, key) => {
                result.push({
                    key: key,
                    value: resourceObj[key]
                });

                return result;
            }, []);

            bundle.displayName = customObject.custom.displayName;
            bundle.keys = arrayOfResources;
            bundle.json = customObject.custom.JSON;
        }
    } catch (error) {
        Logger.getLogger('ResourceHelper.getBundle').error(error);
    }

    // Revert back to the UI locale
    request.setLocale(UI_LOCALE);

    return bundle;
}

/**
 * Retrieves a list of all 'ResourceBundle' Custom Objects
 * @param {string} locale The name of the locale to retrieve
 * @returns {Array} of bundles
 */
function getAllBundles(locale) {
    const CustomObjectMgr = require('dw/object/CustomObjectMgr');
    const bundles = [];

    // Set correct locale
    request.setLocale(locale);

    try {
        const iterator = CustomObjectMgr.getAllCustomObjects(CUSTOM_OBJECT_TYPE);
        while (iterator !== null && iterator.hasNext()) {
            let bundleObj = iterator.next();
            let bundleJSON = JSON.parse(bundleObj.custom.JSON || '{}');

            bundles.push({
                name: bundleObj.custom.bundle,
                displayName: bundleObj.custom.displayName,
                keys: Object.keys(bundleJSON).map((key) => ({ key, value: bundleJSON[key] })),
                count: Object.keys(bundleJSON).length.toFixed(),
                lastModified: bundleObj.lastModified ? timeSince(bundleObj.lastModified) : null
            });
        }
    } catch (error) {
        Logger.getLogger('ResourceHelper.getAllBundles').error(error);
    }

    // Revert back to the UI locale
    request.setLocale(UI_LOCALE);

    return bundles;
}

/**
 * Saves a resource key to the ResourceBundle CO
 * @param {String} key The key to save
 * @param {String} value The value so save
 * @param {Object} bundle The bundle to store the value against
 * @param {String} locale The bundle to store the value against
 */
function saveKey(key, value, bundle, locale) {
    const bundleObj = getBundle(bundle, locale);

    const object = bundleObj.keys.reduce((result, resource) => {
        if (resource.key === key) {
            result[key] = value;
        } else {
            result[resource.key] = resource.value;
        }

        return result;
    }, {});

    const json = JSON.stringify(sortObjectAlphabetically(object), null, 4);

    return saveBundle(bundle, json, locale);
}

/**
 * Saves resource keys to the ResourceBundle CO
 * @param {string} bundle The bundle to store the value
 * @param {string} json The keys to save
 * @param {string} locale The locale in which to save the keys
 */
function saveBundle(bundle, json, locale) {
    const CustomObjectMgr = require('dw/object/CustomObjectMgr');
    const Transaction = require('dw/system/Transaction');

    // Set correct locale
    request.setLocale(locale);

    const customObject = CustomObjectMgr.getCustomObject(CUSTOM_OBJECT_TYPE, bundle);

    Transaction.wrap(function () {
        customObject.custom.JSON = json;
    });

    // Back to the previous locale
    request.setLocale(UI_LOCALE);

    return true;
}

/**
 * Writes the key-value pairs to a .properties file
 * @param {String} filename The filename of the .properties file
 * @param {HashMap} keys The keys to write
 */
function writeBundle(filename, keys) {
    var FH = require('bm_resource_manager/cartridge/scripts/modules/fileHammer');

    var options = {
        createFile: true,
        encoding: 'UTF-8',
        append: false,
        rootDir: FH.TEMP
    };

    var status = FH.getFileWriter(filename, options, function (fileWriter) {
        keys.forEach((resourceObj) => {
            fileWriter.writeLine(resourceObj.key + '=' + resourceObj.value);
        });
    });

    return status;
}

/**
 * Publishes the bundle by triggering job that creates the .properties file and puts it on WebDAV
 * @param {String} bundleName The name of the bundle
 * @param {String} locale The locale to publish the bundle in
 */
function publishBundle(bundleName, locale) {
    const Site = require('dw/system/Site');
    const service = require('bm_resource_manager/cartridge/scripts/services/OCAPIService');

    const requestBody = {
        parameters: [
            {
                name: 'BundleName',
                value: bundleName
            },
            {
                name: 'Locale',
                value: locale
            },
            {
                name: 'ExecutionSiteId',
                value: Site.current.ID
            },
            {
                name: 'TargetFolder',
                value: '/Dynamic/' + Site.current.ID + '/resources'
            }
        ]
    };
    var responseObj = service.executeJob(null, requestBody);
    return JSON.stringify(responseObj);
}

/**
 * Takes the bundle JSON from the Custom Object, sends it to the OpenAI API, and returns the translated JSON
 * @param {string} bundleName - The name of the bundle to translate.
 * @param {string} sourceLocale - The locale of the bundle you want to translate.
 * @param {string} targetLocale - The locale to translate to.
 * @param {string} style - Translation writing style or tone of voice.
 * @returns {string} The translated JSON string
 */
function translateBundle(bundleName, sourceLocale, targetLocale, style) {
    const service = require('bm_resource_manager/cartridge/scripts/services/OpenAIService');

    // Get bundle from Custom Object
    const bundleObj = getBundle(bundleName, sourceLocale);
    let prompt;
    if (empty(style)) {
        prompt = `Translate only the values in this JSON text from ${sourceLocale} to ${targetLocale}: ${bundleObj.json} and return as JSON text without formatting`;
    } else {
        prompt = `Translate only the values in this JSON text from ${sourceLocale} to ${targetLocale}: ${bundleObj.json} using a ${style} and return as JSON text without formatting`;
    }

    const requestBody = getTranslateRequestBody(prompt);
    const responseObj = service.translate(requestBody);

    // Clean the result and return
    const response = cleanUpJSONString(responseObj.choices[0].text);
    return response;
}

/**
 * Translates a single value from the source locale to the target locale
 * @param {string} value - The value to translate
 * @param {string} sourceLocale - The locale of the value to be translated.
 * @param {string} targetLocale - The locale to translate the value to.
 * @param {string} style - Translation writing style or tone of voice.
 * @returns {string} The translated value
 */
function translateValue(value, sourceLocale, targetLocale, style) {
    const service = require('bm_resource_manager/cartridge/scripts/services/OpenAIService');
    let prompt;
    if (empty(style)) {
        prompt = `Translate "${value}" from ${sourceLocale} to ${targetLocale} and return only the translation as a single string without formatting. If the string is not ${sourceLocale} return it as is`;
    } else {
        prompt = `Translate "${value}" from ${sourceLocale} to ${targetLocale} using a ${style} and return only the translation as a single string without formatting. If the string is not ${sourceLocale} return it as is`;
    }
    const requestBody = getTranslateRequestBody(prompt);
    const responseObj = service.translate(requestBody);

    // Return the result
    return responseObj.choices[0].text.trim();
}

module.exports = {
    getBaseLanguage: getBaseLanguage,
    getBundle: getBundle,
    getAllBundles: getAllBundles,
    saveKey: saveKey,
    saveBundle: saveBundle,
    writeBundle: writeBundle,
    publishBundle: publishBundle,
    translateBundle: translateBundle,
    translateValue: translateValue
};
