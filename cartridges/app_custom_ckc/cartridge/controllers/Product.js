'use strict';

/**
 * @namespace Product
 */

var server = require('server');
/**
 * Backward-compatible test route to help preview email content.
 * Renders the dummy email body via the global layout.
 */
server.get('EmailTemplate', function (req, res, next) {
    var URLUtils = require('dw/web/URLUtils');
    // Delegate to global email controller to avoid duplicated asset paths
    var url = URLUtils.url('Email-Global', 'bodyTpl', 'emails/productEmailTemplate', 'title', 'Product Details');
    res.redirect(url);
    next();
});
server.extend(module.superModule);

var Currency = require('dw/util/Currency');
var cache = require('*/cartridge/scripts/middleware/cache');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var ProductMgr = require('dw/catalog/ProductMgr');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var BasketMgr = require('dw/order/BasketMgr');
const Transaction = require('dw/system/Transaction');
var Site = require('dw/system/Site');
var StringUtils = require('dw/util/StringUtils');
var cartHelper = require('*/cartridge/scripts/cart/cartHelpers');
var customizeHelper = require('*/cartridge/scripts/helpers/buyNowHelper');
var redemptionHelper = require('*/cartridge/scripts/helpers/redemptionHelper');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var CustomerMgr = require('dw/customer/CustomerMgr');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};
var ProductListMgr = require('dw/customer/ProductListMgr');
var structuredDataHelper = require('*/cartridge/scripts/helpers/structuredDataHelper');
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');

server.get('AddCustomProductToBasket', currencyUpdate, function (req, res, next) {
    var customizeOrderForm = server.forms.getForm('customizeOrderForm');
    var customizeForm = customizeOrderForm.toObject();
    var productId = req.querystring.productId;
    var price = Number(req.querystring.price.replace(',', ''));
    var authentication = req.currentCustomer.raw.authenticated;
    var isCustomizable = req.querystring.isCustomizable;
    var currentBasket = BasketMgr.getCurrentBasket();
    var redirectUrl;
    var redirect = false;
    if (authentication) {
        if (isCustomizable) {
            Transaction.wrap(function () {
                customizeHelper.moveProductLineItemsToProductList(currentBasket);
            });
            redemptionHelper.clearAllBasketPaymentInstrument();
            redirect = true;
            redirectUrl = URLUtils.url('Checkout-Begin').toString();
        }
    } else {
        redirectUrl = URLUtils.url('Login-Show', 'rurl', URLUtils.url('Checkout-Begin').toString()).toString();
    }
    if (!empty(productId) && !empty(price)) {
        Transaction.wrap(function () {
            var basket = BasketMgr.getCurrentOrNewBasket();

            // Force reset of price lock so proper timer starts on Checkout-Begin
            session.privacy.priceLockStartMillis = null;
            session.privacy.priceLockLastRefreshMillis = null;
            if (basket && basket.custom) {
                basket.custom.priceLockTimerMilliseconds = null;
            }

            var product = ProductMgr.getProduct(productId);
            if (basket && product) {
                var lineItem = basket.createProductLineItem(product, product.optionModel, basket.defaultShipment);
                lineItem.setQuantityValue(1);
                lineItem.setPriceValue(price);
                lineItem.custom.customized = true;
                lineItem.custom.customizedLength = customizeOrderForm.length.htmlValue ? Number(customizeOrderForm.length.htmlValue) : null;
                lineItem.custom.customizedSize = customizeOrderForm.size.htmlValue ? Number(customizeOrderForm.size.htmlValue) : null;
                lineItem.custom.customizedNetWeight = customizeOrderForm.productNetWeight.htmlValue ? Number(customizeOrderForm.productNetWeight.htmlValue) : null;
                lineItem.custom.customizedHookType = customizeOrderForm.hook.htmlValue || null;
                lineItem.custom.customizedLoopType = customizeOrderForm.loop.htmlValue || null;
                lineItem.custom.customizedPolishType = customizeOrderForm.polish.htmlValue || null;
                lineItem.custom.customizedScrewType = customizeOrderForm.screw.htmlValue || null;
                lineItem.custom.customizedSettingType = customizeOrderForm.setting.htmlValue || null;
                lineItem.custom.customizedMetalPurity = customizeOrderForm.metalPurity.htmlValue || null;
                lineItem.custom.customizedOrderDeliveryDate = productHelpers.formatRequestDate() || null;
                lineItem.custom.customizationMessage = customizeForm.requirement || '';
                cartHelper.addLineItemAttributes(lineItem, product);

                res.json({
                    success: true,
                    redirect: redirect,
                    redirectUrl: redirectUrl,
                    login: authentication
                });
            } else {
                res.json({
                    error: true,
                    message: Resource.msg('error.adding.product.to.basket', 'customizeOrder', null)
                });
            }
        });
    }
    next();
});

server.post('GetApproximateProductPrice', function (req, res, next) {
    // const formErrors = require('*/cartridge/scripts/formErrors');

    // var customizeOrderForm = server.forms.getForm('customizeOrderForm');
    // var errors = formErrors.getFormErrors(customizeOrderForm);
    // if (!customizeOrderForm.valid) {
    //     res.json({
    //         error: true,
    //         formErrors: errors
    //     });
    //     return next();
    // }

    var form = req.form;
    var productId = form.productId;
    if (productId) {
        var result = productHelpers.getApproximatePrice(productId, form);
        if (result && result.ok) {
            res.json({
                success: true,
                approximatePrice: StringUtils.formatNumber(result.object[0].gvTotAmt, '#,##0'),
                customDeliveryDate: productHelpers.formatDeliveryDate(preferenceHelper.getCustomPreference('customizeOrderDeliveryDate') || 0),
                currencyCode: result.currencyCode
            });
        } else {
            res.json({
                error: true,
                message: Resource.msg('error.customize.order', 'customizeOrder', null)
            });
        }
    } else {
        res.json({
            error: true,
            message: Resource.msg('error.customize.order', 'customizeOrder', null)
        });
    }
    next();
});

/**
 * Prepend logic for Product-Show route.
 * - Sets session currency if available.
 * - Redirects to Home if product is invalid or order not captured.
 * - Adds product status message to viewData.
 *
 * @param {dw.system.Request} req - Current request
 * @param {dw.system.Response} res - Current response
 * @param {Function} next - Next middleware
 */
server.prepend('Show', currencyUpdate, cache.applyPromotionSensitiveCache, consentTracking.consent, function (req, res, next) {
    var Locale = require('dw/util/Locale');
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var viewData = res.getViewData();
    if (session.custom.currencyCode) {
        var currencies = Currency.getCurrency(session.custom.currencyCode);
        session.setCurrency(currencies);
    }
    var sourcePrice = preferenceHelper.getCustomPreference('requestPrice') || 0;
    var showRequestPriceForInternationalCustomers = preferenceHelper.getCustomPreference('showRequestPriceForInternationalCustomers');
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var convertedPrice;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        convertedPrice = feedHelpers.priceByCurrency(sourcePrice, session.custom.currencyCode + 'PriceBook');
    } else {
        convertedPrice = sourcePrice;
    }
    var currentLocale = Locale.getLocale(req.locale.id);
    viewData.priceRequestThreshold = convertedPrice;
    viewData.showRequestPriceForInternationalCustomers = showRequestPriceForInternationalCustomers;
    viewData.currentLocale = currentLocale;
    viewData.currencyCode = currencyCode;
    viewData.localeSelected = (session && session.custom && session.custom.localeSelected)
        ? String(session.custom.localeSelected)
        : (req.geolocation && req.geolocation.countryCode);
    viewData.giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
    viewData.paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
    viewData.paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
    viewData.productOrderable = true;
    res.setViewData(viewData);
    return next();
});

/**
 * Appends breadcrumbs for the product detail page.
 *
 * Adds the home breadcrumb at the start and the current product at the end of the breadcrumbs array in view data.
 * If the product has a list of associated product IDs (e.g., gold coin variants)
 * It calculates the total available stock and generates quantity options based on minOrderQuantity and stepQuantity.
 *
 * @function
 * @name Product~Show (append)
 * @memberof Product
 * @param {dw.system.Request} req - The request object.
 * @param {dw.system.Response} res - The response object.
 * @param {Function} next - The callback to pass control to the next middleware.
 */
server.append('Show', currencyUpdate, function (req, res, next) {
    var customizeOrderForm = server.forms.getForm('customizeOrderForm');
    var StoreMgr = require('dw/catalog/StoreMgr');
    var bulkOrderForm;
    var viewData = res.getViewData();
    var product = viewData.product;

    if (!product) {
        res.render('error/notFound', {
            errorMessage: Resource.msg('Not available', 'product', null) || 'Not Available'
        });
        next();
        return;
    }

    var customer = req.currentCustomer.raw;
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var isSelectiveCheckoutEnabled = Site.getCurrent().getCustomPreferenceValue('isSelectiveCheckoutEnabled') || false;

    var inProductlist = false;
    if (isSelectiveCheckoutEnabled && product && product.id) {
        var list = selectiveCheckoutHelper.getOrCreateProductList(false);
        if (list) {
            var productListItems = list.getProductItems();
            var collections = require('*/cartridge/scripts/util/collections');
            collections.forEach(productListItems, function (item) {
                if (item.productID === product.id) {
                    inProductlist = true;
                }
            });
        }
    }
    viewData.inProductlist = inProductlist;

    // PDP Enquiry Form
    var pdpEnquiryForm = server.forms.getForm('pdpEnquiryForm');
    viewData.pdpEnquiryForm = pdpEnquiryForm;
    var tryAtShowRoomHolidays = {};
    var tryAtHomeHolidays = {};
    var tokenCreated;

    // Product Availability Message
    if (viewData.product && viewData.product.availabilityMessage === 'Available') {
        viewData.productAvailabilityMessage = Resource.msg('label.product.availability.status', 'common', null);
    }

    // Store Information
    if (viewData.product && viewData.product.storeID) {
        var storeObj = StoreMgr.getStore(viewData.product.storeID);
        if (storeObj && !empty(storeObj)) {
            viewData.storeName = storeObj.name || '';
        }
    }

    // Breadcrumbs
    viewData.breadcrumbs = productHelpers.preparePDPBreadcrumbs(viewData.breadcrumbs, viewData.product);

    // Gift Voucher Form
    var breadcrumbs = viewData.breadcrumbs;
    if (breadcrumbs && Array.isArray(breadcrumbs)) {
        var homeLabel = Resource.msg('breadcrumbs.home', 'common', null);
        var productName = viewData.product && (viewData.product.titleDescription || viewData.product.productName);

        if (!breadcrumbs.length || breadcrumbs[0].htmlValue !== homeLabel) {
            breadcrumbs.unshift({
                htmlValue: homeLabel,
                url: URLUtils.home().toString()
            });
        }

        if (productName) {
            var lastCrumb = breadcrumbs[breadcrumbs.length - 1];
            if (!lastCrumb || lastCrumb.htmlValue !== productName) {
                breadcrumbs.push({
                    htmlValue: productName,
                    url: URLUtils.url('Product-Show', 'pid', viewData.product.ID).toString()
                });
            }
        }
    }
    if (product && product.giftVoucher === true) {
        var giftvoucherForm = server.forms.getForm('giftvoucherForm');
        viewData.giftvoucherForm = giftvoucherForm;
    }

    // Gold Coins/Bar Quantity
    if (product && product.coinOrBar) {
        viewData.product = productHelpers.getGoldCoinsQuantity(product);
    }

    // Product Orderability
    var orderabilityCheck = productHelpers.checkProductOrderability(product, currencyCode);
    viewData.productOrderable = orderabilityCheck.productOrderable;
    if (orderabilityCheck.giftVoucherCurrencyErrorMessage) {
        viewData.giftVoucherCurrencyErrorMessage = orderabilityCheck.giftVoucherCurrencyErrorMessage;
    }

    // Size Guide Product ID
    viewData.sizeGuideProductId = productHelpers.getSizeGuideProductId(product);

    // Product Availability Details
    if (product) {
        viewData.productAvailabilityDetails = productHelpers.getProductAvailabilityDetails(product);
    }

    // URLs
    viewData.updateQuantityUrl = URLUtils.url('Cart-UpdateQuantity').toString();
    viewData.removeProductLineItem = URLUtils.url('Cart-RemoveProductLineItem').toString();
    viewData.actionUrl = URLUtils.url('Account-Login', 'rurl', req.querystring.rurl || 1);

    // Bulk Order Form
    var isBulkOrderEligible = product && product.isBulkOrderEligible;
    var siteEnabledForBulkOrder = Site.getCurrent().getCustomPreferenceValue('enableBulkOrder');
    if (isBulkOrderEligible && siteEnabledForBulkOrder) {
        bulkOrderForm = server.forms.getForm('guestBulkOrderForm');
        bulkOrderForm.clear();
        if (customer && customer.profile) {
            bulkOrderForm.firstName.value = customer.profile.firstName || '';
            bulkOrderForm.lastName.value = customer.profile.lastName || '';
            bulkOrderForm.phone.value = customer.profile.phoneHome || '';
            bulkOrderForm.email.value = customer.profile.email || '';
            bulkOrderForm.company.value = customer.profile.companyName || '';
        }
        productHelpers.populateBulkOrderForm(bulkOrderForm, customer);
        viewData.bulkOrderForm = bulkOrderForm;
        viewData.enableBulkOrder = siteEnabledForBulkOrder;
        viewData.bulkOrderMaxQty = Site.getCurrent().getCustomPreferenceValue('bulkOrderMaxQty');
    }
    // Wishlist Status
    if (product && customer.registered) {
        tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
        tryAtShowRoomHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
        tryAtHomeHolidays = productHelpers.getTryAtHomeHolidaysList(tokenCreated);
    }
    viewData.tryAtShowRoomHolidays = tryAtShowRoomHolidays;
    viewData.tryAtHomeHolidays = tryAtHomeHolidays;
    var pid = viewData.product && viewData.product.id;
    viewData.product.inWishlist = productHelpers.getWishlistStatus(pid, customer, req);

    // Customer Record
    var customerRecord = productHelpers.getCustomerRecord(customer);
    if (customerRecord) {
        viewData.customerRecord = customerRecord;
        viewData.isAuthenticated = customer.authenticated;
    }

    // Metal Rate
    viewData.metalRate = productHelpers.getMetalPriceByType(product.metalPurity.value);

    // Customization
    viewData.isCustomizable = req.querystring.isCustomizable === 'true';
    var apiProduct = ProductMgr.getProduct(product.id);

    if (apiProduct && product.isCustomizable) {
        var customProductLengths = preferenceHelper.getCustomPreference('customProductLengths');
        var customProductSizes = preferenceHelper.getCustomPreference('customProductSizes');
        var lengthOptions = productHelpers.parseCustomProductOptions(customProductLengths);
        var sizeOptions = productHelpers.parseCustomProductOptions(customProductSizes);

        var customPreferenceValue = productHelpers.getCustomizationPreferences(apiProduct, product);
        viewData.customizeOrderForm = customizeOrderForm;
        viewData.customProductLengths = lengthOptions;
        viewData.customProductSizes = sizeOptions;
        viewData.parsedPreferenceValue = customPreferenceValue;
    }
    var breadcrumbsSchema = structuredDataHelper.getBreadcrumbsSchema(viewData.breadcrumbs, product, true);
    viewData.breadcrumbsSchema = breadcrumbsSchema;

    // Legal text
    var productManufacturer = (apiProduct && apiProduct.custom && apiProduct.custom.productManufacturer) ? apiProduct.custom.productManufacturer : preferenceHelper.getCustomPreference('productManufacturer');
    var productOrigin = (apiProduct && apiProduct.custom && apiProduct.custom.productOrigin) ? apiProduct.custom.productOrigin : preferenceHelper.getCustomPreference('productCountryOfOrigin');
    var productQuantity = preferenceHelper.getCustomPreference('productQuantity');
    productManufacturer = !empty(productManufacturer) ? productManufacturer : null;
    productOrigin = !empty(productOrigin) ? productOrigin : null;
    productQuantity = !empty(productQuantity) ? productQuantity : null;
    var legalText = {
        productManufacturer: productManufacturer,
        productOrigin: productOrigin,
        productQuantity: productQuantity
    };
    viewData.legalText = legalText;

    res.setViewData(viewData);
    next();
});

server.get('PDPButtonActions', function (req, res, next) {
    var showProductPageHelperResult = productHelpers.showProductPage(req.querystring, req.pageMetaData);
    var product = showProductPageHelperResult.product;
    var accessoriesArticleType = preferenceHelper.getCustomPreference('accessoriesArticleType');
    var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
    var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
    var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
    var plpActionButtons = {};
    plpActionButtons.validateATS = false;

    var isCustomizable = req.querystring.isCustomizable === 'true';

    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var sourcePrice = preferenceHelper.getCustomPreference('requestPrice') || 0;
    var convertedPrice;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        convertedPrice = feedHelpers.priceByCurrency(sourcePrice, session.custom.currencyCode + 'PriceBook');
    } else {
        convertedPrice = sourcePrice;
    }
    if (product.articleType === accessoriesArticleType || product.articleType === giftVoucherArticleType || product.articleType === paperGoldArticleType || product.articleType === paperSilverArticleType) {
        plpActionButtons.validateATS = true;
    }
    var showRequestPriceForInternationalCustomers = preferenceHelper.getCustomPreference('showRequestPriceForInternationalCustomers');

    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';

    var productAvailabilityDetails = null;
    if (product) {
        productAvailabilityDetails = productHelpers.getProductAvailabilityDetails(product);
    }
    var alreadyinCart = session.custom.alreadyinProductCart ? JSON.parse(session.custom.alreadyinProductCart) : [];
    var isAlreadyInCart = null;
    if (alreadyinCart && alreadyinCart.length > 0) {
        isAlreadyInCart = alreadyinCart.includes(product.id);
    }
    session.custom.alreadyinProductCart = null;
    var productOrderable = true;
    var isGiftVoucherProduct = false;
    if (product && product.giftVoucher === true) {
        isGiftVoucherProduct = true;

        if (currencyCode !== 'INR') {
            productOrderable = false;
        }
    }
    if (product && product.coinOrBar) {
        if (product.productType === 'master') {
            productOrderable = false;
        }
    }
    var registryId = session.privacy.lastCreatedRegistryId;
    if (registryId && registryId.indexOf('_') > -1) {
        var parts = registryId.split('_');
        if (parts.length >= 3) {
            registryId = parts[parts.length - 1];
        }
    }
    var registry;
    var isAlreadyRegister;

    if (registryId) {
        registry = ProductListMgr.getProductList(registryId);
        if (registry && registry.productItems) {
            var registryProductItems = registry.productItems;
            for (var i = 0; i < registryProductItems.length; i++) {
                if (registryProductItems[i].productID === product.id) {
                    isAlreadyRegister = true;
                    break;
                }
            }
        }
    }
    var addToCartUrl = URLUtils.url('Cart-AddProduct');

    var enableBulkOrder = false;

    var isBuyNowEnabled = Site.getCurrent().getCustomPreferenceValue('isBuyNowEnabled');
    enableBulkOrder = Site.getCurrent().getCustomPreferenceValue('enableBulkOrder');

    var customer = req.currentCustomer.raw;

    var customerRecord = null;
    var isAuthenticated = false;

    if (!empty(customer.profile)) {
        customerRecord = {
            customerTitle: customer.profile.custom.customerTitle.displayValue || null,
            firstName: customer.profile.firstName || null,
            lastName: customer.profile.lastName || null,
            mobileDialingCode: customer.profile.custom.mobileDialingCode || null,
            phone: customer.profile.phoneHome || null,
            email: customer.profile.email || null
        };
        isAuthenticated = customer.authenticated;
    }
    if (product) {
        plpActionButtons.ATS = product.availability.ATS > 0 ? true : false; // eslint-disable-line
        plpActionButtons.isCustomizable = product.isCustomizable;
        plpActionButtons.availabilityStatusValues = product.availabilityStatusValues;
        plpActionButtons.availabilityMessage = product.availabilityMessage;
    }
    var ContentMgr = require('dw/content/ContentMgr');
    var notifyMecontentAsset = ContentMgr.getContent('notifyMeCta');

    var amount;
    var guestLoginMessage;
    if (currencyCode === 'INR') {
        if (product && product.price && product.price.sales.value) {
            amount = preferenceHelper.getCustomPreference('guestLoginAmount');
            guestLoginMessage = product.price.sales.value > amount;
        }
    } else if (product && product.price && product.price.sales.value) {
        if (product && product.price && product.price.sales.value) {
            amount = preferenceHelper.getCustomPreference('guestLoginAmountForiegn');
            guestLoginMessage = product.price.sales.value > amount;
        }
    }
    var displayButton;
    if (plpActionButtons.validateATS === false) {
        displayButton = plpActionButtons.ATS; // eslint-disable-line
    } else {
        displayButton = plpActionButtons.ATS; // eslint-disable-line
    }
    res.render('product/components/pdpButtonActions', {
        product,
        isCustomizable,
        displayButton,
        plpActionButtons,
        priceRequestThreshold: convertedPrice,
        showRequestPriceForInternationalCustomers,
        currencyCode,
        productAvailabilityDetails,
        productOrderable,
        isGiftVoucherProduct,
        addToCartUrl,
        enableBulkOrder,
        isBuyNowEnabled,
        customerRecord,
        isAuthenticated,
        notifyMecontentAsset,
        guestLoginMessage,
        guestLoginAmount: amount,
        isAlreadyInCart,
        registryId,
        isAlreadyRegister
    });

    return next();
});

/**
 * Renders the sticky row via remote include so cached pages don't serve stale button state.
 * Expects querystring.pid and optional isCustomizable flag.
 */
server.get('StickyRow', function (req, res, next) {
    var showProductPageHelperResult = productHelpers.showProductPage(req.querystring, req.pageMetaData);
    var product = showProductPageHelperResult.product;

    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var sourcePrice = preferenceHelper.getCustomPreference('requestPrice') || 0;
    var convertedPrice;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        convertedPrice = feedHelpers.priceByCurrency(sourcePrice, session.custom.currencyCode + 'PriceBook');
    } else {
        convertedPrice = sourcePrice;
    }

    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';

    var productAvailabilityDetails = null;
    if (product) {
        productAvailabilityDetails = productHelpers.getProductAvailabilityDetails(product);
    }

    var customer = req.currentCustomer.raw;
    var customerRecord;
    if (!empty(customer.profile)) {
        customerRecord = {
            firstName: customer.profile.firstName || null,
            lastName: customer.profile.lastName || null,
            phone: customer.profile.phoneHome || null,
            email: customer.profile.email || null
        };
    }
    var isAuthenticated = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated;
    var registryId = session.privacy.lastCreatedRegistryId;
    if (registryId && registryId.indexOf('_') > -1) {
        var parts = registryId.split('_');
        if (parts.length >= 3) {
            registryId = parts[parts.length - 1];
        }
    }
    var registry;
    var isAlreadyRegister;

    if (registryId) {
        registry = ProductListMgr.getProductList(registryId);
        if (registry && registry.productItems) {
            var registryProductItems = registry.productItems;
            for (var i = 0; i < registryProductItems.length; i++) {
                if (registryProductItems[i].productID === product.id) {
                    isAlreadyRegister = true;
                    break;
                }
            }
        }
    }
    res.render('product/components/stickyRow', {
        product: product,
        priceRequestThreshold: convertedPrice,
        currencyCode: currencyCode,
        productAvailabilityDetails: productAvailabilityDetails,
        customerRecord: customerRecord,
        isAuthenticated: isAuthenticated,
        isAlreadyRegister: isAlreadyRegister,
        registryId: registryId
    });

    return next();
});

/**
 * Enhances the product variation response for gold coin products by:
 *
 * - Calculating total available stock across related product IDs.
 * - Generating quantity selection options based on minimum and step quantity.
 * - Appending query parameters to URLs for each quantity option.
 * - Updating the product's `quantities`, `readyToOrder`, and `available` properties.
 *
 * This logic ensures proper quantity handling and variation URL generation
 * for products like gold coins that consist of multiple related SKUs.
 *
 * @param {Object} req - The HTTP request object.
 * @param {Object} res - The HTTP response object.
 * @param {Function} next - Callback to pass control to the next middleware.
 */
server.append('Variation', function (req, res, next) {
    var viewData = res.getViewData();
    var product = viewData.product;

    if (product && product.coinOrBar) {
        viewData.product = productHelpers.getGoldCoinsQuantity(product);
    }
    res.setViewData(viewData);
    next();
});

/**
 * Renders the size guide modal for a product.
 * Fetches related size guide product, content, and cart info.
 *
 * @function Product-SizeGuide
 */
server.get('SizeGuide', function (req, res, next) {
    var ContentMgr = require('dw/content/ContentMgr');
    var productHelper = require('*/cartridge/scripts/helpers/productHelpers');

    var productId = req.querystring.pid;
    var product = ProductMgr.getProduct(productId);

    var sizeGuideProductId = null;
    var sizeGuideProductDetails = null;
    var sizeGuideExistsInCart = false;
    var sizeGuideBanner = null;
    var sizeGuideChart = null;
    var sizeGuideResult;

    if (product && product.primaryCategory && product.primaryCategory.custom.sizeGuideReference) {
        var referenceData = product.primaryCategory.custom.sizeGuideReference.split(',');

        sizeGuideProductId = referenceData[0] && referenceData[0].trim();

        if (sizeGuideProductId) {
            sizeGuideResult = productHelper.showProductPage({ pid: sizeGuideProductId }, req.pageMetaData);
            sizeGuideProductDetails = sizeGuideResult.product;
        }

        if (referenceData.length > 1) {
            sizeGuideBanner = ContentMgr.getContent(referenceData[1].trim());
        }

        if (referenceData.length > 2) {
            sizeGuideChart = ContentMgr.getContent(referenceData[2].trim());
        }
    }

    var currentBasket = BasketMgr.getCurrentBasket();
    if (currentBasket && sizeGuideProductId) {
        var guideLineItems = currentBasket.getProductLineItems(sizeGuideProductId);
        sizeGuideExistsInCart = guideLineItems.length > 0;
    }

    res.render('product/components/sizeGuideModal', {
        sizeGuideProductId: sizeGuideProductId,
        sizeGuideProductDetails: sizeGuideProductDetails,
        sizeGuideExistsInCart: sizeGuideExistsInCart,
        sizeGuideBanner: sizeGuideBanner,
        sizeGuideChart: sizeGuideChart,
        addToCartUrl: sizeGuideResult.addToCartUrl,
        goToCartUrl: URLUtils.url('Cart-Show')
    });
    next();
});

/**
 * Creates StoneFacts data for a given product.
 *
 * @function
 * @name Product~StoneFacts
 * @memberof Product
 * @param {dw.system.Request} req - The request object.
 * @param {dw.system.Response} res - The response object.
 * @param {Function} next - The callback to pass control to the next middleware.
 */
server.get('StoneFacts', cache.applyDefaultCache, function (req, res, next) {
    var pid = req.querystring.pid;
    var product = ProductMgr.getProduct(pid);
    var stoneFactDetails = [];
    if (product) {
        var result = productHelpers.getEnrichedStoneData(product);
        stoneFactDetails = result.stoneFactDetails;
    }
    res.render('product/components/stoneFacts', {
        stoneFactDetails: stoneFactDetails
    });
    next();
});

/**
 * PDP Enquiry Form submission endpoint.
 * Submits enquiry data to Sales Cloud and returns JSON response.
 * @param {dw.system.Request} req - Request with form & customer info.
 * @param {dw.system.Response} res - Response object.
 * @param {function} next - Middleware callback.
 * @returns {void} JSON { success: true|false }
 */
server.post('EnquireForm', function (req, res, next) {
    var isAuthenticated = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated;
    var enquiryForm = server.forms.getForm('pdpEnquiryForm');
    var form = req.form;
    var customerNumber;
    if (isAuthenticated) {
        var customerNo = req.currentCustomer && req.currentCustomer.profile && req.currentCustomer.profile.customerNo;
        var customer = CustomerMgr.getCustomerByCustomerNumber(customerNo);
        if (customer && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) {
            customerNumber = customer.profile.custom.erpCustomerId;
        }
    }
    var tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    var SalesCloudServiceResult = createLeadHelper.createEnquiryLeadHelper(enquiryForm, form, isAuthenticated, customerNumber, tokenCreated);
    if (SalesCloudServiceResult.status === 'OK' && SalesCloudServiceResult.success) {
        res.json({ success: SalesCloudServiceResult.success });
    } else {
        res.json({ success: SalesCloudServiceResult.success });
    }
    next();
});

/**
 * Request Price form submission endpoint.
 * Submits price request data to Sales Cloud and returns JSON response.
 * @param {dw.system.Request} req - Request with form & customer info.
 * @param {dw.system.Response} res - Response object.
 * @param {function} next - Middleware callback.
 * @returns {void} JSON { success: true|false }
 */
server.post('RequestPrice', function (req, res, next) {
    var isAuthenticated = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated;
    var priceRequestForm = server.forms.getForm('priceRequestForm');
    var form = req.form;
    var customerNumber;
    if (isAuthenticated) {
        var customerNo = req.currentCustomer && req.currentCustomer.profile && req.currentCustomer.profile.customerNo;
        var customer = CustomerMgr.getCustomerByCustomerNumber(customerNo);

        if (customer && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) {
            customerNumber = customer.profile.custom.erpCustomerId;
        }
    }
    var tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    var SalesCloudServiceResult = createLeadHelper.createRequestPriceLeadHelper(priceRequestForm, form, isAuthenticated, customerNumber, tokenCreated);
    if (SalesCloudServiceResult.status === 'OK' && SalesCloudServiceResult.success) {
        res.json({ success: SalesCloudServiceResult.success });
    } else {
        res.json({ success: SalesCloudServiceResult.success });
    }
    next();
});

/**
 * Bulk Order Request form submission endpoint.
 * Submits bulk order enquiry data to Sales Cloud and returns JSON response.
 * @param {dw.system.Request} req - Request with form & customer info.
 * @param {dw.system.Response} res - Response object.
 * @param {function} next - Middleware callback.
 * @returns {void} JSON response with:
 *  - success {boolean|string}
 *  - data {Object} (optional)
 *  - isRegistered {boolean} (optional)
 *  - customer {Object} (optional)
 *  - productDetails {Object} (optional)
 */
server.post('BulkOrderRequest', function (req, res, next) {
    var isAuthenticated = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated;
    var bulkOrderForm = server.forms.getForm('guestBulkOrderForm');
    var form = req.form;
    var customerNumber;
    if (isAuthenticated) {
        var customerNo = req.currentCustomer && req.currentCustomer.profile && req.currentCustomer.profile.customerNo;
        var customer = CustomerMgr.getCustomerByCustomerNumber(customerNo);

        if (customer && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) {
            customerNumber = customer.profile.custom.erpCustomerId;
        }
    }
    var tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    var SalesCloudServiceResult = createLeadHelper.createBulkOrderLeadHelper(bulkOrderForm, form, isAuthenticated, req, customerNumber, tokenCreated);
    if (SalesCloudServiceResult.status === 'OK' && SalesCloudServiceResult.successmsg) {
        res.json({
            success: SalesCloudServiceResult.successmsg,
            data: SalesCloudServiceResult.data,
            isRegistered: SalesCloudServiceResult.isAuthenticated,
            customer: SalesCloudServiceResult.customerData,
            productDetails: SalesCloudServiceResult.productDetails
        });
        return next();
    }
    res.json({
        success: SalesCloudServiceResult.successmsg
    });
    return next();
});

server.get('Wishliststatus', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var pid = req.querystring.pid;
    var wishlistStatus;
    if (pid && customer) {
        var list = productListHelper.getCurrentOrNewList(customer, {
            type: 10
        });
        var config = {
            qty: 1,
            req: req,
            type: 10
        };
        wishlistStatus = productListHelper.itemExists(list, pid, config);
    }
    res.render('product/wishlisticonpdp', {
        inWishlist: wishlistStatus,
        productid: pid
    });
    next();
});

server.get('FormEnquire', function (req, res, next) {
    var showProductPageHelperResult = productHelpers.showProductPage(req.querystring, req.pageMetaData);
    var product = showProductPageHelperResult.product;
    var pdpEnquiryForm = server.forms.getForm('pdpEnquiryForm');
    var customer = req.currentCustomer.raw;
    var customerRecord = null;
    var isAuthenticated = false;
    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
    if (!empty(customer.profile)) {
        customerRecord = {
            customertitle: customer.profile.custom.customerTitle.displayValue || null,
            firstName: customer.profile.firstName || null,
            lastName: customer.profile.lastName || null,
            mobileDialingCode: customer.profile.custom.mobileDialingCode || null,
            phone: customer.profile.phoneHome || null,
            email: customer.profile.email || null
        };

        isAuthenticated = customer.authenticated;
    }
    res.render('product/components/enquireForm', {
        product: product,
        pdpEnquiryForm: pdpEnquiryForm,
        isAuthenticated: isAuthenticated,
        customerRecord: customerRecord,
        salutationOptions: salutationOptions
    });
    next();
});

server.get('FormBulkOrder', function (req, res, next) {
    var showProductPageHelperResult = productHelpers.showProductPage(req.querystring, req.pageMetaData);
    var product = showProductPageHelperResult.product;

    var updateQuantityUrl = URLUtils.url('Cart-UpdateQuantity').toString();
    var removeProductLineItem = URLUtils.url('Cart-RemoveProductLineItem').toString();
    var bulkOrderMaxQty = Site.getCurrent().getCustomPreferenceValue('bulkOrderMaxQty');

    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;

    var bulkOrderForm = server.forms.getForm('guestBulkOrderForm');

    var isProductPerpetual = false;
    if (product && product.availabilityModel && product.availabilityModel.inventoryRecord) {
        isProductPerpetual = product.availabilityModel.inventoryRecord.perpetual;
    }

    var customer = req.currentCustomer.raw;
    productHelpers.populateBulkOrderForm(bulkOrderForm, customer);
    var mobileDialingCode = (customer && customer.profile && customer.profile.custom && customer.profile.custom.mobileDialingCode) || '';
    if (customer && customer.profile) {
        bulkOrderForm.customerTitle.value = customer.profile.custom.customerTitle.displayValue || '';
        bulkOrderForm.firstName.value = customer.profile.firstName || '';
        bulkOrderForm.lastName.value = customer.profile.lastName || '';
        bulkOrderForm.phone.value = customer.profile.phoneHome || '';
        bulkOrderForm.email.value = customer.profile.email || '';
        bulkOrderForm.company.value = customer.profile.companyName || '';
    }

    var productAvailabilityDetails = null;
    if (product) {
        productAvailabilityDetails = productHelpers.getProductAvailabilityDetails(product);
    }

    res.render('product/components/productBulkOrder', {
        product: product,
        updateQuantityUrl: updateQuantityUrl,
        bulkOrderMaxQty: bulkOrderMaxQty,
        bulkOrderForm: bulkOrderForm,
        removeProductLineItem: removeProductLineItem,
        // StringUtils: StringUtils,
        productAvailabilityDetails: productAvailabilityDetails,
        isProductPerpetual: isProductPerpetual,
        mobileDialingCode: mobileDialingCode,
        salutationOptions: salutationOptions
    });

    return next();
});

/**
 * Renders diamond product detail page from DiamondOnCall API
 * This route handles virtual products from external API, not SFCC catalog
 *
 * @function Product-ShowDiamond
 * @param {string} stockId - DiamondOnCall stock ID (querystring parameter)
 */
server.get('ShowDiamond', currencyUpdate, function (req, res, next) {
    var diamondOnCallService = require('*/cartridge/scripts/services/DiamondOnCallService');
    var diamondOnCallHelper = require('*/cartridge/scripts/helpers/diamondOnCallHelper');
    var stockId = req.querystring.stockId;

    // Validate stock ID
    if (!stockId || !diamondOnCallHelper.isValidStockId(stockId)) {
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    // Get authentication token
    var apiKey = preferenceHelper.getCustomPreference('diamondOnCallAPIKey') || '9c0730c475df4862c0062db91327a697';
    var authResult = diamondOnCallService.getAuthToken(apiKey);

    if (!authResult.success) {
        res.render('error/notFound', {
            errorMessage: Resource.msg('error.diamond.auth.failed', 'product', null) || 'Unable to authenticate with diamond service'
        });
        return next();
    }

    // Get diamond details
    var diamondResult = diamondOnCallService.getDiamondDetail(stockId, authResult.token);

    if (!diamondResult.success || !diamondResult.data) {
        res.render('error/errorPage', {
            errorMessage: Resource.msg('error.diamond.not.found', 'product', null) || 'Diamond not found'
        });
        return next();
    }

    // Transform API data to product model
    var product = diamondOnCallHelper.transformDiamondToProduct(diamondResult.data, stockId);

    if (!product) {
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    // Add breadcrumbs
    product.breadcrumbs = diamondOnCallHelper.createDiamondBreadcrumbs(product);

    // Get customer info
    var customer = req.currentCustomer.raw;
    var customerRecord = null;
    var isAuthenticated = false;

    if (!empty(customer.profile)) {
        customerRecord = {
            firstName: customer.profile.firstName || null,
            lastName: customer.profile.lastName || null,
            phone: customer.profile.phoneHome || null,
            email: customer.profile.email || null
        };
        isAuthenticated = customer.authenticated;
    }

    // Currency info
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';

    // Prepare view data
    var viewData = {
        product: product,
        breadcrumbs: product.breadcrumbs,
        customerRecord: customerRecord,
        isAuthenticated: isAuthenticated,
        currencyCode: currencyCode,
        addToCartUrl: URLUtils.url('Cart-AddDiamondProduct').toString(),
        isDiamondOnCall: true,
        stockId: stockId
    };

    // Render diamond PDP template
    res.render('product/diamondProductDetail', viewData);

    return next();
});

/**
 * Create DiamondOnCall product in catalog via OCAPI
 * Creates product with category assignment and inventory
 *
 * @function Product-CreateDiamondProduct
 */
server.post('CreateDiamondProduct', function (req, res, next) {
    var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');

    var stockId = req.form.stockId;
    var productName = req.form.productName;

    if (!stockId || !productName) {
        res.json({
            error: true,
            message: Resource.msg('error.invalid.diamond.data', 'product', null) || 'Invalid diamond data'
        });
        return next();
    }

    stockId = 'DOC_' + stockId;
    try {
        // Check if product already exists
        var existingProduct = ProductMgr.getProduct(stockId);
        if (existingProduct && existingProduct.online) {
            res.json({
                success: true,
                productId: stockId,
                message: 'Product already exists'
            });
            return next();
        }

        // Create product via OCAPI Data API
        var productPayload = {
            id: stockId,
            name: {
                default: productName
            },
            online_flag: {
                default: true
            },
            searchable: {
                default: false
            },
            tax_class_id: Site.getCurrent().getCustomPreferenceValue('docTaxClassId'),
            page_title: {
                default: productName
            },
            owning_catalog_id: Site.getCurrent().getCustomPreferenceValue('docOwningCatalogId'),
            c_isDiamondOnCall: true,
            c_availabilityStatus: 1,
            c_storeId: 'DOC'
        };

        var productResult = ocapiHelper.createProduct(stockId, productPayload);

        if (!productResult.ok) {
            dw.system.Logger.error('Failed to create diamond product {0}: {1}', stockId, productResult.errorMessage);
            res.json({
                error: true,
                message: 'Unable to create diamond product'
            });
            return next();
        }

        // Assign product to category
        var catalogId = Site.getCurrent().getCustomPreferenceValue('docSiteCatalogId');
        var categoryId = Site.getCurrent().getCustomPreferenceValue('docCategoryId');
        var categoryResult = ocapiHelper.assignProductToCategory(catalogId, categoryId, stockId);

        if (!categoryResult.ok) {
            dw.system.Logger.warn('Failed to assign diamond product {0} to category: {1}', stockId, categoryResult.errorMessage);
        }

        // sync OCI internal inventory for newly created DOC SKU
        try {
            var createdProductForOCI = ProductMgr.getProduct(stockId);
            if (!createdProductForOCI) {
                dw.system.Logger.warn('Unable to sync OCI inventory: Product {0} not found after inventory creation', stockId);
            } else {
                var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
                var ociLocationGraphService = require('*/cartridge/scripts/helpers/ociHelper');
                var Logger = require('dw/system/Logger');

                var tokenCreated = cacheHelper.getOciAdminToken();
                var ociBatchPayload = {};
                var ociBatchUpdate = null;

                var ociLocationGraphUploadedID = ociLocationGraphService.getLocationGraph(tokenCreated);
                if (!empty(ociLocationGraphUploadedID)) {
                    var inputPayload = [];
                    var record = {};
                    record.locationIdentifier = 'DOC';
                    record.onHand = '1';
                    record.safetyStockCount = 0;
                    record.stockKeepingUnit = createdProductForOCI.ID;
                    record.actionRequestId = ociLocationGraphUploadedID;
                    record.effectiveDate = new Date().toISOString();
                    inputPayload.push(record);
                    ociBatchPayload = {
                        records: inputPayload
                    };
                    ociBatchUpdate = ociLocationGraphService.getOCIBatchUpdate(ociBatchPayload, tokenCreated);
                }
                Logger.info('syncOCIInventoryStatus called: {0}, {1}', JSON.stringify(ociBatchUpdate), stockId);
            }
        } catch (ociSyncErr) {
            var ociSyncErrMsg = ociSyncErr instanceof Error ? (ociSyncErr.message + (ociSyncErr.stack || '')) : String(ociSyncErr);
            dw.system.Logger.warn('Failed to sync OCI inventory for diamond {0}: {1}', stockId, ociSyncErrMsg);
        }

        res.json({
            success: true,
            productId: stockId,
            message: 'Diamond product created successfully'
        });
    } catch (e) {
        var errorMsg = e instanceof Error ? (e.message + (e.stack || '')) : String(e);
        dw.system.Logger.error('Error creating diamond product: {0}', errorMsg);
        res.json({
            error: true,
            message: 'Unable to create diamond product'
        });
    }

    return next();
});

/**
 * Add DiamondOnCall product to cart
 * Handles adding virtual diamond products to basket using dummy product CKC_DOC
 *
 * @function Product-AddDiamondToCart
 */
server.post('AddDiamondToCart', function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');

    var stockId = req.form.stockId;
    var productName = req.form.productName;
    var price = parseFloat(req.form.price);
    var imageUrl = req.form.image;

    if (!stockId || !price || !productName) {
        res.json({
            error: true,
            message: Resource.msg('error.invalid.diamond.data', 'product', null) || 'Invalid diamond data'
        });
        return next();
    }

    var currentBasket = BasketMgr.getCurrentOrNewBasket();
    var result;

    try {
        // Add product to cart (product should already be created via CreateDiamondProduct route)
        dw.system.Transaction.wrap(function () {
            var diamondProduct = ProductMgr.getProduct(stockId);

            if (!diamondProduct) {
                dw.system.Logger.error('Diamond product {0} not found after creation', stockId);
                result = { error: true };
                return;
            }

            // Create product line item - now each diamond has unique product ID
            var productLineItem = currentBasket.createProductLineItem(
                diamondProduct,
                diamondProduct.optionModel,
                currentBasket.defaultShipment
            );

            productLineItem.setQuantityValue(1);

            // Set custom attributes
            productLineItem.custom.isDiamondOnCall = true;
            productLineItem.custom.docStockId = stockId;
            productLineItem.custom.docProductName = productName;

            // Ensure price is a number
            var diamondPrice = parseFloat(price);
            dw.system.Logger.info('DiamondOnCall AddDiamondToCart: Setting diamondPrice={0} (type: {1})', diamondPrice, typeof diamondPrice);

            productLineItem.custom.docPrice = diamondPrice;
            productLineItem.custom.isDiamondOnCall = true;
            productLineItem.custom.productImageUrl = imageUrl || '';

            // Set price from API - do this BEFORE calculate
            productLineItem.setPriceValue(diamondPrice);

            result = {
                error: false,
                uuid: productLineItem.UUID
            };
        });

        // Check if product line item creation failed
        if (result && result.error) {
            res.json({
                error: true,
                message: Resource.msg('error.add.to.cart', 'product', null) || 'Unable to add diamond to cart'
            });
            return next();
        }

        var basketModel = new CartModel(currentBasket);

        res.json({
            success: true,
            message: Resource.msg('success.diamond.added', 'product', null) || 'Diamond added to cart',
            cart: basketModel,
            cartUrl: URLUtils.url('Cart-Show').toString()
        });
    } catch (e) {
        var errorMsg = e instanceof Error ? (e.message + (e.stack || '')) : String(e);
        dw.system.Logger.error('Error adding diamond to cart: {0}', errorMsg);
        res.json({
            error: true,
            message: Resource.msg('error.add.to.cart', 'product', null) || 'Unable to add diamond to cart'
        });
    }

    return next();
});

server.get('QuantityValue', function (req, res, next) {
    var selectedAttr = req.querystring.selectedAttr;
    var showProductPageHelperResult = productHelpers.showProductPage(req.querystring, req.pageMetaData);
    var product = showProductPageHelperResult.product;
    // If selectedAttr is present, try to get the correct variation
    if (product && selectedAttr) {
        var variationModel = product.variationModel;
        if (variationModel && variationModel.getProductVariationAttribute()) {
            var attr = variationModel.getProductVariationAttribute();
            variationModel.setSelectedAttributeValue(attr.ID, selectedAttr);
            var selectedProduct = variationModel.getSelectedVariant();
            if (selectedProduct) {
                product = selectedProduct;
            }
        }
    }
    if (!product) {
        res.render('error/notFound', {
            errorMessage: Resource.msg('error.product.not.found', 'product', null) || 'Product not found'
        });
        return next();
    }
    var productAvailabilityDetails = productHelpers.getProductAvailabilityDetails(product);
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var viewData = {
        product: product,
        productAvailabilityDetails: productAvailabilityDetails,
        StringUtils: StringUtils,
        Resource: Resource,
        URLUtils: URLUtils,
        updateQuantityUrl: URLUtils.url('Cart-UpdateQuantity').toString(),
        removeProductLineItem: URLUtils.url('Cart-RemoveProductLineItem').toString(),
        currencyCode: currencyCode,
        giftVoucherArticleType: preferenceHelper.getCustomPreference('giftVoucherArticleType'),
        paperGoldArticleType: preferenceHelper.getCustomPreference('paperGoldArticleType'),
        paperSilverArticleType: preferenceHelper.getCustomPreference('paperSilverArticleType')
    };

    res.render('product/components/quantity', viewData);
    return next();
});

module.exports = server.exports();
