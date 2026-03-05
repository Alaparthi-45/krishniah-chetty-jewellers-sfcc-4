'use strict';

var CacheMgr = require('dw/system/CacheMgr');
var Logger = require('dw/system/Logger');
var URLUtils = require('dw/web/URLUtils');

var authService = require('~/cartridge/scripts/services/authService');
var productFeedService = require('~/cartridge/scripts/services/productFeedService');
var FILTERS = require('~/cartridge/config/diamondFeedFilters.json');
var moneyHelpers = require('~/cartridge/scripts/helpers/moneyHelpers');

var CACHE_ID = 'DiamondAPITokenCache';
var TOKEN_KEY = 'DiamondToken';

/* ---------------------------------- */
/* Token Handling                     */
/* ---------------------------------- */

/**
 * Gets or refreshes the authentication token from cache or service
 * @param {boolean} [forceRefresh] - Force refresh of token
 * @returns {string} The authentication token
 */
function getToken(forceRefresh) {
    var cache = CacheMgr.getCache(CACHE_ID);
    var token = cache.get(TOKEN_KEY);

    if (!token || forceRefresh) {
        token = authService.getAuthToken();
        if (token) {
            cache.put(TOKEN_KEY, token);
        }
    }

    return token;
}

/* ---------------------------------- */
/* Utility Helpers                    */
/* ---------------------------------- */

/**
 * Safely converts a value to string, handling arrays, objects, and primitive types
 * @param {*} value - The value to convert
 * @returns {string} The string representation of the value
 */
function safeToString(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.length ? safeToString(value[0]) : '';

    if (typeof value === 'object') {
        if (typeof value.toArray === 'function') {
            var arr = value.toArray();
            return arr && arr.length ? safeToString(arr[0]) : '';
        }
        if (typeof value.iterator === 'function') {
            var it = value.iterator();
            return it && it.hasNext() ? safeToString(it.next()) : '';
        }
        if (typeof value.get === 'function' && typeof value.size === 'function') {
            return value.size() > 0 ? safeToString(value.get(0)) : '';
        }
    }

    return String(value);
}

/**
 * Converts a value to an array of strings, splitting comma-separated values
 * @param {*} value - The value to convert
 * @returns {string[]} Array of string values
 */
function toStringArray(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value.map(safeToString).filter(Boolean);

    return safeToString(value)
        .split(',')
        .map(function (v) { return v.trim(); })
        .filter(Boolean);
}

/**
 * Creates a canonical param object:
 * - Multi-select filters → arrays
 * - cmin/cmax → scalar strings
 * @param {Object} rawParams - Raw query parameters
 * @returns {Object} Normalized parameters object
 */
function normalizeParams(rawParams) {
    var normalized = {};

    Object.keys(rawParams || {}).forEach(function (key) {
        if (key === 'cmin' || key === 'cmax') {
            normalized[key] = safeToString(rawParams[key]);
        } else {
            normalized[key] = toStringArray(rawParams[key]);
        }
    });

    return normalized;
}

/* ---------------------------------- */
/* URL Builder                        */
/* ---------------------------------- */

/**
 * Builds a URL with relaxed filter parameters (removes specified filter/value)
 * @param {Object} params - Current parameters
 * @param {string} filterId - Filter ID to remove or modify
 * @param {string} valueToRemove - Value to remove from filter
 * @returns {string} Generated URL
 */
function buildRelaxedURL(params, filterId, valueToRemove) {
    var newParams = Object.assign({}, params);

    delete newParams.token;
    delete newParams.csrf_token;
    delete newParams.page;

    if (filterId === 'cmin' || filterId === 'cmax') {
        delete newParams.cmin;
        delete newParams.cmax;
    } else if (newParams[filterId]) {
        var values = toStringArray(newParams[filterId])
            .filter(function (val) {
                return val !== valueToRemove;
            });

        if (values.length) {
            newParams[filterId] = values.join(',');
        } else {
            delete newParams[filterId];
        }
    }

    // Build URL with remaining parameters
    var urlArgs = ['CustomPLP-Show'];
    Object.keys(newParams).forEach(function (key) {
        urlArgs.push(key);
        urlArgs.push(newParams[key]);
    });

    return URLUtils.url.apply(URLUtils, urlArgs).toString();
}

/* ---------------------------------- */
/* Refinement Builder                 */
/* ---------------------------------- */

/**
 * Builds refinements array from filters and API data
 * @param {Object} params - Current filter parameters
 * @param {Object} feedData - Aggregated feed data from API
 * @returns {Object[]} Array of refinement objects
 */
function buildRefinements(params, feedData) {
    var refinements = [];

    /* -------- Static Filters -------- */
    FILTERS.forEach(function (filter) {
        var selectedValues = params[filter.id] || [];

        var values = (filter.values || []).map(function (val) {
            var strVal = safeToString(val);
            return {
                value: strVal,
                displayValue: strVal,
                selected: selectedValues.includes(strVal),
                url: buildRelaxedURL(params, filter.id, strVal)
            };
        });

        if (values.length) {
            var selectedRefCount = values.filter(function (v) { return v.selected; }).length;
            refinements.push({
                id: filter.id,
                displayName: filter.displayName || filter.label || filter.id,
                isRefinement: true,
                values: values,
                selectedRefCount: selectedRefCount
            });
        }
    });

    /* -------- Dynamic API Filters -------- */
    (feedData.refinementsFromAPI || []).forEach(function (apiFilter) {
        var selectedValues = params[apiFilter.id] || [];

        var values = (apiFilter.values || []).map(function (val) {
            var strVal = safeToString(val);
            return {
                value: strVal,
                displayValue: strVal,
                selected: selectedValues.includes(strVal),
                url: buildRelaxedURL(params, apiFilter.id, strVal)
            };
        });

        if (values.length) {
            var selectedRefCount = values.filter(function (v) { return v.selected; }).length;
            refinements.push({
                id: apiFilter.id,
                displayName: apiFilter.label || apiFilter.id,
                isRefinement: true,
                values: values,
                selectedRefCount: selectedRefCount
            });
        }
    });

    /* -------- Carat Range -------- */
    var minCarat = params.cmin || '';
    var maxCarat = params.cmax || '';

    var caratValues = [];
    var selectedCaratCount = 0;

    if (minCarat || maxCarat) {
        var displayRange = '';
        var minCaratFormatted = minCarat ? parseFloat(minCarat).toFixed(2) : '';
        var maxCaratFormatted = maxCarat ? parseFloat(maxCarat).toFixed(2) : '';

        if (minCarat && maxCarat) {
            var minVal = parseFloat(minCarat);
            var maxVal = parseFloat(maxCarat);
            if (minVal > maxVal) {
                var temp = minVal;
                minVal = maxVal;
                maxVal = temp;
                minCaratFormatted = minVal.toFixed(2);
                maxCaratFormatted = maxVal.toFixed(2);
            }
            displayRange = minCaratFormatted + ' - ' + maxCaratFormatted;
        } else if (minCarat) {
            displayRange = minCaratFormatted + ' +';
        } else {
            displayRange = 'Up to ' + maxCaratFormatted;
        }

        caratValues.push({
            value: displayRange,
            displayValue: displayRange,
            selected: true,
            url: buildRelaxedURL(params, 'cmin', minCarat)
        });
        selectedCaratCount = 1;
    }

    refinements.unshift({
        id: 'carat',
        displayName: 'Carat',
        isRefinement: true,
        isRange: true,
        min: minCarat,
        max: maxCarat,
        values: caratValues,
        selectedRefCount: selectedCaratCount
    });

    return refinements;
}

/* ---------------------------------- */
/* Main Search                        */
/* ---------------------------------- */

/**
 * Main search function that fetches products from API and builds search results
 * @param {Object} rawParams - Raw query parameters from request
 * @returns {Object} Search result object with products, refinements, and metadata
 */
function search(rawParams) {
    var params = normalizeParams(rawParams);

    // Apply default carat range for API only
    var apiParams = Object.assign({}, params);
    if (!apiParams.cmin && !apiParams.cmax) {
        apiParams.cmin = '0';
        apiParams.cmax = '10';
    }

    var token = getToken(false);
    if (!token) {
        Logger.error('DiamondFeedAPI', 'Failed to retrieve valid token.');
        return { error: true, message: 'Service unavailable' };
    }

    var feedData = productFeedService.getProducts(token, apiParams);

    // If feed fetch failed, try refreshing token and retry once
    if (!feedData) {
        Logger.info('DiamondFeedAPI', 'Feed fetch failed, retrying with new token...');
        token = getToken(true); // Force refresh
        if (token) {
            feedData = productFeedService.getProducts(token, apiParams);
        }
    }

    if (!feedData) {
        return { error: true, message: 'Failed to fetch products' };
    }

    // Normalize data for the template
    var products = (feedData.data || []).map(function (apiProduct) {
        if (!apiProduct) return null;

        // var currency = apiProduct.CURRENCY || 'INR';
        var price = apiProduct.PRICE_PER_CTS || 0;
        var priceValue = Number(price);

        // Calculate total price if possible (Price Per Carat * Carat)
        if (apiProduct.PRICE_PER_CTS && apiProduct.CARAT) {
            priceValue = Math.round(parseFloat(apiProduct.PRICE_PER_CTS) * parseFloat(apiProduct.CARAT));
        }

        if (Number.isNaN(priceValue)) {
            priceValue = 0;
        }

        // Construct descriptive name
        var nameParts = [
            apiProduct.CARAT ? apiProduct.CARAT + ' Carat' : '',
            apiProduct.CUT ? apiProduct.CUT + ' Cut' : '',
            apiProduct.LAB || '',
            apiProduct.CLARITY || '',
            apiProduct.COLOR || '',
            'Diamond'
        ];
        var name = nameParts.filter(function (part) { return !!part; }).join(' ');

        var formattedPrice = moneyHelpers.formatMoney(priceValue);
        formattedPrice = moneyHelpers.stripTrailingZeroDecimals(formattedPrice);

        return {
            id: apiProduct.STOCK_ID || 'N/A',
            name: name,
            image: apiProduct.IMAGE || null,
            price: formattedPrice,
            url: dw.web.URLUtils.url('Product-ShowDiamond', 'stockId', apiProduct.STOCK_ID).toString(),
            certURL: apiProduct.CERTIFICATE_LINK || '#',
            certificateNo: apiProduct.CERTIFICATE_NO || 'N/A',
            // Pass through raw attributes for custom tile rendering
            attributes: {
                carat: apiProduct.CARAT,
                clarity: apiProduct.CLARITY,
                color: apiProduct.COLOR,
                cut: apiProduct.CUT,
                lab: apiProduct.LAB
            }
        };
    }).filter(Boolean);

    var refinements = buildRefinements(params, feedData);

    var selectedFilters = [];
    refinements.forEach(function (refinement) {
        (refinement.values || []).forEach(function (val) {
            if (val.selected) {
                selectedFilters.push({
                    displayValue: val.displayValue,
                    displayName: refinement.displayName,
                    relaxedURL: val.url
                });
            }
        });
    });

    return {
        products: products,
        count: feedData.totalCount || products.length,
        page: params.page || 1,
        pageSize: params.pageSize || 12,
        refinements: refinements,
        selectedFilters: selectedFilters
    };
}

module.exports = {
    search: search,
    getToken: getToken
};
