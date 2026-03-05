'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.blogPageBannerImageDesktop = ImageTransformation.getScaledImage(content.blogPageBannerImageDesktop);
    model.blogPageBannerImageMobile = content.blogPageBannerImageMobile ? ImageTransformation.getScaledImage(content.blogPageBannerImageMobile) : model.blogPageBannerImageDesktop;
    model.blogPageBannerImageAltText = content.blogPageBannerImageAltText;
    model.blogPageBannerBadges = content.blogPageBannerBadges;
    model.blogPageButtonCTAText = content.blogPageButtonCTAText;
    model.blogPageButtonCTALink = content.blogPageButtonCTALink ? content.blogPageButtonCTALink : '#';

    return new Template('experience/components/ckc_assets/blogPageBanner').render(model).text;
};
