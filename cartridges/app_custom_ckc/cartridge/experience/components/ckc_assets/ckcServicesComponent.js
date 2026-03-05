'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.tile = content.tile;
    model.tileDescription = content.tileDescription;
    model.alttext = content.alttext;
    model.heading1 = content.heading1;
    model.headingDescription1 = content.headingDescription1;
    model.heading2 = content.heading2;
    model.headingDescription2 = content.headingDescription2;
    model.heading3 = content.heading3;
    model.headingDescription3 = content.headingDescription3;
    model.firsticon = ImageTransformation.getScaledImage(content.firsticon);
    model.secondicon = ImageTransformation.getScaledImage(content.secondicon);
    model.thirdicon = ImageTransformation.getScaledImage(content.thirdicon);
    model.desktopimage = ImageTransformation.getScaledImage(content.desktopimage);
    model.mobimage = content.mobimage ? ImageTransformation.getScaledImage(content.mobimage) : model.mobimage;

    return new Template('experience/components/ckc_assets/ckcServicesComponent').render(model).text;
};
