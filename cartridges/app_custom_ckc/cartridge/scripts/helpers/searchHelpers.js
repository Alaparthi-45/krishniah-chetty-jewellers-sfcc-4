'use strict';

var base = module.superModule;

/**
* Retrieves the Category Landing Page, if available in Page Designer
* @param {Object} categoryID - the category ID as determined from the request
* @returns {Object} a lookup result with these fields:
*  * page - the page that is configured for this category, if any
*  * invisiblePage - the page that is configured for this category if we ignore visibility, if it is different from page
*  * aspectAttributes - the aspect attributes that should be passed to the PageMgr, null if no page was found
*/
function getPageDesignerCategoryPage(categoryID) {
    var CatalogMgr = require('dw/catalog/CatalogMgr');
    var PageMgr = require('dw/experience/PageMgr');
    var HashMap = require('dw/util/HashMap');

    var category = CatalogMgr.getCategory(categoryID.toLowerCase());

    if (category === null) {
        return {
            page: null,
            invisiblePage: null,
            aspectAttributes: null
        };
    }

    var pageType = 'clp';

    var page = PageMgr.getPageByCategory(category, true, pageType);
    var invisiblePage = PageMgr.getPageByCategory(category, false, pageType);

    if (page) {
        var aspectAttributes = new HashMap();
        aspectAttributes.category = category;

        return {
            page: page,
            invisiblePage: page.ID !== invisiblePage.ID ? invisiblePage : null,
            aspectAttributes: aspectAttributes
        };
    }

    return {
        page: null,
        invisiblePage: invisiblePage,
        aspectAttributes: null
    };
}
/**
 * get refinement data
 * @param {Object} refinements - refinements obj
 * @return {Object} refinementData - refinementData
 */
function getRefinementData(refinements) {
    var refinementData = {};
    var totalSelectedRefinements = 0;
    refinements.forEach(function (singleRefinement, index) {
        var selectedRefCount = 0;
        singleRefinement.values.forEach(function (refValue) {
            selectedRefCount += refValue.selected ? 1 : 0;
        });

        // applied price range filter
        if (singleRefinement.isPriceRefinement) {
            var lastIndex = singleRefinement.values.length - 1;
            var initialValuePriceRange = singleRefinement.values[0];
            var lastValuePriceRange = singleRefinement.values[lastIndex];
            refinementData.PRICE_MIN = initialValuePriceRange.valueFrom;
            refinementData.PRICE_MAX = lastValuePriceRange.valueTo;
        } else {
            // selected refinement count
            Object.assign(refinements[index], {
                selectedRefCount: selectedRefCount
            });
        }
        // total selected refinement count
        if (selectedRefCount > 0) {
            totalSelectedRefinements += 1;
        }
    });
    refinementData.totalSelectedRefinements = totalSelectedRefinements;
    return refinementData;
}

/**
 * performs a search
 *
 * @param {Object} req - Provided HTTP query parameters
 * @param {Object} res - Provided HTTP query parameters
 * @return {Object} - an object with relevant search information
 * @param {Object} httpParameterMap - Query params
 */
function search(req, res) {
    var CatalogMgr = require('dw/catalog/CatalogMgr');
    var URLUtils = require('dw/web/URLUtils');
    var ProductSearchModel = require('dw/catalog/ProductSearchModel');

    var pageMetaHelper = require('*/cartridge/scripts/helpers/pageMetaHelper');
    var ProductSearch = require('*/cartridge/models/search/productSearch');
    var reportingUrlsHelper = require('*/cartridge/scripts/reportingUrls');
    var schemaHelper = require('*/cartridge/scripts/helpers/structuredDataHelper');

    var apiProductSearch = new ProductSearchModel();
    var categoryTemplate = '';
    var maxSlots = 4;
    var productSearch;
    var reportingURLs;

    var searchRedirect = req.querystring.q ? apiProductSearch.getSearchRedirect(req.querystring.q) : null;

    if (searchRedirect) {
        return { searchRedirect: searchRedirect.getLocation() };
    }

    apiProductSearch = base.setupSearch(apiProductSearch, req.querystring, req.httpParameterMap);
    apiProductSearch.search();

    if (!apiProductSearch.personalizedSort) {
        base.applyCache(res);
    }
    categoryTemplate = base.getCategoryTemplate(apiProductSearch);
    productSearch = new ProductSearch(
        apiProductSearch,
        req.querystring,
        req.querystring.srule,
        CatalogMgr.getSortingOptions(),
        CatalogMgr.getSiteCatalog().getRoot()
    );

    pageMetaHelper.setPageMetaTags(req.pageMetaData, productSearch);

    var canonicalUrl = URLUtils.abs('Search-Show', 'cgid', req.querystring.cgid);
    var refineurl = URLUtils.url('Search-Refinebar');
    var allowedParams = ['q', 'cgid', 'pmin', 'pmax', 'srule', 'pmid', 'start', 'sz'];
    var isRefinedSearch = false;

    Object.keys(req.querystring).forEach(function (element) {
        if (allowedParams.indexOf(element) > -1) {
            refineurl.append(element, req.querystring[element]);
        }

        if (['pmin', 'pmax'].indexOf(element) > -1) {
            isRefinedSearch = true;
        }

        if (element === 'preferences') {
            var i = 1;
            isRefinedSearch = true;
            Object.keys(req.querystring[element]).forEach(function (preference) {
                refineurl.append('prefn' + i, preference);
                refineurl.append('prefv' + i, req.querystring[element][preference]);
                i += 1;
            });
        }
    });

    if (productSearch.searchKeywords !== null && !isRefinedSearch) {
        reportingURLs = reportingUrlsHelper.getProductSearchReportingURLs(productSearch);
    }

    var result = {
        productSearch: productSearch,
        maxSlots: maxSlots,
        reportingURLs: reportingURLs,
        refineurl: refineurl,
        canonicalUrl: canonicalUrl,
        apiProductSearch: apiProductSearch
    };

    if (productSearch.isCategorySearch && !productSearch.isRefinedCategorySearch && categoryTemplate) {
        pageMetaHelper.setPageMetaData(req.pageMetaData, productSearch.category);
        result.category = apiProductSearch.category;
        result.categoryTemplate = categoryTemplate;
    }

    if (!categoryTemplate || categoryTemplate === 'rendering/category/categoryproducthits') {
        result.schemaData = schemaHelper.getListingPageSchema(productSearch.productIds);
    }

    return result;
}

Object.assign(base, {
    getPageDesignerCategoryPage: getPageDesignerCategoryPage,
    getRefinementData: getRefinementData,
    search: search
});

module.exports = base;
