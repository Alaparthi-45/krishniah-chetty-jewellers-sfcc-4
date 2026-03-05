/**
 * All start nodes for the Resource Manager extension
 *
 * @module controllers/ResourceManager
 */

'use strict';
const ISML = require('dw/template/ISML');
const Site = require('dw/system/Site');
const ResourceHelper = require('*/cartridge/scripts/utils/ResourceHelper');

exports.Start = function () {
    const enableTranslation = Site.current.getCustomPreferenceValue('enableTranslation') || false;
    const writingTones = Site.current.getCustomPreferenceValue('writingTones') || {};
    const writingStyles = Site.current.getCustomPreferenceValue('writingStyles') || {};

    const selectedLocale = request.httpParameterMap.locale.stringValue || Site.current.defaultLocale;
    const allResourceBundles = ResourceHelper.getAllBundles(selectedLocale);

    const requestedBundle = request.httpParameterMap.bundle;
    if (requestedBundle) {
        const currentBundle = allResourceBundles.find((bundle) => bundle.name === requestedBundle.stringValue);
        const resources = requestedBundle.stringValue === 'ALL' ? null : ResourceHelper.getBundle(requestedBundle.stringValue, selectedLocale);
    }

    ISML.renderTemplate('extensions/resources_list', {
        selectedBundle: requestedBundle.stringValue || null,
        resourceBundles: allResourceBundles,
        lastModified: currentBundle ? currentBundle.lastModified : null,
        resources: resources,
        selectedLocale: selectedLocale,
        allowedLocales: Site.current.allowedLocales,
        enableTranslation: enableTranslation,
        writingTones: writingTones,
        writingStyles: writingStyles
    });
};

exports.Edit = function () {
    const { stringValue: key } = request.httpParameterMap.key;
    const { stringValue: value } = request.httpParameterMap.value;
    const { stringValue: bundle } = request.httpParameterMap.bundle;
    const { stringValue: locale } = request.httpParameterMap.locale;

    return require('*/cartridge/scripts/utils/ResourceHelper').saveKey(key, value, bundle, locale);
};

exports.Publish = function () {
    const bundleName = request.httpParameterMap.bundle.stringValue || 'all';
    const locale = request.httpParameterMap.locale.stringValue || 'all';

    try {
        ResourceHelper.publishBundle(bundleName, locale);
        return true;
    } catch (error) {
        response.setStatus(500);
        return false;
    }
};

exports.Translate = function () {
    if (!request.httpParameterMap.requestBodyAsString) {
        return;
    }

    const baseLanguage = ResourceHelper.getBaseLanguage();

    // Get parameters from request
    const bundle = request.httpParameterMap.bundle.stringValue;
    const targetLocale = request.httpParameterMap.locale.stringValue;
    const style = JSON.parse(request.httpParameterMap.requestBodyAsString).style;

    const res = {};
    try {
        const translatedBundle = ResourceHelper.translateBundle(bundle, baseLanguage, targetLocale, style);
        ResourceHelper.saveBundle(bundle, translatedBundle, targetLocale);
        res.success = true;
    } catch (error) {
        response.setStatus(500);
        res = {
            success: false,
            error: error
        };
    }

    response.setContentType('application/json');
    ISML.renderTemplate('extensions/empty', { data: JSON.stringify(res) });
};

exports.TranslateValue = function () {
    if (!request.httpParameterMap.requestBodyAsString) {
        return;
    }

    // Get parameters from request body
    const body = JSON.parse(request.httpParameterMap.requestBodyAsString);
    const { locale, value, style } = body;

    const res = {};
    try {
        const translatedValue = ResourceHelper.translateValue(value, ResourceHelper.getBaseLanguage(), locale, style);
        res.translation = translatedValue.replace(/[\n\r\t"]/g, '');
        res.success = true;
    } catch (error) {
        response.setStatus(500);
        res = {
            success: false,
            error: error
        };
    }

    response.setContentType('application/json');
    ISML.renderTemplate('extensions/empty', { data: JSON.stringify(res) });
};

exports.Status = function () {
    const service = require('bm_resource_manager/cartridge/scripts/services/OCAPIService');
    const status = service.getJobStatus();
    ISML.renderTemplate('extensions/empty', { data: JSON.stringify(status) });
};

exports.Start.public = true;
exports.Edit.public = true;
exports.Publish.public = true;
exports.Translate.public = true;
exports.TranslateValue.public = true;
exports.Status.public = true;
