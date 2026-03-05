'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

/**
 * Render logic for the storefront.popularCategories.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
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

    model.alt = content.alt;
    model.imageLink = content.imageLink ? content.imageLink : '#';
    model.heading = content.heading;
    model.buttonText = content.buttonText;

    return new Template('experience/components/ckc_assets/imageCards').render(model).text;
};
