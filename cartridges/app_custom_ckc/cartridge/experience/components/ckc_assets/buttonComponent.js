'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');

/**
 * Render logic for the storefront.button component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.buttonName = content.buttonName || null;
    model.buttonLink = content.buttonLink || '#';
    model.buttonStyling = content.buttonStyling;

    return new Template('experience/components/ckc_assets/buttonComponent').render(model).text;
};
