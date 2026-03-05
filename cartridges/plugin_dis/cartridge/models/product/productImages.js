'use strict';

var collections = require('*/cartridge/scripts/util/collections');
var ProductImageDIS = require('*/cartridge/scripts/helpers/ProductImageDIS');

/**
 * @constructor
 * @classdesc Returns images for a given product
 * @param {dw.catalog.Product} product - product to return images for
 * @param {Object} imageConfig - configuration object with image types
 */
function Images(product, imageConfig) {
    imageConfig.types.forEach(function (type) {
        var result = {};
        var firstImage;
        if (imageConfig.quantity === 'single') {
            firstImage = new ProductImageDIS(product, type);
            if (firstImage) {
                result = [{
                    alt: firstImage.getAlt(),
                    url: firstImage.getURL().toString(),
                    hiresUrl: firstImage.image && firstImage.image.absURL.toString(),
                    title: firstImage.getTitle()
                }];
            }
        } else {
            var images = ProductImageDIS.getImages(product, type);
            var masterImage;
            result = collections.map(images, function (image) {
                return {
                    alt: image.getAlt(),
                    url: image.getURL().toString(),
                    hiresUrl: image.image && image.image.absURL.toString(),
                    title: image.getTitle(),
                    masterImage: masterImage
                };
            });
        }
        this[type] = result;
    }, this);
}

module.exports = Images;
