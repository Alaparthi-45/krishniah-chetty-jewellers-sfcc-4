'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');
var Logger = require('dw/system/Logger');

/**
 * Render logic for the storefront.heroBanner component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values.
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    try {
        if (content.desktopImage) {
            model.desktopImage = ImageTransformation.getScaledImage(content.desktopImage);
        }

        if (content.mobileImage) {
            model.mobileImage = ImageTransformation.getScaledImage(content.mobileImage);
        } else if (content.desktopImage) {
            model.mobileImage = ImageTransformation.getScaledImage(content.desktopImage);
        }

        model.alt = content.alt || '';
        model.heading = content.heading || '';
        model.description = content.description || '';
        model.buttonName = content.buttonName || null;
        model.imageLink = content.heroBannerImageLink || null;
        if (content.pdfCheckBox) {
            model.pdfCheckBox = content.pdfCheckBox || false;
            model.pdf = content.pdfFile ? content.pdfFile.url || null : content.pdfFileUrl || null;
        }
        model.buttonLink = content.buttonLink || '#';

        var buttonUsed = content.buttonUsed || '';
        model.buttonUsed = buttonUsed;

        if (buttonUsed === 'Primary') {
            model.buttonClass = 'ckc-button-primary-red';
        } else if (buttonUsed === 'Primary red') {
            model.buttonClass = 'ckc-button-primary ckc-button-primary-red';
        } else if (buttonUsed === 'Secondary') {
            model.buttonClass = 'ckc-button-secondary';
        } else if (buttonUsed === 'Secondary white') {
            model.buttonClass = 'ckc-button-secondary ckc-button-secondary-white';
        } else {
            model.buttonClass = 'ckc-button-secondary-white';
        }

        var videoIdDesktop = content.videoIdDesktop || '';
        var videoIdMobile = content.videoIdMobile || '';

        if (videoIdDesktop && videoIdDesktop.trim() !== '') {
            model.customDesktopVideo = videoIdDesktop;
        } else if (content.customVideoUploaderDesktop && content.customVideoUploaderDesktop.URL) {
            model.customDesktopVideo = content.customVideoUploaderDesktop.URL;
        } else {
            model.customDesktopVideo = '';
        }

        if (videoIdMobile && videoIdMobile.trim() !== '') {
            model.customMobileVideo = videoIdMobile;
        } else if (content.customVideoUploaderMobile && content.customVideoUploaderMobile.URL) {
            model.customMobileVideo = content.customVideoUploaderMobile.URL;
        } else {
            model.customMobileVideo = '';
        }

        model.loop = content.loop ? 1 : 0;
        model.autoPlay = content.autoplay ? 1 : 0;
        model.imageLoad = content.imageLoad || null;
        model.enableGradientDesktop = content.enableGradientDesktop || '';
        model.enableGradientMobile = content.enableGradientMobile || '';
        model.buttonAlignment = content.buttonAlignment || 'right';
        model.showDescriptionMobile = content.showDescriptionMobile || false;
        model.customSpacingEnabled = content.customSpacingEnabled || false;
        model.desktopPosition = content.desktopPosition || 'bottom-left';
        model.mobilePosition = content.mobilePosition || 'bottom-center';
        model.thirdPartyVideoCheckBox = content.thirdPartyVideoCheckBox || false;
    } catch (e) {
        Logger.error(`Hero Banner Component Error: ${e.message}`);
    }

    return new Template('experience/components/ckc_assets/heroBanner').render(model).text;
};
