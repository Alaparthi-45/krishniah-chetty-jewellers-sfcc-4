'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');

/**
 * Renders the job listing card component.
 *
 * - Retrieves content fields and adds them to the model.
 * - Passes the model to the jobListingCard ISML template for rendering.
 *
 * @param {dw.experience.ComponentScriptContext} context - The context containing content data.
 * @param {dw.util.HashMap} [modelIn] - Optional existing model to populate.
 * @returns {string} Rendered ISML template as text.
 */
module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    model.heading = content.heading || '';
    model.description = content.description || '';
    model.labelText = content.labelText || '';
    model.belowText = content.belowText || '';
    model.navigationLink = content.navigationLink || '#';
    model.customId = content.customId || '';

    return new Template('experience/components/ckc_assets/jobListingCard').render(model).text;
};
