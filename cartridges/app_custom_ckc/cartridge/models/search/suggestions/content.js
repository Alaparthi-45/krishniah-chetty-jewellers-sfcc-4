'use strict';

var URLUtils = require('dw/web/URLUtils');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');

/**
 * Converts GMT date to IST by adding offset
 * @param {Object} offsetObj - Object with fields like { HOUR: 5, MINUTE: 30 }
 * @param {Date} date - The GMT date to convert
 * @returns {string} formatted IST date in 'yyyy-MM-dd_HH-mm-ss' format
 */
function convertGMTtoISTDate(offsetObj, date) {
    var calendar = new Calendar(date);

    if (offsetObj) {
        Object.keys(offsetObj).forEach(function (offsetField) {
            var offsetValue = offsetObj[offsetField];
            calendar.add(offsetField, offsetValue);
        });
    }

    var formattedDate = StringUtils.formatCalendar(calendar, 'dd/MM/yyyy');
    return formattedDate;
}

/**
 * @constructor
 * @classdesc ContentSuggestions class
 *
 * @param {dw.suggest.SuggestModel} suggestions - Suggest Model
 * @param {number} maxItems - Maximum number of content items to retrieve
 */
function ContentSuggestions(suggestions, maxItems) {
    this.contents = [];

    if (!suggestions.contentSuggestions) {
        this.available = false;
        return;
    }

    var contentSuggestions = suggestions.contentSuggestions;
    var iter = contentSuggestions.suggestedContent;

    this.available = contentSuggestions.hasSuggestions();
    // eslint-disable-next-line no-plusplus
    for (var i = 0; i < maxItems; i++) {
        var content;

        if (iter.hasNext()) {
            content = iter.next().content;
            // overridden for format and display the date on the Search Suggestion page.
            var gmtDate = new Date(content.creationDate);
            const offsetObj = {};
            offsetObj[Calendar.HOUR] = 5;
            offsetObj[Calendar.MINUTE] = 30;
            var istFormattedDate = convertGMTtoISTDate(offsetObj, gmtDate);
            this.contents.push({
                name: content.name,
                date: istFormattedDate,
                url: URLUtils.url('Page-Show', 'cid', content.ID)
            });
        }
    }
}

module.exports = ContentSuggestions;
