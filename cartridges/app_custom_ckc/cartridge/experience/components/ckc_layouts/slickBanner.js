'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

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

    model.regions = PageRenderHelper.getRegionModelRegistry(context.component);
    model.backgroundimage = ImageTransformation.getScaledImage(content.backgroundimage);
    model.primarycontent = content.primarycontent;
    model.secondarycontent = content.secondarycontent;
    model.primarybtn = content.primarybtn;
    model.secondarybtn = content.secondarybtn;
    model.redirectLnk = content.redirectLnk || '#';

    model.regions.slickImagetxt.setClassName('main-slider');
    model.regions.slickImagetxt.setComponentClassName('sub-slider h-100');

    return new Template('experience/components/ckc_layouts/slickBanner').render(model).text;
};
