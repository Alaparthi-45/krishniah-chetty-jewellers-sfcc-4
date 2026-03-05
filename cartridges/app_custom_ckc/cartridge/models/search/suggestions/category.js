'use strict';

var base = module.superModule;

/**
 * @constructor
 * @classdesc Custom CategorySuggestions class
 *
 * @param {dw.suggest.SuggestModel} suggestions - Suggest Model
 * @param {number} maxItems - Maximum number of categories to retrieve
 */
function CategorySuggestions(suggestions, maxItems) {
    base.call(this, suggestions, maxItems);
    // Filter out categories whose parent is root
    if (this.categories && this.categories.length) {
        this.categories = this.categories.filter(function (category) {
            return category.parentID && category.parentID.toLowerCase() !== 'root';
        });
    }
}

module.exports = CategorySuggestions;
