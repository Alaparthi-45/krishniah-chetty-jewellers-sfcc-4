'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

/**
 * Render logic for the storefront.popularCategories.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commerce Cloud Platform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;
    model.desktopImage = ImageTransformation.getScaledImage(content.desktopImage ? content.desktopImage : '');
    model.mobileImage = ImageTransformation.getScaledImage(content.desktopImage ? content.desktopImage : '');
    if (content.mobileImage) {
        model.mobileImage = ImageTransformation.getScaledImage(content.mobileImage);
    }
    model.alt = content.alt;
    model.heading = content.heading || '';
    model.subHeadingOne = content.subHeadingOne || '';
    model.subHeadingTwo = content.subHeadingTwo || '';
    model.subHeadingThree = content.subHeadingThree || '';
    model.subHeadingFour = content.subHeadingFour || '';
    model.descriptionOne = content.descriptionOne || '';
    model.descriptionTwo = content.descriptionTwo || '';
    model.descriptionThree = content.descriptionThree || '';
    model.descriptionFour = content.descriptionFour || '';
    model.isServiceAppointmentOne = content.isServiceAppointmentOne || false;
    model.isServiceAppointmentTwo = content.isServiceAppointmentTwo || false;
    model.isServiceAppointmentThree = content.isServiceAppointmentThree || false;
    model.isServiceAppointmentFour = content.isServiceAppointmentFour || false;
    model.urlOne = content.urlOne || null;
    model.urlTwo = content.urlTwo || null;
    model.urlThree = content.urlThree || null;
    model.urlFour = content.urlFour || null;
    model.buttonName = content.buttonName || null;
    model.backgroundColor = content.backgroundColor ? 'background-color:' + content.backgroundColor.value : '';
    model.imageLink = content.servicesImageLink || null;

    return new Template('experience/components/ckc_assets/serviceAsset').render(model).text;
};
