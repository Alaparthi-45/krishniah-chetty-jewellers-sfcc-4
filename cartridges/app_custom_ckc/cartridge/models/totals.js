'use strict';

var BaseTotals = module.superModule;
var collections = require('*/cartridge/scripts/util/collections');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
var formatMoney = moneyHelpers.formatMoney;

/**
 * formatMoneyToNearest10
 * @param {Object} value - input value
 * @returns {Object} formatted money object
 */
function formatMoneyToNearest10(value) {
    return formatMoney(productPriceHelpers.roundToNearest10(value));
    // return formatMoney(value);
}

/**
 * Build loyalty/order summary grouped by entity
 * @param {dw.order.LineItemCtnr} lineItemContainer - The basket or order container with product line items
 * @returns {Object} - An object keyed by entity, each containing loyalty summary data and associated items.
 */
function loyalitySummary(lineItemContainer) {
    var loyalitySummaryObj = {};
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var entity = pli.product.custom.entity;
        if (!loyalitySummaryObj[entity]) {
            loyalitySummaryObj[entity] = {
                entity: entity,
                loyaltyAppliedPoints: 0,
                items: []
            };
        }
        var applied = pli.custom.loyaltyAppliedPoints || 0;
        loyalitySummaryObj[entity].loyaltyAppliedPoints += applied;

        loyalitySummaryObj[entity].items.push({
            price: formatMoney(pli.adjustedPrice),
            loyaltyAppliedPoints: applied
        });
    });

    return loyalitySummaryObj;
}

/**
 * RPP Summary
 * @param {*} lineItemContainer - line item container
 * @returns {Array} - RPP adjustments
 */
function rateProtectionSummary(lineItemContainer) {
    var rawAdjustments = [];
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        priceAdjustments.forEach(function (adj) {
            var type = adj.custom.adjustmentType;
            if (type === 'RPP') {
                var adjObject = {};
                adjObject.productName = pli.productName;
                adjObject.productID = pli.productID;
                adjObject.adjustmentType = type;
                adjObject.amount = adj.getPrice().value;
                adjObject.externalAdjustmentId = adj.custom.externalAdjustmentId;
                adjObject.tradeMark = false;
                adjObject.formattedAmount = formatMoney(adj.getPrice());
                adjObject.description = adj.getLineItemText() || dw.web.Resource.msg('label.' + type, 'cart', null);
                adjObject.tradeMark = true;
                adjObject.description = dw.web.Resource.msg('label.gold.advantage.advance.purchase.plan', 'cart', null);
                adjObject.amountApplied = adj.custom.rppTotalAppliedAmount ? adj.custom.rppTotalAppliedAmount : 0;
                rawAdjustments.push(adjObject);
            }
        });
    });
    // Group by adjustmentType and sum amountApplied
    var grouped = {};
    rawAdjustments.forEach(function (adj) {
        if (!adj.externalAdjustmentId) return;
        if (!grouped[adj.externalAdjustmentId]) {
            grouped[adj.externalAdjustmentId] = {
                adjustmentType: adj.adjustmentType,
                description: adj.description,
                tradeMark: adj.tradeMark,
                externalAdjustmentId: adj.externalAdjustmentId,
                amountApplied: 0
            };
        }
        grouped[adj.externalAdjustmentId].amountApplied += adj.amountApplied;
    });
    var adjustments = Object.keys(grouped).map(function (type) {
        return grouped[type];
    });
    return adjustments;
}

/**
 * MyDay Discount Summary
 * @param {*} lineItemContainer - line item
 * @returns {Object} - MyDay total discount
 */
function myDayDiscountSummary(lineItemContainer) {
    var myDayTotalDiscounts = 0;
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        priceAdjustments.forEach(function (adj) {
            var type = adj.custom.adjustmentType;
            if (type === 'MyDayDiscount') {
                myDayTotalDiscounts += adj.custom.myDayDiscountAmount ? adj.custom.myDayDiscountAmount : 0;
            }
        });
    });

    return {
        myDayTotalDiscountAmount: new dw.value.Money(myDayTotalDiscounts, lineItemContainer.currencyCode),
        validTill: lineItemContainer.custom.myDayDiscountValidityDate ? lineItemContainer.custom.myDayDiscountValidityDate : null
    };
}

/**
 * ERP Discount Override Adjustments
 * @param {*} lineItemContainer - line item container
 * @returns {Array} - ERP discount override adjustments
 */
function erpDiscountOverrideAdjustments(lineItemContainer) {
    var rawAdjustments = [];
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        priceAdjustments.forEach(function (adj) {
            var type = adj.custom.adjustmentType;
            if (type === 'ERPDiscountOverride') {
                var adjObject = {};
                adjObject.productName = pli.productName;
                adjObject.productID = pli.product.ID;
                adjObject.adjustmentType = type;
                adjObject.amount = adj.getPrice().value;
                adjObject.externalAdjustmentId = adj.custom.externalAdjustmentId;
                adjObject.tradeMark = false;
                adjObject.formattedAmount = formatMoney(adj.getPrice());
                adjObject.description = dw.web.Resource.msg('label.display.erp.override.discounts', 'cart', null);
                adjObject.amountApplied = -adj.getPrice().value;
                rawAdjustments.push(adjObject);
            }
        });
    });
    // Group by adjustmentType and sum amountApplied
    var grouped = {};
    rawAdjustments.forEach(function (adj) {
        if (!adj.productID) return;
        if (!grouped[adj.productID]) {
            grouped[adj.productID] = {
                adjustmentType: adj.adjustmentType,
                productID: adj.productID,
                description: adj.description,
                tradeMark: adj.tradeMark,
                externalAdjustmentId: adj.externalAdjustmentId,
                amountApplied: 0
            };
        }
        grouped[adj.productID].amountApplied += adj.amountApplied;
    });
    var adjustments = Object.keys(grouped).map(function (type) {
        return grouped[type];
    });
    return adjustments;
}

/**
 * ECOM Coupon Adjustments
 * @param {*} lineItemContainer - line item
 * @returns {dw.value.Money} - object ECOM Coupon total discount
 */
function ecomCouponAdjustments(lineItemContainer) {
    var rawAdjustments = [];

    if (!lineItemContainer) {
        return rawAdjustments;
    }

    // Iterate all product line items
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        collections.forEach(pli.getPriceAdjustments(), function (adj) {
            if (adj.promotion && adj.couponLineItem && adj.basedOnCoupon) {
                var adjObject = {};
                adjObject.adjustmentType = 'Coupon';
                adjObject.externalAdjustmentId = adj.couponLineItem ? adj.couponLineItem.couponCode : '';
                adjObject.productID = pli.productID;
                adjObject.couponUUID = adj.couponLineItem.UUID;
                adjObject.description = dw.web.Resource.msg('label.promo.code', 'cart', null);

                // Numeric value for calculations
                adjObject.amountApplied = Math.abs(adj.getPrice().value || 0);
                // Formatted string for display
                adjObject.formattedAmount = formatMoney(new dw.value.Money(adjObject.amountApplied, lineItemContainer.currencyCode));

                adjObject.couponCode = adj.couponLineItem ? adj.couponLineItem.couponCode : '';
                adjObject.applied = adj.couponLineItem ? adj.couponLineItem.applied : false;
                adjObject.valid = adj.couponLineItem ? adj.couponLineItem.valid : false;
                adjObject.relationship = (adj.promotion && adj.promotion.calloutMsg)
                    ? [{ callOutMsg: adj.promotion.calloutMsg }]
                    : [];

                rawAdjustments.push(adjObject);
            }
        });
    });

    // Group by externalAdjustmentId (coupon ID) and sum amountApplied
    var grouped = {};
    rawAdjustments.forEach(function (adj) {
        if (!adj.externalAdjustmentId) return;

        if (!grouped[adj.externalAdjustmentId]) {
            grouped[adj.externalAdjustmentId] = {
                adjustmentType: adj.adjustmentType,
                productID: adj.productID,
                description: adj.description,
                externalAdjustmentId: adj.externalAdjustmentId,
                amountApplied: 0,
                couponCode: adj.couponCode,
                couponUUID: adj.couponUUID,
                applied: adj.applied,
                valid: adj.valid,
                relationship: []
            };
        }

        // Sum numeric values
        grouped[adj.externalAdjustmentId].amountApplied += Number(adj.amountApplied) || 0;
        grouped[adj.externalAdjustmentId].relationship = grouped[adj.externalAdjustmentId].relationship.concat(adj.relationship);
    });

    var discount = Object.keys(grouped).map(function (key) {
        var adj = grouped[key];
        // Create formatted string after summing
        adj.formattedAmount = formatMoney(new dw.value.Money(adj.amountApplied, lineItemContainer.currencyCode));
        return adj;
    });

    return discount;
}

/**
 * Discount Voucher Adjustments
 * @param {*} lineItemContainer  - line item container
 * @returns {Array} - Discount voucher adjustments
 */
function prepaidGiftVoucherAdjustments(lineItemContainer) {
    var rawAdjustments = [];
    var prepaidVoucherNumbers = (lineItemContainer.custom && lineItemContainer.custom.prepaidVoucherNumbers)
        ? lineItemContainer.custom.prepaidVoucherNumbers.split(',')
        : [];

    // collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
    collections.forEach(lineItemContainer.getPriceAdjustments(), function (adj) {
        var type = adj.custom.adjustmentType;
        if (type === 'PrepaidVoucher') {
            var adjObject = {};
            adjObject.adjustmentType = type;
            adjObject.externalAdjustmentId = adj.custom.externalAdjustmentId || '';
            adjObject.tradeMark = false;
            adjObject.formattedAmount = formatMoney(adj.getPrice());
            adjObject.description = dw.web.Resource.msg('label.display.prepaid.gift.voucher', 'cart', null);

            var appliedAmount = adj.custom.prepaidVoucherAmountApplied
                ? Math.abs(adj.custom.prepaidVoucherAmountApplied)
                : Math.abs(adj.getPrice().value || 0);

            adjObject.amountApplied = appliedAmount;
            adjObject.amount = appliedAmount;
            adjObject.voucherNumbers = prepaidVoucherNumbers;
            rawAdjustments.push(adjObject);
        }
    });
    // });

    // Group by adjustmentType and sum amountApplied
    var grouped = {};
    rawAdjustments.forEach(function (adj) {
        if (!adj.externalAdjustmentId) return;
        if (!grouped[adj.externalAdjustmentId]) {
            grouped[adj.externalAdjustmentId] = {
                adjustmentType: adj.adjustmentType,
                productID: adj.productID,
                description: adj.description,
                tradeMark: adj.tradeMark,
                externalAdjustmentId: adj.externalAdjustmentId,
                amountApplied: 0
            };
        }
        grouped[adj.externalAdjustmentId].amountApplied += adj.amountApplied;
    });
    var adjustments = Object.keys(grouped).map(function (type) {
        return grouped[type];
    });
    return adjustments;
}

/**
 * Discount Voucher Adjustments
 * @param {*} lineItemContainer  - line item container
 * @returns {Array} - Discount voucher adjustments
 */
function discountVoucherAdjustments(lineItemContainer) {
    var rawAdjustments = [];
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        priceAdjustments.forEach(function (adj) {
            var type = adj.custom.adjustmentType;
            if (type === 'DiscountVoucher') {
                var adjObject = {};
                adjObject.productName = pli.productName;
                adjObject.productID = pli.productID;
                adjObject.adjustmentType = type;
                adjObject.amount = adj.getPrice().value;
                adjObject.externalAdjustmentId = adj.custom.externalAdjustmentId;
                adjObject.tradeMark = false;
                adjObject.formattedAmount = formatMoney(adj.getPrice());
                adjObject.description = dw.web.Resource.msg('label.display.discount.voucher', 'cart', null);
                adjObject.amountApplied = adj.custom.discountVoucherAmountApplied ? adj.custom.discountVoucherAmountApplied : 0;
                rawAdjustments.push(adjObject);
            }
        });
    });
    // Group by adjustmentType and sum amountApplied
    var grouped = {};
    rawAdjustments.forEach(function (adj) {
        if (!adj.externalAdjustmentId) return;
        if (!grouped[adj.externalAdjustmentId]) {
            grouped[adj.externalAdjustmentId] = {
                adjustmentType: adj.adjustmentType,
                description: adj.description,
                tradeMark: adj.tradeMark,
                externalAdjustmentId: adj.externalAdjustmentId,
                amountApplied: 0
            };
        }
        grouped[adj.externalAdjustmentId].amountApplied += adj.amountApplied;
    });
    var adjustments = Object.keys(grouped).map(function (type) {
        return grouped[type];
    });

    return adjustments;
}

/**
 * Total adjustment amount
 * @param {*} lineItemContainer - line item container
 * @returns {dw.value.Money} - object  total adjustment amount
 */
function totalAdjustmentAmount(lineItemContainer) {
    var totalAdjustments = 0;
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        priceAdjustments.forEach(function (adj) {
            var type = adj.custom.adjustmentType;
            if (type === 'RPP' || type === 'DiscountVoucher' || type === 'ERPDiscountOverride'
                || type === 'MyDayDiscount' || (adj.promotion && adj.couponLineItem && adj.basedOnCoupon) || type === 'LoyaltyPoints') {
                totalAdjustments += (-adj.getPrice().value);
            } else if (type === 'Inscription') {
                totalAdjustments -= (adj.getPrice().value);
            }
        });
    });
    return new dw.value.Money(totalAdjustments, lineItemContainer.currencyCode);
}

/**
 * Get total product adjustments
 * @param {Object} lineItemContainer  - Line item container
 * @param {Object} model  - model item container
 * @returns {dw.value.Money} - Total adjustment
 */
function orderSubTotalBeforeCustomAdjustments(lineItemContainer, model) {
    var subTotal = lineItemContainer.getAdjustedMerchandizeTotalPrice(false);
    var totalCustomAdj = model.totalAdjustmentAmount;
    var orderSubTotalBeforeCustomAdjustment = subTotal.add(totalCustomAdj);
    return formatMoney(orderSubTotalBeforeCustomAdjustment);
}

/**
 * Get total product adjustments
 * @param {Object} lineItemContainer  - Line item container
 * @returns {Object} - Total adjustment
 */
function totalProductAdjustments(lineItemContainer) {
    var totalProductListPrice = new dw.value.Money(0, lineItemContainer.currencyCode);
    var totalNetPrice = new dw.value.Money(0, lineItemContainer.currencyCode);
    var listPriceBook = 'ckc-' + lineItemContainer.currencyCode.toLowerCase() + '-list-prices';
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var listPricebookPrice = pli.product.getPriceModel().getPriceBookPrice(listPriceBook);
        var productPrice = listPricebookPrice.multiply(pli.quantityValue).multiply(1 + pli.taxRate);
        totalProductListPrice = totalProductListPrice.add(productPrice);
        totalNetPrice = totalNetPrice.add(pli.grossPrice);
    });

    var totalProductDiscount = totalProductListPrice.subtract(totalNetPrice);
    var totalProductDiscountPercentage = null;
    if (totalProductDiscount && totalProductDiscount.value > 0) {
        totalProductDiscountPercentage = ((totalProductDiscount.value / totalProductListPrice.value) * 100).toFixed(2);
    }
    return {
        amount: totalProductDiscount,
        percentage: totalProductDiscountPercentage
    };
}

/**
 * Get total price adjustments for custom promotions
 * @param {dw.order.LineItemCtnr} lineItemContainer - line items
 * @returns {Object} - total adjusted price
 */
function getAdjustedPriceExcludingBenefits(lineItemContainer) {
    var totalAdjusted = 0;
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var pricesExcludingCustomAdjustments = productPriceHelpers.getPricesExcludingCustomAdjustments(pli);
        totalAdjusted = pricesExcludingCustomAdjustments.adjustedPrice.value;
    });
    return totalAdjusted;
}

/**
 * Calculate total discount amount and percentage from all price adjustments, promotions, and coupons
 * @param {dw.order.LineItemCtnr} lineItemContainer - The basket or order container with product line items
 * @returns {Object} - total discount amount and percentage
 */
function discountTotals(lineItemContainer) {
    var totalAdjustment = 0;
    var originalTotal = 0;

    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var base = (pli && pli.basePrice && pli.basePrice.value) ? pli.basePrice.value : 0;
        var adjusted = (pli && pli.adjustedPrice && pli.adjustedPrice.value) ? pli.adjustedPrice.value : 0;
        originalTotal += base;
        totalAdjustment += (base - adjusted);
    });

    var totalDiscountPercentage = 0;
    if (originalTotal > 0) {
        totalDiscountPercentage = (totalAdjustment / originalTotal) * 100;
    }

    return {
        amount: new dw.value.Money(totalAdjustment, lineItemContainer.currencyCode),
        percentage: parseInt(Math.round(totalDiscountPercentage * 100) / 100, 10) // round to 2 decimals
    };
}

/**
 * Gets the order discount amount by subtracting the basket's total including the discount from
 *      the basket's total excluding the order discount.
 * @param {dw.order.LineItemCtnr} lineItemContainer - Current users's basket
 * @returns {Object} an object that contains the value and formatted value of the order discount
 */
function getOrderLevelDiscountTotal(lineItemContainer) {
    var totalExcludingOrderDiscount = lineItemContainer.getAdjustedMerchandizeTotalPrice(false);
    var totalIncludingOrderDiscount = lineItemContainer.getAdjustedMerchandizeTotalPrice(true);
    var orderDiscount = totalExcludingOrderDiscount.subtract(totalIncludingOrderDiscount);
    var totalPrepaidAppliedAmount = 0;
    collections.forEach(lineItemContainer.getPriceAdjustments(), function (adj) {
        var type = adj.custom.adjustmentType;
        if (type === 'PrepaidVoucher') {
            var appliedAmount = adj.custom.prepaidVoucherAmountApplied
                ? Math.abs(adj.custom.prepaidVoucherAmountApplied)
                : Math.abs(adj.getPrice().value || 0);
            totalPrepaidAppliedAmount += appliedAmount;
        }
    });
    orderDiscount = orderDiscount.subtract(new dw.value.Money(totalPrepaidAppliedAmount, lineItemContainer.currencyCode));
    return {
        value: orderDiscount.value,
        formatted: formatMoney(orderDiscount)
    };
}

/**
 * Accepts a total object and formats the value
 * @param {dw.value.Money} total - Total price of the cart
 * @param {dw.order.LineItemCtnr} lineItemContainer - The basket or order container with product line items
 * @returns {string} the formatted money value
 */
function getTotalsAdjusted(total, lineItemContainer) {
    return total && total.value > 0 ? formatMoneyToNearest10(total) : formatMoneyToNearest10(new dw.value.Money(0, lineItemContainer.currencyCode));
}

/**
 * Truncates a number to 2 decimal places without rounding.
 * Uses Math.floor to always round down to the nearest hundredth.
 *
 * @param {number|string} value - The numeric value to truncate
 * @returns {number} The truncated value with at most 2 decimal places
 * @example
 * truncateTo2Decimals(10.999); // returns 10.99
 * truncateTo2Decimals("5.678"); // returns 5.67
 */
function truncateTo2Decimals(value) {
    return Math.floor(Number(value) * 100) / 100;
}

/**
 * * Get total inscription charges from all product line items
 * @param {dw.order.LineItemCtnr} lineItemContainer - The basket or order container with product line items
 * @returns {string} return total inscription charges
 */
function getTotalsInscribedCharge(lineItemContainer) {
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var totalInscribedCharge = 0;
    var currencyCode = lineItemContainer.currencyCode || 'INR';
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var inscriptionINRPrice = pli.custom.inscriptionINRPrice ? pli.custom.inscriptionINRPrice : 0;
        // Convert from INR to current currency if needed
        if (inscriptionINRPrice > 0 && currencyCode !== 'INR') {
            inscriptionINRPrice = feedHelpers.priceByCurrency(inscriptionINRPrice, currencyCode + 'PriceBook');
        }
        inscriptionINRPrice = truncateTo2Decimals(inscriptionINRPrice);
        totalInscribedCharge += inscriptionINRPrice;
    });
    return formatMoney(new dw.value.Money(totalInscribedCharge, lineItemContainer.currencyCode));
}

/**
 * getTotalTax adjusted with RPP tax amount, excluding COD GST
 * @param {*} lineItemContainer - Basket or order container
 * @param {*} model - totals model
 * @returns {string} - total tax formatted money
 */
function getTotalTax(lineItemContainer, model) {
    var totalTax = lineItemContainer.totalTax;
    // Subtract COD GST from total tax to display it separately
    if (model.codGst && model.codGst.value > 0) {
        totalTax = totalTax.subtract(model.codGst);
    }

    // Subtract Shipping Tax from total tax since it's already included in Shipping Charges display
    var shippingTax = lineItemContainer.getShippingTotalTax();
    if (shippingTax && shippingTax.value > 0) {
        // Subtract shipping tax but add back COD tax (since COD is shown separately)
        var codShippingTax = new dw.value.Money(0, lineItemContainer.currencyCode);
        if (lineItemContainer.getShipments) {
            var shipments = lineItemContainer.getShipments();
            var shpIter = shipments.iterator();
            while (shpIter.hasNext()) {
                var shipment = shpIter.next();
                var codSli = shipment.getShippingLineItem('COD_CHARGE');
                if (codSli && codSli.getTax && codSli.getTax()) {
                    codShippingTax = codShippingTax.add(codSli.getTax());
                }
            }
        }
        var shippingTaxToSubtract = shippingTax.subtract(codShippingTax);
        if (shippingTaxToSubtract.value > 0) {
            totalTax = totalTax.subtract(shippingTaxToSubtract);
        }
    }

    var gvTaxAdjustment = lineItemContainer.custom.gvTaxAdjustment;
    if (gvTaxAdjustment && gvTaxAdjustment > 0) {
        totalTax = totalTax.add(new dw.value.Money(gvTaxAdjustment, lineItemContainer.currencyCode));
    }
    if (lineItemContainer.custom.prepaidVoucherApplied && lineItemContainer.totalGrossPrice.value === 0) {
        return formatMoney(model.taxBeforePrePaidGiftVoucher);
    }
    return totalTax && totalTax.value > 0 ? formatMoney(totalTax) : formatMoney(new dw.value.Money(0, lineItemContainer.currencyCode));
}

/**
 * Get RPP tax adjusted amount
 * @param {dw.order.LineItemCtnr} lineItemContainer - line item container
 * @returns {dw.value.Money} - RPP tax adjusted amount
 */
function rppTaxAdjustedAmount(lineItemContainer) {
    var rppTaxAdjAmount = 0;
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var rppTaxAdj = pli.custom.rppTaxAdjustedAmount ? pli.custom.rppTaxAdjustedAmount : 0;
        rppTaxAdjAmount += rppTaxAdj;
    });
    return new dw.value.Money(rppTaxAdjAmount, lineItemContainer.currencyCode);
}

/**
 * Get RPP GST adjustments grouped by plan
 * @param {dw.order.LineItemCtnr} lineItemContainer - line item container
 * @returns {Array} - Array of RPP GST adjustments grouped by plan
 */
function rppGSTAdjustments(lineItemContainer) {
    var grouped = {};
    collections.forEach(lineItemContainer.getAllProductLineItems(), function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        priceAdjustments.forEach(function (adj) {
            var type = adj.custom.adjustmentType;
            if (type === 'RPP') {
                var planId = adj.custom.externalAdjustmentId;
                // Get the tax amount directly from this specific price adjustment
                var adjTax = adj.tax ? Math.abs(adj.tax.value) : 0;
                if (adjTax > 0 && planId) {
                    if (!grouped[planId]) {
                        grouped[planId] = {
                            adjustmentType: type,
                            description: dw.web.Resource.msg('label.gold.advantage.advance.purchase.plan', 'cart', null),
                            tradeMark: true,
                            externalAdjustmentId: planId,
                            taxAmount: 0
                        };
                    }
                    grouped[planId].taxAmount += adjTax;
                }
            }
        });
    });
    var adjustments = Object.keys(grouped).map(function (planId) {
        return grouped[planId];
    });
    return adjustments;
}

/**
 * Get total shipping price
 * @param {dw.order.LineItemCtnr} lineItemContainer - line item container
 * @returns {dw.value.Money} - shipping total price
 */
function getShippingTotalPrice(lineItemContainer) {
    var shippingTotal = lineItemContainer.getAdjustedShippingTotalPrice();
    var shippingTax = lineItemContainer.getAdjustedShippingTotalTax();

    // Add shipping tax to the total
    if (shippingTax && shippingTax.value > 0) {
        shippingTotal = shippingTotal.add(shippingTax);
    }

    // Subtract COD Charge and its tax from shipping total to avoid double counting in UI
    try {
        if (lineItemContainer.getShipments) {
            var shipments = lineItemContainer.getShipments();
            var shpIter = shipments.iterator();
            while (shpIter.hasNext()) {
                var shipment = shpIter.next();
                var codSli = shipment.getShippingLineItem('COD_CHARGE');
                if (codSli) {
                    // Subtract COD base price
                    if (codSli.price && codSli.price.value > 0) {
                        shippingTotal = shippingTotal.subtract(codSli.price);
                    }
                    // Subtract COD tax
                    if (codSli.tax && codSli.tax.value > 0) {
                        shippingTotal = shippingTotal.subtract(codSli.tax);
                    }
                }
            }
        }
    } catch (e) {
        // ignore
    }

    return shippingTotal;
}

/**
 * Gets COD charge total from order-level price adjustments.
 *
 * @param {dw.order.LineItemCtnr} lineItemContainer - Basket or order.
 * @returns {dw.value.Money} COD charge total.
 */
function getCodChargeTotal(lineItemContainer) {
    if (!lineItemContainer) {
        return new dw.value.Money(0, 'INR');
    }

    var currencyCode = lineItemContainer.currencyCode || (lineItemContainer.getCurrencyCode && lineItemContainer.getCurrencyCode()) || 'INR';
    var total = new dw.value.Money(0, currencyCode);

    try {
        // Add COD Shipping Line Item total
        if (lineItemContainer.getShipments) {
            var shipments = lineItemContainer.getShipments();
            var shpIter = shipments.iterator();
            while (shpIter.hasNext()) {
                var shipment = shpIter.next();
                var sli = shipment.getShippingLineItem('COD_CHARGE');
                if (sli && sli.price) {
                    total = total.add(sli.price);
                }
            }
        }
    } catch (e) {
        // ignore
    }

    return total;
}

/**
 * Calculate COD GST
 * @param {dw.order.LineItemCtnr} lineItemContainer - Basket or order
 * @param {dw.value.Money} codCharge - COD charge amount
 * @returns {dw.value.Money} - COD GST amount
 */
function getCodGst(lineItemContainer, codCharge) {
    if (!codCharge || codCharge.value <= 0) {
        return null;
    }

    var tax = null;
    if (lineItemContainer.shipments) {
        collections.forEach(lineItemContainer.shipments, function (shipment) {
            var sli = shipment.getShippingLineItem('COD_CHARGE');
            if (sli && sli.tax && sli.tax.value > 0) {
                tax = (tax) ? tax.add(sli.tax) : sli.tax;
            }
        });
    }

    if (tax && tax.value > 0) {
        return tax;
    }

    // Fallback: Estimate 18% if tax calculation hasn't run yet
    var gstVal = codCharge.value * 0.18;
    var Money = require('dw/value/Money');
    return new Money(gstVal, codCharge.currencyCode);
}

/**
 * Extend base totals model
 *
 * @param {dw.order.LineItemCtnr} lineItemContainer - The basket or order container with product line items
 * @returns {Object} Totals model extended with `loyalitySummary` data
 */
function totals(lineItemContainer) {
    var model = new BaseTotals(lineItemContainer);

    if (lineItemContainer) {
        model.loyalitySummary = loyalitySummary(lineItemContainer);
    } else {
        model.loyalitySummary = {};
    }
    model.myDayDiscountSummary = myDayDiscountSummary(lineItemContainer);
    model.rateProtectionAdjustments = rateProtectionSummary(lineItemContainer);
    model.ecomCouponAdjustmentAmount = ecomCouponAdjustments(lineItemContainer);
    model.erpDiscountOverrideAdjustments = erpDiscountOverrideAdjustments(lineItemContainer);
    model.discountVoucherAdjustments = discountVoucherAdjustments(lineItemContainer);
    model.totalAdjustmentAmount = totalAdjustmentAmount(lineItemContainer);
    model.adjustedPriceExcludingBenefits = getAdjustedPriceExcludingBenefits(lineItemContainer);
    model.discountTotals = discountTotals(lineItemContainer);
    model.prepaidGiftVoucherAdjustments = prepaidGiftVoucherAdjustments(lineItemContainer);
    model.orderSubTotalBeforeCustomAdjustments = orderSubTotalBeforeCustomAdjustments(lineItemContainer, model);
    model.orderLevelDiscountTotal = getOrderLevelDiscountTotal(lineItemContainer);
    model.productSavings = totalProductAdjustments(lineItemContainer);
    model.inscriptionCharges = getTotalsInscribedCharge(lineItemContainer);
    model.codCharge = getCodChargeTotal(lineItemContainer);
    model.codGst = getCodGst(lineItemContainer, model.codCharge);
    model.grandTotal = getTotalsAdjusted(lineItemContainer.totalGrossPrice, lineItemContainer);
    model.grandTotalNumeric = (lineItemContainer.totalGrossPrice && lineItemContainer.totalGrossPrice.value > 0) ? productPriceHelpers.roundToNearest10(lineItemContainer.totalGrossPrice).value : 0;
    model.rppTaxAdjustedAmount = rppTaxAdjustedAmount(lineItemContainer);
    model.rppGSTAdjustments = rppGSTAdjustments(lineItemContainer);
    model.prepaidVoucherApplied = lineItemContainer.custom.prepaidVoucherApplied ? lineItemContainer.custom.prepaidVoucherApplied : false;
    model.taxBeforePrePaidGiftVoucher = lineItemContainer.custom.prepaidVoucherApplied && lineItemContainer.custom.taxBeforePrePaidGiftVoucher > 0 ? new dw.value.Money(lineItemContainer.custom.taxBeforePrePaidGiftVoucher, lineItemContainer.currencyCode) : new dw.value.Money(0, lineItemContainer.currencyCode);
    model.totalTax = getTotalTax(lineItemContainer, model);
    model.subTotal = formatMoney(lineItemContainer.getMerchandizeTotalPrice());
    model.totalShippingCost = getShippingTotalPrice(lineItemContainer);
    return model;
}

module.exports = totals;
