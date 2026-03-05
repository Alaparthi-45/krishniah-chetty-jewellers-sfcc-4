'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

/**
 * Render logic for storefront.imageAndTextCard component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
 * @returns {string} The markup to be displayed
 */

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.desktopImg = ImageTransformation.getScaledImage(content.desktopImg ? content.desktopImg : '');
    if (content.mobileImg) {
        model.mobileImg = ImageTransformation.getScaledImage(content.mobileImg);
    } else {
        model.mobileImg = ImageTransformation.getScaledImage(content.desktopImg ? content.desktopImg : '');
    }
    model.imageLoad = content.imageLoad || null;
    model.container = content.container || false;
    model.imgAltText = content.altText || '';
    model.secondImage = content.secondImage || false;
    if (content.secondImage) {
        model.desktopImg2 = ImageTransformation.getScaledImage(content.desktopImg2 ? content.desktopImg2 : '');
        if (content.mobileImg2) {
            model.mobileImg2 = ImageTransformation.getScaledImage(content.mobileImg2);
        } else {
            model.mobileImg2 = ImageTransformation.getScaledImage(content.desktopImg2 ? content.desktopImg2 : '');
        }
        model.imageLoad2 = content.imageLoad2 || null;
        model.imgAltText2 = content.altText2 || '';
    }
    model.articleHeading = content.articleHeading || '';
    model.articleDescription = content.articleDescription || '';
    model.reverseArticleCard = content.reverseArticleCard || false;
    model.applyBorders = content.applyBorders || false;

    return new Template('experience/components/ckc_assets/articalCardWithImg').render(model).text;
};
