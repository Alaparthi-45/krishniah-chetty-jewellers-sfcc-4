'use strict';

/**
 * Custom product attributes decorator using Object.defineProperty (like quantity.js)
 * @param {Object} object - Product model to decorate
 * @param {dw.catalog.Product} product - API product object
 */
module.exports = function (object, product) {
    Object.defineProperty(object, 'ATS', {
        enumerable: true,
        value: product && product.availabilityModel && product.availabilityModel.inventoryRecord ? product.availabilityModel.inventoryRecord.ATS.value : 0
    });
};
