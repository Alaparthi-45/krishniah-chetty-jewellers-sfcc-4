'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;
    var component = context.component;

    model.tabSectionTitle = content.tabSectionTitle || '';
    var headingPairs = content.tabOneHeading.split(',').map(item => item.trim());

    model.headings = headingPairs;

    var headingAnchor = model.tabSectionTitle.toLowerCase().replace(/ /g, '-');
    model.headingAnchor = headingAnchor;

    model.regions = PageRenderHelper.getRegionModelRegistry(component);
    model.regions.tabs.setClassName('tab-content timeline-content-layout');
    model.renderSize = parseInt(model.regions.tabs.region.size, 10);

    for (var i = 0; i < model.renderSize; i += 1) {
        var className = i === 0 ? 'tab-pane fade show active' : 'tab-pane fade';
        model.regions.tabs.setComponentClassName(className);
        model.regions.tabs.setComponentAttribute('id', headingAnchor + (i + 1), { position: i });
    }

    return new Template('experience/components/ckc_layouts/verticalTabStructureLayout').render(model).text;
};
