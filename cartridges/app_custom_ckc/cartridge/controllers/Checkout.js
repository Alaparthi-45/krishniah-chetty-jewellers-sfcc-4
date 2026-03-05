'use strict';

/**
 * @namespace Checkout
 * Extends base layer Checkout controller and adds cart view data
 */

var server = require('server');
server.extend(module.superModule);
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var Transaction = require('dw/system/Transaction');
var paymentsHelper = require('*/cartridge/scripts/helpers/paymentsHelper');
var Resource = require('dw/web/Resource');
var rpacpcServices = require('*/cartridge/scripts/services/rpacpcServices');
var renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');
var giftVoucherHelpers = require('*/cartridge/scripts/helpers/giftVoucherHelpers');
var File = require('dw/io/File');
var UUIDUtils = require('dw/util/UUIDUtils');
var shippingHelpers = require('*/cartridge/scripts/checkout/shippingHelpers');
/**
 * Main entry point for Checkout
 */

/**
 * Checkout-Begin : The Checkout-Begin endpoint will render the checkout shipping page for both guest shopper and returning shopper
 * @name Base/Checkout-Begin
 * @function
 * @memberof Checkout
 * @param {middleware} - server.middleware.https
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - csrfProtection.generateToken
 * @param {querystringparameter} - stage - a flag indicates the checkout stage
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.replace('Begin', currencyUpdate, server.middleware.https, consentTracking.consent, csrfProtection.generateToken, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var AccountModel = require('*/cartridge/models/account');
    var OrderModel = require('*/cartridge/models/order');
    var URLUtils = require('dw/web/URLUtils');
    var reportingUrlsHelper = require('*/cartridge/scripts/reportingUrls');
    var Locale = require('dw/util/Locale');
    var collections = require('*/cartridge/scripts/util/collections');
    var validationHelpers = require('*/cartridge/scripts/helpers/basketValidationHelpers');
    var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');

    var currentBasket = BasketMgr.getCurrentBasket();
    if (!currentBasket) {
        res.redirect(URLUtils.url('Cart-Show'));
        return next();
    }

    if (giftVoucherHelpers.validateAndMoveGiftVouchers(currentBasket)) {
        res.redirect(URLUtils.url('Cart-Show', 'giftVouchersRemoved', 'true'));
        return next();
    }

    // Reset OTP flag
    Transaction.wrap(function () {
        currentBasket.custom.otpValidatedOnCheckout = false;
        currentBasket.custom.form60Submitted = false;
        currentBasket.custom.panCardSubmitted = false;
    });

    var validatedProducts = validationHelpers.validateProducts(currentBasket);
    if (validatedProducts.error) {
        res.redirect(URLUtils.url('Cart-Show'));
        return next();
    }

    var requestStage = req.querystring.stage;
    var currentStage = requestStage || 'shipping';

    // Check for non-serviceable items only at payment stage
    if (currentStage === 'payment') {
        var hasNonServiceableItems = COHelpers.validateServiceability(currentBasket);
        if (hasNonServiceableItems) {
            res.redirect(URLUtils.url('Cart-Show'));
            return next();
        }
    }

    var flags = paymentsHelper.getCheckoutFlags(currentBasket);
    if (currentStage === 'payment') {
        if (flags.nonIndiaShippingRestrited) {
            res.redirect(URLUtils.url('Checkout-Begin', 'stage', 'shipping'));
            return next();
        }
    }

    if (currentStage === 'shipping') {
        var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
        var hasOutOfStockItems = productHelpers.checkInventoryForCheckout(currentBasket);
        if (hasOutOfStockItems === 'serviceResponseEmpty') {
            res.redirect(URLUtils.url('Cart-Show', 'inventoryCheckFailed', 'true'));
            return next();
        }
        if (hasOutOfStockItems) {
            res.redirect(URLUtils.url('Cart-Show'));
            return next();
        }
    }

    var billingAddress = currentBasket.billingAddress;
    var shipments = currentBasket.shipments;

    var pricelockminutes = preferenceHelper.getCustomPreference('pricelockInMinutes') || 0;
    var isPriceLockEnabled = preferenceHelper.getCustomPreference('enablepricelocker') || false;
    var priceLockTimerMilliseconds;
    var priceLockServerNow;

    var currentCustomer = req.currentCustomer.raw;
    var currentLocale = Locale.getLocale(req.locale.id);
    var preferredAddress;
    var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');

    // Get preferred address but don't apply yet - wait until after BOPIS detection
    if (req.currentCustomer.addressBook && req.currentCustomer.addressBook.preferredAddress) {
        preferredAddress = req.currentCustomer.addressBook.preferredAddress;

        collections.forEach(shipments, function (shipment) {
            var hasBopisItems = false;
            var hasNonBopisItems = false;

            collections.forEach(shipment.productLineItems, function (lineItem) {
                if (COHelpers.isBopisLineItem(lineItem)) {
                    hasBopisItems = true;
                } else {
                    hasNonBopisItems = true;
                }
            });

            if (usingMultiShipping) {
                // Guest + multi-shipping
                if (hasBopisItems && !hasNonBopisItems) {
                    // Pure BOPIS shipment: set store address
                    COHelpers.applyBopisAddressForShipment(shipment);
                } else if (!shipment.shippingAddress) {
                    // Non-BOPIS shipment: do NOT prefill address
                    shipment.createShippingAddress(); // empty
                }
            } else if (preferredAddress) {
                // Single-shipping or registered user
                COHelpers.copyCustomerAddressToShipment(preferredAddress, shipment);
            } else if (session.forms.shippingForm && session.forms.shippingForm.address) {
                COHelpers.copyCustomerAddressToShipment(session.forms.shippingForm.address, shipment);
            } else {
                shipment.createShippingAddress();
            }
        });

        if (!billingAddress) {
            COHelpers.copyCustomerAddressToBilling(preferredAddress);
        }
    }

    // Calculate the basket
    Transaction.wrap(function () {
        COHelpers.ensureNoEmptyShipments(req);
    });

    // Check if basket contains both BOPIS and non-BOPIS items
    var hasBopisItems = false;
    var hasNonBopisItems = false;
    var bopisStores = {};
    var allLineItems = currentBasket.getAllProductLineItems();

    collections.forEach(allLineItems, function (lineItem) {
        if (COHelpers.isBopisLineItem(lineItem)) {
            hasBopisItems = true;
            var storeId = COHelpers.getBopisStoreId(lineItem);
            if (storeId) {
                bopisStores[storeId] = true;
            }
        } else {
            hasNonBopisItems = true;
        }
    });

    // Check if BOPIS items have different stores
    var bopisStoreCount = Object.keys(bopisStores).length;
    var hasMultipleBopisStores = bopisStoreCount > 1;

    // Check if any shipment has mixed BOPIS and non-BOPIS items, or multiple BOPIS stores
    var hasMixedShipment = false;
    collections.forEach(shipments, function (shipment) {
        var shipmentHasBopis = false;
        var shipmentHasNonBopis = false;
        var shipmentBopisStores = {};

        collections.forEach(shipment.productLineItems, function (lineItem) {
            if (COHelpers.isBopisLineItem(lineItem)) {
                shipmentHasBopis = true;
                var storeId = COHelpers.getBopisStoreId(lineItem);
                if (storeId) {
                    shipmentBopisStores[storeId] = true;
                }
            } else {
                shipmentHasNonBopis = true;
            }
        });

        // Mixed if: (1) has both BOPIS and non-BOPIS, or (2) has multiple BOPIS stores in same shipment
        if ((shipmentHasBopis && shipmentHasNonBopis) || Object.keys(shipmentBopisStores).length > 1) {
            hasMixedShipment = true;
        }
    });

    // Enable multi-shipping if: (1) mixed BOPIS/non-BOPIS, or (2) multiple BOPIS stores
    var requiresMultiShipping = (hasBopisItems && hasNonBopisItems) || hasMultipleBopisStores;

    if (requiresMultiShipping && hasMixedShipment) {
        req.session.privacyCache.set('usingMultiShipping', true);

        // Auto-split shipments only when there's a mixed shipment

        Transaction.wrap(function () {
            collections.forEach(shipments, function (shipment) {
                if (shipment.productLineItems.length > 1) {
                    collections.forEach(shipment.productLineItems, function (lineItem) {
                        var uuid = UUIDUtils.createUUID();
                        var newShipment = currentBasket.createShipment(uuid);

                        if (COHelpers.isBopisLineItem(lineItem)) {
                            var store = COHelpers.getStoreForLineItem(lineItem);
                            if (store) {
                                COHelpers.setShipmentAddressFromStore(newShipment, store);
                            }
                        } else if (preferredAddress) {
                            COHelpers.copyCustomerAddressToShipment(preferredAddress, newShipment);
                        }

                        shippingHelpers.selectShippingMethod(newShipment);
                        lineItem.setShipment(newShipment);
                    });
                }
            });

            COHelpers.ensureNoEmptyShipments(req);

            // Ensure any BOPIS-only shipments always use store address
            collections.forEach(currentBasket.shipments, function (shipment) {
                COHelpers.applyBopisAddressForShipment(shipment);
            });
        });
    } else if (requiresMultiShipping && !hasMixedShipment) {
        // Items are already properly split, just enable multi-shipping mode
        req.session.privacyCache.set('usingMultiShipping', true);
    } else {
        // Multi-shipping not required - consolidate all items into default shipment
        req.session.privacyCache.set('usingMultiShipping', false);

        // If there are multiple shipments but multi-shipping is not required, consolidate them
        if (currentBasket.shipments.length > 1) {
            Transaction.wrap(function () {
                var defaultShipment = currentBasket.defaultShipment;
                var shipmentsToRemove = [];

                // Move all items to default shipment
                collections.forEach(currentBasket.shipments, function (shipment) {
                    if (!shipment.default) {
                        collections.forEach(shipment.productLineItems, function (lineItem) {
                            lineItem.setShipment(defaultShipment);
                        });
                        shipmentsToRemove.push(shipment);
                    }
                });

                // Remove empty shipments
                for (var i = 0; i < shipmentsToRemove.length; i++) {
                    currentBasket.removeShipment(shipmentsToRemove[i]);
                }

                // Ensure default shipment has proper address
                if (!defaultShipment.shippingAddress) {
                    if (preferredAddress) {
                        COHelpers.copyCustomerAddressToShipment(preferredAddress, defaultShipment);
                    } else {
                        defaultShipment.createShippingAddress();
                    }
                }

                shippingHelpers.selectShippingMethod(defaultShipment);
            });
        }
    }

    if (currentBasket.currencyCode !== req.session.currency.currencyCode) {
        Transaction.wrap(function () {
            currentBasket.updateCurrency();
        });
    }

    COHelpers.recalculateBasket(currentBasket);

    // Price-lock timer can be (re)initialized during basket recalculation.
    // Read these values AFTER recalc so the UI gets a fresh expiry when the timer is 00:00.
    priceLockServerNow = new Date().getTime();
    if (currentBasket && currentBasket.custom.priceLockTimerMilliseconds) {
        priceLockTimerMilliseconds = currentBasket.custom.priceLockTimerMilliseconds;
    }

    var guestCustomerForm = COHelpers.prepareCustomerForm('coCustomer');
    var registeredCustomerForm = COHelpers.prepareCustomerForm('coRegisteredCustomer');
    var shippingForm = COHelpers.prepareShippingForm();
    var billingForm = COHelpers.prepareBillingForm();
    usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');

    // BOPIS-only (single-shipping) checkout: force shipment shipping address to store address
    // and disable shipping address add/edit UI.
    var isBopisOnlySingleShipping = false;
    if (!usingMultiShipping && currentBasket && currentBasket.defaultShipment) {
        isBopisOnlySingleShipping = !shippingBopisShippingHelper.shipmentHasNonBopisItem(currentBasket.defaultShipment)
            && currentBasket.defaultShipment.productLineItems
            && currentBasket.defaultShipment.productLineItems.length > 0;

        if (isBopisOnlySingleShipping) {
            Transaction.wrap(function () {
                COHelpers.applyBopisAddressForShipment(currentBasket.defaultShipment);
            });
        }
    }

    if (preferredAddress) {
        shippingForm.copyFrom(preferredAddress);
        billingForm.copyFrom(preferredAddress);
    }

    // Loop through all shipments and make sure all are valid
    var allValid = COHelpers.ensureValidShipments(currentBasket);

    var orderModel = new OrderModel(
        currentBasket,
        {
            customer: currentCustomer,
            usingMultiShipping: usingMultiShipping,
            shippable: allValid,
            countryCode: currentLocale.country,
            containerView: 'basket'
        }
    );

    orderModel.bopisOnlySingleShipping = isBopisOnlySingleShipping;

    // Get rid of this from top-level ... should be part of OrderModel???
    var currentYear = new Date().getFullYear();
    var creditCardExpirationYears = [];

    for (var j = 0; j < 10; j++) {
        creditCardExpirationYears.push(currentYear + j);
    }

    var accountModel = new AccountModel(req.currentCustomer);

    var reportingURLs;
    reportingURLs = reportingUrlsHelper.getCheckoutReportingURLs(
        currentBasket.UUID,
        2,
        'Shipping'
    );

    // if (currentStage === 'customer') {
    if (accountModel.registeredUser) {
        // Since the shopper already login upon starting checkout, fast forward to shipping stage
        if (requestStage !== 'payment') {
            currentStage = 'shipping';
        }

        // Only need to update email address in basket if start checkout from other page like cart or mini-cart
        // and not on checkout page reload.
        if (!requestStage) {
            Transaction.wrap(function () {
                currentBasket.customerEmail = accountModel.profile.email;
                orderModel.orderEmail = accountModel.profile.email;
            });
        }
    } else if (currentBasket.customerEmail) {
        // Email address has already collected so fast forward to shipping stage
        currentStage = 'shipping';
    }
    // }

    // PAN n form 60
    var panData = {};
    var gstnData = {};
    var form60DownloadURL = preferenceHelper.getCustomPreference('form60DownloadURL');
    var maxPanNForm60FileSize = preferenceHelper.getCustomPreference('maxPanNForm60FileSize');
    var panAllowedTypes = preferenceHelper.getCustomPreference('panAllowedTypes');
    var form60AllowedTypes = preferenceHelper.getCustomPreference('form60AllowedTypes');

    // Pre-fill from Profile if authenticated & already submitted
    if (currentCustomer && currentCustomer.authenticated && currentCustomer.profile) {
        var profile = currentCustomer.profile;
        if (profile.custom.panCardSubmitted) {
            panData = {
                holderName: profile.custom.panCardHolderName,
                panNumber: profile.custom.panCardNumber,
                fileBase64: profile.custom.panCardImageBase64,
                fileName: profile.custom.panCardImageFileName
            };

            Transaction.wrap(function () {
                currentBasket.custom.panCardHolderName = profile.custom.panCardHolderName;
                currentBasket.custom.panCardNumber = profile.custom.panCardNumber;
                currentBasket.custom.panCardImageBase64 = profile.custom.panCardImageBase64;
                currentBasket.custom.panCardSubmitted = true;
                currentBasket.custom.form60Submitted = false;
                if (profile.custom.panCardFilePath) {
                    currentBasket.custom.panCardFilePath = profile.custom.panCardFilePath;
                }
            });
        }

        if (profile.custom.gstnumber) {
            Transaction.wrap(function () {
                currentBasket.custom.gstnumber = profile.custom.gstnumber;
                currentBasket.custom.gstHolderName = profile.custom.gstHolderName;
            });
        }
    }
    // PAN n form 60

    gstnData = {
        gstnumber: currentBasket.custom.gstnumber,
        gstHolderName: currentBasket.custom.gstHolderName
    };

    var otpRequired = false;
    if (currentBasket) {
        var custom = currentBasket.custom;
        if (custom.rppApplied === true
            || custom.myDayDiscountApplied === true
            || custom.loyaltyApplied === true) {
            otpRequired = true;
        }
    }

    // Check if basket contains only gift vouchers to hide price locker
    var hasOnlyGiftVouchers = giftVoucherHelpers.hasOnlyGiftVouchers(currentBasket);

    res.render('checkout/checkout', {
        order: orderModel,
        totals: orderModel.totals,
        customer: accountModel,
        forms: {
            guestCustomerForm: guestCustomerForm,
            registeredCustomerForm: registeredCustomerForm,
            shippingForm: shippingForm,
            billingForm: billingForm
        },
        expirationYears: creditCardExpirationYears,
        currentStage: currentStage,
        reportingURLs: reportingURLs,
        oAuthReentryEndpoint: 2,
        priceLockTimer: pricelockminutes,
        priceLockTimerMilliseconds: priceLockTimerMilliseconds,
        priceLockServerNow: priceLockServerNow,
        isPriceLockEnabled: isPriceLockEnabled,
        panData,
        form60DownloadURL,
        maxPanNForm60FileSize,
        panAllowedTypes,
        form60AllowedTypes,
        otpRequired: otpRequired,
        termsAccepted: session.custom.termsAccepted === true,
        gstnData,
        showPanForm: flags.showPanForm,
        showGstnForm: flags.showGstnForm,
        showCOD: flags.showCOD,
        enableCOD: flags.enableCOD,
        hasOnlyGiftVouchers: hasOnlyGiftVouchers
    });

    return next();
});

/**
 * Checkout-GetGuestAddressForm : Get guest shipping and billing address forms via AJAX
 */
server.get('GetGuestAddressForm', function (req, res, next) {
    // var shippingForm = server.forms.getForm('ckcGuestShippingAddress');
    var guestAddressForm = server.forms.getForm('guestShippingBilling');
    var shippingForm = guestAddressForm.shippingAddress;
    var billingForm = guestAddressForm.billingAddress;
    var reqObj = request;

    guestAddressForm.clear();
    // var billingForm = server.forms.getForm('ckcGuestBillingAddress');

    var parsedCountries = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('shippingCountrySelectorConfig')) : '';
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';

    var forms = {
        shippingForm: shippingForm,
        billingForm: billingForm
    };

    res.render('account/ckcGuestAddressForm', {
        parsedCountries: parsedCountries,
        customerTitlesList: customerTitlesList,
        forms: forms,
        geolocation: reqObj.geolocation
    });

    return next();
});

server.post('SubmitPAN', function (req, res, next) {
    var form = req.form;
    if (!form.panFileBase64 && !form.form60FileBase64) {
        res.json({
            success: false,
            panUploadFail: true,
            message: Resource.msg('error.file.too.heavy', 'checkout', null)
        });
        return next();
    }
    var customer = req.currentCustomer.raw;
    var profilePanCard = req.form.profile;
    var rppPanFlag = req.form.rppPanFlag === 'true';
    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');

    var option = form.panOption;
    var payload;
    var serviceResult;

    // Handle direct file uploads
    var panFileUpload;
    var form60FileUpload;

    try {
        var customerNo = customer && customer.profile ? customer.profile.customerNo : 'guest';

        if (option === 'PAN') {
            var panUploadResult = fileUploadHelper.uploadFile({
                req: req,
                targetPath: File.IMPEX + '/src/customers/' + customerNo + '/pan',
                customerNumber: customerNo,
                impexFolders: 'pan'
            });

            if (panUploadResult.success) {
                panFileUpload = {
                    fileName: panUploadResult.fileName,
                    filePath: panUploadResult.filePath
                };
            }
        } else if (option === 'FORM60') {
            var form60UploadResult = fileUploadHelper.uploadFile({
                req: req,
                targetPath: File.IMPEX + '/src/customers/' + customerNo + '/form60',
                customerNumber: customerNo,
                impexFolders: 'form60'
            });

            if (form60UploadResult.success) {
                form60FileUpload = {
                    fileName: form60UploadResult.fileName,
                    filePath: form60UploadResult.filePath
                };
            }
        }
    } catch (e) {
        // Continue without file upload if it fails
    }

    if (option === 'PAN') {
        // Verify PAN via RPACPC service
        var panVerificationPayload = rpacpcServices.buildPanVerifyPayload(form);
        var panVerificationserviceResult = rpacpcServices.verifyPAN(panVerificationPayload);
        if (panVerificationserviceResult.ok && panVerificationserviceResult.object.data.status !== 'E') {
            res.json({
                success: false,
                panVerifyFail: true,
                message: Resource.msg('message.pan.verification.failed', 'checkout', null)
            });
            return next();
        }
        // Verify PAN via RPACPC service

        payload = paymentsHelper.buildPanUploadPayload(form, customer);
        serviceResult = sapHelper.uploadPanCardCkcj(payload);
    } else if (option === 'FORM60') {
        payload = paymentsHelper.buildForm60UploadPayload(form, customer);
        serviceResult = sapHelper.uploadPanCardCkcj(payload);
    }

    if (!serviceResult.ok) {
        res.json({
            success: false,
            panUploadFail: true,
            message: Resource.msg('failed.to.upload.or.broken.file', 'checkout', null) // TODO:
        });
        return next();
    }
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentBasket();
    var panForm;

    if (option === 'PAN') {
        var panAllowedTypes = preferenceHelper.getCustomPreference('panAllowedTypes');
        var maxPanNForm60FileSize = preferenceHelper.getCustomPreference('maxPanNForm60FileSize') || 5242880;
        Transaction.wrap(function () {
            if (customer && customer.authenticated && customer.profile) {
                var profile = customer.profile;
                profile.custom.panCardHolderName = form.panHolderName;
                profile.custom.panCardNumber = form.panNumber;
                profile.custom.panCardImageBase64 = form.panFileBase64;
                profile.custom.panCardImageFileName = form.panFileName;
                profile.custom.panCardSubmitted = true;
                if (panFileUpload) {
                    profile.custom.panCardFilePath = panFileUpload.filePath;
                }
            }
            if (!profilePanCard && !rppPanFlag) {
                currentBasket.custom.panCardHolderName = form.panHolderName;
                currentBasket.custom.panCardNumber = form.panNumber;
                currentBasket.custom.panCardImageBase64 = form.panFileBase64;
                currentBasket.custom.form60Submitted = false;
                if (panFileUpload) {
                    currentBasket.custom.panCardFilePath = panFileUpload.filePath;
                }
            }
        });
        if (req.form.erpPanCard) {
            panForm = renderTemplateHelper.getRenderedHtml(
                {
                    maxPanNForm60FileSize: maxPanNForm60FileSize,
                    customer: customer,
                    panAllowedTypes: panAllowedTypes
                },
                'account/erpPanCard'
            );
        } else {
            panForm = renderTemplateHelper.getRenderedHtml(
                {
                    maxPanNForm60FileSize: maxPanNForm60FileSize,
                    customer: customer,
                    panAllowedTypes: panAllowedTypes
                },
                'account/profilePan'
            );
        }
    } else if (option === 'FORM60') {
        Transaction.wrap(function () {
            currentBasket.custom.form60FileBase64 = form.form60FileBase64;
            currentBasket.custom.form60Submitted = true;
            if (form60FileUpload) {
                currentBasket.custom.form60FilePath = form60FileUpload.filePath;

                if (customer && customer.authenticated && customer.profile) {
                    var profile = customer.profile;
                    profile.custom.form60FilePath = form60FileUpload.filePath;
                }
            }
        });
    }

    var successMessage = option === 'PAN'
        ? Resource.msg('message.pan.verified', 'checkout', null)
        : Resource.msg('message.form60.upload.success', 'checkout', null);

    res.json({
        success: true,
        message: successMessage,
        panForm: panForm
    });

    return next();
});

/**
 * POST /ValidateGSTN
 *
 * Validates the GSTIN entered on the checkout Payment page by calling the
 * SAP `checkGstNumber` service and returns a JSON response indicating
 * whether the GSTIN is valid or not.
 *
 * - Reads `gstinNumber` from `req.form`.
 * - Builds a payload and calls `sapHelper.checkGstNumber`.
 * - Compares the service response GSTIN with the input GSTIN.
 * - Sends a JSON response with `success` flag and a localized message.
 *
 * @param {dw.system.Request} req - The current request object.
 * @param {dw.system.Response} res - The current response object.
 * @param {Function} next - The middleware callback to pass control.
 * @returns {void}
 */
server.post('ValidateGSTN', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var gstnumber = req.form.gstinNumber;
    var gstForm;
    var gstHolderName = req.form.gstnHolderName;

    var payload = { gstnumber };

    var serviceResult = sapHelper.checkGstNumber(payload);

    if (serviceResult.ok && serviceResult.object.data.basicDetails.gstin === gstnumber) {
        if (req.form.gstProfile) {
            Transaction.wrap(function () {
                if (req.form.companyname) {
                    customer.profile.companyName = req.form.companyname || '';
                }
                customer.profile.custom.gstnumber = req.form.gstinNumber || '';
                customer.profile.custom.gstHolderName = req.form.gstHolderName || '';
            });

            gstForm = renderTemplateHelper.getRenderedHtml(
                {
                    customer: customer
                },
                'account/gstUpdate'
            );
        } else {
            var BasketMgr = require('dw/order/BasketMgr');
            var currentBasket = BasketMgr.getCurrentBasket();

            Transaction.wrap(function () {
                currentBasket.custom.gstnumber = gstnumber;
                currentBasket.custom.gstHolderName = gstHolderName;
                if (customer && customer.authenticated && customer.profile) {
                    var profile = customer.profile;
                    profile.custom.gstnumber = gstnumber;
                    profile.custom.gstHolderName = gstHolderName;
                }
            });
        }
        res.json({
            success: true,
            gstForm: gstForm,
            message: Resource.msg('message.gstin.verified', 'checkout', null)
        });
    } else {
        res.json({
            success: false,
            message: Resource.msg('message.gstin.verification.failed', 'checkout', null)
        });
    }

    return next();
});

server.post('SetTermsAccepted', function (req, res, next) {
    var accepted = req.form.accepted === 'true';
    session.custom.termsAccepted = accepted;
    res.json({ success: true });
    return next();
});

module.exports = server.exports();
