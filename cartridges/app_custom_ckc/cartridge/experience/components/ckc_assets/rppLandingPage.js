'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.yearTitle = content.yearTitle;
    model.title = content.title;
    model.imgdesktop = ImageTransformation.getScaledImage(content.imgdesktop);
    model.imgmobile = ImageTransformation.getScaledImage(content.imgmobile);
    model.titleyear = content.titleyear;
    model.subtitle = content.subtitle;
    model.totalbenefits = content.totalbenefits;

    return new Template('/experience/components/ckc_assets/rppLandingPage').render(model).text;
};
