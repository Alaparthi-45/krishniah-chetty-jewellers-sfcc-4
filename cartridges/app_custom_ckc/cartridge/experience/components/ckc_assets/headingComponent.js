'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');

/**
 * Render logic for the storefront.heroBanner component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values.
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;
    model.heading = content.heading || '';
    model.tag = content.tag || 'h2';
    model.description = content.description || '';
    model.customId = content.customId || '';
    model.leftAlignMobile = content.leftAlignMobile || false;

    return new Template('experience/components/ckc_assets/headingComponent').render(model).text;
};
