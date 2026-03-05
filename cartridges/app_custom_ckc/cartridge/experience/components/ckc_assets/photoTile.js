'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

/**
 * Render logic for the storefront.photoTile component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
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

    model.alt = content.alt || '';

    // instruct 24 hours relative pagecache
    var expires = new Date();
    expires.setDate(expires.getDate() + 1); // this handles overflow automatically
    response.setExpires(expires);

    return new Template('experience/components/ckc_assets/photoTile').render(model).text;
};
