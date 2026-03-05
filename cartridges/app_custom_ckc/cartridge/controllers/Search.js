'use strict';

var server = require('server');
server.extend(module.superModule);
var Resource = require('dw/web/Resource');
var URLUtils = require('dw/web/URLUtils');
var Currency = require('dw/util/Currency');
var CatalogMgr = require('dw/catalog/CatalogMgr');
var searchHelper = require('*/cartridge/scripts/helpers/searchHelpers');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var utilHelpers = require('*/cartridge/scripts/helpers/utilHelpers');
var structuredDataHelper = require('*/cartridge/scripts/helpers/structuredDataHelper');

/**
 * Middleware that appends breadcrumb navigation data to the Search-Show route.
 * It checks if the current search context is based on a category or a keyword phrase,
 * then builds a breadcrumb trail starting from the home page. This breadcrumb array
 * is added to `viewData.breadcrumbs` and passed to the ISML template.
 * @param {dw.system.Request} req - The HTTP request object.
 * @param {dw.system.Response} res - The HTTP response object. Used to set and get view data.
 * @param {Function} next - The callback to proceed to the next middleware.
 * @returns {void}
 */
server.append('Show', function (req, res, next) {
    var viewData = res.getViewData();
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentBasket();
    if (req.querystring.q && !empty(req.querystring.q) && viewData && viewData.productSearch && viewData.productSearch.productIds && viewData.productSearch.count === 1 && !viewData.productSearch.isRefinedCategorySearch && !req.querystring.preferences) {
        res.redirect(URLUtils.url('Product-Show', 'pid', viewData.productSearch.productIds[0].productID).toString());
        return next();
    }
    var searchPhrase = viewData.apiProductSearch && viewData.apiProductSearch.searchPhrase ? viewData.apiProductSearch.searchPhrase.replace(/^[“”"]|[“”"]$/g, '') : '';
    var category = null;

    if (viewData && viewData.apiProductSearch && viewData.apiProductSearch.categoryID) {
        category = CatalogMgr.getCategory(viewData.apiProductSearch.categoryID);
    }

    // If category is marked private, only VIP customers should access the PLP
    if (category && category.custom && category.custom.isPrivateCategory) {
        var isVIP = utilHelpers.vipCustomerCheck();
        if (!isVIP) {
            res.render('/error', {
            });
            return next();
        }
    }

    if (!empty(viewData.apiProductSearch)) {
        var breadcrumbs = [
            {
                htmlValue: Resource.msg('breadcrumbs.home', 'common', null),
                url: URLUtils.home().toString()
            }
        ];
        if (!empty(category)) {
            breadcrumbs.push({
                htmlValue: category.displayName,
                url: URLUtils.url('Search-Show', 'cgid', category.ID).toString()
            });
        } else if (!empty(searchPhrase)) {
            if (!viewData.productSearch.isCategorySearch && viewData.productSearch.productIds.length === 0) {
                breadcrumbs.push({
                    htmlValue: Resource.msg('label.header.banner', 'search', null) + ' “' + searchPhrase + '”',
                    url: URLUtils.url('Search-Show', 'q', searchPhrase).toString()
                });
                viewData.noSearchResults = true;
            } else {
                breadcrumbs.push({
                    htmlValue: searchPhrase,
                    url: URLUtils.url('Search-Show', 'q', searchPhrase).toString()
                });
            }
        }
        if (currentBasket && currentBasket.productLineItems.length > 0) {
            var products = currentBasket.productLineItems.toArray();
            var alreadyinCart = session.custom.alreadyinProductCart ? JSON.parse(session.custom.alreadyinProductCart) : [];
            var isAlreadyInCart = false;
            if (alreadyinCart && alreadyinCart.length > 0) {
                // Check if any product in current basket matches products that were already in cart
                for (var i = 0; i < products.length; i++) {
                    if (alreadyinCart.includes(products[i].productID)) {
                        isAlreadyInCart = true;
                        break;
                    }
                }
            }
            viewData.isAlreadyInCart = isAlreadyInCart;
        }
        var registryId = session.privacy.lastCreatedRegistryId;
        if (registryId && registryId.indexOf('_') > -1) {
            var parts = registryId.split('_');
            if (parts.length >= 3) {
                registryId = parts[parts.length - 1];
            }
        }
        viewData.registryId = registryId;
        session.custom.alreadyinProductCart = null;
        viewData.breadcrumbs = breadcrumbs;
        viewData.searchPhrase = searchPhrase.charAt(0).toUpperCase() + searchPhrase.slice(1);
        viewData.recommendationTitle = viewData.apiProductSearch && viewData.apiProductSearch.category && viewData.apiProductSearch.category.custom && viewData.apiProductSearch.category.custom.recommendationTitle;
        viewData.showRecommendation = (viewData.apiProductSearch && viewData.apiProductSearch.category) || false;
        viewData.showTopCategories = false;
    }

    var breadcrumbsSchema = structuredDataHelper.getBreadcrumbsSchema(res.viewData.breadcrumbs, null, true);
    viewData.breadcrumbsSchema = breadcrumbsSchema;
    viewData.isDiamondAirOrGemstone = viewData.apiProductSearch && viewData.apiProductSearch.category && viewData.apiProductSearch.category.custom && viewData.apiProductSearch.category.custom.isDiamondAirOrGemstone;
    viewData.catBannerID = viewData.apiProductSearch && viewData.apiProductSearch.category && viewData.apiProductSearch.category.custom && viewData.apiProductSearch.category.custom.catBannerID;
    viewData.plpBannerAssetID = viewData.apiProductSearch && viewData.apiProductSearch.category && viewData.apiProductSearch.category.custom && viewData.apiProductSearch.category.custom.plpBannerAssetID;
    viewData.stoneType = viewData.apiProductSearch && viewData.apiProductSearch.category && viewData.apiProductSearch.category.custom && viewData.apiProductSearch.category.custom.stoneType;
    res.setViewData(viewData);
    return next();
});

/**
 * Search-Refinebar : The endpoint Search-Refinebar render the refinement bar on product list page, PLP (i.e. the search result page and category listing page)
 * @name Base/Search-Refinebar
 * @function
 * @memberof Search
 * @param {middleware} - cache.applyDefaultCache
 * @param {querystringparameter} - q - The search string (when submit product search)
 * @param {querystringparameter} - cgid - category ID (when loading category list page)
 * @param {category} - non-sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.append('Refinebar', function (req, res, next) {
    var viewData = res.getViewData();
    var productSearch = viewData.productSearch;
    var refinements = productSearch.refinements;
    var categoryId = productSearch.category && productSearch.category.id;
    var category = categoryId ? CatalogMgr.getCategory(categoryId) : null;
    var isDiamondAirOrGemstone = category && category.custom.isDiamondAirOrGemstone;
    var stoneType = category && category.custom.stoneType;
    var refinementData = searchHelper.getRefinementData(refinements);
    var priceMin = productSearch && productSearch.productSearch && productSearch.productSearch.priceMin ? productSearch.productSearch.priceMin : refinementData.PRICE_MIN;
    var priceMax = productSearch && productSearch.productSearch && productSearch.productSearch.priceMax ? productSearch.productSearch.priceMax : refinementData.PRICE_MAX;
    Object.assign(viewData.productSearch, {
        refinements: refinements,
        currentMinPrice: priceMin,
        currentMaxPrice: priceMax,
        priceMin: refinementData.PRICE_MIN,
        priceMax: refinementData.PRICE_MAX,
        resetLink: productSearch.resetLink,
        totalSelectedRefCount: refinementData.totalSelectedRefinements,
        isDiamondAirOrGemstone: isDiamondAirOrGemstone,
        stoneType: stoneType
    });
    next();
});

server.prepend('Show', currencyUpdate, function (req, res, next) {
    next();
});

server.prepend('ShowAjax', currencyUpdate, function (req, res, next) {
    next();
});

server.prepend('UpdateGrid', currencyUpdate, function (req, res, next) {
    next();
});

server.append('ShowAjax', function (req, res, next) {
    var viewData = res.getViewData();
    viewData.showTopCategories = true;
    var registryId = session.privacy.lastCreatedRegistryId;
    if (registryId && registryId.indexOf('_') > -1) {
        var parts = registryId.split('_');
        if (parts.length >= 3) {
            registryId = parts[parts.length - 1];
        }
    }
    viewData.registryId = registryId;
    res.render('search/searchResultsNoDecorator', {
        viewData: viewData
    });

    next();
});

server.prepend('Refinebar', function (req, res, next) {
    var currencyCode = req.querystring.currencyCode;
    if (currencyCode) {
        req.session.setCurrency(Currency.getCurrency(currencyCode));
    }
    next();
});

server.get('TopCategories', function (req, res, next) {
    var topCategories = searchHelper.getTopCategories();
    res.render('search/topCategories', { topCategories: topCategories });
    next();
});

module.exports = server.exports();
