'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;
    var component = context.component;

    model.tabSectionTitle = content.tabSectionTitle || '';
    model.useSVGHeadings = content.useSVGHeadings === true;

    var headingPairs = content.tabOneHeading.split(',').map(item => {
        var parts = item.trim().split('::');
        return {
            desktop: parts[0],
            mobile: parts[1] || parts[0]
        };
    });
    model.headings = headingPairs;

    model.svgWidths = (content.svgWidths || '').split(',').map(w => w.trim());
    model.svgHeights = (content.svgHeights || '').split(',').map(h => h.trim());
    model.svgWidthsMobile = (content.svgWidthsMobile || '').split(',').map(w => w.trim());
    model.svgHeightsMobile = (content.svgHeightsMobile || '').split(',').map(h => h.trim());

    var headingAnchor = model.tabSectionTitle.toLowerCase().replace(/ /g, '-');
    model.headingAnchor = headingAnchor;

    model.regions = PageRenderHelper.getRegionModelRegistry(component);
    model.regions.tabs.setClassName('tab-content clp-layout');
    model.renderSize = parseInt(model.regions.tabs.region.size, 10);

    for (var i = 0; i < model.renderSize; i += 1) {
        var className = i === 0 ? 'tab-pane fade show active' : 'tab-pane fade';
        model.regions.tabs.setComponentClassName(className);
        model.regions.tabs.setComponentAttribute('id', headingAnchor + (i + 1), { position: i });
    }

    if (content.hide) {
        var componentAttributes = context.componentRenderSettings.getAttributes();
        var componentClass = componentAttributes.get('class') || '';
        componentAttributes.put('class', componentClass + ' d-none');
        context.componentRenderSettings.setAttributes(componentAttributes);
        return '';
    }

    return new Template('experience/components/ckc_layouts/tabStructureLayout').render(model).text;
};
