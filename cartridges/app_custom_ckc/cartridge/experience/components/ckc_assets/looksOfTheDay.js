'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.sectionTitle = content.sectionTitle;
    model.subtitle = content.subtitle;
    model.bannerImageDesktop = ImageTransformation.getScaledImage(content.bannerImageDesktop);
    model.bannerImageMobile = ImageTransformation.getScaledImage(content.bannerImageMobile);
    model.bannerBadges = content.bannerBadges;
    model.bannerCTAText = content.bannerCTAText;
    model.bannerCTALink = content.bannerCTALink;
    model.rightSectionTitle = content.rightSectionTitle;
    model.rightSectionCTAText = content.rightSectionCTAText;
    model.rightSectionCTALink = content.rightSectionCTALink;
    model.productIDs = content.productIDs;

    return new Template('experience/components/ckc_assets/looksOfTheDay').render(model).text;
};
