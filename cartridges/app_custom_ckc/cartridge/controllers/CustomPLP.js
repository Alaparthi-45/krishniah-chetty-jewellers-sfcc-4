'use strict';

var server = require('server');
var cache = require('*/cartridge/scripts/middleware/cache');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
// var pageMetaData = require('*/cartridge/scripts/middleware/pageMetaData');
var ProductFeedHelper = require('~/cartridge/scripts/helpers/ProductFeedHelper');
var CatalogMgr = require('dw/catalog/CatalogMgr');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var categoryId = preferenceHelper.getCustomPreference('docCategoryId');
/**
 * CustomPLP-Show : This endpoint renders the custom product listing page.
 */
server.get(
    'Show',
    cache.applyShortPromotionSensitiveCache,
    consentTracking.consent,
    function (req, res, next) {
        var params = req.querystring;
        let paramsCount = 0;

        // If either cmin or cmax exists, count as 1
        if ('cmin' in params || 'cmax' in params) {
            paramsCount += 1;
        }

        // Count all other keys except cmin and cmax
        paramsCount += Object.keys(params).filter(key => key !== 'cmin' && key !== 'cmax').length;

        // Default pagination
        if (!params.page) {
            params.page = 1;
        }

        var searchResult = ProductFeedHelper.search(params);
        var category = categoryId ? CatalogMgr.getCategory(categoryId) : null;
        var catBannerID = category && category.custom.catBannerID;
        var isDiamondAirOrGemstone = category && category.custom.isDiamondAirOrGemstone;
        var stoneType = category && category.custom.stoneType;

        if (searchResult.error) {
            // Render error page or fallback
            res.render('search/customSearchResults', {
                error: true,
                message: searchResult.message
            });
            return next();
        }

        res.render('search/customSearchResults', {
            productSearch: searchResult,
            params: params,
            paramsCount: paramsCount,
            isCustomPLPShapeTiles: true,
            catBannerID: catBannerID,
            isDiamondAirOrGemstone: isDiamondAirOrGemstone,
            stoneType: stoneType
        });

        return next();
    }
);

/**
 * CustomPLP-UpdateGrid : This endpoint returns the product grid HTML for AJAX updates (filtering, pagination).
 */
server.get(
    'UpdateGrid',
    cache.applyShortPromotionSensitiveCache,
    function (req, res, next) {
        var params = req.querystring;
        let paramsCount = 0;

        // If either cmin or cmax exists, count as 1
        if ('cmin' in params || 'cmax' in params) {
            paramsCount += 1;
        }

        // Count all other keys except cmin and cmax
        paramsCount += Object.keys(params).filter(key => key !== 'cmin' && key !== 'cmax').length;

        var searchResult = ProductFeedHelper.search(params);
        var category = categoryId ? CatalogMgr.getCategory(categoryId) : null;
        var catBannerID = category && category.custom.catBannerID;
        var isDiamondAirOrGemstone = category && category.custom.isDiamondAirOrGemstone;
        var stoneType = category && category.custom.stoneType;

        if (searchResult.error) {
            res.setStatusCode(500);
            res.json({ error: true, message: searchResult.message });
            return next();
        }

        res.render('search/customSearchResultsNoDecorator', {
            productSearch: searchResult,
            params: params,
            paramsCount: paramsCount,
            isCustomPLPShapeTiles: true,
            catBannerID: catBannerID,
            isDiamondAirOrGemstone: isDiamondAirOrGemstone,
            stoneType: stoneType
        });

        return next();
    }
);

module.exports = server.exports();
