'use strict';

var Logger = require('dw/system/Logger');
var Resource = require('dw/web/Resource');

/**
 * Helpers for Past Transactions (SAP) transformation.
 */

/**
 * Convert a value into a number, returning 0 when not numeric.
 * @param {*} value - value to convert
 * @returns {number} Parsed number or 0 when NaN
 */
function toNumber(value) {
    var n = parseFloat(value);
    // Avoid global isNaN (eslint no-restricted-globals) and avoid self-compare (eslint no-self-compare).
    return (String(n) === 'NaN') ? 0 : n;
}

/**
 * Check if a value is non-empty after trimming.
 * @param {*} value - any value
 * @returns {boolean} True when value is not null/undefined/blank
 */
function hasText(value) {
    return value !== null && value !== undefined && String(value).replace(/^\s+|\s+$/g, '') !== '';
}

/**
 * Extract a metal purity mapping key from a string.
 * Examples: RGLD916, RSLV925, RPLA950.
 * @param {*} value - raw key/text
 * @returns {string} Mapping key or empty string
 */
function extractMetalPurityKey(value) {
    if (!hasText(value)) {
        return '';
    }

    var text = String(value).toUpperCase();
    var match = text.match(/R[A-Z]{3,4}\d{3}/);
    return match && match[0] ? match[0] : '';
}

/**
 * Read and parse the metal purity mappings site preference.
 * Expected shape: [{"key":"RGLD916","value":"22Kt Gold"}, ...]
 * @returns {Object} Lookup map (KEY -> value)
 */
function getMetalPurityMappingsLookup() {
    var lookup = {};

    try {
        var Site = require('dw/system/Site');
        var prefValue = Site.getCurrent().getCustomPreferenceValue('metalPurityMappings');

        if (!prefValue) {
            return lookup;
        }

        var parsed = null;

        if (typeof prefValue === 'string') {
            parsed = JSON.parse(prefValue);
        } else {
            // Some environments may return non-string objects for text prefs.
            parsed = prefValue;
        }

        if (parsed && parsed instanceof Array) {
            for (var i = 0; i < parsed.length; i++) {
                var entry = parsed[i];
                if (entry && hasText(entry.key) && hasText(entry.value)) {
                    lookup[String(entry.key).toUpperCase()] = String(entry.value);
                }
            }
        }
    } catch (e) {
        // ignore and fallback to empty map
    }

    return lookup;
}

/**
 * Format a date-like value into DD/MM/YYYY.
 * Supports common SAP formats like YYYYMMDD, YYYY-MM-DD, YYYY-MM-DDTHH:mm:ss, DD.MM.YYYY.
 * @param {*} value - date-like value
 * @returns {string} Formatted date or empty string
 */
function formatDateDDMMYYYY(value) {
    if (!hasText(value)) {
        return '';
    }

    var text = String(value);

    // ISO timestamp -> keep date part
    if (text.indexOf('T') > -1) {
        text = text.split('T')[0];
    }

    // YYYYMMDD
    if (/^\d{8}$/.test(text)) {
        return text.substring(6, 8) + '/' + text.substring(4, 6) + '/' + text.substring(0, 4);
    }

    // YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return text.substring(8, 10) + '/' + text.substring(5, 7) + '/' + text.substring(0, 4);
    }

    // DD.MM.YYYY
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(text)) {
        return text.substring(0, 2) + '/' + text.substring(3, 5) + '/' + text.substring(6, 10);
    }

    // Already DD/MM/YYYY
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) {
        return text;
    }

    return '';
}

/**
 * Extract purity from SAP "article" text.
 * Note: Current behavior returns uppercased article text (kept as-is to match existing behavior).
 * @param {string} article - SAP article text
 * @returns {string} Purity token (or normalized article text) or empty string
 */
function extractPurityFromArticle(article) {
    if (!hasText(article)) {
        return '';
    }

    var text = String(article).toUpperCase();
    return text;
}

/**
 * Decide whether a row is the main tile row.
 * @param {Object} tx - transaction row
 * @returns {boolean} True when row should be treated as main
 */
function isMainRow(tx) {
    return tx && hasText(tx.productImage) && toNumber(tx.totalAmount) > 0;
}

/**
 * Resolve showroom/store display name from a store id (site).
 * @param {string} storeId - store identifier (site/store id)
 * @returns {string} Store display name or empty string
 */
function resolveStoreNameFromSite(storeId) {
    if (!hasText(storeId)) {
        return '';
    }

    try {
        var StoreMgr = require('dw/catalog/StoreMgr');
        var store = StoreMgr.getStore(String(storeId));
        if (store) {
            // SFCC Store has getName(), but some environments expose .name.
            if (store.getName) {
                return String(store.getName());
            }
            if (store.name) {
                return String(store.name);
            }
        }
    } catch (e) {
        // ignore and fallback
    }

    return '';
}

/**
 * Normalize SAP ZCUS_BILL_DET response to a plain transactions array.
 * Handles common shapes:
 * - serviceResponse.object is an array with a single element
 * - responseObj.gtBillDet.item is the array
 * - responseObj.gtBillDet can be a single object
 *
 * @param {Object} serviceResponse - result returned by sapHelper.getCustomerBillDetailsCkcj
 * @returns {{transactions: Array<Object>, serviceMessage: string, serviceError: string}} Normalized payload
 */
function extractTransactionsFromSapResponse(serviceResponse) {
    var transactions = [];
    var serviceMessage = '';
    var serviceError = '';

    if (!serviceResponse || !serviceResponse.ok || !serviceResponse.object) {
        serviceError = (serviceResponse && serviceResponse.errorMessage)
            ? serviceResponse.errorMessage
            : 'Unable to fetch transactions';
        return {
            transactions: transactions,
            serviceMessage: serviceMessage,
            serviceError: serviceError
        };
    }

    var responseObj = serviceResponse.object;

    // SAP mock/response is typically an array with a single element
    if (responseObj && responseObj.empty === false && responseObj.length) {
        responseObj = responseObj.length ? responseObj[0] : null;
    }

    if (!responseObj) {
        return {
            transactions: transactions,
            serviceMessage: serviceMessage,
            serviceError: serviceError
        };
    }

    serviceMessage = responseObj.lvMsg || '';

    var billDet = responseObj.gtBillDet || null;
    if (billDet && billDet.item) {
        billDet = billDet.item;
    }

    if (billDet instanceof Array) {
        transactions = billDet;
    } else if (billDet) {
        transactions = [billDet];
    }

    return {
        transactions: transactions,
        serviceMessage: serviceMessage,
        serviceError: serviceError
    };
}

/**
 * Groups rows by salesDocNo and returns tile objects expected by the ISML.
 *
 * Tile rules:
 * - Group key: salesDocNo
 * - Main row: has productImage and totalAmount > 0 (else first row)
 * - Stones: remaining rows
 * - displayArticle: main.article, else first stone with empty metalType+jewelType and non-empty article
 * - purity: derived from first row (excluding main) with empty metalType+jewelType, using article
 * - showroom/storeName: when storeName is present and site/store id is present, resolve storeName via StoreMgr.
 *
 * @param {Array<Object>} rows - raw SAP rows
 * @returns {Array<Object>} Tiles for ISML rendering
 */
function buildTiles(rows) {
    var tiles = [];
    var grouped = {};
    var salesDocNos = [];
    var metalPurityLookup = getMetalPurityMappingsLookup();

    for (var i = 0; i < (rows && rows.length ? rows.length : 0); i++) {
        var row = rows[i] || {};
        var key = row.salesDocNo || 'UNKNOWN';
        if (!grouped[key]) {
            grouped[key] = [];
            salesDocNos.push(key);
        }
        grouped[key].push(row);
    }

    for (var j = 0; j < salesDocNos.length; j++) {
        var salesDocNo = salesDocNos[j];
        var items = grouped[salesDocNo] || [];

        var main = null;
        for (var k = 0; k < items.length; k++) {
            if (isMainRow(items[k])) {
                main = items[k];
                break;
            }
        }

        if (!main && items.length) {
            main = items[0];
        }

        var stones = [];
        for (var m = 0; m < items.length; m++) {
            if (items[m] !== main) {
                stones.push(items[m]);
            }
        }

        // Purity fallback from sub rows
        var purity = '';
        for (var p = 0; p < items.length; p++) {
            if (items[p] !== main
                && !hasText(items[p] && items[p].metalType)
                && !hasText(items[p] && items[p].jewelType)) {
                purity = extractPurityFromArticle(items[p] && items[p].article);
                if (purity) {
                    break;
                }
            }
        }

        if (main && typeof main === 'object') {
            main.purity = purity;
        }

        if (main && typeof main === 'object' && hasText(main.billingDocDate)) {
            main.billingDocDateFormatted = formatDateDDMMYYYY(main.billingDocDate);
        }

        // Normalize date format on all rows in this tile.
        for (var d = 0; d < items.length; d++) {
            var rowWithDate = items[d];
            if (rowWithDate && typeof rowWithDate === 'object' && hasText(rowWithDate.billingDocDate)) {
                rowWithDate.billingDocDateFormatted = formatDateDDMMYYYY(rowWithDate.billingDocDate);
            }
        }

        // Article fallback from sub rows
        var displayArticle = '';
        var purityArticleSource = '';

        if (main && hasText(main.article)) {
            displayArticle = main.article;
        }

        for (var a = 0; a < stones.length; a++) {
            var stoneRow = stones[a] || {};
            if (!hasText(stoneRow.metalType) && !hasText(stoneRow.jewelType) && hasText(stoneRow.article)) {
                if (!hasText(displayArticle)) {
                    displayArticle = stoneRow.article;
                }
                purityArticleSource = stoneRow.article;
                break;
            }
        }

        var articleForPurity = hasText(purityArticleSource) ? purityArticleSource : displayArticle;

        // Prefer mapped purity based on displayArticle (site preference: metalPurityMappings)
        if (main && typeof main === 'object' && hasText(articleForPurity)) {
            var mappedPurity = '';
            var displayArticleKey = String(articleForPurity).toUpperCase();

            if (metalPurityLookup[displayArticleKey]) {
                mappedPurity = metalPurityLookup[displayArticleKey];
            } else {
                var extractedKey = extractMetalPurityKey(articleForPurity);
                if (extractedKey && metalPurityLookup[extractedKey]) {
                    mappedPurity = metalPurityLookup[extractedKey];
                }
            }

            if (mappedPurity) {
                main.purity = mappedPurity;
            }
        }

        // If storeName is not empty then take site and resolve via StoreMgr.
        if (main && !hasText(main.storeName) && hasText(main.site)) {
            var resolvedStoreName = resolveStoreNameFromSite(main.site);
            if (resolvedStoreName) {
                main.storeName = resolvedStoreName;
            }
        }

        tiles.push({
            salesDocNo: salesDocNo,
            main: main,
            stones: stones,
            displayArticle: displayArticle
        });
    }

    return tiles;
}

/**
 * Filter transactions by date range from query parameters.
 * @param {Array<Object>} transactions - List of transactions
 * @param {string} fromDateParam - Start date string (YYYY-MM-DD or similar)
 * @param {string} toDateParam - End date string (YYYY-MM-DD or similar)
 * @returns {Array<Object>} Filtered transactions
 */
function filterTransactionsByDate(transactions, fromDateParam, toDateParam) {
    var logger = Logger.getLogger('fiterrecords-pasttxns', 'Orders');
    var filtered = transactions;
    if (fromDateParam && toDateParam && transactions && transactions.length) {
        try {
            var fromDate = new Date(fromDateParam);
            var toDate = new Date(toDateParam);
            fromDate.setHours(0, 0, 0, 0);
            toDate.setHours(23, 59, 59, 999);

            filtered = transactions.filter(function (t) {
                var rawDate = t.billingDocDate;
                // Support filtering of Tiles (view models) where date is in main.billingDocDate
                if (!rawDate && t.main && t.main.billingDocDate) {
                    rawDate = t.main.billingDocDate;
                }
                if (!rawDate) return false;

                var dStr = String(rawDate);
                var tDate = null;

                // YYYYMMDD
                if (/^\d{8}$/.test(dStr)) {
                    var y = parseInt(dStr.substring(0, 4), 10);
                    var m = parseInt(dStr.substring(4, 6), 10) - 1;
                    var d = parseInt(dStr.substring(6, 8), 10);
                    tDate = new Date(y, m, d);
                } else if (dStr.indexOf('-') > -1) {
                    // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
                    // Take first part if T exists
                    var datePart = dStr.split('T')[0];
                    var parts = datePart.split('-');
                    if (parts.length === 3) {
                        tDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                    }
                }

                if (tDate) {
                    return tDate >= fromDate && tDate <= toDate;
                }
                return false;
            });
        } catch (dateErr) {
            logger.error('filterTransactionsByDate: Error filtering dates: {0}', dateErr.message);
        }
    }
    return filtered;
}

/**
 * Process tiles data for charts (Pie/Donut and Bar).
 * Categorizes products based on jewelType and returns chart data.
 * @param {Array} tiles - Array of tile objects
 * @returns {Object} Chart data object { categories: Array, total: Number }
 */
function processChartData(tiles) {
    // Chart Data Processing
    var categoryCounts = {};
    var totalChartItems = 0;
    var chartDataProcessed = [];

    if (tiles && tiles.length > 0) {
        tiles.forEach(function (tile) {
            if (tile.main && tile.main.jewelType) {
                var type = tile.main.jewelType;
                var category = null;

                if (type === 'DNK') {
                    category = Resource.msg('account.category.neckwear', 'account', null);
                } else if (type === 'DDR') {
                    category = Resource.msg('account.category.earrings', 'account', null);
                } else if (type === 'DVA') {
                    category = Resource.msg('account.category.armwear', 'account', null);
                } else if (type === 'DBO') {
                    category = Resource.msg('account.category.bangles', 'account', null);
                } else if (type === 'DNS') {
                    category = Resource.msg('account.category.nosejewelry', 'account', null);
                } else if (['DPN', 'DCP', 'GCH', 'GPN'].indexOf(type) > -1) {
                    category = Resource.msg('account.category.chains', 'account', null);
                } else if (type === 'GRN') {
                    category = Resource.msg('account.category.rings', 'account', null);
                }

                if (category) {
                    if (!categoryCounts[category]) {
                        categoryCounts[category] = 0;
                    }
                    categoryCounts[category]++;
                    totalChartItems++;
                }
            }
        });
    }

    // Sort categories by count (descending) and take top 5
    var sortedCategories = Object.keys(categoryCounts).map(function (key) {
        return { label: key, count: categoryCounts[key] };
    }).sort(function (a, b) {
        return b.count - a.count;
    }).slice(0, 5);

    sortedCategories.forEach(function (cat) {
        cat.percentage = (cat.count / totalChartItems) * 100;
        chartDataProcessed.push(cat);
    });

    return {
        categories: chartDataProcessed,
        total: totalChartItems
    };
}

module.exports = {
    buildTiles: buildTiles,
    filterTransactionsByDate: filterTransactionsByDate,
    extractTransactionsFromSapResponse: extractTransactionsFromSapResponse,
    formatDateDDMMYYYY: formatDateDDMMYYYY,
    hasText: hasText,
    toNumber: toNumber,
    extractPurityFromArticle: extractPurityFromArticle,
    extractMetalPurityKey: extractMetalPurityKey,
    resolveStoreNameFromSite: resolveStoreNameFromSite,
    processChartData: processChartData
};
