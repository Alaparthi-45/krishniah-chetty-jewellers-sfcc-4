'use strict';

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
/**
 * Filters and returns only the trending products from a list of product objects.
 * Each product object is expected to have a `productSearchHit.product.custom.productTag`
 * field, which should be an array of tag objects. If any tag's value is `'trendingProducts'`,
 * the product is included in the result.
 * @param {Array|Object} productsArray - The array or object containing product entries.
 *        If an object is passed, its values will be normalized to an array.
 * @returns {Array<Object>} Array of objects each containing:
 *          - {string} productID - The product ID.
 *          - {dw.catalog.ProductSearchHit} productSearchHit - The product search hit object.
 */
function getSpecifiedSuggestionProducts(productsArray) {
    var productTag = preferenceHelper.getCustomPreference('productTag');
    var specifiedSuggestionProducts = [];
    var normalizedProducts = Array.isArray(productsArray) ? productsArray : Object.values(productsArray);
    normalizedProducts.forEach(function (productObj) {
        var productHit = productObj.productSearchHit;
        var represented = productHit && productHit.product && productHit.product.custom.productTag;
        if (represented && represented.length > 0) {
            // eslint-disable-next-line no-plusplus
            for (var i = 0; i < represented.length; i++) {
                if (represented[i].value === productTag) {
                    specifiedSuggestionProducts.push({
                        productID: productHit ? productHit.productID : '',
                        productSearchHit: productHit
                    });
                }
            }
        }
    });
    return specifiedSuggestionProducts;
}

module.exports = {
    getSpecifiedSuggestionProducts: getSpecifiedSuggestionProducts
};
