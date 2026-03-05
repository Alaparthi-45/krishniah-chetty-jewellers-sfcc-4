'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

/**
 * Render logic for the storefront.editorialRichText component
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;
    if (content.desktopbackgroundimg) {
        model.desktopbackgroundimg = ImageTransformation.getScaledImage(content.desktopbackgroundimg);
    }

    model.backgroundColor = content.backgroundColor ? content.backgroundColor.value : '';
    model.mobileimg = ImageTransformation.getScaledImage(content.mobileimg);
    model.contentAlignment = content.contentAlignment;
    model.headline = content.headline;
    model.description = content.description;
    model.firstBtn = content.firstBtn;
    model.hideFirstBtn = content.hideFirstBtn;
    model.secondBtn = content.secondBtn;
    model.hideSecondBtn = content.hideSecondBtn;
    model.cardImage = ImageTransformation.getScaledImage(content.cardImage);
    model.redirectLink = content.redirectLink || '#';

    return new Template('/experience/components/ckc_assets/nonSlickBanner').render(model).text;
};
