'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.desktopImage = ImageTransformation.getScaledImage(content.desktopImage ? content.desktopImage : '');
    model.mobileImage = ImageTransformation.getScaledImage(content.desktopImage ? content.desktopImage : '');
    if (content.mobileImage) {
        model.mobileImage = ImageTransformation.getScaledImage(content.mobileImage);
    }
    model.alt = content.alt ? content.alt : null;
    model.imageLink = content.imageLink ? content.imageLink : '#';

    model.title = context.content.textHeadline ? context.content.textHeadline : null;
    model.description = context.content.ITCText;

    // Phone (XS) Configuration
    if (content.xsText) {
        model.xsSettings = {
            xsTextPosition: (content.xsTextPosition || 'center').toLowerCase(),
            xsTextAlign: (content.xsTextAlign || 'middle').toLowerCase()
        };
        model.enableXS = true;
    } else {
        model.enableXS = false;
    }

    // Tablet (SM) Configuration
    if (content.smText) {
        model.smSettings = {
            smTextPosition: (content.smTextPosition || 'center').toLowerCase(),
            smTextAlign: (content.smTextAlign || 'middle').toLowerCase()
        };
        model.enableSM = true;
    } else {
        model.enableSM = false;
    }

    // Desktop (MD) Configuration
    if (content.mdText) {
        model.mdSettings = {
            mdTextPosition: (content.mdTextPosition || 'center').toLowerCase(),
            mdTextAlign: (content.mdTextAlign || 'middle').toLowerCase()
        };
        model.enableMD = true;
    } else {
        model.enableMD = false;
    }

    return new Template('experience/components/ckc_assets/categoryTail').render(model).text;
};
