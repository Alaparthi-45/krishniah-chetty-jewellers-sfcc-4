'use strict';

var customCarousel = require('*/cartridge/experience/components/ckc_layouts/customCarousel.js');

/**
 * Render logic for CKC slick carousel layout.
 * Delegates to the existing customCarousel renderer so that
 * all slick behavior and decimal slide handling are reused.
 *
 * @param {dw.experience.ComponentScriptContext} context The component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge.
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    return customCarousel.render(context, modelIn);
};
