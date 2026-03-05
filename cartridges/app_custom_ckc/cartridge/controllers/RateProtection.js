'use strict';

/**
 * @namespace Product
 */

var server = require('server');

var Logger = require('dw/system/Logger');
var rateProtectionHelper = require('*/cartridge/scripts/helpers/rateProtectionHelper.js');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');
var ProductMgr = require('dw/catalog/ProductMgr');
var HookMgr = require('dw/system/HookMgr');
var ShippingMgr = require('dw/order/ShippingMgr');
var PaymentMgr = require('dw/order/PaymentMgr');
var Site = require('dw/system/Site');
var Resource = require('dw/web/Resource');
var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
var razorPayHelpers = require('*/cartridge/scripts/helpers/razorpayHelpers');
const basketCalculationHelpers = require('../../../app_storefront_base/cartridge/scripts/helpers/basketCalculationHelpers');
var serviceOrderHelper = require('*/cartridge/scripts/helpers/serviceOrderHelper'); // serviceOrderHelper
var URLUtils = require('dw/web/URLUtils');
const sapHelper = require('*/cartridge/scripts/services/sapHelper');

var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');
var salesLeadService = require('*/cartridge/scripts/services/salesLeadService');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var rppLeadLogger = Logger.getLogger('rppLeadLogger', 'rppLeadLogger');
var rppEnrollment = Logger.getLogger('rppEnrollment', 'rppEnrollment');
var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');

/**
 * RateProtection-CheckPlans : Checks GAAP/GSTD plans for basket items
 * Calls SAP helper for ZCL_GAAP_CUST or ZCL_GSTD_CUST based on product type
 * @name RateProtection-CheckPlans
 * @function
 * @memberof module:controllers/RateProtection
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.get('CheckPlans', server.middleware.https, function (req, res, next) {
    var basket = BasketMgr.getCurrentBasket();
    var rppPlans = rateProtectionHelper.getCustomerPlans(basket);
    res.json(rppPlans);
    return next();
});

/**
 * Controller to fetch rate protection plans for the current customer's basket.
 * Calls SAP services for each line item based on product entity attribute.
 *
 * @name GetRateProtectionPlans
 * @function
 * @memberof module:controllers/RateProtection
 * @param {Object} req - The request object
 * @param {Object} res - The response object
 * @param {Function} next - The next middleware function
 */
server.get('GetRateProtectionPlans', server.middleware.https, function (req, res, next) {
    var plans = {};
    var basket = BasketMgr.getCurrentBasket();
    if (customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId && basket) {
        var erpCustomerId = (customer.profile && customer.profile.custom.erpCustomerId);
        plans = rateProtectionHelper.processBasketForSapPlans(basket, erpCustomerId);
    }

    res.render('checkout/cart/rateProtectionPlan', {
        maturedPlans: plans.maturedPlans || [],
        openPlans: plans.openPlans || [],
        errorMessage: null
    });

    return next();
});

server.post('RedeemPlan', function (req, res, next) {
    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.json({ success: false, message: 'No active basket' });
        return next();
    }

    var requestData = JSON.parse(req.body);
    var rateProtectionPlan = JSON.parse(requestData.plan);
    var benefitType = requestData.benefitType;
    var isRPPEligible = productPriceHelpers.isRPPEligible(currentBasket);
    if (!isRPPEligible) {
        res.json({ success: false, message: 'Please remove all other coupons,vouchers and benefits and apply Rate protection plans!' });
        return next();
    }

    /**
     * Returns true if the value is non-empty after trimming.
     * @param {*} value - any
     * @returns {boolean} true when value has text
     */
    function hasText(value) {
        return value !== null && value !== undefined && String(value).replace(/^[\s\uFEFF]+|[\s\uFEFF]+$/g, '') !== '';
    }

    /**
     * Collect existing applied RPP plan IDs from basket price adjustments.
     * We rely on adjustmentType='RPP' and externalAdjustmentId which is set by productPriceHelpers.applyRateProtectionPlanV1.
     *
     * @param {dw.order.Basket} basket - current basket
     * @returns {Object} map of planId => true
     */
    function getAppliedRppPlanIdMap(basket) {
        var map = {};
        if (!basket) {
            return map;
        }

        var plis = basket.getAllProductLineItems().toArray();
        for (var i = 0; i < plis.length; i++) {
            var pli = plis[i];
            if (pli && pli.priceAdjustments && pli.priceAdjustments.length > 0) {
                var adjs = pli.priceAdjustments.toArray();
                for (var j = 0; j < adjs.length; j++) {
                    var adj = adjs[j];
                    if (adj && adj.custom && adj.custom.adjustmentType === 'RPP' && hasText(adj.custom.externalAdjustmentId)) {
                        map[String(adj.custom.externalAdjustmentId)] = true;
                    }
                }
            }
        }

        return map;
    }

    // Validate Plan with Server
    var planId = rateProtectionPlan.id;
    var entity = rateProtectionPlan.entity;
    var erpCustomerId = (customer.profile && customer.profile.custom.erpCustomerId);

    // Restriction:
    // If cart has more than 1 item, do not allow applying a 2nd (different) RPP plan.
    // This blocks the process early and prompts the shopper to contact customer care.
    var basketItems = currentBasket.getAllProductLineItems().toArray();
    if (basketItems.length > 1 && hasText(planId)) {
        var groupedLineItems = productPriceHelpers.groupLineItemsByEntity(currentBasket);
        var filteredLineItems = productPriceHelpers.filterOutNonApplicableItems(groupedLineItems[entity] || []);
        var appliedPlanIdMap = getAppliedRppPlanIdMap(currentBasket);
        var hasAnyAppliedPlan = Object.keys(appliedPlanIdMap).length > 0;
        var isPlanAlreadyApplied = appliedPlanIdMap[String(planId)] === true;

        if (filteredLineItems && filteredLineItems.length > 1 && hasAnyAppliedPlan && !isPlanAlreadyApplied) {
            var now = new Calendar(new Date());
            now.setTimeZone('Asia/Kolkata');
            var rppLogger = Logger.getLogger('rpp', 'rpp');
            var appliedPlanIds = Object.keys(appliedPlanIdMap);
            var planNumbers = appliedPlanIds.concat([String(planId)]);

            var skuIds = [];
            for (var s = 0; s < basketItems.length; s++) {
                if (basketItems[s] && hasText(basketItems[s].productID)) {
                    skuIds.push(String(basketItems[s].productID));
                }
            }

            // Prepare payload with mandatory fields for Salesforce API
            var customerProfile = customer && customer.profile ? customer.profile : null;
            var customerName = '';
            var customerEmail = '';
            var customerPhone = '';

            if (customerProfile) {
                customerName = (customerProfile.firstName || '') + ' ' + (customerProfile.lastName || '');
                customerName = customerName.trim();
                customerEmail = customerProfile.email || '';
                customerPhone = customerProfile.phoneMobile || customerProfile.phoneHome || '';
            }

            var payload = {
                customerId: hasText(erpCustomerId) ? String(erpCustomerId) : '',
                customerName: customerName,
                email: customerEmail,
                phone: customerPhone,
                entity: hasText(entity) ? String(entity) : '',
                planNumber: planNumbers,
                skuIds: skuIds,
                dateTimeApplied: StringUtils.formatCalendar(now, 'dd/MM/yyyy hh:mm a')
            };

            rppLogger.warn('Blocked multiple RPP plans for multi-item cart. payload={0}', JSON.stringify(payload));

            // Make CRM API call to create Lead for customer care follow-up
            var tokenCreated;
            try {
                tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
                if (tokenCreated) {
                    rppLeadLogger.debug('RPP Lead Request Data: {0}', JSON.stringify(payload));
                    var leadService = salesLeadService.createRPPLeadService(tokenCreated);
                    var leadResult = leadService.call(payload);
                    rppLeadLogger.debug('RPP Lead  Service Response Status: {0}', leadResult ? leadResult.status : 'No response');

                    if (leadResult && leadResult.ok) {
                        payload = leadResult.object ? JSON.parse(leadResult.object.text) : {};
                        rppLeadLogger.debug('RPP Lead  Response-data: {0}', JSON.stringify(payload));
                    } else {
                        rppLeadLogger.error('RPP Lead Service call failed. Response: {0}', leadResult ? JSON.stringify(leadResult) : 'No response');
                    }
                } else {
                    rppLeadLogger.error('createVintageCarRequest: Missing auth token');
                    rppLogger.error('Failed to generate access token for RPP Lead creation');
                }
            } catch (e) {
                rppLeadLogger.error('Exception while creating RPP Lead: {0}', e.message);
            }

            res.json({
                success: false,
                message: Resource.msg('rpp.error.multipleRppPlans', 'rpp', null)
            });
            return next();
        }
    }

    if (!erpCustomerId) {
        res.json({ success: false, message: 'Customer ERP ID missing.' });
        return next();
    }

    rateProtectionPlan = rateProtectionHelper.getPlanDetails(currentBasket, planId, entity, erpCustomerId);

    if (!rateProtectionPlan) {
        res.json({ success: false, message: 'Failed to validate Rate Protection Plan with server.' });
        return next();
    }
    // Validate Plan with Server

    var redemptionResult = productPriceHelpers.applyRateProtectionPlanV1(currentBasket, rateProtectionPlan, benefitType);

    if (!redemptionResult.success) {
        res.json({
            success: false,
            message: redemptionResult.errorMessage
        });
    } else {
        var CartModel = require('*/cartridge/models/cart');
        var basketModel = new CartModel(currentBasket);
        res.json({
            success: true,
            message: Resource.msg('rpp.success.applied', 'rpp', null),
            data: {
                remainingBenefit: redemptionResult.remainingBenefit,
                remainingInstallmentNet: redemptionResult.remainingInstallmentNet,
                finalPayable: redemptionResult.finalPayable
            },
            basketModel: basketModel
        });
    }

    return next();
});

server.post('RemoveRedeemedPlans', server.middleware.https, function (req, res, next) {
    var CartModel = require('*/cartridge/models/cart');
    var basket = BasketMgr.getCurrentBasket();

    if (!basket) {
        res.json({ success: false, message: 'No active basket found.' });
        return next();
    }
    productPriceHelpers.removeRedeemedDiscounts(basket);
    productPriceHelpers.removeAllAppliedBenefits(basket);
    var basketModel = new CartModel(basket);
    res.json({ success: true, message: Resource.msg('rpp.success.removed', 'rpp', null), basketModel: basketModel });
    return next();
});

/**
 * Controller to fetch the current customer's rate protection plans for their basket.
 *
 * @name GetCustomerRateProtectionPlans
 */
server.get('GetCustomerRateProtectionPlans', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var customerNo;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId) {
        customerNo = req.currentCustomer.raw.profile.custom.erpCustomerId;
    } else {
        customerNo = req.querystring.customerNo;
    }
    let requestData = {
        CUSTOMER_NO: customerNo,
        ORDER_NO: ''
    };
    var plans = rateProtectionHelper.getCustomerRateProtectionPlans(requestData);
    let minAmountValue = preferenceHelper.getCustomPreference('minimumPlanAmount') || 0;
    res.render('account/rateProtectionPlanDetails', {
        plans: plans.plans,
        planCount: plans.planCount,
        maturedPlanCount: plans.maturedPlanCount,
        customerNo: customerNo,
        savedValue: plans.totalSavedValue,
        minAmountValue: minAmountValue
    });
    return next();
});

server.post('CreatePlanOrder', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var form = req.form;

    // Validate form data
    if (!form.installmentAmount) {
        res.json({
            success: false,
            message: 'Invalid or missing installment amount.'
        });
        return next();
    }

    // Validate each installment amount against enrolled amount
    var customerNo = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId;
    if (customerNo && form.orderNo && form.installmentDetails) {
        try {
            var isGAAPOrder = form.isGAAPOrder === 'true';
            var planDetails = isGAAPOrder ? sapHelper.getGAAPCustomerRateProtectionPlans({ CUSTOMER_NO: customerNo, ORDER_NO: form.orderNo })
                : sapHelper.getGSTDCustomerRateProtectionPlans({ CUSTOMER_NO: customerNo, ORDER_NO: form.orderNo });

            if (planDetails && planDetails.ok && planDetails.object && planDetails.object[0] && planDetails.object[0].etBillPlan && planDetails.object[0].etBillPlan[0]) {
                var enrolledAmount = Number(String(planDetails.object[0].etBillPlan[0].fakwr || 0).replace(/,/g, ''));
                // Parse installment details and validate each installment
                var installmentDetails = JSON.parse(form.installmentDetails);
                if (enrolledAmount > 0 && Array.isArray(installmentDetails)) {
                    for (var i = 0; i < installmentDetails.length; i++) {
                        var installment = installmentDetails[i];
                        var installmentAmount = Number(installment.amount || 0);
                        if (installmentAmount < enrolledAmount) {
                            var errorMessage = Resource.msg('rpp.error.installment.lessThanEnrolled', 'rpp', null);
                            errorMessage = StringUtils.format(errorMessage, enrolledAmount.toFixed(0));
                            res.json({
                                success: false,
                                message: errorMessage
                            });
                            return next();
                        }
                    }
                }
            }
        } catch (e) {
            Logger.getLogger('rppInstallment', 'rppInstallment').error('Error validating installment amount: {0}', e.message || String(e));
        }
    }

    var serviceBasedOrderCustomProducts = preferenceHelper.getCustomPreference('serviceBasedOrderCustomProducts') ? JSON.parse(preferenceHelper.getCustomPreference('serviceBasedOrderCustomProducts')) : '';
    var productId = serviceBasedOrderCustomProducts.RPPInstallment ? serviceBasedOrderCustomProducts.RPPInstallment : 'test-rpp-installment-new1';
    var params = {};
    var result = rateProtectionHelper.createAndUpdateTemporaryBasket(productId, form, req.currentCustomer, params);

    if (result) {
        res.json({
            success: true,
            message: 'Payment successful! Your payment has been processed.'
        });
    } else {
        res.json({
            success: false,
            message: 'Loading payment failed. Please try again.'
        });
    }

    return next();
});

// CreatePlanOrderConfirmation
server.get('CreatePlanOrderConfirmation', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var OrderMgr = require('dw/order/OrderMgr');
    var orderId = req.querystring.orderID;
    var orderToken = req.querystring.orderToken;
    var order = OrderMgr.getOrder(orderId);
    var customerID = req.currentCustomer.raw.profile.custom.erpCustomerId;
    Transaction.wrap(function () {
        order.custom.isServiceBasedOrder = true;
        order.custom.serviceType = 'RPPInstallment';
        order.custom.paymentMode = (order.paymentInstruments.length > 0 && order.paymentInstruments[0].getPaymentMethod()) ? order.paymentInstruments[0].getPaymentMethod() : '';
    });
    if (order) {
        if (order.orderToken !== orderToken) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }

        var planObj = order.custom.isGAAPPlan;
        rateProtectionHelper.sendOrderDetailsToERP(order, planObj, customerID);
    }
    var viewData = {
        order: {
            orderNumber: orderId
        }
    };
    orderHelpers.postOrderUpdate(viewData);
    res.redirect(URLUtils.https('Account-Show', 'page', 'protectionplans'));

    return next();
});

server.post('PlanExtension', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var customerNo;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId) {
        customerNo = req.currentCustomer.raw.profile.custom.erpCustomerId;
    } else {
        customerNo = req.querystring.customerNo;
    }

    var form = req.form;

    let requestData = {
        CUSTOMER_NO: customerNo,
        ORDER_NO: form.orderNo
    };

    var plan;
    if (form.isGAAPOrder === 'true') {
        plan = sapHelper.getGAAPCustomerRateProtectionPlans(requestData);
    } else {
        plan = sapHelper.getGSTDCustomerRateProtectionPlans(requestData);
    }

    var requestPayLoad = rateProtectionHelper.getExtensionPlanPayload(plan.object[0], form);
    var extensionPlan;
    if (form.isGAAPOrder === 'true') {
        extensionPlan = sapHelper.extendGaapPlanCkcj(requestPayLoad);
    } else {
        extensionPlan = sapHelper.extendGaapPlanCkcpl(requestPayLoad);
    }

    res.json({
        success: extensionPlan.ok,
        message: 'Plan extended successfully!',
        planMessage: extensionPlan
    });

    return next();
});

/**
 * RPP Enrollment Form rendering controller
 */
server.get('Enrollment', userLoggedIn.validateLoggedIn, function (req, res, next) {
    var preferredAddress = null;
    var salutation = '';
    if (req.currentCustomer.addressBook && req.currentCustomer.addressBook.preferredAddress) {
        preferredAddress = req.currentCustomer.addressBook.preferredAddress;
        preferredAddress.mobileDialingCode = req.currentCustomer.raw.profile.addressBook.preferredAddress.custom.mobileDialingCode || '';
        salutation = req.currentCustomer.raw.profile.addressBook.preferredAddress.custom.customerTitle.displayValue || '';
    }

    var prof = req.currentCustomer.raw.profile;
    var erpCustomerId = prof && prof.custom ? prof.custom.erpCustomerId : null;
    var serviceResponse;
    if (!erpCustomerId) {
        var GtCustRequest = {
            firstName: prof.firstName,
            lastName: prof.lastName,
            email: prof.email,
            mobileCountryCode: prof.custom.mobileDialingCode,
            mobile: prof.phoneHome,
            gender: prof && prof.gender ? prof.gender.displayValue : '',
            country: '',
            dob: prof && prof.birthday ? prof.birthday : ''
        };

        serviceResponse = sapHelper.createCustomer(GtCustRequest);
        if (serviceResponse && serviceResponse.object[0] && serviceResponse.object[0].custid) {
            erpCustomerId = serviceResponse.object[0].custid;
            Transaction.wrap(function () {
                prof.custom.erpCustomerId = erpCustomerId;
            });
        }
    }

    var selectedPlan = '';
    if (req.querystring && req.querystring.planId) {
        selectedPlan = Array.isArray(req.querystring.planId) ? req.querystring.planId[0] : String(req.querystring.planId);
    }

    var isLoggedIn = (customer && customer.authenticated) || false;
    var requireLogin = (!isLoggedIn && selectedPlan);

    // PAN n form 60
    var panData = {};
    var form60DownloadURL = preferenceHelper.getCustomPreference('form60DownloadURL');
    var maxPanNForm60FileSize = preferenceHelper.getCustomPreference('maxPanNForm60FileSize');
    var panAllowedTypes = preferenceHelper.getCustomPreference('panAllowedTypes');
    var form60AllowedTypes = preferenceHelper.getCustomPreference('form60AllowedTypes');
    var minAmountForPan = preferenceHelper.getCustomPreference('minAmountForPan') || 0;

    // Pre-fill from Profile if authenticated & already submitted
    var currentCustomer = req.currentCustomer.raw;
    if (currentCustomer && currentCustomer.authenticated && currentCustomer.profile) {
        var profile = currentCustomer.profile;
        if (profile.custom.panCardSubmitted) {
            panData = {
                holderName: profile.custom.panCardHolderName,
                panNumber: profile.custom.panCardNumber,
                fileBase64: profile.custom.panCardImageBase64,
                fileName: profile.custom.panCardImageFileName
            };
        }
    }

    var nomineeRelationshipCodes = Site.getCurrent().getCustomPreferenceValue('nomineeRelationshipCodes');

    res.render('/rppPage', {
        preferredAddress: preferredAddress,
        selectedPlan: selectedPlan,
        isLoggedIn: isLoggedIn,
        requireLogin: requireLogin,
        panData,
        form60DownloadURL,
        maxPanNForm60FileSize,
        panAllowedTypes,
        form60AllowedTypes,
        nomineeRelationshipCodes: nomineeRelationshipCodes,
        minAmountForPan: minAmountForPan,
        salutation: salutation
    });

    return next();
});

/**
 * Remote include: renders the RPP plan summary block.
 *
 * This endpoint intentionally only performs the slow plans fetch and renders
 * a small partial so the main Enrollment page can render faster.
 */
server.get('PlanSummary', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var customerNo = null;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId) {
        customerNo = req.currentCustomer.raw.profile.custom.erpCustomerId;
    } else if (req.querystring && req.querystring.customerNo) {
        customerNo = req.querystring.customerNo;
    }

    if (!customerNo) {
        res.render('rpp/planSummary', {
            maturedPlans: 0,
            openPlans: 0
        });
        return next();
    }

    var requestData = {
        CUSTOMER_NO: customerNo,
        ORDER_NO: ''
    };

    var plans = rateProtectionHelper.getCustomerRateProtectionPlans(requestData) || {};

    res.render('rpp/planSummary', {
        maturedPlans: plans.maturedPlanCount || 0,
        openPlans: plans.planCount || 0
    });

    return next();
});

server.get('GetNominees', server.middleware.https, function (req, res, next) {
    var planType = '';
    if (req.querystring) {
        var qsPlanType = req.querystring.planType || req.querystring.rppType || req.querystring.planId || '';
        if (Array.isArray(qsPlanType)) {
            planType = qsPlanType[0] || '';
        } else {
            planType = qsPlanType;
        }
    }
    planType = String(planType || '').toLowerCase();

    var customerId = null;
    if (customer && customer.authenticated && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) {
        customerId = customer.profile.custom.erpCustomerId;
    }

    var result;
    if (planType === 'gaap') {
        result = sapHelper.getGstdContactsCkcj({ IvCustomerId: customerId });
    } else {
        result = sapHelper.getGstdContactsCkcpl({ IvCustomerId: customerId });
    }
    if (result && result.ok && result.object) {
        var nominees = [];
        Object.keys(result.object).forEach(function (key) {
            nominees.push(result.object[key]);
        });
        res.json({ ok: true, nominees: nominees });
    } else {
        res.json({ ok: false, error: Resource.msg('rpp.error.nominees.fetch', 'rpp', null) });
    }

    return next();
});

/**
 * Create a new nominee for the logged-in customer using SAP service.
 * Expects JSON body with nominee details from the frontend.
 */
server.post('CreateNominee', server.middleware.https, function (req, res, next) {
    var customerId = null;
    if (customer && customer.authenticated && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) {
        customerId = customer.profile.custom.erpCustomerId;
    }

    if (!customerId) {
        res.json({ ok: false, error: Resource.msg('rpp.error.nominee.customerMissing', 'rpp', null) });
        return next();
    }

    var body = JSON.parse(req.body || '{}');
    var planType = String((body && (body.planType || body.rppType || body.planId)) || '').toLowerCase();
    var payload = {
        IsNomineeDetails: {
            NomineeName: body.name,
            BirthDate: body.dob,
            Relation: body.relationship
        },
        IvKunnr: customerId
    };

    var result;
    if (planType === 'gaap') {
        result = sapHelper.createNomineeCkcj(payload);
    } else {
        result = sapHelper.createNomineeCkcpl(payload);
    }

    if (result && result.ok) {
        res.json({ ok: true, message: 'Nominee created successfully' });
    } else {
        res.json({ ok: false, error: (result && result.errorMessage) || Resource.msg('rpp.error.nominee.create', 'rpp', null) });
    }

    return next();
});

/**
 * RPP Enrollment payment route
 * Creates a temporary basket with the RPP GSTD enrollment SKU and
 * initiates Razorpay payment using the existing integration.
 */
server.post('Payment', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var sku = '';
    var tempBasket;
    var siteprefvalues = {};
    var customerProfile = {};
    var razorPayOptionObject = {};

    // Parse RPP enrollment data sent from frontend (shape: { enrollmentData, rppPlanAmount })
    var requestData = {};
    var enrollmentData = {};
    var rppPlanAmount = 0;
    var rppPlanType = '';

    var panCardSubmitted = false;
    if (customer && customer.authenticated && customer.profile && customer.profile.custom && customer.profile.custom.panCardSubmitted) {
        panCardSubmitted = customer.profile.custom.panCardSubmitted;
    }

    requestData = JSON.parse(req.body || '{}');
    enrollmentData = requestData && requestData.enrollmentData ? requestData.enrollmentData : {};
    rppPlanAmount = requestData && requestData.rppPlanAmount ? Number(requestData.rppPlanAmount) : 0;
    rppPlanType = requestData && requestData.rppType ? requestData.rppType : '';

    var minAmountForPan = Number(preferenceHelper.getCustomPreference('minAmountForPan')) || 0;
    if (!panCardSubmitted && rppPlanAmount > minAmountForPan) {
        res.json({ ok: false, panError: true, error: Resource.msg('rpp.error.payment.panNotSubmitted', 'rpp', null) });
        return next();
    }

    var erpCustomerId = '';
    if (customer && customer.authenticated && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) {
        erpCustomerId = customer.profile.custom.erpCustomerId;
    }

    var nomineeDetails = (enrollmentData && (enrollmentData.NomineeDetails || enrollmentData.IsContactpersonDetails)) || {};
    var enrollmentPlanDetails = (enrollmentData && (enrollmentData.planDetails || enrollmentData.IsGstdDetails)) || {};
    var todayDate = new Date();
    var todayStr = [
        String(todayDate.getFullYear()),
        ('0' + String(todayDate.getMonth() + 1)).slice(-2),
        ('0' + String(todayDate.getDate())).slice(-2)
    ].join('-');

    var contactPersonId = enrollmentPlanDetails.ContactPerson || enrollmentPlanDetails.contactPerson || '';
    var rppEnrollmentPayload = {
        IsContactpersonDetails: {
            NomineeName: nomineeDetails.NomineeName || nomineeDetails.nomineeName || '',
            BirthDate: nomineeDetails.BirthDate || nomineeDetails.birthDate || '',
            Relation: nomineeDetails.Relation || nomineeDetails.relation || ''
        },
        IsGstdDetails: {
            Kunnr: erpCustomerId,
            StartDate: todayStr,
            EndDate: '',
            GstdPlan: enrollmentPlanDetails.GstdPlan,
            Periodicity: enrollmentPlanDetails.Periodicity || enrollmentPlanDetails.periodicity || '',
            Amount: (Number(rppPlanAmount) || 0).toFixed(2),
            Vbeln: '',
            ContactPerson: contactPersonId
        }
    };

    if (contactPersonId) {
        rppEnrollment.debug('RPP Enrollment using existing nominee - ContactPerson ID: {0}, Name: {1}', contactPersonId, rppEnrollmentPayload.IsContactpersonDetails.NomineeName);
    } else {
        rppEnrollment.debug('RPP Enrollment creating new nominee - Name: {0}, DOB: {1}, Relation: {2}', rppEnrollmentPayload.IsContactpersonDetails.NomineeName, rppEnrollmentPayload.IsContactpersonDetails.BirthDate, rppEnrollmentPayload.IsContactpersonDetails.Relation);
    }

    // Derive EndDate using site preference planDuration (JSON array mapping planId -> duration months)
    try {
        var planDurationPrefValue = preferenceHelper.getCustomPreference('planDuration');
        var planDurationPrefStr = planDurationPrefValue ? String(planDurationPrefValue) : '';

        var planDurationConfig = null;
        if (planDurationPrefStr) {
            planDurationConfig = JSON.parse(planDurationPrefStr);
        }

        var planId = rppEnrollmentPayload.IsGstdDetails.GstdPlan;
        var durationMonths = null;

        if (planId && Array.isArray(planDurationConfig)) {
            for (var i = 0; i < planDurationConfig.length; i++) {
                var entry = planDurationConfig[i];
                if (entry && entry.id && String(entry.id) === String(planId)) {
                    durationMonths = parseInt(entry.duration, 10);
                    break;
                }
            }
        }

        if (durationMonths === null && planDurationPrefStr) {
            durationMonths = parseInt(planDurationPrefStr, 10);
        }

        if (durationMonths > 0) {
            // Parse yyyy-MM-dd reliably
            var startDateStr = String(rppEnrollmentPayload.IsGstdDetails.StartDate || '');
            var startDateObj = new Date();
            if (/^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) {
                var parts = startDateStr.split('-');
                startDateObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            } else {
                startDateObj = new Date(startDateStr);
            }

            var startCal = new Calendar(startDateObj);
            startCal.setTimeZone('Asia/Kolkata');
            startCal.add(Calendar.MONTH, durationMonths);
            rppEnrollmentPayload.IsGstdDetails.EndDate = StringUtils.formatCalendar(startCal, 'yyyy-MM-dd');
        }
    } catch (durationErr) {
        rppEnrollment.warn('RPP Payment - planDuration/endDate derivation skipped: {0}', durationErr ? String(durationErr) : '');
        res.json({ ok: false, error: Resource.msg('rpp.error.payment.enrollmentFailed', 'rpp', null) });
        return next();
    }

    var enrollResult;
    try {
        rppEnrollment.debug('RateProtection-Payment: Sending payload to SAP: {0}', JSON.stringify(rppEnrollmentPayload));
        if (rppPlanType === 'gstd') {
            enrollResult = sapHelper.enrollGstdCkcpl(rppEnrollmentPayload);
        } else if (rppPlanType === 'gaap') {
            enrollResult = sapHelper.enrollGstdCkcj(rppEnrollmentPayload);
        }

        if (enrollResult && enrollResult.object) {
            try {
                var debugObj = enrollResult.object.toArray ? enrollResult.object.toArray() : enrollResult.object;
                rppEnrollment.debug('RateProtection-Payment: enrollResult.object content: {0}', JSON.stringify(debugObj));
            } catch (e) {
                rppEnrollment.debug('RateProtection-Payment: enrollResult.object content: {0}', String(enrollResult.object));
            }
        }

        if (enrollResult.object[0].evVblen) {
            rppEnrollmentPayload.IsGstdDetails.planNumber = enrollResult.object[0].evVblen;
            rppEnrollmentPayload.IsGstdDetails.planType = rppPlanType || '';
            rppEnrollment.debug('RateProtection-Payment: SAP Enrollment Success. Plan: {0}', rppEnrollmentPayload.IsGstdDetails.planNumber);
        } else {
            var sapErrMsg = (enrollResult && enrollResult.object && enrollResult.object[0] && enrollResult.object[0].esReturn && enrollResult.object[0].esReturn.message) ? enrollResult.object[0].esReturn.message : '';
            rppEnrollment.error('RateProtection-Payment: SAP Enrollment failed. Result: {0}', JSON.stringify(enrollResult));
            return res.json({ ok: false, error: Resource.msg('rpp.error.payment.enrollmentFailed', 'rpp', null) + ' ' + sapErrMsg });
        }
    } catch (sapErr) {
        var errorMsg = enrollResult.object[0].esReturn.message || '';
        rppEnrollment.error('RPP enrollment SAP call failed. OrderNo={0} Error={1}', '', errorMsg);
        res.json({ ok: false, error: Resource.msg('rpp.error.payment.enrollmentFailed', 'rpp', null) });
        return next();
    }

    if (rppPlanType === 'gstd') {
        sku = Site.getCurrent().getCustomPreferenceValue('rppGstdEnrollmentSku');
    } else if (rppPlanType === 'gaap') {
        sku = Site.getCurrent().getCustomPreferenceValue('rppGaapEnrollmentSku');
    }

    try {
        var product;
        Transaction.wrap(function () {
            tempBasket = serviceOrderHelper.createNewTemporaryBasket();

            product = ProductMgr.getProduct(sku);
            // // Set customer details
            tempBasket.customerEmail = customer.profile ? customer.profile.email : '';
            tempBasket.customerName = customer.profile ? customer.profile.firstName + ' ' + customer.profile.lastName : 'Guest';
            var lineItem = tempBasket.createProductLineItem(product, product.optionModel, tempBasket.defaultShipment);
            lineItem.custom.rppEnrollmentPrice = rppPlanAmount;
            lineItem.custom.isServiceBasedOrder = true;
            lineItem.custom.serviceType = 'RPPNewEnrollment';
            lineItem.custom.itemType = 'RPPNewEnrollment';
            lineItem.custom.entity = product.custom.entity || '';
            lineItem.custom.RPPNewEnrollment = JSON.stringify(rppEnrollmentPayload || []);
            lineItem.setQuantityValue(1);
            lineItem.setPriceValue(rppPlanAmount);

            // Set up shipping address
            var shipment = tempBasket.defaultShipment;
            shipment.createShippingAddress();
            if (req.currentCustomer.addressBook && req.currentCustomer.addressBook.preferredAddress) {
                COHelpers.copyCustomerAddressToShipment(req.currentCustomer.addressBook.preferredAddress, shipment);
            }

            // Set up billing address
            tempBasket.createBillingAddress();
            COHelpers.copyBillingAddressToBasket(shipment.shippingAddress, tempBasket);

            // Set shipping method if not present
            if (!shipment.shippingMethod) {
                var shippingMethods = ShippingMgr.getAllShippingMethods();
                if (shippingMethods.length > 0) {
                    shipment.setShippingMethod(shippingMethods[0]);
                } else {
                    throw new Error(Resource.msg('rpp.error.payment.noShippingMethod', 'rpp', null));
                }
            }

            // Add payment instrument if none exist
            if (tempBasket.getPaymentInstruments().length === 0) {
                var Money = require('dw/value/Money');
                tempBasket.createPaymentInstrument('RAZORPAY', new Money(Number(rppPlanAmount), tempBasket.currencyCode));
            }

            // Calculate basket totals
            basketCalculationHelpers.calculateTotals(tempBasket);
        });
    } catch (e) {
        res.json({ ok: false, error: Resource.msg('rpp.error.payment.createBasket', 'rpp', null) });
        return next();
    }

    siteprefvalues = {
        secretKeyID: Site.getCurrent().getCustomPreferenceValue('razorpayKeyId'),
        name: Site.getCurrent().getCustomPreferenceValue('companyName'),
        description: Site.getCurrent().getCustomPreferenceValue('Description'),
        images: Site.getCurrent().getCustomPreferenceValue('razorpayImageUrl')
    };

    if (customer.isAuthenticated()) {
        customerProfile = {
            customerName: session.customer.profile.firstName + session.customer.profile.lastName,
            customeremail: session.customer.profile.email,
            customerPhoneNo: session.customer.profile.phoneHome
        };
    }

    // Create Razorpay payment instrument on the temporary basket
    var processorId = PaymentMgr.getPaymentMethod('RAZORPAY').getPaymentProcessor().ID.toLowerCase();
    var processorHandle = HookMgr.callHook('app.payment.processor.' + processorId, 'Handle', tempBasket);

    if (processorHandle.error) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.processorerror', 'common', null)
        });
        return next();
    }

    var order;
    try {
        order = COHelpers.createOrder(tempBasket);
        if (!order) {
            res.json({
                error: true,
                errorMessage: Resource.msg('error.technical', 'checkout', null)
            });
            return next();
        }

        var payload = {
            enrollmentData: enrollmentData,
            planType: rppPlanType
        };

        Transaction.wrap(function () {
            order.custom.isServiceBasedOrder = true;
            order.custom.paymentMode = (order.paymentInstruments.length > 0 && order.paymentInstruments[0].getPaymentMethod()) ? order.paymentInstruments[0].getPaymentMethod() : '';
            order.custom.serviceType = 'RPPNewEnrollment';
            order.custom.RPPNewEnrollment = JSON.stringify(payload || {});
            order.productLineItems[0].custom.serviceRequestPayload = JSON.stringify(rppEnrollmentPayload);
            order.productLineItems[0].custom.serviceResponsePayload = JSON.stringify(enrollResult.object[0]);
            rppEnrollment.debug('RPP Enrollment service payload - {0}', JSON.stringify(rppEnrollmentPayload));
            rppEnrollment.debug('RPP Enrollment service Response - {0}', JSON.stringify(enrollResult));
        });

        session.privacy.currentOrderId = order.orderNo;
        session.privacy.currentOrderToken = order.orderToken;

        razorPayOptionObject = razorPayHelpers.saveRazorpayOrder(order);
    } catch (e2) {
        rppEnrollment.error('RPP Payment - order / Razorpay initiation failed: {0}', e2.message);
        res.json({ ok: false, error: Resource.msg('rpp.error.payment.createOrder', 'rpp', null) });
        return next();
    }

    res.json({
        razorPayOptionObject: razorPayOptionObject,
        siteprefvalues: siteprefvalues,
        customerProfile: customerProfile,
        callbackUrl: order ? URLUtils.https('Payment-HandleCallBack', 'orderID', order.orderNo, 'orderToken', order.orderToken).toString() : URLUtils.https('Payment-HandleCallBack').toString()
    });
    return next();
});

server.post('GetPlanReceipts', server.middleware.https, function (req, res, next) {
    var isGaapPlan = req.form.isGaapPlan;
    var orderNo = req.form.orderNo;

    var receipts = rateProtectionHelper.getRPPPlanReceipts(isGaapPlan, orderNo);

    res.json({
        success: true,
        receipts: receipts.object[0].etBillPlan
    });

    next();
});

module.exports = server.exports();
