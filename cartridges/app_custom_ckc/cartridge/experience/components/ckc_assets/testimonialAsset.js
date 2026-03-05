'use strict';

var Template = require('dw/util/Template');
var HashMap = require('dw/util/HashMap');
var ImageTransformation = require('*/cartridge/experience/utilities/ImageTransformation.js');

module.exports.render = function (context, modelIn) {
    var model = modelIn || new HashMap();
    var content = context.content;

    if (content.image) {
        model.image = ImageTransformation.getScaledImage(content.image);
    }

    model.userName = content.userName;
    model.userReview = content.userReview;
    model.reviewTimestamp = content.reviewTimestamp;
    model.displayReverse = content.displayReverse;
    model.separateImageAndContent = content.separateImageAndContent;
    model.stars = content.stars || 5;

    var videoId = content.videoId || '';

    if (videoId && videoId.trim() !== '') {
        model.customVideo = videoId;
    } else if (content.customVideoUploader && content.customVideoUploader.URL) {
        model.customVideo = content.customVideoUploader.URL;
    } else {
        model.customVideo = null;
    }

    model.muteEnabled = content.muteEnabled;
    model.loopEnabled = content.loopEnabled;

    return new Template('experience/components/ckc_assets/testimonialAsset').render(model).text;
};
