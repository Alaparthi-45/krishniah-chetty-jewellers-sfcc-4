'use strict';

var Logger = require('dw/system/Logger');
var Transaction = require('dw/system/Transaction');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Unified SAP REST helper exposing specific methods and a generic caller.
 * Uses LocalServiceRegistry via sapServiceFactory.
 * Exports many thin wrapper methods that build SAP-style payloads and call the
 * service factory. Keep these wrappers small and deterministic to make unit
 * testing straightforward.
 */

/**
 * Format a date into YYYYMMDD if possible. Accepts Date or string.
 * Returns empty string when not provided or invalid.
 * @param {Date|string} value - date-like input to format
 * @returns {string} - formatted date in YYYYMMDD or empty string
 */
function formatDob(value) {
    if (!value) { return ''; }
    try {
        if (value instanceof Date) {
            var year = String(value.getFullYear());
            var month = String(value.getMonth() + 1); if (month.length === 1) month = '0' + month;
            var day = String(value.getDate()); if (day.length === 1) day = '0' + day;
            return year + month + day;
        }
        var dateString = String(value);
        // handle 'YYYY-MM-DD' or 'YYYY/MM/DD'
        var delimited = null;
        if (dateString.indexOf('-') > -1) {
            delimited = dateString.split('-');
        } else if (dateString.indexOf('/') > -1) {
            delimited = dateString.split('/');
        }
        if (delimited && delimited.length === 3) {
            var y = delimited[0];
            var m = delimited[1]; if (m.length === 1) m = '0' + m;
            var d = delimited[2]; if (d.length === 1) d = '0' + d;
            return y + m + d;
        }
        // if already YYYYMMDD, return as-is
        if (/^\d{8}$/.test(dateString)) { return dateString; }
    } catch (error) {
        // fall through
    }
    return '';
}

/**
 * Build SAP customer payload with default fields present.
 * @param {Object} params - input fields to map into the SAP customer item
 * @param {Object} opts - behavior flags
 * @returns {Object} - payload object to send to SAP
 */
function buildCustomerPayload(params, opts) {
    var inputParams = params || {};
    var buildOptions = opts || {};
    var customerItem = {
        UserId: inputParams.userId || '',
        CustId: inputParams.custId || inputParams.customerId || '',
        CustType: inputParams.custType || buildOptions.custType || '',
        Title: inputParams.title || '',
        FirstName: inputParams.firstName || '',
        LastName: inputParams.lastName || '',
        EmailId: inputParams.email || '',
        MobileNoExtension: inputParams.mobileExt || inputParams.mobileCountryCode || '+91',
        MobileNo: inputParams.mobile || '',
        Gender: inputParams.gender || '',
        Dob: formatDob(inputParams.dob),
        Line1: inputParams.address1 || inputParams.line1 || '',
        Line2: inputParams.address2 || inputParams.line2 || '',
        Line3: inputParams.address3 || inputParams.line3 || '',
        Landmark: inputParams.landmark || '',
        City: inputParams.city || '',
        State: inputParams.state || '',
        Country: inputParams.country || '',
        Pincode: inputParams.pincode || inputParams.postalCode || '',
        Phone: inputParams.phone || '',
        GstinNo: inputParams.gstin || inputParams.gst || ''
    };

    // Minimal guard for update flows: require CustId when updating existing customer
    if (buildOptions.requireCustId && !customerItem.CustId) {
        // Throwing here is intentional: callers should validate input before invoking service
        throw new Error('CustId is required for update');
    }

    return {
        GtCustRequest: {
            item: customerItem
        }
    };
}

/**
 * Build SAP customer payload with default fields present.
 * @param {Object} params - input fields to map into the SAP customers to check
 * @returns {Object} - payload object to send to SAP
 */
function buildCustomerCheckPayload(params) {
    var inputParams = params || {};
    var customerPayLoad = {
        IV_CUSTOMER_ID: inputParams.userId || '',
        IV_EMAIL_ID: inputParams.email || '',
        IV_MOBILE_NO: inputParams.phone || ''
    };

    return customerPayLoad;
}

/**
 * Build Gst payload with default fields present.
 * @param {Object} params - input fields to map into the SAP customers to check
 * @returns {Object} - payload object to send to SAP
 */
function buildGstCheckPayload(params) {
    var GstPayLoad = {
        request_id: '',
        consent: 'Y',
        consent_text: 'I hear by declare my consent agreement for fetching my information via RPACPC API',
        gstNumber: params.gstnumber,
        hsnDetails: 'true',
        branchDetails: 'true',
        fillingDetails: 'true',
        fillingFrequency: 'true',
        liabilityPaidDetails: 'true'
    };
    return GstPayLoad;
}

/**
 * Build payload for ZPRODUCT_UPD from a list of batch numbers (Charg).
 * @param {Object} params - expects params.chargList as string[] or {charg|Charg}[]
 * @returns {Object} - payload object
 */
function buildProductBatchPayload(params) {
    var inputParams = params || {};
    var batchList = inputParams.chargList || inputParams.items || inputParams.MaterialNumber || [];
    var batchItems = [];
    // Normalize a variety of input shapes into an array of { Charg }
    if (batchList && batchList.length) {
        for (var i = 0; i < batchList.length; i += 1) {
            var entry = batchList[i];
            var batchNumber = '';
            if (typeof entry === 'string') {
                batchNumber = entry;
            } else if (entry && typeof entry === 'object') {
                batchNumber = entry.Charg || entry.charg || entry.Mantr || '';
            }
            if (batchNumber) {
                batchItems.push({ Charg: batchNumber });
            }
        }
    }
    return {
        ItBatchEcomm: {
            item: batchItems
        }
    };
}

/**
 * Build payload for ZGIFT_VOUCHER.
 * @param {Object} params - supports flat or nested keys
 * @returns {Object} - payload object
 */
/*
function buildGiftVoucherPayload(params) {
    var inputParams = params || {};
    var batchData = inputParams.batch || {};
    var giftVoucherInput = inputParams.gv || inputParams.gvIn || {};
    var customerNumber = inputParams.ImKunnr || inputParams.imKunnr || inputParams.custId || inputParams.customerId || '';

    // Accept either flat params or nested 'batch' object; prefer top-level values
    var batchNumber = inputParams.Charg || inputParams.charg || batchData.Charg || batchData.charg || '';
    var listPriceAmount = inputParams.Listprice || inputParams.listprice || inputParams.price || batchData.Listprice || batchData.listprice || '';

    var giftVoucherNumber = inputParams.GvNum || inputParams.gvNum || giftVoucherInput.GvNum || giftVoucherInput.gvNum || '';
    var giftVoucherAmount = inputParams.Amount || inputParams.amount || giftVoucherInput.Amount || giftVoucherInput.amount || '';

    return {
        ImKunnr: customerNumber,
        ItBatch: {
            item: {
                Charg: batchNumber,
                Listprice: listPriceAmount
            }
        },
        ItGvIn: {
            item: {
                GvNum: giftVoucherNumber,
                Amount: giftVoucherAmount
            }
        }
    };
}
/*
/**
 * Build payload for ZDISCOUNT_VOUCH (discount voucher validation/redeem check).
 * @param {Object} params - supports flat or nested keys
 * @returns {Object} - payload object
 */
/*
function buildDiscountVoucherPayload(params) {
    var inputParams = params || {};
    var customerNumber = inputParams.ImKunnr || inputParams.imKunnr || inputParams.custId || inputParams.customerId || '';

    // Support both flattened and structured shapes for batch and dv inputs
    var batchData = (inputParams.ItBatch && inputParams.ItBatch.item) || inputParams.batch || {};
    var batchNumber = inputParams.Charg || inputParams.charg || batchData.Charg || batchData.charg || '';
    var listPriceAmount = inputParams.Listprice || inputParams.listprice || inputParams.price || batchData.Listprice || batchData.listprice || '';

    var dvData = (inputParams.ItDv && inputParams.ItDv.item) || inputParams.dv || inputParams.dvIn || {};
    var discountVoucherNumber = inputParams.Dvnum || inputParams.dvNum || dvData.Dvnum || dvData.dvNum || '';
    var discountVoucherAmount = inputParams.Amount || inputParams.amount || dvData.Amount || dvData.amount || '';

    return {
        ImKunnr: customerNumber,
        ItBatch: {
            item: {
                Charg: batchNumber,
                Listprice: listPriceAmount
            }
        },
        ItDv: {
            item: {
                Dvnum: discountVoucherNumber,
                Amount: discountVoucherAmount
            }
        }
    };
}
*/
/**
 * Build payload for ZLOY_POINTIER (loyalty points from CKCJ/CKCS).
 * @param {Object} params - accepts IvCustomerId|ivCustomerId|customerId|custId
 * @returns {Object} - payload object
 */
function buildLoyaltyPointierPayload(params) {
    var inputParams = params || {};
    var ivCustomerId = inputParams.IvCustomerId || inputParams.ivCustomerId || inputParams.customerId || inputParams.custId || '';
    return {
        IvCustomerId: ivCustomerId
    };
}

/**
 * Generic caller for any SAP service by ID.
 * @param {string} serviceID - e.g., 'int.sap.zcust_create'
 * @param {Object|string|null} payload - JSON object (auto-stringified) or raw string
 * @param {Object} opts - call options
 * @param {string} [entity] - define service CKCS or CKCJ
 * @returns {Object} - normalized service response
 */
function call(serviceID, payload, opts, entity) {
    // Use same-folder relative require to avoid module resolution issues in tooling
    var sapFactory = require('./sapServiceFactory');
    // Cross-cartridge require inside function per SFCC guidelines
    /** @type {dw.svc.HTTPService} */

    var hostUrl;
    var username;
    var password;

    if (entity === 'CKCJ') {
        username = preferenceHelper.getCustomPreference('userNameCKCJ');
        password = preferenceHelper.getCustomPreference('passwordCKCJ');
        hostUrl = preferenceHelper.getCustomPreference('hostNameCkcj');
    } else if (entity === 'CKCS') {
        username = preferenceHelper.getCustomPreference('userNameCKCS');
        password = preferenceHelper.getCustomPreference('passwordCKCS');
        hostUrl = preferenceHelper.getCustomPreference('hostNameCkcs');
    } else {
        username = preferenceHelper.getCustomPreference('serviceAuthUserName');
        password = preferenceHelper.getCustomPreference('serviceAuthUserPassword');
        hostUrl = '';
    }
    var httpService = sapFactory.createSAPService(serviceID, {
        method: (opts && opts.method) || 'POST',
        headers: (opts && opts.headers) || null,
        username: username,
        password: password,
        hostUrl: hostUrl
    });

    try {
        // LocalServiceRegistry service call. The factory returns a service that
        // will handle serialization, headers and response parsing.
        var result = httpService.call(payload);
        if (result && result.ok) {
            return { ok: true, object: result.object };
        }
        // Service returned non-ok result; normalize for callers
        return { ok: false, object: null, errorMessage: (result && result.errorMessage) || 'Service call failed' };
    } catch (e) {
        // Capture unexpected exceptions and return an error object instead of throwing
        var msg = String(e);
        Logger.error('SAP service [{0}] failed: {1}', serviceID, msg);
        return { ok: false, object: null, errorMessage: msg };
    }
}

/**
 * ZLOY_POINTIER (CKCJ) - Loyalty Points from CKCJ
 * Service ID: int.sap.zloy_pointier_ckcj
 * @param {Object} params - dynamic values (customerId)
 * @returns {Object} - normalized service response
 */
function getLoyaltyPointsCKCJ(params) {
    var payload = buildLoyaltyPointierPayload(params);
    return call('int.sap.zloy_pointier_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Build payload for ZLOS_POINTSTIER (loyalty points and tier).
 * @param {Object} params - accepts ivCustomerId|IvCustomerId|customerId|custId
 * @returns {Object} - payload object
 */
function buildLoyaltyPayload(params) {
    var inputParams = params || {};
    var ivCustomerId = inputParams.IvCustomerId || inputParams.ivCustomerId || inputParams.customerId || inputParams.custId || '';
    return {
        IvCustomerId: ivCustomerId
    };
}

/**
 * ZCUST_CREATE - Customer creation API
 * Service ID: int.sap.zcust_create
 * @param {Object} params - dynamic values (firstName, lastName, email, mobile, etc.)
 * @returns {Object} - normalized service response
 */
function createCustomer(params) {
    // Default CustType for create to CKC2 unless overridden
    var payload = buildCustomerPayload(params, { custType: 'CKC2' });
    return call('int.sap.zcust_create', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCUST_CREATE - Customer Checking API
 * Service ID: int.sap.zmob_email_app
 * @param {Object} params - dynamic values (email, mobile)
 * @returns {Object} - normalized service response
 */
function checkCustomer(params) {
    var payload = buildCustomerCheckPayload(params);
    return call('int.sap.zmob_email_app', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCUST_CREATE - Customer Checking API
 * Service ID: int.sap.zGST_check
 * @param {Object} params - dynamic values (gstNumber)
 * @returns {Object} - normalized service response
 */
function checkGstNumber(params) {
    var payload = buildGstCheckPayload(params);
    const gstToken = preferenceHelper.getCustomPreference('gstToken') ? JSON.parse(preferenceHelper.getCustomPreference('gstToken')) : '';
    return call('int.sap.zGST_check', payload, {
        method: 'POST',
        headers: {
            Token: gstToken && gstToken.Token ? gstToken.Token : '',
            SecretKey: gstToken && gstToken.SecretKey ? gstToken.SecretKey : ''
        }
    });
}
/**
 * ZCUST_UPDATE - Customer profile change API
 * Service ID: int.sap.zcust_update
 * @param {Object} params - dynamic values (must include custId/customerId)
 * @returns {Object} - normalized service response
 */
function updateCustomer(params) {
    // Default CustType for update to CKC1 unless overridden, and require CustId
    var payload = buildCustomerPayload(params, { custType: 'CKC1', requireCustId: true });
    return call('int.sap.zcust_update', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCUST_CREATE (CKCJ) - Customer creation for CKCJ API
 * Service ID: int.sap.zcust_create_ckcj
 * @param {Object} params - dynamic values (firstName, lastName, email, mobile, etc.)
 * @returns {Object} - normalized service response
 */
function createCustomerCkcj(params) {
    var payload = buildCustomerPayload(params, { custType: 'CKC2' });
    return call('int.sap.zcust_create_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZCUST_UPDATE (CKCJ) - Customer update for CKCJ API
 * Service ID: int.sap.zcust_update_ckcj
 * @param {Object} params - dynamic values (must include custId/customerId)
 * @returns {Object} - normalized service response
 */
function updateCustomerCkcj(params) {
    var payload = buildCustomerPayload(params, { custType: 'CKC1', requireCustId: true });
    return call('int.sap.zcust_update_ckcj', payload, { method: 'POST' });
}

/**
 * ZPRODUCT_UPD - Batch details upload from Ecomm backend
 * Service ID: int.sap.zproduct_upd
 * @param {Object} params - expects params.chargList as array of batch numbers or {charg}
 * @returns {Object} - normalized service response
 */
function updateProductBatches(params) {
    var payload = buildProductBatchPayload(params);
    return call('int.sap.zproduct_upd', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZGIFT_VOUCHER - Gift voucher API
 * Service ID: int.sap.zgift_voucher
 * @param {Object} params - supports flat or nested keys: { imKunnr, charg, listprice, gvNum, amount }
 * @returns {Object} - normalized service response
 */
function validateGiftVoucher(params) {
    // var payload = buildGiftVoucherPayload(params);
    return call('int.sap.zgift_voucher', params, { method: 'POST' }, 'CKCS');
}

/**
 * ZGIFT_VOUCHER (CKCJ) - Gift voucher API for CKCJ endpoint
 * Service ID: int.sap.zgift_voucher_ckcj
 * @param {Object} params - supports flat or nested keys: { imKunnr, charg, listprice, gvNum, amount }
 * @returns {Object} - normalized service response
 */
function validateGiftVoucherCkcj(params) {
    // var payload = buildGiftVoucherPayload(params);
    return call('int.sap.zgift_voucher_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * ZLOS_POINTSTIER - Customer loyalty details with tier
 * Service ID: ERP_SAP_LoyaltyCheck
 * @param {Object} params - accepts ivCustomerId|IvCustomerId|customerId|custId
 * @returns {Object} - normalized service response
 */
function getLoyaltyPointsTier(params) {
    var payload = buildLoyaltyPayload(params);
    return call('ERP_SAP_LoyaltyCheck', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Zlos.PointsTier - Customer loyalty details with tier and points breakdown
 * Service ID: int.sap.Zlos.PointsTier
 * @param {Object} params - accepts IvCustomerId|ivCustomerId|customerId|custId
 * @returns {Object} - normalized service response with loyalty details including:
 *   - wsTotal: Total points across all servers
 *   - wsResCkcj: CKCJ server points
 *   - wsResCkcs: CKCS server points
 *   - itCard: Array of point cards with expiry dates
 *   - wsCust: Customer information
 *   - lvTier: Customer tier (DIAMOND, GOLD, SILVER, etc.)
 */
function getLoyaltyPointsDetails(params) {
    var payload = buildLoyaltyPayload(params);
    return call('int.sap.Zlos.PointsTier', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZDISCOUNT_VOUCH (CKCJ) - Discount voucher API for CKCJ endpoint
 * Service ID: int.sap.zdiscount_vouch_ckcj
 * @param {Object} params - supports flat or nested keys: { imKunnr, charg, listprice, dvNum, amount }
 * @returns {Object} - normalized service response
 */
function validateDiscountVoucherCkcj(params) {
    // var payload = buildDiscountVoucherPayload(params);
    return call('int.sap.zdiscount_vouch_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_ZFNG_PRD (CKCJ) - ZFNG batch product report API for CKCJ endpoint
 * Service ID: int.sap.zws_zfng_prd_ckcj
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - payload object
 */
function buildZfngReportPayload(params) {
    var inputParams = params || {};
    var batchNumber = inputParams.Charg || inputParams.charg || '';
    return { Charg: batchNumber };
}

/**
 * Call ZFNG batch product report (CKCJ).
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
function getZfngProductReportCkcj(params) {
    var payload = buildZfngReportPayload(params);
    return call('int.sap.zws_zfng_prd_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_ZFNG_PRD (CKCPL) - ZFNG batch product report API for CKCPL endpoint
 * Service ID: int.sap.zws_zfng_prd
 */
/**
 * Call ZFNG batch product report (CKCPL).
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
function getZfngProductReportCkcpl(params) {
    var payload = buildZfngReportPayload(params);
    return call('int.sap.zws_zfng_prd', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZPRODUCT_UPD_1 - Status of the batch according to the site
 * Service IDs:
 *  - CKCJ: int.sap.zproduct_upd_1_ckcj
 *  - CKCPL: int.sap.zproduct_upd_1
 * Payload shape: { item: [ { Charg, Site }, ... ] }
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
function buildProductUpd1Payload(params) {
    var p = params || {};
    var list = p.item || p.items || [];
    if (list && list.item && list.item.length) {
        list = list.item;
    }
    var items = [];
    for (var i = 0; i < (list.length || 0); i += 1) {
        var entry = list[i] || {};
        var charg = typeof entry === 'string' ? entry : (entry.Charg || entry.charg || '');
        var site = typeof entry === 'string' ? (p.site || p.Site || '') : (entry.Site || entry.site || '');
        if (charg) { items.push({ Charg: charg, Site: site }); }
    }
    return { item: items };
}

/**
 * ZPRODUCT_UPD_1 (CKCJ) - Status of the batch according to the site.
 * @param {*} payload - The payload to send in the request.
 * @returns {Object} - normalized service response
 */
function getProductStatusBySiteCkcj(payload) {
    return call('int.sap.zproduct_upd_1_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZPRODUCT_UPD_1 (CKCPL) - Status of the batch according to the site.
 * @param {*} payload - The payload to send in the request.
 * @returns {Object} - normalized service response
 */
function getProductStatusBySiteCkcpl(payload) {
    return call('int.sap.zproduct_upd_1', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Get product availability status.
 * @param {*} params - The parameters for the request.
 * @param {*} entity - The entity type (e.g., CKCJ, CKCS).
 * @returns {Object} - The product availability status.
 */
function getProductAvailabilityStatus(params, entity) {
    var payload = buildProductUpd1Payload(params);
    var availabilityStatus = {};
    if (entity === 'CKCJ') {
        availabilityStatus = getProductStatusBySiteCkcj(payload);
    } else if (entity === 'CKCS') {
        availabilityStatus = getProductStatusBySiteCkcpl(payload);
    }
    return availabilityStatus;
}

/**
 * ZMAT_QTY_BENFT - Open and matured cash/qty benefit values
 * Service IDs:
 *  - CKCJ: int.sap.zmat_qty_benft_ckcj
 *  - CKCPL: int.sap.zmat_qty_benft
 * Payload shape: { ImKunnr, ItBatch: { item: { Charg, Listprice } } }
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
// function buildMatQtyBenefitPayload(params) {
//     var p = params || {};
//     var cust = p.ImKunnr || p.imKunnr || p.customerId || p.custId || '';
//     var item = (p.ItBatch && p.ItBatch.item) || p.batch || p.itBatch || p.item || {};
//     var charg = p.Charg || p.charg || item.Charg || item.charg || '';
//     var listprice = p.Listprice || p.listprice || p.price || item.Listprice || item.listprice || '';
//     return {
//         ImKunnr: cust,
//         ItBatch: { item: { Charg: charg, Listprice: listprice } }
//     };
// }

/**
 * ZMAT_QTY_BENFT (CKCJ) - Open/matured cash/qty benefit values.
 * @param {Object} params - see buildMatQtyBenefitPayload
 * @returns {Object} - normalized service response
 */
function getMatQtyBenefitCkcj(params) {
    // var payload = buildMatQtyBenefitPayload(params);
    return call('int.sap.zmat_qty_benft_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * ZMAT_QTY_BENFT (CKCPL) - Open/matured cash/qty benefit values.
 * @param {Object} params - see buildMatQtyBenefitPayload
 * @returns {Object} - normalized service response
 */
function getMatQtyBenefitCkcpl(params) {
    // var payload = buildMatQtyBenefitPayload(params);
    return call('int.sap.zmat_qty_benft', params, { method: 'POST' }, 'CKCS');
}

/**
 * Calls ZMAT_QTY_CASH_CKCJ service
 * @param {Object} params - parameters for the service call
 * @returns {Object} - normalized service response
 */
function getMatQtyCashCkcj(params) {
    return call('int.sap.zmat_qty_cash_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * Calls ZMAT_QTY_CASH_CKCPL service
 * @param {Object} params - parameters for the service call
 * @returns {Object} - normalized service response
 */
function getMatQtyCashCkcpl(params) {
    return call('int.sap.zmat_qty_cash_ckcpl', params, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_ECOMM_ACC (CKCJ) - Accessory product schema report
 * Service ID: int.sap.zws_ecomm_acc_ckcj
 * @param {Object} params - expects materials as an array of strings or { Matnr|matnr }
 * @returns {Object} - payload object
 */
function buildAccessoryReportPayload(params) {
    var inputParams = params || {};
    var list = inputParams.materials || inputParams.MaterialNumber || [];
    var items = [];
    if (list && list.item && list.item.length) {
        list = list.item;
    }
    for (var i = 0; i < (list.length || 0); i += 1) {
        var entry = list[i];
        var matnr = typeof entry === 'string' ? entry : (entry && (entry.Matnr || entry.matnr)) || '';
        if (matnr) { items.push({ Matnr: matnr }); }
    }
    return { MaterialNumber: { item: items } };
}

/**
 * Call accessory report (CKCJ).
 * @param {Object} payload - see buildAccessoryReportPayload
 * @returns {Object} - normalized service response
 */
function getAccessoryReportCkcj(payload) {
    // var payload = buildAccessoryReportPayload(params);
    return call('int.sap.zws_ecomm_acc_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_ECOMM_ACC (CKCPL) - Accessory product schema report
 * Service ID: int.sap.zws_ecomm_acc
 * @param {Object} params - same shape as CKCJ variant
 * @returns {Object} - normalized service response
 */
function getAccessoryReportCkcpl(params) {
    var payload = buildAccessoryReportPayload(params);
    return call('int.sap.zws_ecomm_acc', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZECOMM_ACC_PRD - Accessory Product schema report
 * Service IDs:
 *  - CKCJ: int.sap.zecomm_acc_prd_ckcj
 *  - CKCPL: int.sap.zecomm_acc_prd
 * Payload: { MaterialNumber: { item: [ { Matnr } ] } }
 * Reuses buildAccessoryReportPayload
 */
/**
 * Accessory product schema report (CKCJ).
 * @param {Object} params - see buildAccessoryReportPayload
 * @returns {Object} - normalized service response
 */
function getZecommAccessoryProductCkcj(params) {
    var payload = buildAccessoryReportPayload(params);
    return call('int.sap.zecomm_acc_prd_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Accessory product schema report (CKCPL).
 * @param {Object} params - see buildAccessoryReportPayload
 * @returns {Object} - normalized service response
 */
function getZecommAccessoryProductCkcpl(params) {
    var payload = buildAccessoryReportPayload(params);
    return call('int.sap.zecomm_acc_prd', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCUS_BRK_POINTS - Overall Discount breakup for a customer in vVision
 * Service IDs:
 *  - CKCJ: int.sap.zcus_brk_points_ckcj
 *  - CKCPL: int.sap.zcus_brk_points
 * Payload: { ImKunnr, Im_Inv_Sdt, Im_Inv_Edt }
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
function buildBreakPointsPayload(params) {
    var p = params || {};
    return {
        ImKunnr: p.ImKunnr || p.imKunnr || p.IM_KUNNR || p.customerId || p.custId || '',
        Im_Inv_Sdt: p.Im_Inv_Sdt || p.startDate || p.fromDate || '',
        Im_Inv_Edt: p.Im_Inv_Edt || p.endDate || p.toDate || ''
    };
}

/**
 * Get discount breakup (CKCJ).
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
function getDiscountBreakupCkcj(params) {
    var payload = buildBreakPointsPayload(params);
    return call('int.sap.zcus_brk_points_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Get discount breakup (CKCPL).
 * @param {Object} params - expects Charg/charg
 * @returns {Object} - normalized service response
 */
function getDiscountBreakupCkcpl(params) {
    var payload = buildBreakPointsPayload(params);
    return call('int.sap.zcus_brk_points', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCL_LOL_TIER_UP - Tier upgrade for a customer
 * Service IDs:
 *  - CKCPL: int.sap.zcl_lol_tier_up
 *  - CKCJ: int.sap.zcl_lol_tier_up_ckcj
 * Payload: { IM_KUNNR }
 * @param {Object} params - expects IM_KUNNR|ImKunnr|imKunnr|customerId|custId
 * @returns {Object} - normalized service response
 */
function buildTierUpgradePayload(params) {
    var p = params || {};
    return { IM_KUNNR: p.IM_KUNNR || p.ImKunnr || p.imKunnr || p.customerId || p.custId || '' };
}

/**
 * Get tier upgrade (CKCPL).
 * @param {Object} params - expects IM_KUNNR|ImKunnr|imKunnr|customerId|custId
 * @returns {Object} - normalized service response
 */
function getTierUpgradeCkcpl(params) {
    var payload = buildTierUpgradePayload(params);
    return call('int.sap.zcl_lol_tier_up', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Get tier upgrade (CKCJ).
 * @param {Object} params - expects IM_KUNNR|ImKunnr|imKunnr|customerId|custId
 * @returns {Object} - normalized service response
 */
function getTierUpgradeCkcj(params) {
    var payload = buildTierUpgradePayload(params);
    return call('int.sap.zcl_lol_tier_up_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZclLol.TierUp - Get loyalty tier upgrade information
 * Service ID: int.sap.ZclLol.TierUp
 * @param {Object} params - expects IM_KUNNR|ImKunnr|imKunnr|customerId|custId
 * @returns {Object} - normalized service response with current tier, next tier, amount and message
 */
function getLoyaltyTierUpgrade(params) {
    var payload = buildTierUpgradePayload(params);
    return call('int.sap.ZclLol.TierUp', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_GIFT_ORDER - Gift Voucher creation API
 * Service IDs:
 *  - CKCJ: int.sap.zws_gift_order_ckcj
 *  - CKCPL: int.sap.zws_gift_order
 * Payload: { IT_ITEMS: { item: [ { POSNR, KUNNR, FKDAT, MATNR, KWMENG, WERKS, LGORT } ] } }
 * @param {Object} params - expects IT_ITEMS.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function buildGiftOrderPayload(params) {
    var p = params || {};
    var list = (p.IT_ITEMS && p.IT_ITEMS.item) || p.items || p.item || [];
    if (list && list.item && list.item.length) { list = list.item; }
    if (!Array.isArray(list)) { list = list ? [list] : []; }
    var items = [];
    for (var i = 0; i < list.length; i += 1) {
        var it = list[i] || {};
        items.push({
            POSNR: it.POSNR || it.posnr || '',
            KUNNR: it.KUNNR || it.kunnr || p.KUNNR || p.kunnr || '',
            FKDAT: it.FKDAT || it.fkdat || p.FKDAT || p.fkdat || '',
            MATNR: it.MATNR || it.matnr || '',
            KWMENG: it.KWMENG || it.kwmeng || it.quantity || '',
            WERKS: it.WERKS || it.werks || p.WERKS || p.werks || '',
            LGORT: it.LGORT || it.lgort || p.LGORT || p.lgort || ''
        });
    }
    return { IT_ITEMS: { item: items } };
}

/**
 * Create gift order (CKCJ).
 * @param {Object} params - expects IT_ITEMS.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function createGiftOrderCkcj(params) {
    var payload = buildGiftOrderPayload(params);
    return call('int.sap.zws_gift_order_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Create gift order (CKCPL).
 * @param {Object} params - expects IT_ITEMS.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function createGiftOrderCkcpl(params) {
    var payload = buildGiftOrderPayload(params);
    return call('int.sap.zws_gift_order', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZECOMM_PROD_CART - Loyalty points consumed for a batch
 * Service IDs:
 *  - CKCJ: int.sap.zecomm_prod_cart_ckcj
 *  - CKCPL: int.sap.zecomm_prod_cart
 * Payload: { BATCH: { item: [ { CHARG } ] }, ZOUTPUT_POINT: { item: { CHARG, PRICE_WO_PROMOTION, PRICE_WITH_PROMOTION } } }
 * @param {Object} params - expects BATCH.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function buildProdCartPayload(params) {
    var p = params || {};
    var list = (p.BATCH && p.BATCH.item) || p.items || p.chargList || [];
    if (list && list.item && list.item.length) { list = list.item; }
    if (!Array.isArray(list)) { list = list ? [list] : []; }
    var items = [];
    for (var i = 0; i < list.length; i += 1) {
        var entry = list[i];
        var charg = typeof entry === 'string' ? entry : (entry && (entry.CHARG || entry.Charg || entry.charg)) || '';
        if (charg) { items.push({ CHARG: charg }); }
    }
    return {
        BATCH: { item: items },
        ZOUTPUT_POINT: { item: { CHARG: '', PRICE_WO_PROMOTION: '', PRICE_WITH_PROMOTION: '' } }
    };
}

/**
 * Get product cart points (CKCJ).
 * @param {Object} params - expects BATCH.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function getProdCartPointsCkcj(params) {
    var payload = buildProdCartPayload(params);
    return call('int.sap.zecomm_prod_cart_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Get product cart points (CKCPL).
 * @param {Object} params - expects BATCH.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function getProdCartPointsCkcpl(params) {
    var payload = buildProdCartPayload(params);
    return call('int.sap.zecomm_prod_cart', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCL_CUSTOMER_OR - Customer Order Simulation API
 * Service IDs:
 *  - CKCJ: int.sap.zcl_customer_or_ckcj
 *  - CKCPL: int.sap.zcl_customer_or
 * Payload: { IV_CUST_ORDER, ImServerName }
 * @param {Object} params - expects IV_CUST_ORDER|ivCustOrder|custOrder|orderNo|order
 * @returns {Object} - normalized service response
 */
function buildCustomerOrderSimPayload(params) {
    var p = params || {};
    var order = p.IV_CUST_ORDER || p.ivCustOrder || p.custOrder || p.orderNo || p.order || '';
    if (typeof order === 'string') { order = order.trim(); }
    var server = p.ImServerName || p.imServerName || p.serverName || p.entity || '';
    return { IV_CUST_ORDER: order, ImServerName: server };
}

/**
 * Get customer order simulation (CKCJ).
 * @param {Object} params - expects IV_CUST_ORDER|ivCustOrder|custOrder|orderNo|order
 * @returns {Object} - normalized service response
 */
function getCustomerOrderSimulationCkcj(params) {
    var payload = buildCustomerOrderSimPayload(params);
    return call('int.sap.zcl_customer_or_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Get customer order simulation (CKCPL).
 * @param {Object} params - expects IV_CUST_ORDER|ivCustOrder|custOrder|orderNo|order
 * @returns {Object} - normalized service response
 */
function getCustomerOrderSimulationCkcpl(params) {
    var payload = buildCustomerOrderSimPayload(params);
    return call('int.sap.zcl_customer_or', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZEL_ECOMM_GEM (CKCJ) - Gemstone product schema report
 * Service ID: int.sap.zel_ecomm_gem_ckcj
 * @param {Object} params - expects batches as an array of strings or { Charg|charg }
 * @returns {Object} - payload object
 */
function buildGemReportPayload(params) {
    var inputParams = params || {};
    var list = inputParams.batches || inputParams.Batch || [];
    var items = [];
    if (list && list.item && list.item.length) {
        list = list.item;
    }
    for (var i = 0; i < (list.length || 0); i += 1) {
        var entry = list[i];
        var charg = typeof entry === 'string' ? entry : (entry && (entry.Charg || entry.charg)) || '';
        if (charg) { items.push({ Charg: charg }); }
    }
    return { Batch: { item: items } };
}

/**
 * Get gemstone report (CKCJ).
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - normalized service response
 */
function getGemReportCkcj(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zel_ecomm_gem_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZEL_ECOMM_GEM (CKCPL) - Gemstone product schema report
 * Service ID: int.sap.zel_ecomm_gem
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - payload object
 */
function getGemReportCkcpl(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zel_ecomm_gem', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZEL_WS_STN_PRO (CKCJ) - ZFNG with stone product schema report
 * Service ID: int.sap.zel_ws_stn_pro_ckcj
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - payload object
 */
function getStoneProductReportCkcj(params) {
    // Reuse same Batch payload structure as gem/diamond
    var payload = buildGemReportPayload(params);
    return call('int.sap.zel_ws_stn_pro_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZEL_WS_STN_PRO (CKCPL) - Accessory articles detail report
 * Service ID: int.sap.zel_ws_stn_pro
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - payload object
 */
function getStoneProductReportCkcpl(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zel_ws_stn_pro', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_ECOMM_DIA (CKCJ) - Diamond product schema report
 * Service ID: int.sap.zws_ecomm_dia_ckcj
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - payload object
 */
function buildDiamondReportPayload(params) {
    // Same shape as gemstones: { Batch: { item: [{ Charg }] } }
    return buildGemReportPayload(params);
}

/**
 * Get diamond report (CKCJ).
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - normalized service response
 */
function getDiamondReportCkcj(params) {
    var payload = buildDiamondReportPayload(params);
    return call('int.sap.zws_ecomm_dia_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_ECOMM_DIA (CKCPL) - Diamond product schema report
 * Service ID: int.sap.zws_ecomm_dia
 * @param {Object} params - expects batches as an array of strings or { Batch: { item: [{ Charg }] } }
 * @returns {Object} - payload object
 */
function getDiamondReportCkcpl(params) {
    var payload = buildDiamondReportPayload(params);
    return call('int.sap.zws_ecomm_dia', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_DIA_PRICE (CKCPL) - Diamond batches price schema report
 * Service ID: int.sap.zws_dia_price
 * Payload reuses { Batch: { item: [{ Charg }] } }
 * @param {Object} params - expects BATCH.item as array of items or flat keys
 * @returns {Object} - normalized service response
 */
function getDiamondPriceReportCkcpl(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zws_dia_price', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZDISCOUNT_VOUCH (CKCPL) - Discount voucher API for CKCPL endpoint
 * Service ID: int.sap.zdiscount_vouch
 * @param {Object} payload - supports flat or nested keys: { imKunnr, charg, listprice, dvNum, amount }
 * @returns {Object} - normalized service response
*/
function validateDiscountVoucherCkcpl(payload) {
    // var payload = buildDiscountVoucherPayload(params);
    return call('int.sap.zdiscount_vouch', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_SHOW_METAL (CKCPL) - Metal rate report
 * Service ID: int.sap.zws_show_metal
 * @param {Object|string} params - accepts { IvDate } or a date string in DD.MM.YYYY
 * @returns {Object} - payload object
 */
function buildMetalRatePayload(params) {
    if (!params) return { IvDate: '' };
    if (typeof params === 'string') { return { IvDate: params }; }
    var d = params.IvDate || params.ivDate || params.date || '';
    return { IvDate: d };
}

/**
 * Get metal rates (CKCPL).
 * @param {Object|string} params - accepts { IvDate } or a date string in DD.MM.YYYY
 * @returns {Object} - normalized service response
 */
function getMetalRatesCkcpl(params) {
    var payload = buildMetalRatePayload(params || {});
    return call('int.sap.zws_show_metal', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCIB_ORD_DETAIL / ZIBCIB_ORD_DET - Order details report payload
 * @param {Object} params - accepts StartDate, EndDate, ImCustomerId variants
 * @returns {{ StartDate: string, EndDate: string, ImCustomerId: string }} - payload object
 */
function buildOrderDetailPayload(params) {
    var p = params || {};
    var start = p.StartDate || p.startDate || p.start_date || p.start || '';
    var end = p.EndDate || p.endDate || p.end_date || p.end || '';
    var cust = p.ImCustomerId || p.imCustomerId || p.customerId || p.custId || '';
    return { EndDate: end, ImCustomerId: cust, StartDate: start };
}

/**
 * CKCPL - ZCIB_ORD_DETAIL
 * Service ID: int.sap.zcib_ord_detail
 * @param {Object} params - expects StartDate, EndDate, ImCustomerId variants
 * @returns {Object} - normalized service response
 */
function getZcibOrderDetailCkcpl(params) {
    var payload = buildOrderDetailPayload(params);
    return call('int.sap.zcib_ord_detail', payload, { method: 'POST' }, 'CKCS');
}

/**
 * CKCJ - ZCIB_ORD_DETAIL
 * Service ID: int.sap.zibcib_ord_det_ckcj
 * @param {Object} params - expects StartDate, EndDate, ImCustomerId variants
 * @returns {Object} - normalized service response
 */
function getZcibOrderDetailCkcj(params) {
    var payload = buildOrderDetailPayload(params);
    return call('int.sap.zibcib_ord_det_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * CKCJ - ZIBCIB_ORD_DET
 * Service ID: int.sap.zibcib_ord_det_ckcj
 * @param {Object} params - expects StartDate, EndDate, ImCustomerId variants
 * @returns {Object} - normalized service response
 */
function getZibcibOrderDetailCkcj(params) {
    var payload = buildOrderDetailPayload(params);
    return call('int.sap.zibcib_ord_det_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZCREATE_NOMINEE (CKCJ) - Create nominee for GAAP customer
 * Endpoint: zgstd_cr_nomine
 * Service ID: int.sap.zgstd_cr_nomine_ckcj
 * @param {Object} params - expects IsNomineeDetails object
 * @returns {Object} - payload object
 */
function buildNomineePayload(params) {
    var p = params || {};
    var nd = p.IsNomineeDetails || p.nominee || {};
    var name = nd.NomineeName || nd.nomineeName || p.NomineeName || p.nomineeName || '';
    var birth = nd.BirthDate || nd.birthDate || p.BirthDate || p.birthDate || '';
    var relation = nd.Relation || nd.relation || p.Relation || p.relation || '';
    var ivKunnr = p.IvKunnr || p.ivKunnr || p.customerId || p.custId || '';
    return {
        IsNomineeDetails: {
            NomineeName: name,
            BirthDate: birth,
            Relation: relation
        },
        IvKunnr: ivKunnr
    };
}

/**
 * Create nominee (CKCJ).
 * @param {Object} params - expects IsNomineeDetails object
 * @returns {Object} - normalized service response
 */
function createNomineeCkcj(params) {
    var payload = buildNomineePayload(params);
    return call('int.sap.zgstd_cr_nomine_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * CKCPL - ZIBCIB_ORD_DET
 * Service ID: int.sap.zibcib_ord_det
 * @param {Object} params - expects StartDate, EndDate, ImCustomerId variants
 * @returns {Object} - normalized service response
 */
function getZibcibOrderDetailCkcpl(params) {
    var payload = buildOrderDetailPayload(params);
    return call('int.sap.zibcib_ord_det', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCREATE_NOMINEE (CKCPL) - Create nominee for GSTD enrolled customers
 * Endpoint: zgstd_cr_nomine
 * Service ID: int.sap.zgstd_cr_nomine
 * @param {Object} params - expects IsNomineeDetails object
 * @returns {Object} - payload object
 */
function createNomineeCkcpl(params) {
    var payload = buildNomineePayload(params);
    return call('int.sap.zgstd_cr_nomine', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCL_GSTD_CUST (CKCJ) - GAAP customer number/status
 * Service ID: int.sap.zcl_gstd_cust_ckcj
 * @param {Object} params - expects IvCustomerId
 * @returns {Object} - payload object
 */
function buildGstdCustomerPayload(params) {
    var p = params || {};
    var id = p.IvCustomerId || p.ivCustomerId || p.customerId || p.custId || '';
    return { IvCustomerId: id };
}

/**
 * Get GAAP customer details (CKCJ).
 * @param {Object} params - expects IvCustomerId
 * @returns {Object} - normalized service response
 */
function getGstdCustomerCkcj(params) {
    // var payload = buildGstdCustomerPayload(params);
    return call('int.sap.zcl_gstd_cust_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * ZLOS_POINTS (CKCJ) - Loyalty points availability for a customer
 * Service ID: int.sap.zlos_points_ckcj
 * Expected payload includes ImKunnr and ItBatch.item { Charg, Listprice }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function buildLosPointsPayload(params) {
    var p = params || {};
    var im = p.ImKunnr || p.imKunnr || p.customerId || p.custId || '';
    var batch = (p.ItBatch && p.ItBatch.item) || p.batch || {};
    var charg = p.Charg || p.charg || batch[0].Charg || batch.charg || '';
    var listprice = p.Listprice || p.listprice || batch[0].Listprice || batch.listprice || '';
    return {
        ImKunnr: im,
        ItBatch: {
            item: {
                Charg: charg,
                Listprice: listprice
            }
        }
    };
}

/**
 * Get loyalty points (CKCJ).
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - normalized service response
 */
function getLosPointsCkcj(params) {
    // var payload = buildLosPointsPayload(params);
    return call('int.sap.zlos_points_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * ZLOS_POINTS (CKCPL) - Loyalty points availability for a customer
 * Service ID: int.sap.zlos_points
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getLosPointsCkcpl(params) {
    // var payload = buildLosPointsPayload(params);
    return call('int.sap.zlos_points', params, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_DIA_PRICE (CKCJ) - Diamond batches price schema report
 * Service ID: int.sap.zws_dia_price_ckcj
 * Payload reuses { Batch: { item: [{ Charg }] } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getDiamondPriceReportCkcj(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zws_dia_price_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZCL_GSTD_CUST (CKCPL) - GAAP customer open order details
 * Service ID: int.sap.zcl_gstd_cust
 * @param {Object} params - expects IvCustomerId
 * @returns {Object} - payload object
 */
function getGstdCustomerCkcpl(params) {
    var payload = buildGstdCustomerPayload(params);
    return call('int.sap.zcl_gstd_cust', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZHANDLING_CHARG (CKCJ) - Handling charges (simulate/create)
 * Service ID: int.sap.zhandling_charg_ckcj
 * @param {Object} params - expects IsCard and ImSimulate
 * @returns {Object} - payload object
 */
function buildHandlingChargesPayload(params) {
    var p = params || {};
    var card = p.IsCard || p.card || {};
    var simulateVal = '';
    if (p.ImSimulate !== undefined) {
        simulateVal = p.ImSimulate;
    } else if (p.simulate) {
        simulateVal = 'X';
    }
    return {
        EcommOrder: p.EcommOrder || p.orderNo || '',
        ImKunnr: p.ImKunnr || p.imKunnr || p.customerId || p.custId || '',
        ImSimulate: simulateVal || '',
        IsCard: {
            NetAmount: card.NetAmount || card.netAmount || p.NetAmount || '0.00',
            TaxAmount: card.TaxAmount || card.taxAmount || p.TaxAmount || '0.00',
            Amount: card.Amount || card.amount || p.Amount || '0.00'
        },
        Matnr: p.Matnr || p.material || ''
    };
}

/**
 * Simulate handling charges (CKCJ).
 * @param {Object} params - expects IsCard and ImSimulate
 * @returns {Object} - normalized service response
 */
function simulateHandlingChargesCkcj(params) {
    var payload = buildHandlingChargesPayload(Object.assign({}, params, { ImSimulate: 'X' }));
    return call('int.sap.zhandling_charg_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Create handling charges (CKCJ).
 * @param {Object} params - expects IsCard and ImSimulate
 * @returns {Object} - normalized service response
 */
function createHandlingChargesCkcj(params) {
    var payload = buildHandlingChargesPayload(Object.assign({}, params, { ImSimulate: '' }));
    return call('int.sap.zhandling_charg_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_GEM_PRICE (CKCJ) - Gemstone batches price report
 * Service ID: int.sap.zws_gem_price_ckcj
 * Payload reuses { Batch: { item: [{ Charg }] } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getGemPriceReportCkcj(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zws_gem_price_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_GEM_PRICE (CKCPL) - Gemstone batches price report
 * Service ID: int.sap.zws_gem_price
 * Payload reuses { Batch: { item: [{ Charg }] } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getGemPriceReportCkcpl(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zws_gem_price', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZHANDLING_CHARG (CKCPL) - Handling charges (simulate/create)
 * Service ID: int.sap.zhandling_charg
 * @param {Object} params - expects IsCard and ImSimulate
 * @returns {Object} - payload object
 */
function simulateHandlingChargesCkcpl(params) {
    var payload = buildHandlingChargesPayload(Object.assign({}, params, { ImSimulate: 'X' }));
    return call('int.sap.zhandling_charg', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Create handling charges (CKCPL).
 * Service ID: int.sap.zhandling_charg
 * @param {Object} params - expects IsCard and ImSimulate
 * @returns {Object} - normalized service response
 */
function createHandlingChargesCkcpl(params) {
    var payload = buildHandlingChargesPayload(Object.assign({}, params, { ImSimulate: '' }));
    return call('int.sap.zhandling_charg', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZEL_WS_PRC_SYNC (CKCJ) - ZFNG batches price sync report
 * Service ID: int.sap.zel_ws_prc_sync_ckcj
 * Payload reuses { Batch: { item: [{ Charg }] } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getPrcSyncReportCkcj(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zel_ws_prc_sync_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZEL_WS_PRC_SYNC (CKCPL) - ZFNG batches price sync report
 * Service ID: int.sap.zel_ws_prc_sync
 * Payload reuses { Batch: { item: [{ Charg }] } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getPrcSyncReportCkcpl(params) {
    var payload = buildGemReportPayload(params);
    return call('int.sap.zel_ws_prc_sync', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_PRICE_ECOMM (CKCJ) - Batch price sync from ERP to Ecomm
 * Service ID: int.sap.zws_price_ecomm_ckcj
 * Payload expects: { ItCharg: { item: [{ Charg }] } }
 * @param {Object} params - expects chargList or batches as an array of strings or { Charg|charg }
 * @returns {Object} - payload object
 */
function buildChargListPayload(params) {
    var p = params || {};
    var list = (p.ItCharg && p.ItCharg.item) || p.chargList || p.batches || p.Batch || [];
    if (list && list.item && list.item.length) {
        list = list.item;
    }
    var items = [];
    for (var i = 0; i < (list.length || 0); i += 1) {
        var entry = list[i];
        var charg = typeof entry === 'string' ? entry : (entry && (entry.Charg || entry.charg)) || '';
        if (charg) { items.push({ Charg: charg }); }
    }
    return { ItCharg: { item: items } };
}

/**
 * Get price sync Ecomm (CKCJ).
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - normalized service response
 */
function getPriceSyncEcommCkcj(params) {
    var payload = buildChargListPayload(params);
    return call('int.sap.zws_price_ecomm_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_PRICE_ECOMM (CKCPL) - Batch price sync from ERP to Ecomm
 * Service ID: int.sap.zws_price_ecomm
 * @param {Object} params - expects chargList or batches as an array of strings or { Charg|charg }
 * @returns {Object} - payload object
 */
function getPriceSyncEcommCkcpl(params) {
    var payload = buildChargListPayload(params);
    return call('int.sap.zws_price_ecomm', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZDOP_PEND_ORDS (CKCJ) - Design pending orders report
 * Service ID: int.sap.zdop_pend_ords_ckcj
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function buildPendingOrdersPayload(params) {
    var p = params || {};
    var start = p.StartDate || p.startDate || p.start || '';
    var end = p.EndDate || p.endDate || p.end || '';
    var im = p.ImKunnr || p.imKunnr || p.customerId || p.custId || '';
    return { StartDate: start, EndDate: end, ImKunnr: im };
}

/**
 * Get design pending orders (CKCJ).
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - normalized service response
 */
function getDesignPendingOrdersCkcj(params) {
    var payload = buildPendingOrdersPayload(params);
    return call('int.sap.zdop_pend_ords_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZMAT_OPEN_GAAP (CKCJ) - Overall mature and open GAAP details for customer
 * Service ID: int.sap.zmat_open_gaap_ckcj
 * Payload reuses { ImKunnr, ItBatch: { item: { Charg, Listprice } } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getMatOpenGaapCkcj(params) {
    var payload = buildLosPointsPayload(params);
    return call('int.sap.zmat_open_gaap_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZCL_CUST_ORDER (CKCJ) - Order advance/due/total amount details
 * Service ID: int.sap.zcl_cust_order_ckcj
 * @param {Object} params - expects ImOrderNo and ImKunnr
 * @returns {Object} - payload object
 */
function buildCustOrderPayload(params) {
    var p = params || {};
    return {
        ImOrderNo: p.ImOrderNo || p.orderNo || p.OrderNo || '',
        ImServerName: p.ImServerName || p.server || p.serverName || ''
    };
}

/**
 * Get customer order totals (CKCJ).
 * @param {Object} params - expects ImOrderNo and ImKunnr
 * @returns {Object} - normalized service response
 */
function getCustOrderTotalsCkcj(params) {
    var payload = buildCustOrderPayload(params);
    return call('int.sap.zcl_cust_order_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZCL_CUST_ORDER (CKCPL) - Order advance/due/total amount details
 * Service ID: int.sap.zcl_cust_order
 * @param {Object} params - expects ImOrderNo and ImKunnr
 * @returns {Object} - payload object
 */
function getCustOrderTotalsCkcpl(params) {
    var payload = buildCustOrderPayload(params);
    return call('int.sap.zcl_cust_order', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_GSTD_CONT (CKCJ/CKCPL) - GAAP/GSTD customer nominee details
 * Service IDs: int.sap.zws_gstd_cont_ckcj (CKCJ), int.sap.zws_gstd_cont (CKCPL)
 * @param {Object} params - expects IvCustomerId
 * @returns {Object} - payload object
 */
function getGstdContactsCkcj(params) {
    var payload = buildGstdCustomerPayload(params);
    return call('int.sap.zws_gstd_cont_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Get GSTD contacts (CKCPL).
 * @param {Object} params - expects IvCustomerId
 * @returns {Object} - normalized service response
 */
function getGstdContactsCkcpl(params) {
    var payload = buildGstdCustomerPayload(params);
    return call('int.sap.zws_gstd_cont', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZMAT_OPEN_GAAP (CKCPL) - GSTD open and matured details
 * Service ID: int.sap.zmat_open_gaap
 * Payload reuses { ImKunnr, ItBatch: { item: { Charg, Listprice } } }
 * @param {Object} params - expects ImKunnr and ItBatch.item { Charg, Listprice }
 * @returns {Object} - payload object
 */
function getMatOpenGaapCkcpl(params) {
    var payload = buildLosPointsPayload(params);
    return call('int.sap.zmat_open_gaap', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Extend GAAP plan (CKCJ).
 * @param {Object} params - expects ImEndDate, ImExtendPlan, ImGaapNumber, ImPeriodicity, ImStartDate
 * @returns {Object} - normalized service response
 */
function extendGaapPlanCkcj(params) {
    return call('int.sap.zws_gaap_plan_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_GSTD_PLAN (CKCPL) - Extend GAAP/GSTD plan for CKCPL orders
 * Service ID: int.sap.zws_gstd_plan
 * Payload reuses buildGaapPlanPayload
 * @param {Object} params - expects ImEndDate, ImExtendPlan, ImGaapNumber, ImPeriodicity, ImStartDate
 * @returns {Object} - payload object
 */
function extendGaapPlanCkcpl(params) {
    return call('int.sap.zws_gstd_plan', params, { method: 'POST' }, 'CKCS');
}

/**
 * ZCUS_BILL_DET (CKCJ) - Customer transaction history across doc types
 * Service ID: int.sap.zcus_bill_det_ckcj
 * Payload reuses { IvCustomerId }
 * @param {Object} params - expects IvCustomerId
 * @returns {Object} - payload object
 */
function getCustomerBillDetailsCkcj(params) {
    var payload = buildGstdCustomerPayload(params);
    return call('int.sap.zcus_bill_det_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Build invoice payload for ZWS_COM_INVOICE.
 * Expected SAP payload format:
 * { Ccode, ISpool, IvBillno, Zflag }
 * @param {Object} params - supports { billNo } and/or { IvBillno }
 * @returns {Object} payload
 */
function buildInvoicePayload(params) {
    var p = params || {};

    // Bill number (required)
    var billNo = p.IvBillno || p.ivBillno || p.billNo || p.billno || p.billId || p.billID || '';

    var payload = {
        Ccode: p.Ccode || p.ccode || '9000',
        ISpool: (p.ISpool !== undefined && p.ISpool !== null) ? String(p.ISpool) : ((p.iSpool !== undefined && p.iSpool !== null) ? String(p.iSpool) : ' '), //eslint-disable-line
        IvBillno: String(billNo),
        Zflag: p.Zflag || p.zflag || 'X'
    };
    return payload;
}
/**
 * ZWS_COM_INVOICE - Generate invoice PDF
 * Service ID: int.sap.zws_com_invoice
 * @param {Object} params - expects billNo (Bill number for invoice generation)
 * @returns {Object} - normalized service response with PDF content
 */
function generateInvoiceCKCJ(params) {
    var payload = buildInvoicePayload(params);
    return call('int.sap.zws_com_invoice.ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_COM_INVOICE - Generate invoice PDF
 * Service ID: int.sap.zws_com_invoice
 * @param {Object} params - expects billNo (Bill number for invoice generation)
 * @returns {Object} - normalized service response with PDF content
 */
function generateInvoiceCKCPL(params) {
    var payload = buildInvoicePayload(params);
    return call('int.sap.zws_com_invoice.ckcpl', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZAPP_ADV_ORD (CKCJ/CKCPL) - Create advance order for ZCO orders
 * Payload expects: { AdvanceAmount, OrderDate, OrderNumber, ServerName }
 * @param {Object} params - expects AdvanceAmount, OrderDate, OrderNumber, ServerName
 * @returns {Object} - payload object
 */
function buildAdvanceOrderPayload(params) {
    var p = params || {};
    return {
        AdvanceAmount: p.AdvanceAmount || p.advanceAmount || p.amount || '',
        OrderDate: p.OrderDate || p.orderDate || '',
        OrderNumber: p.OrderNumber || p.orderNumber || p.orderNo || '',
        ServerName: p.ServerName || p.server || p.serverName || ''
    };
}

/**
 * Create advance order (CKCJ).
 * @param {Object} params - expects AdvanceAmount, OrderDate, OrderNumber, ServerName
 * @returns {Object} - normalized service response
 */
function createAdvanceOrderCkcj(params) {
    var payload = buildAdvanceOrderPayload(params);
    return call('int.sap.zapp_adv_ord_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Create advance order (CKCPL).
 * @param {Object} params - expects AdvanceAmount, OrderDate, OrderNumber, ServerName
 * @returns {Object} - normalized service response
 */
function createAdvanceOrderCkcpl(params) {
    var payload = buildAdvanceOrderPayload(params);
    return call('int.sap.zapp_adv_ord', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZORDER_DES_VIEW (CKCJ) - View image/documents of an order item
 * Service ID: int.sap.zorder_des_view_ckcj
 * Payload expects: { ImItem, ImOrder, ImServer }
 * @param {Object} params - expects ImItem, ImOrder, ImServer
 * @returns {Object} - payload object
 */
function buildOrderDesignViewPayload(params) {
    var p = params || {};
    var item = p.ImItem || p.imItem || p.item || p.itemNum || '';
    var order = p.ImOrder || p.imOrder || p.order || p.orderNum || '';
    var server = p.ImServer || p.imServer || p.server || p.serverName || '';
    return {
        ImItem: String(item || ''),
        ImOrder: String(order || ''),
        ImServer: String(server || '')
    };
}

/**
 * Get order design view (CKCJ).
 * @param {Object} params - expects ImItem, ImOrder, ImServer
 * @returns {Object} - normalized service response
 */
function getOrderDesignViewCkcj(params) {
    var payload = buildOrderDesignViewPayload(params);
    return call('int.sap.zorder_des_view_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZEL_ENROL_GSTD (CKCJ/CKCPL) - Customer enrollment for GAAP/GSTD plans
 * Service IDs: int.sap.zel_enrol_gstd_ckcj (CKCJ), int.sap.zel_enrol_gstd (CKCPL)
 * Payload expects:
 * {
 *   IsContactpersonDetails: { NomineeName, BirthDate, Relation },
 *   IsGstdDetails: { Kunnr, StartDate, EndDate, GstdPlan, Periodicity, Amount, Vbeln, ContactPerson }
 * }
 * @param {Object} params - supports flat or nested keys for nominee/contact and gstd details
 * @returns {Object} - payload object
 */
function buildEnrollGstdPayload(params) {
    var p = params || {};
    var cp = p.IsContactpersonDetails || p.contact || p.nominee || {};
    var gd = p.IsGstdDetails || p.gstd || {};
    return {
        IsContactpersonDetails: {
            NomineeName: cp.NomineeName || cp.nomineeName || p.NomineeName || p.nomineeName || '',
            BirthDate: cp.BirthDate || cp.birthDate || p.BirthDate || p.birthDate || '',
            Relation: cp.Relation || cp.relation || p.Relation || p.relation || ''
        },
        IsGstdDetails: {
            Kunnr: gd.Kunnr || gd.kunnr || p.Kunnr || p.customerId || p.custId || '',
            StartDate: gd.StartDate || gd.startDate || p.StartDate || p.startDate || '',
            EndDate: gd.EndDate || gd.endDate || p.EndDate || p.endDate || '',
            GstdPlan: gd.GstdPlan || gd.gstdPlan || gd.GaapPlan || gd.gaapPlan || p.GstdPlan || p.gaapPlan || p.plan || '',
            Periodicity: gd.Periodicity || gd.periodicity || p.Periodicity || p.periodicity || '',
            Amount: gd.Amount || gd.amount || p.Amount || p.amount || '',
            Vbeln: gd.Vbeln || gd.vbeln || p.Vbeln || p.orderNo || '',
            ContactPerson: gd.ContactPerson || gd.contactPerson || p.ContactPerson || ''
        }
    };
}

/**
 * Enroll customer in GAAP/GSTD plan (CKCJ).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function enrollGstdCkcj(params) {
    var payload = buildEnrollGstdPayload(params);
    return call('int.sap.zel_enrol_gstd_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Enroll customer in GAAP/GSTD plan (CKCPL).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function enrollGstdCkcpl(params) {
    var payload = buildEnrollGstdPayload(params);
    return call('int.sap.zel_enrol_gstd', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZPAN_CHECK_UPL (CKCJ) - Pancard upload for a customer
 * Service ID: int.sap.zpan_check_upl_ckcj
 * Payload expects:
 * { ImCustomerNo, ImFileContent: { item: { Zimage } }, ImFileName, ImPanNo, ImUploadInd, Pancard }
 * @param {Object} params - expects ImCustomerNo, ImFileContent, ImFileName, ImPanNo, ImUploadInd, Pancard
 * @returns {Object} - payload object
 */
function buildPanUploadPayload(params) {
    var p = params || {};
    var fc = (p.ImFileContent && p.ImFileContent.item) || p.file || p.fileContent || {};
    var zimg = p.Zimage || p.zimage || fc.Zimage || fc.zimage || p.base64 || p.imageBase64 || '';
    var fileName = (p.ImFileName || p.imFileName || p.fileName || '').trim();
    return {
        ImCustomerNo: p.ImCustomerNo || p.imCustomerNo || p.customerId || p.custId || '',
        ImFileContent: { item: { Zimage: zimg } },
        ImFileName: fileName,
        ImPanNo: p.ImPanNo || p.imPanNo || p.pan || p.panNo || '',
        ImUploadInd: p.ImUploadInd || p.imUploadInd || p.uploadInd || 'X',
        Pancard: p.Pancard || p.pancard || 'P'
    };
}

/**
 * Upload PAN card for a customer (CKCJ).
 * @param {Object} params - expects ImCustomerNo, ImFileContent, ImFileName, ImPanNo, ImUploadInd, Pancard
 * @returns {Object} - normalized service response
 */
function uploadPanCardCkcj(params) {
    var payload = buildPanUploadPayload(params);
    return call('int.sap.zpan_check_upl_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZEL_SALE_PGI (CKCJ/CKCPL) - Creating Inspection Bill (ZEIB)
 * Service IDs: int.sap.zel_sale_pgi_ckcj (CKCJ), int.sap.zel_sale_pgi (CKCPL)
 * @param {Object} params - supports flat or nested keys for all fields
 * @returns {Object} - payload object
 */
function buildSalePgiPayload(params) {
    var p = params || {};
    var ch = (p.GtCharg && p.GtCharg.item) || p.charge || p.item || {};
    var dv = (p.ItDv && p.ItDv.item) || p.dv || {};
    var gvin = (p.ItGvIn && p.ItGvIn.item) || p.gv || {};
    var gaapAmt = (p.ItGaapAmount && p.ItGaapAmount.item) || p.gaapAmount || {};
    var gaapItem = (p.ItGaapItemsCol && p.ItGaapItemsCol.item) || p.gaapItem || {};
    var ship = p.LsShipAdd || p.shipping || {};
    var loyalty = p.IsLoyaltyPoints || p.loyalty || {};
    var myday = p.IsMyDay || p.myDay || {};
    var card = p.IsCard || p.card || {};
    var ben = p.LsGaapBenefit || p.gaapBenefit || {};

    return {
        EcommOrder: p.EcommOrder || p.orderNo || p.order || '',
        GtCharg: {
            item: {
                Charg: ch.Charg || ch.charg || p.Charg || '',
                Matnr: ch.Matnr || ch.matnr || p.Matnr || '',
                Menge: ch.Menge || ch.menge || p.Menge || p.quantity || '',
                Meins: ch.Meins || ch.meins || p.Meins || '',
                MetalPrice: ch.MetalPrice || ch.metalPrice || p.MetalPrice || '',
                MakeCharge: ch.MakeCharge || ch.makeCharge || p.MakeCharge || '',
                Wastage: ch.Wastage || ch.wastage || p.Wastage || '',
                DiaPrice: ch.DiaPrice || ch.diaPrice || p.DiaPrice || '',
                GemPrice: ch.GemPrice || ch.gemPrice || p.GemPrice || '',
                Discount: ch.Discount || ch.discount || p.Discount || '',
                NetAmount: ch.NetAmount || ch.netAmount || p.NetAmount || '',
                TaxAmount: ch.TaxAmount || ch.taxAmount || p.TaxAmount || '',
                TotalAmount: ch.TotalAmount || ch.totalAmount || p.TotalAmount || ''
            }
        },
        GvCod: p.GvCod || p.gvCode || '',
        ImKunnr: p.ImKunnr || p.imKunnr || p.customerId || p.custId || '',
        IsCard: {
            Amount: card.Amount || card.amount || ''
        },
        IsLoyaltyPoints: {
            AvailedPoints: loyalty.AvailedPoints || loyalty.availedPoints || ''
        },
        IsMyDay: {
            Randomid: myday.Randomid || myday.randomId || '',
            AvailedPercentage: myday.AvailedPercentage || myday.availedPercentage || '',
            Amount: myday.Amount || myday.amount || ''
        },
        ItDv: {
            item: {
                Charg: dv.Charg || dv.charg || '',
                Listprice: dv.Listprice || dv.listprice || ''
            }
        },
        ItGaapAmount: {
            item: {
                GaapId: gaapAmt.GaapId || gaapAmt.gaapId || gaapAmt.GstdId || gaapAmt.gstdId || '',
                TotAmt: gaapAmt.TotAmt || gaapAmt.total || gaapAmt.amount || ''
            }
        },
        ItGaapItemsCol: {
            item: {
                GstdId: gaapItem.GstdId || gaapItem.gstdId || '',
                CashBenefit: gaapItem.CashBenefit || gaapItem.cashBenefit || '',
                GoldBenefit: gaapItem.GoldBenefit || gaapItem.goldBenefit || '',
                Status: gaapItem.Status || gaapItem.status || '',
                PaymentTotal: gaapItem.PaymentTotal || gaapItem.paymentTotal || '',
                OnTimePaymentTotal: gaapItem.OnTimePaymentTotal || gaapItem.onTimePaymentTotal || '',
                Posnr: gaapItem.Posnr || gaapItem.posnr || '',
                Matnr: gaapItem.Matnr || gaapItem.matnr || '',
                Weight: gaapItem.Weight || gaapItem.weight || '',
                Uom: gaapItem.Uom || gaapItem.uom || '',
                RateToday: gaapItem.RateToday || gaapItem.rateToday || '',
                RateAvg: gaapItem.RateAvg || gaapItem.rateAvg || '',
                GainPerc: gaapItem.GainPerc || gaapItem.gainPerc || '',
                AmountSettledG: gaapItem.AmountSettledG || gaapItem.amountSettledG || '',
                WeightSettledG: gaapItem.WeightSettledG || gaapItem.weightSettledG || '',
                AmountSettledT: gaapItem.AmountSettledT || gaapItem.amountSettledT || '',
                WeightSettledT: gaapItem.WeightSettledT || gaapItem.weightSettledT || '',
                AmountToday: gaapItem.AmountToday || gaapItem.amountToday || '',
                TotalAmount: gaapItem.TotalAmount || gaapItem.totalAmount || '',
                AccWeight: gaapItem.AccWeight || gaapItem.accWeight || ''
            }
        },
        ItGvIn: {
            item: {
                GvNum: gvin.GvNum || gvin.gvNum || '',
                Amount: gvin.Amount || gvin.amount || ''
            }
        },
        LsDisAmt: p.LsDisAmt || p.discountAmount || '',
        LsGaapBenefit: {
            CashBen: ben.CashBen || ben.cashBen || '',
            QuanBen: ben.QuanBen || ben.quanBen || ''
        },
        LsShipAdd: {
            UserId: ship.UserId || ship.userId || '',
            CustId: ship.CustId || ship.custId || ship.Server || ship.server || '',
            Title: ship.Title || ship.title || '',
            FirstName: ship.FirstName || ship.firstName || '',
            LastName: ship.LastName || ship.lastName || '',
            EmailId: ship.EmailId || ship.email || '',
            MobileNoExtension: ship.MobileNoExtension || ship.mobileExt || '',
            MobileNo: ship.MobileNo || ship.mobile || '',
            Gender: ship.Gender || ship.gender || '',
            Dob: ship.Dob || ship.dob || '',
            Line1: ship.Line1 || ship.address1 || '',
            Line2: ship.Line2 || ship.address2 || '',
            Line3: ship.Line3 || ship.address3 || '',
            City: ship.City || ship.city || '',
            State: ship.State || ship.state || '',
            Country: ship.Country || ship.country || '',
            Pincode: ship.Pincode || ship.pincode || ship.postalCode || '',
            Phone: ship.Phone || ship.phone || ''
        }
    };
}

/**
 * Create Sale PGI (CKCJ).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function createSalePgiCkcj(params) {
    var payload = buildSalePgiPayload(params);
    return call('int.sap.zel_sale_pgi_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Create Sale PGI (CKCPL).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function createSalePgiCkcpl(params) {
    var payload = buildSalePgiPayload(params);
    return call('int.sap.zel_sale_pgi', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_PAYMENT_SUM (CKCJ/CKCPL) - Pay due amount for GAAP/GSTD number
 * Service IDs: int.sap.zws_payment_sum_ckcj (CKCJ), int.sap.zws_payment_sum (CKCPL)
 * @param {Object} params - supports flat or nested keys for all fields
 * @returns {Object} - payload object
 */
function buildPaymentSumPayload(params) {
    var p = params || {};
    var det = p.IsGstdPaymentDetails || p.paymentDetails || {};
    var payload = {
        Amount: p.Amount || p.amount || '',
        GstdNumber: p.GstdNumber || p.gstdNumber || p.GaapNumber || p.gaapNumber || '',
        PlanBillingDate: p.PlanBillingDate || p.planBillingDate || '',
        Installment: p.Installment || p.installment || '',
        IsGstdPaymentDetails: {
            AuthAgency: det.AuthAgency || det.authAgency || '',
            OnlineTransId: det.OnlineTransId || det.onlineTransId || '',
            CreditCardType: det.CreditCardType || det.creditCardType || ''
        },
        IvCustomerId: p.IvCustomerId || p.ivCustomerId || p.customerId || p.custId || ''
    };
    // eslint-disable-next-line no-underscore-dangle
    if (p.__prefix) { payload.__prefix = p.__prefix; }
    return payload;
}

/**
 * Pay GSTD due amount (CKCJ).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function payGstdDueCkcj(params) {
    var payload = buildPaymentSumPayload(params);
    return call('int.sap.zws_payment_sum_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Pay GSTD due amount (CKCPL).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function payGstdDueCkcpl(params) {
    var payload = buildPaymentSumPayload(params);
    return call('int.sap.zws_payment_sum', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZCL_MADE_TO_ORD (CKCJ/CKCPL) - ZCO order Simulation (Estimation of new order)
 * Service IDs: int.sap.zcl_made_to_ord_ckcj (CKCJ), int.sap.zcl_made_to_ord (CKCPL)
 * @param {Object} params - supports flat or nested keys for all fields
 * @returns {Object} - payload object
 */
function buildMadeToOrdPayload(params) {
    var p = params || {};
    var list = (p.GtCharg && p.GtCharg.item) || p.items || [];
    if (list && list.item && list.item.length) { list = list.item; }
    if (!Array.isArray(list)) { list = list ? [list] : []; }
    var items = [];
    for (var i = 0; i < list.length; i += 1) {
        var it = list[i] || {};
        items.push({
            ItemNum: it.ItemNum || it.itemNum || '',
            HigherLevelItem: it.HigherLevelItem || it.higherLevelItem || '',
            Charg: it.Charg || it.charg || '',
            Quantity: it.Quantity || it.quantity || '',
            Uom: it.Uom || it.uom || '',
            Pieces: it.Pieces || it.pieces || '',
            VendorNum: it.VendorNum || it.vendorNum || '',
            GrossWt: it.GrossWt || it.grossWt || '',
            NetWt: it.NetWt || it.netWt || '',
            DueDateType: it.DueDateType || it.dueDateType || '',
            DueDate: it.DueDate || it.dueDate || '',
            ZzpoMp: it.ZzpoMp || it.zzpoMp || '',
            ZzpoHook: it.ZzpoHook || it.zzpoHook || '',
            ZzpoScrew: it.ZzpoScrew || it.zzpoScrew || '',
            ZzpoClsp: it.ZzpoClsp || it.zzpoClsp || '',
            ZzpoFinish: it.ZzpoFinish || it.zzpoFinish || '',
            ZzpoSettp: it.ZzpoSettp || it.zzpoSettp || '',
            ZzpoLoop: it.ZzpoLoop || it.zzpoLoop || '',
            ZzpoShape: it.ZzpoShape || it.zzpoShape || '',
            ZzpoLenAdj: it.ZzpoLenAdj || it.zzpoLenAdj || '',
            Length: it.Length || it.length || '',
            ZringSize: it.ZringSize || it.zringSize || '',
            Zdaimeter: it.Zdaimeter || it.zdaimeter || '',
            Zheight: it.Zheight || it.zheight || '',
            ZbangleSize: it.ZbangleSize || it.zbangleSize || '',
            Zcommand: it.Zcommand || it.zcommand || ''
        });
    }
    return {
        GtCharg: { item: items },
        ImKunnr: p.ImKunnr || p.imKunnr || p.customerId || p.custId || ''
    };
}

/**
 * Simulate made-to-order process (CKCJ).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function simulateMadeToOrderCkcj(params) {
    var payload = buildMadeToOrdPayload(params);
    return call('int.sap.zcl_made_to_ord_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Simulate made-to-order process (CKCPL).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function simulateMadeToOrderCkcpl(params) {
    var payload = buildMadeToOrdPayload(params);
    return call('int.sap.zcl_made_to_ord', payload, { method: 'POST' }, 'CKCS');
}

/**
 * ZWS_MYDAY_BENE (CKCJ/CKCPL) - Myday details for a customer
 * Service IDs: int.sap.zws_myday_bene_ckcj (CKCJ), int.sap.zws_myday_bene (CKCPL)
 * Payload shape matches buildLosPointsPayload: { ImKunnr, ItBatch: { item: { Charg, Listprice } } }
 * @param {Object} params - supports flat or nested keys for all fields
 * @returns {Object} - payload object
 */
function getMyDayDetailsCkcj(params) {
    // var payload = buildLosPointsPayload(params);
    return call('int.sap.zws_myday_bene_ckcj', params, { method: 'POST' }, 'CKCJ');
}

/**
 * Simulate made-to-order process (CKCPL).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function getMyDayDetailsCkcpl(params) {
    // var payload = buildLosPointsPayload(params);
    return call('int.sap.zws_myday_bene', params, { method: 'POST' }, 'CKCS');
}

/**
 * Build payload for myDay data service
 * @param {Object} params - supports flat or nested keys
 * @returns {Object} - payload object with IvCustomerId
 */
function buildMyDayPayload(params) {
    var p = params || {};
    return {
        IvCustomerId: p.IvCustomerId || p.ivCustomerId || p.customerId || p.custId || ''
    };
}

/**
 * ZMYDAY_SFCC - Get myDay data for a customer
 * Service ID: int.sap.zmyday_sfcc
 * Payload expects: { IvCustomerId }
 * @param {Object} params - expects customerId or IvCustomerId
 * @returns {Object} - normalized service response with customer myDay details
 */
function getMyDayData(params) {
    var payload = buildMyDayPayload(params);
    return call('int.sap.zmyday_sfcc', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_ECOM_ENROL (CKCJ) - Enroll loyalty for a customer
 * Service ID: int.sap.zws_ecom_enroll_ckcj
 * Payload expects: { ImKunnr }
 * @param {Object} params - supports flat or nested keys for all fields
 * @returns {Object} - payload object
 */
function buildImKunnrPayload(params) {
    var p = params || {};
    return { ImKunnr: p.ImKunnr || p.imKunnr || p.customerId || p.custId || '' };
}

/**
 * Simulate made-to-order process (CKCJ).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function enrollLoyaltyCkcj(params) {
    var payload = buildImKunnrPayload(params);
    return call('int.sap.zws_ecom_enroll_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_LOYAL_ENROL (CKCJ) - Update loyalty profile details for a customer
 * Service ID: int.sap.zws_loyal_enrol_ckcj
 * Pass-through payload with light aliasing.
 * @param {Object} params - supports flat or nested keys for all fields
 * @returns {Object} - payload object
 */
function buildLoyalEnrolPayload(params) {
    var p = params || {};
    var payload = {};
    if (p.IS_ADDRESS || p.isAddress) { payload.IS_ADDRESS = p.IS_ADDRESS || p.isAddress; }
    if (p.IS_ZLOYAL_CUST || p.isZloyalCust) { payload.IS_ZLOYAL_CUST = p.IS_ZLOYAL_CUST || p.isZloyalCust; }
    if (p.IT_ZLOYAL_CHILD_MR || p.itZloyalChildMr) { payload.IT_ZLOYAL_CHILD_MR = p.IT_ZLOYAL_CHILD_MR || p.itZloyalChildMr; }
    if (p.IT_ZLOYAL_CHILD_UM || p.itZloyalChildUm) { payload.IT_ZLOYAL_CHILD_UM = p.IT_ZLOYAL_CHILD_UM || p.itZloyalChildUm; }
    if (p.IT_ZLOYAL_CUSTMEDIA || p.itZloyalCustmedia) { payload.IT_ZLOYAL_CUSTMEDIA = p.IT_ZLOYAL_CUSTMEDIA || p.itZloyalCustmedia; }
    if (p.IT_ZLOYAL_CUST_WISH || p.itZloyalCustWish) { payload.IT_ZLOYAL_CUST_WISH = p.IT_ZLOYAL_CUST_WISH || p.itZloyalCustWish; }
    var iv = p.IV_CUST_ID || p.ivCustId || p.customerId || p.custId || '';
    if (iv) { payload.IV_CUST_ID = iv; }
    return payload;
}

/**
 * Simulate made-to-order process (CKCJ).
 * @param {Object} params - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function updateLoyaltyProfileCkcj(params) {
    var payload = buildLoyalEnrolPayload(params);
    return call('int.sap.zws_loyal_enrol_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Build payload for customer transaction history service
 * @param {Object|string} params - supports flat or nested keys, or direct customer ID string
 * @returns {Object} - payload object with IvCustomerId
 */
function buildHistoryOfCustomerTransactionPayload(params) {
    var p = params || {};
    return {
        IvCustomerId: p.IvCustomerId || p.ivCustomerId || p.customerId || p.custId || p || ''
    };
}

/**
 * ZCUS_BILL_DET - Get customer transaction history
 * Service ID: int.sap.zcus_bill_det
 * Payload expects: { IvCustomerId }
 * @param {Object|string} params - expects customerId or IvCustomerId (supports flat/nested keys or direct string)
 * @returns {Object} - normalized service response with customer transaction history
 */
function historyOfCustomerTransaction(params) {
    var payload = buildHistoryOfCustomerTransactionPayload(params);
    return call('int.sap.zcus_bill_det', payload, { method: 'POST' });
}

/**
 * ZRateProtectiontPlanGAAP - Get GAAP rate protection plans
 * @param {Object} requestData - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function getGAAPCustomerRateProtectionPlans(requestData) {
    return call('RateProtectiontPlanGAAP', requestData, { method: 'POST' }, 'CKCJ');
}

/**
 * ZRateProtectiontPlan - Get GSTD rate protection plans
 * @param {Object} requestData - expects flat or nested keys for all fields
 * @returns {Object} - normalized service response
 */
function getGSTDCustomerRateProtectionPlans(requestData) {
    return call('RateProtectiontPlan', requestData, { method: 'POST' }, 'CKCS');
}

/**
 * Builds the request payload for installment payment services.
 * @param {Object} order - order details
 * @param {Object} planObj - installment plan details
 * @param {string} customerID - customer ID
 * @returns {Object} - request payload object
 */
function buildRequestPayloadForInstallmentPayment(order, planObj, customerID) {
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    // Implementation for building request payload for installment payment
    var p = {};
    p.Amount = planObj.installmentAmount || '';
    p.GstdNumber = planObj.orderNo || '';
    p.PlanBillingDate = StringUtils.formatCalendar(new Calendar(), 'dd.MM.yyyy');
    p.Installment = planObj.installment || '';
    p.IsGstdPaymentDetails = {
        AuthAgency: '',
        OnlineTransId: order.paymentInstrument.custom.razorPayOrderNo || '',
        CreditCardType: order.paymentInstrument.custom.razorpayMethod || ''
    };
    p.IvCustomerId = customerID || order.customerNo || order.customerId || order.custId;
    p.__prefix = 'urn'; // eslint-disable-line no-underscore-dangle
    return p;
}

/**
 * ZWS_GAAP_ORDER_INSTALLMENT_PLAN - Send GAAP order installment plan details to ERP
 * @param {Object} order - order details
 * @param {Object} planObj - installment plan details
 * @param {string} customerID - customer ID
 * @returns {Object} - normalized service response
 */
function sendGAAPOrderDetailsToERP(order, planObj, customerID) {
    // Implementation for sending GAAP order details to ERP
    var payload = buildRequestPayloadForInstallmentPayment(order, planObj, customerID);
    Transaction.wrap(function () {
        order.productLineItems[0].custom.serviceRequestPayload = JSON.stringify(payload) || {};
    });
    return call('GAAPOrderInstallmentPlan', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * ZWS_GSTD_ORDER_INSTALLMENT_PLAN - Send GSTD order installment plan details to ERP
 * @param {Object} order - order details
 * @param {Object} planObj - installment plan details
 * @param {string} customerID - customer ID
 * @returns {Object} - normalized service response
 */
function sendGSTDOrderDetailsToERP(order, planObj, customerID) {
    // Implementation for sending GSTD order details to ERP
    var payload = buildRequestPayloadForInstallmentPayment(order, planObj, customerID);
    Transaction.wrap(function () {
        order.productLineItems[0].custom.serviceRequestPayload = JSON.stringify(payload) || {};
    });
    return call('GSTDOrderInstallmentPlan', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Builds the SAP lifetime benefits request payload.
 * @param {Object} params Input parameters.
 * @returns {Object} Lifetime benefits payload object.
 */
function buildLifeTimeBenifits(params) {
    var param = params || {};
    return {
        ImKunnr: param.erpCustomerId,
        Im_Inv_Sdt: param.sdt || '',
        Im_Inv_Edt: param.edt || ''
    };
}

/**
 * Invokes CKCJ lifetime benefits SAP service.
 * @param {Object} params Input parameters for CKCJ.
 * @returns {Object} Service response.
 */
function LifeTimeBenifitForCKCJ(params) {
    var payload = buildLifeTimeBenifits(params);
    return call('int.sap.zws_loyal_lifetime_benifits_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Invokes CKCS lifetime benefits SAP service.
 * @param {Object} params Input parameters for CKCS.
 * @returns {Object} Service response.
 */
function LifeTimeBenifitForCKCS(params) {
    var payload = buildLifeTimeBenifits(params);
    return call('int.sap.zws_loyal_lifetime_benifits_ckcpl', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Builds payload for fetching customer details.
 * @param {Object} params Input parameters object.
 * @param {string} [params.customerId] Customer identifier.
 * @param {string} [params.custId] Customer identifier.
 * @returns {Object} SAP request payload.
 */
function buildFetchCustomerDetails(params) {
    return {
        iv_cust_id: params.customerId || params.custId || '',
        iv_mobile_no: params.phone || '',
        iv_email: params.email || ''
    };
}

/**
 * Builds the payload for the GAAP/GSTD receipt detail services.
 *
 * @param {string} params - Receipt/Order reference number (VBELN).
 * @returns {{IV_VBELN: string}} Payload object expected by SAP.
 */
function buildReceiptPayload(params) {
    return {
        IV_VBELN: params || ''
    };
}

/**
 * Fetches GSTD receipt/order details from SAP (CKCS/CKCPL).
 *
 * @param {string} params - Receipt/Order reference number (VBELN).
 * @returns {Object} Service response.
 */
function getGSTDReceiptDetails(params) {
    var payload = buildReceiptPayload(params);
    return call('int.sap.zgstd_order_det_ckcs', payload, { method: 'POST' }, 'CKCS');
}

/**
 * Fetches GAAP receipt/order details from SAP (CKCJ).
 *
 * @param {string} params - Receipt/Order reference number (VBELN).
 * @returns {Object} Service response.
 */
function getGAAPReceiptDetails(params) {
    var payload = buildReceiptPayload(params);
    return call('int.sap.zgaap_order_det_ckcj', payload, { method: 'POST' }, 'CKCJ');
}

/**
 * Fetches customer details from SAP service.
 * @param {Object} params Input parameters for customer lookup.
 * @returns {Object} Service response from SAP.
 * @uses buildFetchCustomerDetails
 */
function getCustomerDetails(params) {
    var payload = buildFetchCustomerDetails(params);
    return call('int-sap-fetch-customerDetails', payload, { method: 'POST' }, 'CKCS');
}

module.exports = {
    call: call,
    createCustomer: createCustomer,
    updateCustomer: updateCustomer,
    createCustomerCkcj: createCustomerCkcj,
    updateCustomerCkcj: updateCustomerCkcj,
    updateProductBatches: updateProductBatches,
    validateGiftVoucher: validateGiftVoucher,
    validateGiftVoucherCkcj: validateGiftVoucherCkcj,
    validateDiscountVoucherCkcj: validateDiscountVoucherCkcj,
    getZfngProductReportCkcj: getZfngProductReportCkcj,
    getZfngProductReportCkcpl: getZfngProductReportCkcpl,
    getAccessoryReportCkcj: getAccessoryReportCkcj,
    getAccessoryReportCkcpl: getAccessoryReportCkcpl,
    getProductAvailabilityStatus: getProductAvailabilityStatus,
    getMatQtyBenefitCkcj: getMatQtyBenefitCkcj,
    getMatQtyBenefitCkcpl: getMatQtyBenefitCkcpl,
    getGemReportCkcj: getGemReportCkcj,
    getGemReportCkcpl: getGemReportCkcpl,
    getStoneProductReportCkcj: getStoneProductReportCkcj,
    getStoneProductReportCkcpl: getStoneProductReportCkcpl,
    getDiamondReportCkcj: getDiamondReportCkcj,
    getDiamondReportCkcpl: getDiamondReportCkcpl,
    getPriceSyncEcommCkcj: getPriceSyncEcommCkcj,
    getPriceSyncEcommCkcpl: getPriceSyncEcommCkcpl,
    validateDiscountVoucherCkcpl: validateDiscountVoucherCkcpl,
    getMetalRatesCkcpl: getMetalRatesCkcpl,
    getLoyaltyPointsTier: getLoyaltyPointsTier,
    getZcibOrderDetailCkcpl: getZcibOrderDetailCkcpl,
    getZcibOrderDetailCkcj: getZcibOrderDetailCkcj,
    getZibcibOrderDetailCkcj: getZibcibOrderDetailCkcj,
    createNomineeCkcj: createNomineeCkcj,
    getZibcibOrderDetailCkcpl: getZibcibOrderDetailCkcpl,
    createNomineeCkcpl: createNomineeCkcpl,
    getGstdCustomerCkcj: getGstdCustomerCkcj,
    getLosPointsCkcj: getLosPointsCkcj,
    getDiamondPriceReportCkcj: getDiamondPriceReportCkcj,
    getGstdCustomerCkcpl: getGstdCustomerCkcpl,
    getProductStatusBySiteCkcpl: getProductStatusBySiteCkcpl,
    getProductStatusBySiteCkcj: getProductStatusBySiteCkcj,
    getLosPointsCkcpl: getLosPointsCkcpl,
    simulateHandlingChargesCkcj: simulateHandlingChargesCkcj,
    createHandlingChargesCkcj: createHandlingChargesCkcj,
    getGemPriceReportCkcj: getGemPriceReportCkcj,
    getGemPriceReportCkcpl: getGemPriceReportCkcpl,
    simulateHandlingChargesCkcpl: simulateHandlingChargesCkcpl,
    createHandlingChargesCkcpl: createHandlingChargesCkcpl,
    getPrcSyncReportCkcj: getPrcSyncReportCkcj,
    getDiamondPriceReportCkcpl: getDiamondPriceReportCkcpl,
    getPrcSyncReportCkcpl: getPrcSyncReportCkcpl,
    getDesignPendingOrdersCkcj: getDesignPendingOrdersCkcj,
    getMatOpenGaapCkcj: getMatOpenGaapCkcj,
    getCustOrderTotalsCkcj: getCustOrderTotalsCkcj,
    getCustOrderTotalsCkcpl: getCustOrderTotalsCkcpl,
    getGstdContactsCkcj: getGstdContactsCkcj,
    getGstdContactsCkcpl: getGstdContactsCkcpl,
    getMatOpenGaapCkcpl: getMatOpenGaapCkcpl,
    extendGaapPlanCkcj: extendGaapPlanCkcj,
    extendGaapPlanCkcpl: extendGaapPlanCkcpl,
    getCustomerBillDetailsCkcj: getCustomerBillDetailsCkcj,
    generateInvoiceCKCPL: generateInvoiceCKCPL,
    generateInvoiceCKCJ: generateInvoiceCKCJ,
    createAdvanceOrderCkcj: createAdvanceOrderCkcj,
    createAdvanceOrderCkcpl: createAdvanceOrderCkcpl,
    getOrderDesignViewCkcj: getOrderDesignViewCkcj,
    enrollGstdCkcj: enrollGstdCkcj,
    enrollGstdCkcpl: enrollGstdCkcpl,
    uploadPanCardCkcj: uploadPanCardCkcj,
    createSalePgiCkcj: createSalePgiCkcj,
    createSalePgiCkcpl: createSalePgiCkcpl,
    payGstdDueCkcj: payGstdDueCkcj,
    payGstdDueCkcpl: payGstdDueCkcpl,
    simulateMadeToOrderCkcj: simulateMadeToOrderCkcj,
    simulateMadeToOrderCkcpl: simulateMadeToOrderCkcpl,
    getMyDayDetailsCkcj: getMyDayDetailsCkcj,
    getMyDayDetailsCkcpl: getMyDayDetailsCkcpl,
    getMyDayData: getMyDayData,
    getLoyaltyTierUpgrade: getLoyaltyTierUpgrade,
    getLoyaltyPointsCKCJ: getLoyaltyPointsCKCJ,
    getLoyaltyPointsDetails: getLoyaltyPointsDetails,
    enrollLoyaltyCkcj: enrollLoyaltyCkcj,
    updateLoyaltyProfileCkcj: updateLoyaltyProfileCkcj,
    getZecommAccessoryProductCkcj: getZecommAccessoryProductCkcj,
    getZecommAccessoryProductCkcpl: getZecommAccessoryProductCkcpl,
    getCustomerOrderSimulationCkcj: getCustomerOrderSimulationCkcj,
    getCustomerOrderSimulationCkcpl: getCustomerOrderSimulationCkcpl,
    getDiscountBreakupCkcj: getDiscountBreakupCkcj,
    getDiscountBreakupCkcpl: getDiscountBreakupCkcpl,
    getTierUpgradeCkcpl: getTierUpgradeCkcpl,
    getTierUpgradeCkcj: getTierUpgradeCkcj,
    createGiftOrderCkcj: createGiftOrderCkcj,
    createGiftOrderCkcpl: createGiftOrderCkcpl,
    getProdCartPointsCkcj: getProdCartPointsCkcj,
    getProdCartPointsCkcpl: getProdCartPointsCkcpl,
    checkCustomer: checkCustomer,
    checkGstNumber: checkGstNumber,
    getMatQtyCashCkcj: getMatQtyCashCkcj,
    getMatQtyCashCkcpl: getMatQtyCashCkcpl,
    historyOfCustomerTransaction: historyOfCustomerTransaction,
    getGAAPCustomerRateProtectionPlans: getGAAPCustomerRateProtectionPlans,
    getGSTDCustomerRateProtectionPlans: getGSTDCustomerRateProtectionPlans,
    sendGAAPOrderDetailsToERP: sendGAAPOrderDetailsToERP,
    sendGSTDOrderDetailsToERP: sendGSTDOrderDetailsToERP,
    LifeTimeBenifitForCKCJ: LifeTimeBenifitForCKCJ,
    LifeTimeBenifitForCKCS: LifeTimeBenifitForCKCS,
    getGSTDReceiptDetails: getGSTDReceiptDetails,
    getGAAPReceiptDetails: getGAAPReceiptDetails,
    getCustomerDetails: getCustomerDetails
};
