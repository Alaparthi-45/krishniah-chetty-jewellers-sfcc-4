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

    model.imgdesktop = ImageTransformation.getScaledImage(content.imgdesktop);
    model.imgmobile = ImageTransformation.getScaledImage(content.imgmobile);
    model.textslick = content.textslick;
    model.redirectLnk = content.redirectLnk || '#';

    return new Template('/experience/components/ckc_assets/slickImageText').render(model).text;
};
