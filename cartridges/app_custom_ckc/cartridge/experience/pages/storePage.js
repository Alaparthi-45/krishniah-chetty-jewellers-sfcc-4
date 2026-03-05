'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var PageRenderHelper = require('*/cartridge/experience/utilities/PageRenderHelper.js');
var URLUtils = require('dw/web/URLUtils');

/**
 * Render logic for the storepage.
 *
 * @param {dw.experience.PageScriptContext} context The page script context object.
 * @param {dw.util.Map} [modelIn] Additional model values created by another cartridge. This will not be passed in by Commcerce Cloud Plattform.
 *
 * @returns {string} The markup to be displayed
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    // Metadata similar to that used by regular SFRA pages
    // Similar to /cartridges/modules/server/route.js getPageMetadata
    model.action = '.'; // Relative URL to the current page

    var page = context.page;
    model.page = page;
    model.content = context.content;

    // automatically register configured regions
    model.regions = PageRenderHelper.getRegionModelRegistry(page);
    if (page.ID === 'homepage') {
        model.action = 'Home-Show';
        model.canonicalUrl = URLUtils.home();
    } else {
        var clpURL = URLUtils.abs('Page-Show', 'cid', page.ID);
        model.canonicalUrl = clpURL;
    }

    if (PageRenderHelper.isInEditMode()) {
        var HookManager = require('dw/system/HookMgr');
        HookManager.callHook('app.experience.editmode', 'editmode');
        model.resetEditPDMode = true;
    }

    model.CurrentPageMetaData = PageRenderHelper.getPageMetaData(page);

    // no pagecache setting here, this is dynamically determined by the components used within the page

    // render the page
    return new Template('experience/pages/storePage').render(model).text;
};
