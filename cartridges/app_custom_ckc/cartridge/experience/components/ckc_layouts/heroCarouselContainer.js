'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var carouselBuilder = require('*/cartridge/scripts/experience/utilities/carouselBuilder.js');

/**
 * Render logic for storefront.carousel layout.
 * @param {dw.experience.ComponentScriptContext} context The component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commcerce Cloud Plattform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model = carouselBuilder.init(model, context);
    model.delayTimer = content.delayTimer ? content.delayTimer : '';
    model.autoScroll = content.autoScroll;

    return new Template('experience/components/ckc_layouts/heroCarouselContainer').render(model).text;
};
