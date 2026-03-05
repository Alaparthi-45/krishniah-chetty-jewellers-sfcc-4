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

    model.desktopImage = ImageTransformation.getScaledImage(content.desktopImage ? content.desktopImage : '');
    model.mobileImage = ImageTransformation.getScaledImage(content.desktopImage ? content.desktopImage : '');
    if (content.mobileImage) {
        model.mobileImage = ImageTransformation.getScaledImage(content.mobileImage);
    }

    model.alt = content.alt || '';
    model.heading = content.heading || '';
    model.description = content.description || '';
    model.buttonName = content.buttonName || null;
    model.imageLink = content.tabImageLink || null;
    model.enableGradientDesktop = content.enableGradientDesktop || '';
    model.enableGradientMobile = content.enableGradientMobile || '';

    return new Template('experience/components/ckc_assets/tabBannerAsset').render(model).text;
};
