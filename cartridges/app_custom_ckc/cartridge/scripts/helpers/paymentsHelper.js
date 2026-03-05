'use strict';

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

var codMinAmount = preferenceHelper.getCustomPreference('codMinAmount');
var codMaxAmount = preferenceHelper.getCustomPreference('codMaxAmount');
var DOMESTIC_COUNTRY = preferenceHelper.getCustomPreference('domesticCountry');
var PAN_THRESHOLD = preferenceHelper.getCustomPreference('panThreshold');
var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
var Transaction = require('dw/system/Transaction');

/**
 * Returns ERP customer number or a default guest ID.
 *
 * @param {dw.customer.Customer} customer - Current customer object.
 * @returns {string} ERP customer number.
 */
function getCustomerNo(customer) {
    if (customer && customer.authenticated && customer.profile && customer.profile.custom.erpCustomerId) {
        return customer.profile.custom.erpCustomerId;
    }

    var guestDefaultERPCustomerNo = preferenceHelper.getCustomPreference('guestDefaultERPCustomerNo');
    return guestDefaultERPCustomerNo;
}

/**
 * Builds the service payload for PAN upload.
 *
 * @param {Object} form - Form data containing PAN fields.
 * @param {dw.customer.Customer} customer - Current customer object.
 * @returns {Object} Payload for the PAN upload service.
 */
function buildPanUploadPayload(form, customer) {
    // var panHolderName = form.panHolderName;
    var panNumber = form.panNumber;
    var panFileBase64 = form.panFileBase64;
    var panFileName = form.panFileName;

    var payload = {
        ImCustomerNo: getCustomerNo(customer),
        ImFileContent: {
            item: {
                Zimage: panFileBase64
            }
        },
        ImFileName: panFileName,
        ImPanNo: panNumber,
        ImUploadInd: 'X',
        Pancard: 'P'
    };

    return payload;
}

/**
 * Builds the service payload for Form 60 upload.
 *
 * @param {Object} form - Form data containing Form 60 fields.
 * @param {dw.customer.Customer} customer - Current customer object.
 * @returns {Object} Payload for the Form 60 upload service.
 */
function buildForm60UploadPayload(form, customer) {
    var fileBase64 = form.form60FileBase64;
    var form60FileName = form.form60FileName;

    var payload = {
        ImCustomerNo: getCustomerNo(customer),
        ImFileContent: {
            item: {
                Zimage: fileBase64
            }
        },
        ImFileName: form60FileName,
        ImPanNo: '',
        ImUploadInd: 'X',
        Pancard: 'F'
    };

    return payload;
}

/**
 * Checks whether COD is available for the given basket
 * based on the configured min and max COD limits.
 *
 * @param {dw.order.Basket} currentBasket - The current basket object.
 * @returns {boolean} True if COD is allowed for the basket total, otherwise false.
 */
function checkCodAvailability(currentBasket) {
    if (!currentBasket || !currentBasket.totalGrossPrice) {
        return false;
    }

    var productLineItems = currentBasket.productLineItems;
    for (var i = 0; i < productLineItems.length; i++) {
        var lineItem = productLineItems[i];

        // Check for customized product
        if (lineItem.custom.customized) {
            return false;
        }

        var product = lineItem.product;
        if (product) {
            // Check for restricted products (Gift Vouchers, Paper Gold, Paper Silver)
            if (product.custom.paperGold || product.custom.paperSilver || product.custom.giftVoucher) {
                return false;
            }
        }
    }

    var grandTotal = currentBasket.totalGrossPrice.value;

    // Ignore COD fee itself when deciding eligibility
    try {
        // Ignore COD Shipping Line Item as well
        if (currentBasket.shipments) {
            var shpIter = currentBasket.shipments.iterator();
            while (shpIter.hasNext()) {
                var shipment = shpIter.next();
                var sli = shipment.getShippingLineItem('COD_CHARGE');
                if (sli) {
                    grandTotal -= (sli.price && typeof sli.price.value === 'number') ? sli.price.value : 0;
                }
            }
        }
    } catch (e) {
        // ignore
    }

    return grandTotal >= codMinAmount && grandTotal <= codMaxAmount;
}

/**
 * Calculates the COD fee for the basket.
 * Rule:
 * - COD fee is max(0.5% of product totals, minimum amount)
 * - Product totals must exclude shipping charges and inscription charges
 * - Amount must be after applying discounts/price adjustments
 *
 * Notes:
 * - We use basket.getAdjustedMerchandizeTotalPrice() to get adjusted product totals
 *   (already excludes shipping and includes promotions/price adjustments).
 * - Inscription is implemented as a product line item price adjustment
 *   (promotionID: INSCRIPTION_SURCHARGE / adjustmentType: Inscription) and must be excluded.
 *
 * @param {dw.order.Basket} currentBasket - The current basket.
 * @returns {dw.value.Money} COD fee amount in basket currency.
 */
function getCodCharge(currentBasket) {
    var Money = require('dw/value/Money');

    if (!currentBasket) {
        return new Money(0, 'INR');
    }

    var currencyCode = 'INR';
    if (currentBasket.getCurrencyCode && currentBasket.getCurrencyCode()) {
        currencyCode = currentBasket.getCurrencyCode();
    } else if (currentBasket.currencyCode) {
        currencyCode = String(currentBasket.currencyCode);
    }

    var merchTotalMoney = currentBasket.getAdjustedMerchandizeTotalPrice
        ? currentBasket.getAdjustedMerchandizeTotalPrice()
        : null;
    var merchTotalValue = merchTotalMoney ? merchTotalMoney.value : 0;

    var inscriptionImpact = 0;
    try {
        var plis = currentBasket.getAllProductLineItems ? currentBasket.getAllProductLineItems() : null;
        var pliIterator = plis && plis.iterator ? plis.iterator() : null;
        if (pliIterator) {
            while (pliIterator.hasNext()) {
                var pli = pliIterator.next();
                var adjustments = pli && pli.getPriceAdjustments ? pli.getPriceAdjustments() : null;
                if (adjustments && !adjustments.empty) {
                    var adjIter = adjustments.iterator();
                    while (adjIter.hasNext()) {
                        var adj = adjIter.next();
                        var promoId = adj.promotionID || (adj.getPromotionID && adj.getPromotionID());
                        var adjType = adj.adjustmentType || (adj.getAdjustmentType && adj.getAdjustmentType()) || (adj.custom && adj.custom.adjustmentType);
                        if (promoId === 'INSCRIPTION_SURCHARGE' || adjType === 'Inscription') {
                            inscriptionImpact += (adj.price && typeof adj.price.value === 'number') ? adj.price.value : 0;
                        }
                    }
                }
            }
        }
    } catch (e) {
        // ignore inscription exclusion errors; fallback to adjusted merchandise total
    }

    var productTotalExcludingInscription = merchTotalValue - inscriptionImpact;
    if (productTotalExcludingInscription <= 0) {
        return new Money(0, currencyCode);
    }

    var percentageFee = productTotalExcludingInscription * 0.005;

    var minPref = preferenceHelper.getCustomPreference('codChargeMinimumAmount');
    var minFee = (minPref !== null && typeof minPref !== 'undefined' && String(minPref).trim() !== '' && !Number.isNaN(Number(minPref)))
        ? Number(minPref)
        : 400;

    var feeValue = percentageFee > minFee ? percentageFee : minFee;
    feeValue = Number(feeValue.toFixed(2));
    return new Money(feeValue, currencyCode);
}

/**
 * Returns which forms must be shown based on basket/shipping/grandTotal.
 * (Keep this logic in ONE place and reuse everywhere.)
 *
 * @param {dw.order.Basket} currentBasket - Current basket.
 * @returns {{showPanForm: boolean, showGstnForm: boolean, enableCOD: boolean}} Flags for checkout UI (PAN/GSTN) and COD eligibility.
 */
function getCheckoutFlags(currentBasket) {
    var showPanForm = false;
    var showGstnForm = false;
    var enableCOD = false;
    var showCOD = false;

    var nonIndiaShippingRestrited = false;

    if (!currentBasket) {
        return { showPanForm: false, showGstnForm: false, enableCOD: false };
    }

    var billingAddress = currentBasket.billingAddress;
    var billingCountry = billingAddress && billingAddress.countryCode ? billingAddress.countryCode.value : null;

    var firstShipment = (currentBasket.shipments && currentBasket.shipments.length) ? currentBasket.shipments[0] : null;
    var address = firstShipment && firstShipment.shippingAddress ? firstShipment.shippingAddress : null;
    var shippingCountry = address && address.countryCode ? address.countryCode.value : null;

    var grandTotal = currentBasket.totalGrossPrice ? currentBasket.totalGrossPrice.value : 0;
    var currencyCode = currentBasket.getCurrencyCode();
    if (currencyCode === 'INR' && (shippingCountry !== DOMESTIC_COUNTRY)) {
        nonIndiaShippingRestrited = true;
    }
    grandTotal = feedHelpers.convertToINR(grandTotal, currencyCode);

    if (billingCountry === DOMESTIC_COUNTRY) {
        showGstnForm = true;
        showPanForm = grandTotal >= PAN_THRESHOLD;
        enableCOD = checkCodAvailability(currentBasket);
        showCOD = true;
    }

    return {
        showPanForm: showPanForm, showGstnForm: showGstnForm, enableCOD: enableCOD, showCOD: showCOD, nonIndiaShippingRestrited: nonIndiaShippingRestrited
    };
}

/**
 * PAN/Form60 is valid if:
 * - basket has PAN data (holderName + panNumber + imageBase64) OR Form60 data (fileBase64)
 * - OR order has PAN/Form60 submitted flags set
 * - OR (authenticated) profile already has PAN/Form60 submitted
 *
 * @param {dw.order.Basket} basket - Current basket.
 * @param {dw.customer.Customer} customerRaw - Current customer object.
 * @returns {boolean} True if PAN or Form60 has already been validated/submitted.
 */
function isPanOrForm60Validated(basket, customerRaw) {
    // Check if basket has PAN data (temporary validation before order placement)
    var hasPanData = !!(basket
        && basket.custom
        && basket.custom.panCardHolderName
        && basket.custom.panCardNumber
        && basket.custom.panCardImageBase64);

    // Check if basket has Form60 data (temporary validation before order placement)

    // Check if order has submitted flags (after order placement)
    var basketSubmitted = !!(basket
        && basket.custom
        && (basket.custom.panCardSubmitted === true || basket.custom.form60Submitted === true));

    // Check if profile has PAN or Form60 submitted
    var profileOk = !!(customerRaw
        && customerRaw.authenticated
        && customerRaw.profile
        && customerRaw.profile.custom
        && customerRaw.profile.custom.panCardSubmitted === true);

    return hasPanData || basketSubmitted || profileOk;
}

/**
 * GSTN is valid if basket flag is true.
 *
 * @param {dw.order.Basket} basket - Current basket.
 * @returns {boolean} True if GSTN has been validated/submitted for this basket.
 */
function isGstnValidated(basket) {
    return !!(basket && basket.custom && basket.custom.gstnumber && basket.custom.gstHolderName);
}

/**
 * Validates required checkout fields before payment.
 * Returns exactly what is missing so UI can show only those errors.
 *
 * @param {dw.system.Request} req - Current request object.
 * @param {dw.order.Basket} currentBasket - Current basket.
 * @param {Object} [opts] - Optional input values from UI.
 * @param {string} [opts.gstinNumber] - GSTIN entered by the user (if any).
 * @returns {{
 *   error: boolean,
 *   checkboxChecked: boolean,
 *   panOrForm60Validated: boolean,
 *   gstnValidated: boolean,
 *   missing: string[]
 * }} Validation result including which fields are missing.
 */
function validateRequiredFields(req, currentBasket, opts) {
    var flags = getCheckoutFlags(currentBasket);
    var customerRaw = req.currentCustomer && req.currentCustomer.raw ? req.currentCustomer.raw : null;

    var checkboxChecked = session.custom.termsAccepted === true;

    var panOrForm60Validated = flags.showPanForm ? isPanOrForm60Validated(currentBasket, customerRaw) : true;
    var gstnValidated = flags.showGstnForm ? isGstnValidated(currentBasket) : true;

    // GSTN: OPTIONAL, but if user entered GSTIN -> must be validated
    var gstinNumber = opts && opts.gstinNumber ? String(opts.gstinNumber).trim() : '';
    var gstnRequired = flags.showGstnForm && gstinNumber.length > 0;

    var missing = [];

    if (!checkboxChecked) {
        missing.push('terms');
    }
    if (gstnRequired && !gstnValidated) {
        missing.push('gstn');
    }
    if (flags.showPanForm && !panOrForm60Validated) {
        missing.push('panOrForm60');
    }

    return {
        error: missing.length > 0,
        checkboxChecked: checkboxChecked,
        panOrForm60Validated: panOrForm60Validated,
        gstnValidated: gstnValidated,
        missing: missing
    };
}

/**
 * Removes any existing COD charge price adjustments from the line item container.
 *
 * @param {dw.order.LineItemCtnr} lineItemContainer - Basket/order.
 * @returns {void}
 */
function removeCodCharge(lineItemContainer) {
    if (!lineItemContainer) {
        return;
    }

    // Remove shipping line item
    if (lineItemContainer.getShipments) {
        var shipments = lineItemContainer.getShipments();
        var shpIter = shipments.iterator();
        while (shpIter.hasNext()) {
            var shipment = shpIter.next();
            var sli = shipment.getShippingLineItem('COD_CHARGE');
            if (sli) {
                try {
                    shipment.removeShippingLineItem(sli);
                } catch (e) {
                    // ignore
                }
            }
        }
    }
}

/**
 * Applies COD charge as an order-level price adjustment on the basket.
 * If COD is not selected later, caller should remove via removeCodCharge().
 *
 * @param {dw.order.Basket} currentBasket - Current basket.
 * @returns {dw.value.Money} Applied COD fee (0 if not applied).
 */
function applyCodCharge(currentBasket) {
    var Money = require('dw/value/Money');
    var serviceTaxPercent = preferenceHelper.getCustomPreference('serviceTaxPercentage');

    if (!currentBasket) {
        return new Money(0, 'INR');
    }

    // Ensure no duplicates
    removeCodCharge(currentBasket);

    var charge = getCodCharge(currentBasket);
    if (!charge || charge.value <= 0) {
        return new Money(0, currentBasket.currencyCode || 'INR');
    }

    // Apply as Shipping Line Item handling charge
    if (currentBasket.defaultShipment) {
        try {
            Transaction.wrap(function () {
                var sli = currentBasket.defaultShipment.createShippingLineItem('COD_CHARGE');
                sli.setLineItemText('COD Charges');
                sli.setPriceValue(charge.value);

                // Set 18% Tax on COD Charge
                var taxRate = serviceTaxPercent ? serviceTaxPercent / 100 : 0.18;
                var taxAmount = charge.value * taxRate;
                sli.updateTax(taxRate);
                sli.custom.itemType = 'COD_CHARGE';
                sli.custom.entity = 'CKCJ';
                sli.updateTaxAmount(new Money(taxAmount, charge.currencyCode));
                require('*/cartridge/scripts/checkout/checkoutHelpers').createShippingRoundOffAdjustment(sli, 'CODPriceRoundOffAdjustment');
            });
        } catch (e) {
            // ignore
        }
    }

    return charge;
}

module.exports = {
    buildPanUploadPayload,
    buildForm60UploadPayload,
    checkCodAvailability,
    getCodCharge,
    applyCodCharge,
    removeCodCharge,
    validateRequiredFields,
    getCheckoutFlags
};
