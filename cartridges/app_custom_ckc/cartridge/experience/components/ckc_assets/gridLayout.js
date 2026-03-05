'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

/**
 * Render logic for the storefront.heroBanner component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values.
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    if (content.desktopImage) {
        model.desktopImage = ImageTransformation.getScaledImage(content.desktopImage);
    }

    if (content.mobileImage) {
        model.mobileImage = ImageTransformation.getScaledImage(content.mobileImage);
    } else if (content.desktopImage) {
        model.mobileImage = ImageTransformation.getScaledImage(content.desktopImage);
    }

    model.videoUrl = content.videoUrl || '';
    model.enableVideoUrl = content.enableVideoUrl || false;

    if (content.customVideoDesktop && content.customVideoDesktop.URL) {
        model.customVideoDesktop = content.customVideoDesktop.URL;
    } else {
        model.customVideoDesktop = '';
    }

    if (content.customVideoMobile && content.customVideoMobile.URL) {
        model.customMobileVideo = content.customVideoDesktop.URL;
    } else {
        model.customMobileVideo = '';
    }

    model.loop = content.loop ? 1 : 0;
    model.ratioControlOne = content.ratioControlOne || false;
    model.ratioControlTwo = content.ratioControlTwo || false;

    return new Template('/experience/components/ckc_assets/gridLayout').render(model).text;
};
