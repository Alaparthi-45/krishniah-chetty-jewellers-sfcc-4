'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper');

/**
 * Renders a container layout with a single region.
 *
 * @param {dw.experience.PageScriptContext} context The page script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var component = context.component;

    var isDesktop = component.getAttribute('isContainerDesktop');
    var isMobile = component.getAttribute('isContainerMobile');

    var containerClass = 'container';

    if (isDesktop && isMobile) {
        containerClass = 'container';
    } else if (isDesktop && !isMobile) {
        containerClass = 'container-lg';
    }

    model.containerClass = containerClass;

    // Get child regions
    model.regions = PageRenderHelper.getRegionModelRegistry(component);

    return new Template('experience/components/ckc_layouts/containerLayout').render(model).text;
};
