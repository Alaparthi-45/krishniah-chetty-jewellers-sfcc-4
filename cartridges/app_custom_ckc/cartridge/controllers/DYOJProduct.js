'use strict';

var server = require('server');

var CatalogMgr = require('dw/catalog/CatalogMgr');
var ProductMgr = require('dw/catalog/ProductMgr');
var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var Logger = require('dw/system/Logger');

var productHelper = require('*/cartridge/scripts/helpers/productHelpers');
var ProductFactory = require('*/cartridge/scripts/factories/product');
var decorators = require('*/cartridge/models/product/decorators/index');

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var dyojHelper = require('*/cartridge/scripts/helpers/dyojHelper');
var dyojService = require('*/cartridge/scripts/services/dyojService');

var dyojLogger = Logger.getLogger('dyoj', 'controller');
var rootCategoryId = preferenceHelper.getCustomPreference('dyojRootCategoryId');

var DYOJ_CATEGORY_PAGE_SIZE = 24;

/**
 * Landing Page
 */
server.get('Landing', function (req, res, next) {
    var rootCategory = CatalogMgr.getCategory(rootCategoryId);

    if (!rootCategory || !rootCategory.online) {
        res.render('dyoj/dyojLanding', { categoriesData: [] });
        return next();
    }

    var pageBannerAssetId = null;
    var currentCategory = rootCategory;

    while (currentCategory && currentCategory.ID !== 'root') {
        if (currentCategory.custom && !empty(currentCategory.custom.catBannerID)) {
            pageBannerAssetId = currentCategory.custom.catBannerID;
            break;
        }

        currentCategory = currentCategory.parent;
    }

    res.render('dyoj/dyojLanding', {
        pageBannerAssetId: pageBannerAssetId,
        categoriesData: dyojHelper.getCategoryData(rootCategory, 10)
    });

    return next();
});

/**
 * Product Tile (AJAX)
 */
server.get('Tile', function (req, res, next) {
    var pid = req.querystring.pid;
    var product = {};

    if (pid) {
        var apiProduct = ProductMgr.getProduct(pid);

        if (apiProduct && apiProduct.online) {
            var productType = productHelper.getProductType(apiProduct);

            decorators.base(product, apiProduct, productType);
            decorators.images(product, apiProduct, {
                types: ['hi-res', 'large', 'medium', 'small'],
                quantity: 'all'
            });
        }
    }

    res.render('dyoj/dyojProductTile', {
        product: product,
        urls: {
            product: pid
                ? URLUtils.url('Product-Show', 'pid', pid).toString()
                : ''
        }
    });

    return next();
});

/**
 * Category Page
 */
server.get('Category', function (req, res, next) {
    var cgid = req.querystring.cgid;
    var category = cgid && CatalogMgr.getCategory(cgid);

    var pageBannerAssetId = null;
    var currentCategory = category;

    while (currentCategory && currentCategory.ID !== 'root') {
        if (currentCategory.custom && !empty(currentCategory.custom.catBannerID)) {
            pageBannerAssetId = currentCategory.custom.catBannerID;
            break;
        }

        currentCategory = currentCategory.parent;
    }

    var productIdsPlusOne = dyojHelper.getOnlineProductIdsPaginated(category, 0, DYOJ_CATEGORY_PAGE_SIZE + 1);
    var hasMore = productIdsPlusOne.length > DYOJ_CATEGORY_PAGE_SIZE;
    var productIds = productIdsPlusOne.slice(0, DYOJ_CATEGORY_PAGE_SIZE);

    res.render('dyoj/dyojCategoryPage', {
        pageBannerAssetId: pageBannerAssetId,
        category: category
            ? {
                id: category.ID,
                name: category.displayName,
                description: category.description
            }
            : {},
        productIds: productIds,
        loadMore: {
            url: URLUtils.url('DYOJProduct-LoadMore').toString(),
            cgid: cgid,
            start: DYOJ_CATEGORY_PAGE_SIZE,
            pageSize: DYOJ_CATEGORY_PAGE_SIZE,
            hasMore: hasMore
        }
    });

    return next();
});

/**
 * Category Page - Load More Products (AJAX)
 */
server.get('LoadMore', function (req, res, next) {
    var cgid = req.querystring.cgid;
    var category = cgid && CatalogMgr.getCategory(cgid);

    var start = parseInt(req.querystring.start, 10) || 0;
    if (start < 0) {
        start = 0;
    }

    var pageSize = parseInt(req.querystring.sz, 10) || DYOJ_CATEGORY_PAGE_SIZE;
    if (pageSize <= 0 || pageSize > 100) {
        pageSize = DYOJ_CATEGORY_PAGE_SIZE;
    }

    var productIds = dyojHelper.getOnlineProductIdsPaginated(category, start, pageSize);

    res.render('dyoj/components/productTiles', {
        productIds: productIds
    });

    return next();
});

/**
 * Customize Order Page
 */
server.get('ShowCustomizePDP', function (req, res, next) {
    var pid = req.querystring.pid;

    if (!pid) {
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var apiProduct = ProductMgr.getProduct(pid);
    if (!apiProduct || !apiProduct.online) {
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var attributes = ['polishType', 'settingType', 'dyojMetalType'];

    res.render('dyoj/dyojCustomizePage', {
        product: ProductFactory.get({ pid: pid }),
        inspirationMode: req.querystring.inspiration === 'true',
        parsedPreferenceValue: dyojHelper.getProductAttributeOptions(apiProduct, attributes),
        diamondCategoryId: preferenceHelper.getCustomPreference('dyojDiamondCategoryId'),
        gemstoneCategoryId: preferenceHelper.getCustomPreference('dyojGemstoneCategoryId')
    });

    return next();
});

/**
 * Submit Customization
 */
server.post('SubmitCustomization', function (req, res, next) {
    var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper.js');
    var tokenCreated;
    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);

    var redirectUrl = URLUtils.url('DYOJProduct-Landing', 'cgid', rootCategoryId).toString();

    var uploadedImageUrls = [];
    var formFields = {};
    var customer = req.currentCustomer.raw;
    var customerNo = customer && customer.profile ? customer.profile.customerNo : '';

    // Process multipart upload via helper
    var uploadResult = dyojHelper.handleMultipartUpload(req, customerNo);
    uploadedImageUrls = uploadResult.uploadedImageUrls;
    formFields = uploadResult.formFields;

    // Fallback to req.form if not populated via multipart processing
    if (!formFields.productId && req.form && req.form.productId) {
        formFields = req.form;
    }

    if (!req.form || !req.form.productId) {
        res.json({
            error: true,
            message: Resource.msg('dyoj.error.invalid.product', 'dyoj', null)
        });
        return next();
    }

    try {
        var payload = dyojHelper.buildCustomizationPayload(formFields, req, uploadedImageUrls);
        dyojLogger.info('Customization Payload: {0}', JSON.stringify(payload));

        var result = dyojService.submitCustomization(payload, tokenCreated);
        var serviceResponse = result.object || {};

        if (result.ok && serviceResponse.success) {
            res.json({
                success: true,
                message: serviceResponse.message || Resource.msg('dyoj.success.submission', 'dyoj', null)
            });
        } else {
            res.json({
                error: true,
                message: serviceResponse.message || Resource.msg('dyoj.error.submission', 'dyoj', null),
                redirectUrl: redirectUrl
            });
        }
    } catch (e) {
        dyojLogger.error('SubmitCustomization Exception: {0}', e.stack);
        res.json({
            error: true,
            message: Resource.msg('dyoj.error.submission', 'dyoj', null),
            redirectUrl: redirectUrl
        });
    }

    return next();
});

/**
 * Products for Selection Modal
 */
server.get('GetProducts', function (req, res, next) {
    var categoryId = req.querystring.cgid;
    var productIds = [];

    if (categoryId) {
        var category = CatalogMgr.getCategory(categoryId);

        if (category && category.online) {
            var productsCollection = null;
            try {
                productsCollection = category.getOnlineProducts && category.getOnlineProducts();
            } catch (e) {
                productsCollection = null;
            }

            if (productsCollection && typeof productsCollection.iterator === 'function') {
                var iter = productsCollection.iterator();
                var count = 0;

                while (iter && typeof iter.hasNext === 'function' && iter.hasNext() && count < 24) {
                    var prod = iter.next && iter.next();
                    if (prod && prod.ID) {
                        productIds.push(prod.ID);
                        count++;
                    }
                }
            }
        }
    }

    // Render only the product tiles grid for AJAX, passing productIds
    res.render('dyoj/productSelectionTiles', {
        productIds: productIds,
        isDyojSelectionModal: true,
        selectionType: req.querystring.type || ''
    });

    return next();
});

module.exports = server.exports();
