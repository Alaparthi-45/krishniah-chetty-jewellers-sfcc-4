'use strict';

/**
 * Utility to apply Rate Protection Plan (RPP) sequentially on Gross Price.
 *
 * @param {number} grossPrice - Gross price including GST.
 * @param {number} gstRate - GST rate (e.g. 0.03 for 3%).
 * @param {Array} plans - Array of RPP plans [{ IG: number, B: number }]
 * @returns {Object} result - Final payable and intermediate steps
 */
function applyRPP(grossPrice, gstRate, plans) {
    var results = [];
    var currentGross = grossPrice;
    var finalNet = 0;
    var finalGST = 0;
    plans.forEach(function (plan, index) {
        // Step 1: Convert to Net
        var net = currentGross / (1 + gstRate);

        // Step 2: Apply Benefit
        var netAdjusted = net - plan.B;

        // Step 3: Convert back to Gross
        var grossAdjusted = netAdjusted * (1 + gstRate);

        // Step 4: Subtract Installment Gross
        var finalGross = grossAdjusted - plan.IG;
         finalNet = finalGross / (1 + gstRate);
        finalGST = finalGross - finalNet;
        // Save step result
        results.push({
            plan: index + 1,
            initialGross: currentGross,
            benefit: plan.B,
            installmentGross: plan.IG,
            finalGross: Math.round(finalGross) // only round final payable
        });

        // Carry forward for next plan
        currentGross = finalGross;
    });

    return {
        finalPayable: currentGross,
        finalNet: finalNet,
        finalGST: finalGST,
        breakdown: results
    };
}

/**
 * Applies Rate Protection Plan (RPP) across multiple product line items sequentially.
 * Benefits apply on net price (before tax).
 * Installments apply on gross (after tax), but net-adjusted to avoid re-taxation.
 *
 * @param {dw.util.Collection} productLineItems - Basket product line items
 * @param {Number} totalBenefit - Total benefit amount (pre-tax)
 * @param {Number} totalInstallmentGross - Total installment amount (gross, includes GST)
 * @param {Number} gstRate - GST rate (e.g. 0.03 for 3%)
 */
function applyRPPSequential1(productLineItems, totalBenefit, totalInstallmentGross, gstRate) {
    var remainingBenefit = totalBenefit;
    var remainingInstallmentGross = totalInstallmentGross;

    productLineItems.toArray().forEach(function (pli) {
        var netPrice = pli.adjustedPrice.value; // Net price (pre-tax)
        var appliedBenefit = 0;
        var appliedInstallment = 0;

        // 1️⃣ Apply Benefit — reduce before tax
        if (remainingBenefit > 0) {
            appliedBenefit = Math.min(remainingBenefit, netPrice);
            remainingBenefit -= appliedBenefit;
        }

        var npAdj = netPrice - appliedBenefit; // Adjusted net
        var grossPrice = npAdj * (1 + gstRate); // Gross after GST

        // 2️⃣ Apply Installment — reduce after tax
        if (remainingInstallmentGross > 0) {
            appliedInstallment = Math.min(remainingInstallmentGross, grossPrice);
            remainingInstallmentGross -= appliedInstallment;
        }

        var finalGrossPayable = grossPrice - appliedInstallment;

        // 3️⃣ Convert final gross back to net (since site is NET tax policy)
        var finalNetPayable = finalGrossPayable / (1 + gstRate);

        // 4️⃣ Adjustment value = new net - old net
        var adjustmentValue = netPrice - finalNetPayable ;

        // 5️⃣ Create or update price adjustment
        //var priceAdj = pli.priceAdjustments.getPriceAdjustmentByPromotionID('RPP');
         dw.system.Transaction.wrap(function () {
        var priceAdj = pli.createPriceAdjustment("RPP", new dw.campaign.AmountDiscount(adjustmentValue));

        
        priceAdj.setLineItemText('Rate Protection Plan');
        priceAdj.setManual(true);
        priceAdj.setPriceValue(adjustmentValue); // negative for benefit, positive for installment
         });
    });

    return {
        remainingBenefit: remainingBenefit,
        remainingInstallmentGross: remainingInstallmentGross
    };
}

'use strict';

/**
 * Applies Rate Protection Plan (RPP) sequentially in a Net tax policy site
 * Ensures no mismatch after SFCC tax step.
 *
 * @param {dw.util.Collection} productLineItems
 * @param {Number} totalBenefit - total pre-tax benefit
 * @param {Number} totalInstallmentGross - total installment (gross, includes GST)
 * @param {Number} gstRate - e.g. 0.03
 */
function applyRPPSequential(productLineItems, totalBenefit, totalInstallmentGross, gstRate) {
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentBasket();
    var remainingBenefit = totalBenefit;
    var remainingInstallmentGross = totalInstallmentGross;
    dw.system.Transaction.wrap(function () {
        productLineItems.toArray().forEach(function (pli) {
        var priceAdjustments = pli.getPriceAdjustments().toArray();
            for (var j = 0; j < priceAdjustments.length; j += 1) {
                pli.removePriceAdjustment(priceAdjustments[j]);
            }
            var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
                basketCalculationHelpers.calculateTotals(currentBasket);
        });
    });


    productLineItems.toArray().forEach(function (pli) {
        var salepriecbookPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-sale-prices').value;;
        if(pli.custom.rppApplied) {
            salepriecbookPrice = pli.adjustedPrice.value;
        }
        var netPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices').value;
        var erpDiscount = getPercentageDiscount(netPrice, salepriecbookPrice);
        var appliedBenefit = 0;
        var appliedInstallmentGross = 0;

        // 1️⃣ Apply Benefit (net)
        if (remainingBenefit > 0) {
            appliedBenefit = Math.min(remainingBenefit, netPrice);
            remainingBenefit -= appliedBenefit;
        }

        // 2️⃣ Adjusted net after benefit
        var npAdj = netPrice - appliedBenefit;

        // 3️⃣ Convert remaining installment gross to net equivalent
        var remainingInstallmentNet = remainingInstallmentGross/1.03;

        // 4️⃣ Apply installment sequentially (in net)
        var appliedInstallmentNet = 0;
        if (remainingInstallmentNet > 0) {
            appliedInstallmentNet = Math.min(remainingInstallmentNet, npAdj);
            remainingInstallmentGross -= appliedInstallmentNet * (1 + gstRate);
        }

        // 5️⃣ Adjusted net after installment
        var finalNetPayable = npAdj - appliedInstallmentNet;

        // 6️⃣ Adjustment = new net - original net
        // var adjustmentValue = netPrice - finalNetPayable;
        var adjustmentValue = (totalBenefit * 1.03)+totalInstallmentGross;
        var afterRPPNet = netPrice - adjustmentValue;

        // 7️⃣ Create/update price adjustment
       dw.system.Transaction.wrap(function () {
        
        var priceAdj = pli.createPriceAdjustment("RPP", new dw.campaign.AmountDiscount(adjustmentValue));

        
        priceAdj.setLineItemText('Rate Protection Plan');
        priceAdj.setManual(true);
        pli.custom.rppApplied = true;
        // priceAdj.setPriceValue(-3050); // negative for benefit, positive for installment
       

         });
         

        var netPriceAfterRPP = afterRPPNet; //pli.adjustedPrice.value;

        var netPriceAfterRPPWithERPDiscount = netPriceAfterRPP - (netPriceAfterRPP / (1 + (erpDiscount/100)));
        
        dw.system.Transaction.wrap(function () {
        var priceAdj = pli.createPriceAdjustment("ERP", new dw.campaign.AmountDiscount(netPriceAfterRPPWithERPDiscount * 1.03));       
        priceAdj.setLineItemText('Rate Protection Plan1');
        priceAdj.setManual(true);
        });
        dw.system.Transaction.wrap(function () {
         var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
                basketCalculationHelpers.calculateTotals(currentBasket);
        });

    });

    return {
        remainingBenefit: remainingBenefit,
        remainingInstallmentGross: remainingInstallmentGross
    };
}

/**
 * Applies Rate Protection Plan (RPP) across multiple product line items sequentially.
 * Ensures exact match with manual calculation in Net-tax-policy sites.
 *
 * @param {dw.util.Collection} productLineItems - Basket product line items
 * @param {Number} totalBenefit - Total benefit amount (pre-tax)
 * @param {Number} totalInstallmentGross - Total installment amount (gross, includes GST)
 * @param {Number} gstRate - Decimal GST rate, e.g. 0.03
 */
function applyRPPSequentialExact(productLineItems, totalBenefit, totalInstallmentGross, gstRate) {
    var remainingBenefit = totalBenefit;
    var remainingInstallmentGross = totalInstallmentGross;

    productLineItems.toArray().forEach(function (pli) {
        var netPrice = pli.adjustedPrice.value; // Net price (pre-tax)
        var appliedBenefit = 0;
        var appliedInstallmentGross = 0;

        // 1️⃣ Apply Benefit (pre-tax)
        if (remainingBenefit > 0) {
            appliedBenefit = Math.min(remainingBenefit, netPrice);
            remainingBenefit -= appliedBenefit;
        }

        // 2️⃣ Net after benefit
        var netAfterBenefit = netPrice - appliedBenefit;

        // 3️⃣ Convert net after benefit to gross
        var grossAfterBenefit = netAfterBenefit * (1 + gstRate);

        // 4️⃣ Apply Installment (gross)
        if (remainingInstallmentGross > 0) {
            appliedInstallmentGross = Math.min(remainingInstallmentGross, grossAfterBenefit);
            remainingInstallmentGross -= appliedInstallmentGross;
        }

        // 5️⃣ Final gross after installment
        var finalGrossPayable = grossAfterBenefit - appliedInstallmentGross;

        // 6️⃣ Convert final gross back to net
        var finalNetPayable = finalGrossPayable / (1 + gstRate);

        // 7️⃣ Adjustment value = original net - final net
        var adjustmentValue = netPrice - finalNetPayable;

        // 8️⃣ Create or update price adjustment
        dw.system.Transaction.wrap(function () {
            var priceAdjustments = pli.getPriceAdjustments().toArray();
            var myDayAdjustments = priceAdjustments.filter(function (adj) {
                return adj.promotionID === 'RPP' || (adj.getPromotionID && adj.getPromotionID() === 'MyDayDiscount');
            });
            for (var j = 0; j < myDayAdjustments.length; j += 1) {
                pli.removePriceAdjustment(myDayAdjustments[j]);
            }
            var priceAdj = pli.createPriceAdjustment("RPP", new dw.campaign.AmountDiscount(adjustmentValue));
            priceAdj.setLineItemText('Rate Protection Plan');
            priceAdj.setManual(true);
            priceAdj.setPriceValue(adjustmentValue); // negative for benefit, positive for installment
         });
    });

    return {
        remainingBenefit: remainingBenefit,
        remainingInstallmentGross: remainingInstallmentGross
    };
}

/**
 * Calculates percentage discount between original and discounted price.
 * @param {dw.value.Money|Number} originalPrice - The original (higher) price.
 * @param {dw.value.Money|Number} discountedPrice - The discounted (lower) price.
 * @returns {Number} Percentage discount (exact value, not rounded)
 */
function getPercentageDiscount(originalPrice, discountedPrice) {
    var Money = require('dw/value/Money');

    // Convert to numbers if Money objects are passed
    var orig = originalPrice instanceof Money ? originalPrice.getValueOrNull() : Number(originalPrice);
    var disc = discountedPrice instanceof Money ? discountedPrice.getValueOrNull() : Number(discountedPrice);

    if (!orig || orig <= 0) {
        return 0;
    }

    // Calculate exact (non-rounded) discount percentage
    var discount = ((orig - disc) / orig) * 100;

    return discount;
}

// Example usage:
var originalPrice = 77825.17;
var discountedPrice = 68097.12;
var discountPercent = getPercentageDiscount(originalPrice, discountedPrice);

dw.system.Logger.info('Exact Discount Percentage: {0}', discountPercent);

function applyRPPThenERPDiscount(basket) {
    var priceBookMgr = require('dw/catalog/PriceBookMgr');
    var currentPriceBook = priceBookMgr.getApplicablePriceBooks();
    var GROSS_DISCOUNT = 0.10; // pricebook level 10%
    var EXTRA_DISCOUNT = 0.05; // extra 5%

    dw.system.Transaction.wrap(function () {
        var productLineItems = basket.getProductLineItems().toArray();

        productLineItems.forEach(function (pli) {
            // Get sale price (after pricebook)

            // 1. Get the base list price (from base pricebook)
            var listPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices').value;
            var salePrice = pli.adjustedPrice.value; // e.g., 1000
    
            var pricebookDiscount = getPercentageDiscount(listPrice, salePrice);

            // Apply 5% first
            var afterFivePercent = listPrice / (1 + EXTRA_DISCOUNT); // = 1047.62

            // Then apply pricebook 10% again
            var finalPrice = afterFivePercent * (1 - GROSS_DISCOUNT); // = 942.86

            // Set new price
            //pli.setPriceValue(new dw.value.Money(finalPrice, pli.price.currencyCode));

            // Optional: add a custom price adjustment for tracking

        var priceAdj = pli.createPriceAdjustment("RPP", new dw.campaign.AmountDiscount(listPrice - finalPrice));   
        priceAdj.setLineItemText('5% + 10% stacked discount');
        priceAdj.setManual(true);
            
        });
    });
    return {
        success: true
    }
}

module.exports = {
    applyRPP: applyRPP,
    applyRPPSequential: applyRPPSequential,
    applyRPPSequentialExact: applyRPPSequentialExact,
    applyRPPThenERPDiscount: applyRPPThenERPDiscount
};
