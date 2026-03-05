'use strict';

/* eslint-disable no-plusplus */
var server = require('server');
server.extend(module.superModule);

var Logger = require('dw/system/Logger');
var geographyDropdownLogger = Logger.getLogger('geographyDropdownLogger', 'geographyDropdownLogger');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var Currency = require('dw/util/Currency');
const renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
var Site = require('dw/system/Site');
var collections = require('*/cartridge/scripts/util/collections');

server.get('LanguageSelector', function (req, res, next) {
    var languageList = [];

    var languages = JSON.parse(preferenceHelper.getCustomPreference('languagesConfig'));

    Object.keys(languages).forEach(function (code) {
        languageList.push({
            code: code,
            name: languages[code].name
        });
    });

    res.render('/components/header/languageSelector', {
        languages: languageList
    });

    next();
});

/**
 * @module controllers/LocaleUpdate
 * @description
 * This controller handles the locale and region updates from the client side and filters the top-level categories
 * based on the selected locale. It stores the selected values in the session, filters categories whose custom
 * attribute `localUpdate` matches the selected locale, and returns the rendered template for the menu component.
 * @param {dw.system.Request} req - The HTTP request object.
 * @param {dw.system.Response} res - The HTTP response object.
 * @param {Function} next - The next middleware function in the pipeline.
 * @returns {void}
 * @example
 * GET /Locale-Update?localeUpdateValue=en_US&regionSelected=US
 * @output
 * {
 *   "renderedTemplate": "<div>...</div>"
 * }
 * @customAttributes
 * - Category.custom.localUpdate: A custom attribute on Category of type Set of Locales (locale string array).
 */
server.get('LocaleUpdate', function (req, res, next) {
    var catalogMgr = require('dw/catalog/CatalogMgr');
    var Categories = require('*/cartridge/models/categories');
    var ArrayList = require('dw/util/ArrayList');
    var URLUtils = require('dw/web/URLUtils');
    var localHelpers = require('*/cartridge/scripts/helpers/localHelpers');
    var currentBasket = dw.order.BasketMgr.getCurrentBasket();

    if (localHelpers.hasItemsInCartOrList()) {
        res.json({
            success: false,
            error: true
        });
        return next();
    }

    try {
        var localeCode = request.httpParameterMap.localeUpdateValue ? request.httpParameterMap.localeUpdateValue.stringValue : '';
        var regionCode = request.httpParameterMap.regionSelected ? request.httpParameterMap.regionSelected.stringValue : '';
        var regionImageUrl = request.httpParameterMap.imageUrl ? request.httpParameterMap.imageUrl.stringValue : '';
        var currencyCode = request.httpParameterMap.currencyCode ? request.httpParameterMap.currencyCode.stringValue : '';
        if (!empty(localeCode)) {
            session.custom.regionSelected = regionCode;
            session.custom.imageUrl = regionImageUrl;
            session.custom.localeSelected = localeCode;

            // Get all top-level online categories from the site catalog
            var rootCategory = catalogMgr.getSiteCatalog().getRoot();
            var allTopLevelCategories = rootCategory.hasOnlineSubCategories()
                ? rootCategory.getOnlineSubCategories()
                : null;

            var matchingCategories = new ArrayList();

            if (allTopLevelCategories) {
                for (let i = 0; i < allTopLevelCategories.length; i++) {
                    var category = allTopLevelCategories[i];

                    // Check if the category has locale-specific custom attribute
                    if (category.custom.localeUpdate) {
                        var localeList = category.custom.localeUpdate;

                        for (let j = 0; j < localeList.length; j++) {
                            var configuredLocale = localeList[j].value;
                            if (configuredLocale === localeCode) {
                                matchingCategories.add(category);
                            }
                        }
                    }
                }
            }
            if (currencyCode) {
                var currency = Currency.getCurrency(currencyCode);
                var currentSite = Site.getCurrent();
                var allowedCurrencies = currentSite.allowedCurrencies;
                if (allowedCurrencies.indexOf(currencyCode) > -1) {
                    session.custom.localeSelected = localeCode;
                    session.custom.currencyCode = currencyCode;
                    req.session.setCurrency(currency);
                    if (currentBasket) {
                        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
                    }
                }
            }
            for (var i = 0; i < matchingCategories.size(); i++) {
                geographyDropdownLogger.debug('matchingCategories[{0}] : {1}', i, matchingCategories[i].ID);
            }
            var categoryModel = new Categories(matchingCategories, regionImageUrl);
            var templatePath = '/components/header/menu';
            var renderedHtml = renderTemplateHelper.getRenderedHtml(categoryModel, templatePath);
            var redirectUrl = URLUtils.url('Home-Show').toString();
            res.json({
                renderedTemplate: renderedHtml,
                redirectUrl: redirectUrl
            });
        }
    } catch (error) {
        geographyDropdownLogger.error('Error:' + error.message);
    }
    return next();
});

/**
 * @function IncludeHeaderMenu
 * @description Filters top-level categories in the header menu based on the locale and region
 *              selected by the user and stored in the session.
 * @middleware
 * @param {dw.system.Request} req - The HTTP request object
 * @param {dw.system.Response} res - The HTTP response object
 * @param {Function} next - The callback function to proceed to the next middleware
 * @session.custom.localeSelectedValue {String} - Locale value selected by the user (e.g., 'en_IN')
 * @session.custom.regionSelected {String} - Region value selected by the user (e.g., 'IN')
 * @viewData {Array} categories - Original list of top-level categories available for rendering
 * @viewData {Array} categories - Updated list of categories filtered by selected locale
 * @returns {void}
 */
server.replace(
    'IncludeHeaderMenu',
    function (req, res, next) {
        var ArrayList = require('dw/util/ArrayList');
        var catalogMgr = require('dw/catalog/CatalogMgr');
        var Categories = require('*/cartridge/models/categories');
        var selectedCategories;
        try {
            // When the user selects a different region, the categories will update accordingly.
            var localeSelectedValue = session.custom.localeSelected;
            var regionSelected = session.custom.regionSelected;
            var siteRootCategory = catalogMgr.getSiteCatalog().getRoot();
            var topLevelCategories = siteRootCategory.hasOnlineSubCategories()
                ? siteRootCategory.getOnlineSubCategories() : null;
            geographyDropdownLogger.debug('localeSelectedValue : {0}', localeSelectedValue);
            geographyDropdownLogger.debug('regionSelected : {0}', regionSelected);
            geographyDropdownLogger.debug('topLevelCategories : {0}', topLevelCategories ? topLevelCategories.length : 0);
            selectedCategories = new ArrayList();
            if (localeSelectedValue && regionSelected && topLevelCategories) {
                collections.forEach(topLevelCategories, function (category) {
                    var categoryCustom = category.custom.localeUpdate;
                    if (categoryCustom && categoryCustom.some(function (localeObj) {
                        return localeObj.value === localeSelectedValue;
                    })) {
                        selectedCategories.add(category);
                    }
                });
            }
            var iterator = selectedCategories.iterator();
            var index = 0;

            while (iterator.hasNext()) {
                var category = iterator.next();
                geographyDropdownLogger.debug('selectedCategories[{0}] : {1}', index, category.ID);
                index++;
            }
            var categories = (localeSelectedValue && regionSelected) ? selectedCategories : topLevelCategories;
            res.render('/components/header/menu', new Categories(categories));
        } catch (error) {
            geographyDropdownLogger.error('Error:' + error.message);
        }
        next();
    }
);

/**
 * Page-CurrencyUpdate : The CurrencyUpdate endpoint updates the shopper's session currency.
 *
 * This endpoint is triggered when a user selects a different currency (e.g., from a country selector).
 * It validates the provided currency code against the site's allowed currencies, and if valid,
 * updates the session currency accordingly.
 *
 * @name Base/Page-CurrencyUpdate
 * @function
 * @memberof Page
 * @param {querystringparameter} CurrencyCode - The new ISO currency code to be set (e.g., "USD", "INR", "EUR").
 * @category non-sensitive
 * @renders json
 * @serverfunction GET
 */
server.get('CurrencyUpdate', function (req, res, next) {
    var selectedCurrencyCode = req.querystring.CurrencyCode; // INR
    var sessionCurrencyCode = session.custom.currencyCode; // USD
    var updatedCurrencyCOde;
    if (selectedCurrencyCode !== sessionCurrencyCode) {
        updatedCurrencyCOde = sessionCurrencyCode;
    }
    var currentSite = Site.getCurrent();
    var allowedCurrencies = currentSite.allowedCurrencies;
    var localHelpers = require('*/cartridge/scripts/helpers/localHelpers');
    var currentBasket = dw.order.BasketMgr.getCurrentBasket();

    if (localHelpers.hasItemsInCartOrList()) {
        res.json({
            success: false,
            error: true,
            updatedCurrencyCode: updatedCurrencyCOde
        });
        return next();
    }

    // To update the currency in the session
    var currency = Currency.getCurrency(req.querystring.CurrencyCode);
    if (allowedCurrencies.indexOf(req.querystring.CurrencyCode) > -1
        && (req.querystring.CurrencyCode !== session.custom.currencyCode)) {
        req.session.setCurrency(currency);
        session.custom.currencyCode = req.querystring.CurrencyCode;
        session.custom.localeSelectedValue = req.querystring.locale;
        if (currentBasket) {
            productPriceHelpers.removeAllAppliedBenefits(currentBasket);
        }
    }

    res.json({
        success: true
    });
    return next();
});

/**
 * Page-Locale : The Page-Locale endpoint is used as a remote include that renders the country selector ISML template
 * @name Base/Page-Locale
 * @function
 * @memberof Page
 * @param {querystringparameter} - mobile - if this value is truthy it will use the mobile version else it will load a more desktop freindly version
 * @param {category} - non-sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.append('Locale', function (req, res, next) {
    var LocaleModel = require('*/cartridge/models/locale');
    var localHelpers = require('*/cartridge/scripts/helpers/localHelpers');
    var Locale = require('dw/util/Locale');
    var sessionLocaleModel;
    var currentLocale;
    var viewData = res.getViewData();
    var currentSite = Site.getCurrent();
    var defaultCurrency = currentSite.getDefaultCurrency();
    var allowedLocales = currentSite.allowedLocales;
    var siteId = currentSite.getID();

    // Set currency and locale model from session if a custom currencyCode exists
    if (session.custom.currencyCode) {
        req.session.setCurrency(Currency.getCurrency(session.custom.currencyCode));
        let localeId = localHelpers.getLocaleIdCurrency(session.custom.currencyCode, req.locale.id);
        currentLocale = Locale.getLocale(localeId);
        sessionLocaleModel = new LocaleModel(currentLocale, allowedLocales, siteId);
    }
    session.custom.localeSelectedValue = session.custom.localeSelectedValue || req.locale.id;
    session.custom.selectedCountry = currentLocale && currentLocale.country;
    var template = '/components/header/currencySelector';
    if (!session.custom.currencyCode) {
        session.custom.currencyCode = defaultCurrency;
    }
    viewData.template = template;
    viewData.localeModel = sessionLocaleModel || viewData.localeModel;
    viewData.defaultCurrency = defaultCurrency;
    viewData.currencyCodeObj = session.custom.currencyCode;

    res.setViewData(viewData);
    res.render(template);
    next();
});

server.get('ClpServiceModal', function (req, res, next) {
    session.privacy.modalClicked = true;

    res.json({
        success: true
    });
    next();
});

/**
 * Handles Contact Us form submission and creates a Salesforce lead.
 *
 * @param {dw.system.Request} req
 * @param {dw.system.Response} res
 * @param {Function} next
 */
server.post('ContactUs', function (req, res, next) {
    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    var form = req.form;
    var tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    var SalesCloudServiceResult = createLeadHelper.createContactUSLeadHelper(form, tokenCreated);
    if (SalesCloudServiceResult.status === 'OK' && SalesCloudServiceResult.success) {
        res.json({ success: SalesCloudServiceResult.success });
    } else {
        res.json({ success: SalesCloudServiceResult.success });
    }
    return next();
});

/**
 * @module controllers/Geography
 * @description Renders the country and region information used for geographic updates in the header component.
 * @name GeographyUpdate
 * @description Reads country and region data from a custom preference and renders it for the geography selector UI.
 * @output {Object} Renders a view with country and region mappings.
 */
server.get('GeographyUpdate', function (req, res, next) {
    var regionCountryPreference = JSON.parse(preferenceHelper.getCustomPreference('countries'));

    var regionCountryMap = {};

    try {
        // Convert each region entry into an array of countries with name and abbreviation
        Object.entries(regionCountryPreference).forEach(function ([regionKey, countryList]) {
            var formattedCountries = countryList.map(function (country) {
                return {
                    countryAbbreviation: country.abbreviation,
                    countryName: country.name,
                    currencyCode: country.currencyCode
                };
            });

            regionCountryMap[regionKey] = formattedCountries;
        });

        res.render('/components/header/geographyUpdate', {
            countryRegion: regionCountryMap
        });
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
    }

    return next();
});

module.exports = server.exports();
