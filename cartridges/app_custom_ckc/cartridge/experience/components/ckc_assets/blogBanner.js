'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.blogTitle = content.blogTitle;
    model.date = content.date;
    model.bannerImageDesktop = ImageTransformation.getScaledImage(content.bannerImageDesktop);
    model.bannerImageMobile = content.bannerImageMobile ? ImageTransformation.getScaledImage(content.bannerImageMobile) : model.bannerImageDesktop;
    model.bannerImageAltText = content.bannerImageAltText;
    model.bannerBadges = content.bannerBadges;
    model.buttonCTAText = content.buttonCTAText;
    model.buttonCTALink = content.buttonCTALink ? content.buttonCTALink : '#';

    return new Template('experience/components/ckc_assets/blogBanner').render(model).text;
};
