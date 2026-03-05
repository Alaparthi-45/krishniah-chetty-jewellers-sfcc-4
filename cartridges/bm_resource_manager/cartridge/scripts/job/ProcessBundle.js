/**
 * Job Step that creates .properties files from ResourceBundle CO
 *
 * @module  bm_resource_manager/cartridge/scripts/job/ProcessBundle.js
 */

'use strict';

var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var StringUtils = require('dw/util/StringUtils');
var Site = require('dw/system/Site');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var ResourceHelper = require('~/cartridge/scripts/utils/ResourceHelper');

var DEFAULT_FILE_NAME_PATTERN = '{0}.properties';
var CUSTOM_OBJECT_TYPE = 'ResourceBundle';
var FILE_NAME_PATTERN = '{0}_{1}.properties';

/**
 * Returns the filename for the .properties file
 * @param {String} name The bundle name to process
 * @param {String} locale The locale to use
 * @returns {String} The filename of the .properties file
 */
function _getFileName(name, locale) {
    if (locale === 'default') {
        return StringUtils.format(DEFAULT_FILE_NAME_PATTERN, name);
    }

    return StringUtils.format(FILE_NAME_PATTERN, name, locale);
}

function run() {
    var args = arguments[0];

    // Load input parameters
    var bundleName = args.BundleName;
    var locale = args.Locale;

    var bundleNames = [bundleName];
    var locales = [locale];
    var executionScope = args.ExecutionSiteId;

    if (Site.current.ID !== executionScope) {
        return new Status(Status.OK);
    }

    if (bundleName === 'all') {
        bundleNames = [];
        var budleObjectsIterator = CustomObjectMgr.getAllCustomObjects(CUSTOM_OBJECT_TYPE);
        if (budleObjectsIterator && budleObjectsIterator.count) {
            while (budleObjectsIterator.hasNext()) {
                var co = budleObjectsIterator.next();
                bundleNames.push(co.custom.bundle);
            }
        }
    }

    if (locale === 'all') {
        locales = Site.current.allowedLocales.toArray();
    }

    bundleNames.forEach(function (currentBundleName) {
        locales.forEach(function (currentLocale) {
            // Get bundle object
            var bundle = ResourceHelper.getBundle(currentBundleName, currentLocale);

            if (empty(bundle.keys)) {
                var message = StringUtils.format('Bundle {0} could not be found', currentBundleName);
                Logger.error(message);
                return new Status(Status.ERROR, 'NOT FOUND', message);
            }

            var fileName = _getFileName(currentBundleName, currentLocale);
            var status = ResourceHelper.writeBundle(fileName, bundle.keys);

            if (status.error) {
                Logger.error(status.message);
                return new Status(Status.ERROR, null, status.message);
            }
        });
    });

    return new Status(Status.OK);
}

exports.Run = run;
