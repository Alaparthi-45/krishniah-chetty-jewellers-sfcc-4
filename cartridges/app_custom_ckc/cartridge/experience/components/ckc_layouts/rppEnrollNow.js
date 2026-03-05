'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;
    var component = context.component;

    model.enrolldesktopimage = ImageTransformation.getScaledImage(content.enrolldesktopimage);
    model.enrollmobileimage = ImageTransformation.getScaledImage(content.enrollmobileimage);
    model.enrolltitle1 = content.enrolltitle1;
    model.enrolltitle2 = content.enrolltitle2;
    model.enrollsubtitle = content.enrollsubtitle;
    model.viewplanbtn = content.viewplanbtn;
    model.gsrpplandestopimage = ImageTransformation.getScaledImage(content.gsrpplandestopimage);
    model.gsrpplanmobileimage = ImageTransformation.getScaledImage(content.gsrpplanmobileimage);
    model.gsrpplanheading = content.gsrpplanheading;
    model.gsrppplanbtn = content.gsrppplanbtn;
    model.gaapplandestopimage = ImageTransformation.getScaledImage(content.gaapplandestopimage);
    model.gaapplanmobileimage = ImageTransformation.getScaledImage(content.gaapplanmobileimage);
    model.gaapplanheading = content.gaapplanheading;
    model.gaapplanbtn = content.gaapplanbtn;
    model.viewMyPlansLink = content.viewMyPlansLink ? content.viewMyPlansLink : '#';
    model.firstEnrollNowLink = content.firstEnrollNowLink ? content.firstEnrollNowLink : '';
    model.secondEnrollNowLink = content.secondEnrollNowLink ? content.secondEnrollNowLink : '';

    model.regions = PageRenderHelper.getRegionModelRegistry(component);

    return new Template('/experience/components/ckc_layouts/rppEnrollNow').render(model).text;
};
