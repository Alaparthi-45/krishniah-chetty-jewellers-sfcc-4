'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    var imageUrl = '';
    if (content.image) {
        var imageObj = ImageTransformation.getScaledImage(content.image);
        if (imageObj && imageObj.src && imageObj.src.desktop) {
            imageUrl = imageObj.src.desktop;
        }
    }

    model.imageUrl = imageUrl;
    model.backgroundColor = content.backgroundColor ? 'background-color:' + content.backgroundColor.value : '';
    model.description = content.description || '';
    var descriptionStyles = [];
    if (content.descriptionMaxWidth) {
        descriptionStyles.push('max-width:' + content.descriptionMaxWidth + 'px;margin: 0 auto');
    }
    if (content.descriptionFontWeight) {
        descriptionStyles.push('font-weight:' + content.descriptionFontWeight);
    }
    model.descriptionStyle = descriptionStyles.join(';');
    model.heading = content.heading || '';
    model.reverse = content.reverse || false;
    model.bottomMargin = content.bottomMargin ? 'margin-bottom:' + content.bottomMargin + ';' : '';
    return new Template('experience/components/ckc_assets/dividerImage').render(model).text;
};
