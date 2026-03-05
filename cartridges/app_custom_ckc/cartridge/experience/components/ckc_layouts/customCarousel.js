
'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');

/**
 * Render logic for storefront.carousel layout.
 * @param {dw.experience.ComponentScriptContext} context The component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();

    model.regions = PageRenderHelper.getRegionModelRegistry(context.component);
    model.customClass = context.content.customClass || '';
    model.id = 'carousel-' + context.component.getID();

    // Pass phone (xs) configuration
    model.xsSettings = {
        slidesToShow: parseFloat(context.content.xsCarouselSlidesToDisplay || '1'),
        slidesToScroll: parseInt(context.content.xsCarouselSlidesToScroll || 1, 10),
        infinite: context.content.xsInfinite || false,
        dots: context.content.xsCarouselIndicators || false,
        arrows: context.content.xsCarouselControls || false,
        arrowsPosition: context.content.xsCarouselControlsPosition || '',
        autoplay: context.content.xsAutoPlayCheckBox || false,
        autoplaySpeed: parseInt(context.content.xsAutoPlaySpeed || 3000, 10),
        centerMode: context.content.xsCenterMode || false
    };

    // Pass tablets (sm) configuration
    model.smSettings = {
        slidesToShow: parseFloat(context.content.smCarouselSlidesToDisplay || '1'),
        slidesToScroll: parseInt(context.content.smCarouselSlidesToScroll || 1, 10),
        infinite: context.content.smInfinite || false,
        dots: context.content.smCarouselIndicators || false,
        arrows: context.content.smCarouselControls || false,
        arrowsPosition: context.content.smCarouselControlsPosition || '',
        autoplay: context.content.smAutoPlayCheckBox || false,
        autoplaySpeed: parseInt(context.content.smAutoPlaySpeed || 3000, 10),
        centerMode: context.content.smCenterMode || false
    };

    // For CKC carousel, use mobile settings up to 1024px (no separate tablet config)
    if (context && context.component && context.component.typeID === 'ckc_layouts.ckcCarousel') {
        model.smSettings = model.xsSettings;
    }

    // Pass desktop (md) configuration
    model.mdSettings = {
        slidesToShow: parseFloat(context.content.mdCarouselSlidesToDisplay || '1'),
        slidesToScroll: parseInt(context.content.mdCarouselSlidesToScroll || 1, 10),
        infinite: context.content.mdInfinite || false,
        dots: context.content.mdCarouselIndicators || false,
        arrows: context.content.mdCarouselControls || false,
        arrowsPosition: context.content.mdCarouselControlsPosition || '',
        autoplay: context.content.mdAutoPlayCheckBox || false,
        autoplaySpeed: parseInt(context.content.mdAutoPlaySpeed || 3000, 10),
        centerMode: context.content.mdCenterMode || false
    };

    return new Template('experience/components/ckc_layouts/customCarousel').render(model).text;
};
