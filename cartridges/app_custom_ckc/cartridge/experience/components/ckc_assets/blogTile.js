'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.blogTitle = content.blogTitle;
    model.date = content.date;
    model.blogImageDesktop = ImageTransformation.getScaledImage(content.blogImageDesktop);
    model.blogImageMobile = content.blogImageMobile ? ImageTransformation.getScaledImage(content.blogImageMobile) : model.blogImageDesktop;
    model.blogImageAltText = content.blogImageAltText;
    model.blogBadges = content.blogBadges;
    model.blogDescription = content.blogDescription;
    model.blogUrl = content.blogUrl ? content.blogUrl : '#';
    model.borderBottomCheckbox = content.borderBottomCheckbox ? content.borderBottomCheckbox : false;

    return new Template('experience/components/ckc_assets/blogTile').render(model).text;
};
