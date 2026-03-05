'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var Logger = require('dw/system/Logger');

/**
 * Render logic for the storefront.heroBanner component.
 * @param {dw.experience.ComponentScriptContext} context The Component script context object.
 * @param {dw.util.Map} [modelIn] Additional model values.
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    try {
        if (content.videoIdDesktopCustom && content.videoIdDesktopCustom.trim() !== '') {
            model.customDesktopVideo = content.videoIdDesktopCustom;
        } else if (content.customVideoUploaderDesktop && content.customVideoUploaderDesktop.URL) {
            model.customDesktopVideo = content.customVideoUploaderDesktop.URL;
        } else {
            model.customDesktopVideo = '';
        }

        if (content.videoIdMobileCustom && content.videoIdMobileCustom.trim() !== '') {
            model.customMobileVideo = content.videoIdMobileCustom;
        } else if (content.customVideoUploaderMobile && content.customVideoUploaderMobile.URL) {
            model.customMobileVideo = content.customVideoUploaderMobile.URL;
        } else {
            model.customMobileVideo = '';
        }

        model.loop = content.loop ? 1 : 0;
        model.autoPlay = content.autoplay ? 1 : 0;
        model.videowidthMobile = content.videowidthMobile;
        model.videowidthDesktop = content.videowidthDesktop;
    } catch (e) {
        Logger.error(`Custom Video Component Error: ${e.message}`);
    }

    return new Template('experience/components/ckc_assets/customvideocomponent').render(model).text;
};
