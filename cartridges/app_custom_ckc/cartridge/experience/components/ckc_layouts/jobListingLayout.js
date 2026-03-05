'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');

/**
 * Renders the job listing layout component.
 *
 * - Sets up region models and load more settings.
 * - Passes data to the jobListingLayout ISML template for rendering.
 *
 * @param {dw.experience.ComponentScriptContext} context - The context containing component and content data.
 * @param {dw.util.HashMap} [modelIn] - Optional existing model to use.
 * @returns {string} Rendered ISML template as text.
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var component = context.component;

    model.regions = PageRenderHelper.getRegionModelRegistry(component);
    model.initialCount = context.content.initialCount || 0;
    model.loadMoreCount = context.content.loadMoreCount || 0;
    model.loadMoreText = context.content.loadMoreText || 'Load More';
    model.componentID = 'joblist-' + component.ID;

    return new Template('experience/components/ckc_layouts/jobListingLayout').render(model).text;
};
