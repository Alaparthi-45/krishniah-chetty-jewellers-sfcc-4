'use strict';

var URLUtils = require('dw/web/URLUtils');
var preferences = require('*/cartridge/config/preferences');
var ACTION_ENDPOINT = preferences.suggestionsActionEnpoint ? preferences.suggestionsActionEnpoint : 'Product-Show';
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Get Image URL
 *
 * @param {dw.catalog.Product} product - Suggested product
 * @return {string} - Image URL
 */
function getImageUrl(product) {
    var productFactory = require('*/cartridge/scripts/factories/product');
    var imageProduct = product.ID;
    var factoryProduct = productFactory.get({ pid: imageProduct, pview: 'tile' });

    return factoryProduct.images && factoryProduct.images.medium && factoryProduct.images.medium.length && factoryProduct.images.medium[0].url ? factoryProduct.images.medium[0].url : '';
}

/**
 * Compile a list of relevant suggested products
 *
 * @param {dw.util.Iterator.<dw.suggest.SuggestedProduct>} suggestedProducts - Iterator to retrieve
 *                                                                             SuggestedProducts
 *  @param {number} maxItems - Maximum number of products to retrieve
 * @return {Object[]} - Array of suggested products
 */
function getProducts(suggestedProducts, maxItems) {
    var product = null;
    var products = [];
    var productTag = preferenceHelper.getCustomPreference('productTag');
    // eslint-disable-next-line no-plusplus
    for (var i = 0; i < maxItems; i++) {
        if (suggestedProducts.hasNext()) {
            product = suggestedProducts.next().productSearchHit.product;
            // Override is used to filter and display only products with the "trending" badge
            var productTags = ('productTag' in product.custom && product.custom.productTag) ? product.custom.productTag : null;
            if (productTags && productTags.length > 0) {
                // eslint-disable-next-line no-plusplus
                for (var j = 0; j < productTags.length; j++) {
                    if (productTags[j].value === productTag) {
                        products.push({
                            name: product.name,
                            imageUrl: getImageUrl(product),
                            productTag: productTags[j],
                            url: URLUtils.url(ACTION_ENDPOINT, 'pid', product.ID)
                        });
                    }
                }
            }
        }
    }

    return products;
}

/**
 * @typedef SuggestedPhrase
 * @type Object
 * @property {boolean} exactMatch - Whether suggested phrase is an exact match
 * @property {string} value - Suggested search phrase
 */

/**
 * Compile a list of relevant suggested phrases
 *
 * @param {dw.util.Iterator.<dw.suggest.SuggestedPhrase>} suggestedPhrases - Iterator to retrieve
 *                                                                           SuggestedPhrases
 * @param {number} maxItems - Maximum number of phrases to retrieve
 * @return {SuggestedPhrase[]} - Array of suggested phrases
 */
function getPhrases(suggestedPhrases, maxItems) {
    var phrase = null;
    var phrases = [];
    // eslint-disable-next-line no-plusplus
    for (var i = 0; i < maxItems; i++) {
        if (suggestedPhrases.hasNext()) {
            phrase = suggestedPhrases.next();
            phrases.push({
                exactMatch: phrase.exactMatch,
                value: phrase.phrase
            });
        }
    }

    return phrases;
}

/**
 * @constructor
 * @classdesc ProductSuggestions class
 *
 * @param {dw.suggest.SuggestModel} suggestions - Suggest Model
 * @param {number} maxItems - Maximum number of items to retrieve
 */
function ProductSuggestions(suggestions, maxItems) {
    // Temporarily-commit use for Demo Purposes
    var productSuggestions = suggestions.productSuggestions;

    if (!productSuggestions) {
        this.available = false;
        this.phrases = [];
        this.products = [];
        return;
    }

    var searchPhrasesSuggestions = productSuggestions.searchPhraseSuggestions;

    this.available = productSuggestions.hasSuggestions();
    this.phrases = getPhrases(searchPhrasesSuggestions.suggestedPhrases, maxItems);
    this.products = getProducts(productSuggestions.suggestedProducts, maxItems);
}

module.exports = ProductSuggestions;
