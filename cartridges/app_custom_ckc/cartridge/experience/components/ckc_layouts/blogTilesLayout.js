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
    model.displayDoYouKnow = content.displayDoYouKnow;
    model.heading = content.heading;
    model.imageDesktop = ImageTransformation.getScaledImage(content.imageDesktop);
    model.imageMobile = content.imageMobile ? ImageTransformation.getScaledImage(content.imageMobile) : model.imageDesktop;
    model.description = content.description;
    model.initialCount = content.initialCount;
    model.loadCount = content.loadCount;
    model.buttonCTAText = content.buttonCTAText ? content.buttonCTAText : 'Load more';

    model.regions.blog.setClassName('blog-tiles-wrapper');
    model.regions.blog.setComponentClassName('blog-tile-component');

    return new Template('experience/components/ckc_layouts/blogTilesLayout').render(model).text;
};
