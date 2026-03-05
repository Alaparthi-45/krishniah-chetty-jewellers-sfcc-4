'use strict';

var BasketMgr = require('dw/order/BasketMgr');
var Logger = require('dw/system/Logger');
var Transaction = require('dw/system/Transaction');
var sapService = require('*/cartridge/scripts/services/sapHelper'); // your existing sap service calls
var sapHelper = require('int_sap/cartridge/scripts/services/sapHelper');
var serviceOrderHelper = require('*/cartridge/scripts/helpers/serviceOrderHelper'); // serviceOrderHelper
var rateProtectionLogger = Logger.getLogger('rateProtectionLogger', 'rateProtectionLogger');

/**
 * @function mapToPayloadItem
 * @description Maps line items to a payload array containing cleaned product IDs.
 * @param {Array} lineItems - The list of product line items to process.
 * @returns {Array<Object>} The payload array with cleaned product IDs.
 */
function mapToPayloadItem(lineItems) {
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    var items = [];
    lineItems.forEach(function (lineItem) {
        let cleanProductId = productHelpers.getCleanProductID(lineItem.productID);
        items.push({ Charg: cleanProductId });
    });
    return items;
}

/**
 * Processes the basket's product line items, calls respective SAP services
 * based on product entity attribute (CKCS or CKCJ), and separates results
 * into open and matured plan lists based on status.
 *
 * @param {dw.order.Basket} basket - The current shopping basket.
 * @param {string} sapCustomerId - The SAP customer ID for service calls.
 * @returns {{openPlans: Array<Object>, maturedPlans: Array<Object>}}
 *          An object containing arrays of open and matured plans.
 */
function processBasketForSapPlans(basket, sapCustomerId) {
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
    var combinedResponses = [];
    var redeemedPlanIDs = [];
    if (basket && basket.getAllProductLineItems().length > 0) {
        var groupedLineItems = productPriceHelpers.groupLineItemsByEntity(basket);
        var entityProductLineItemsCKCS = productPriceHelpers.filterOutNonApplicableItems(groupedLineItems.CKCS || []);
        var entityProductLineItemsCKCJ = productPriceHelpers.filterOutNonApplicableItems(groupedLineItems.CKCJ || []);
        if (entityProductLineItemsCKCS && entityProductLineItemsCKCS.length > 0) {
            // Prepare SAP service params
            let params = {
                ImKunnr: sapCustomerId,
                ItBatch: {
                    item: mapToPayloadItem(entityProductLineItemsCKCS)
                }
            };
            var responseCKCS = sapService.getMatQtyBenefitCkcpl(JSON.stringify(params));
            if (responseCKCS && responseCKCS.object && responseCKCS.object[0] && responseCKCS.object[0].itBen) {
                responseCKCS.object[0].itBen.forEach(function (plan) {
                    plan.entity = 'CKCS';
                    plan.id = plan.gstdId;
                    combinedResponses.push(plan);
                });
            }
        }

        if (entityProductLineItemsCKCJ && entityProductLineItemsCKCJ.length > 0) {
            // Prepare SAP service params
            let params = {
                ImKunnr: sapCustomerId,
                ItBatch: {
                    item: mapToPayloadItem(entityProductLineItemsCKCJ)
                }
            };
            var responseCKCJ = sapService.getMatQtyBenefitCkcj(JSON.stringify(params));
            if (responseCKCJ && responseCKCJ.object && responseCKCJ.object[0] && responseCKCJ.object[0].itBen) {
                responseCKCJ.object[0].itBen.forEach(function (plan) {
                    plan.entity = 'CKCJ';
                    plan.id = plan.gaapId;
                    combinedResponses.push(plan);
                });
            }
        }
    }
    var lineItems = basket.getAllProductLineItems().toArray();

    lineItems.forEach(function (lineItem) {
        var product = lineItem.product;
        var entity = product.custom.entity;

        if (!entity) return; // Skip if there's no entity

        // Collect redeemed plan IDs
        if (lineItem.custom.rppPlanID) {
            let rppAdjustment = [];
            if (lineItem.priceAdjustments.length > 0) {
                lineItem.priceAdjustments.toArray().forEach(function (adj) {
                    if (adj.custom && adj.custom.adjustmentType === 'RPP') {
                        rppAdjustment.push(adj);
                    }
                });
            }
            // var ids = [].concat(lineItem.custom.rppPlanID); // ensure array
            rppAdjustment.forEach(function (adj) {
                redeemedPlanIDs.push({ id: adj.custom.externalAdjustmentId, benefitType: adj.custom.rppBenefitType });
            });
        }
    });

    // Classify plans and mark redeemed
    var openPlans = [];
    var maturedPlans = [];

    combinedResponses.forEach(function (plan) {
        // Mark redeemed if plan.gaapId is in redeemedPlanIDs
        redeemedPlanIDs.forEach(function (redeemed) {
            if (redeemed.id === plan.id) {
                plan.isRedeemed = true;
                plan.redeemedBenefitType = redeemed.benefitType;
            }
        });

        if (plan.totAmt != null) {
            plan.totalAmt = '₹ ' + dw.util.StringUtils.formatNumber(Number(plan.totAmt.toString().replace(/,/g, '')), '#,##0.00');
        }
        if (plan.maturityDate) {
            plan.maturityDate = plan.maturityDate.replace(/\./g, '/');
        }
        if (plan.status === 'OPEN') {
            openPlans.push(plan);
        } else if (plan.status === 'OPEN MATURED') {
            maturedPlans.push(plan);
        }
    });

    // Return categorized plans
    return {
        openPlans: openPlans,
        maturedPlans: maturedPlans
    };
}

/**
 * Processes CKCS plan details from GAAP customer data and product list.
 *
 * @param {Object} payload - The request payload for fetching CKCS data.
 * @returns {Object} rppPlans - Processed CKCS plan details including plan count and loyalty ID.
 */
function processCKCSPlans(payload) {
    var rppPlans = {};
    var gaapPlans = sapHelper.getGstdCustomerCkcpl(payload);
    if (gaapPlans.ok && gaapPlans.object && gaapPlans.object.length > 0) {
        rppPlans.CKCS = gaapPlans.object[0].pendingOrders ? gaapPlans.object[0].pendingOrders.length : 0;
        rppPlans.loyalityIdCKCS = gaapPlans.object[0].gvLoyId ? gaapPlans.object[0].gvLoyId : null;
    } else {
        rppPlans.CKCS = 0;
        rppPlans.loyalityIdCKCS = null;
    }
    return rppPlans;
}

/**
 * Processes CKCJ plan details from GSTD customer data and product list.
 *
 * @param {Object} payload - The request payload for fetching CKCJ data.
 * @returns {Object} rppPlans - Processed CKCJ plan details including plan count and loyalty ID.
 */
function processCKCJPlans(payload) {
    var rppPlans = {};
    var gstdPlans = sapHelper.getGstdCustomerCkcj(payload);
    if (gstdPlans.ok && gstdPlans.object && gstdPlans.object.length > 0) {
        rppPlans.CKCJ = gstdPlans.object[0].pendingOrders ? gstdPlans.object[0].pendingOrders.length : 0;
        rppPlans.loyalityIdCKCJ = gstdPlans.object[0].gvLoyId ? gstdPlans.object[0].gvLoyId : null;
    } else {
        rppPlans.CKCJ = 0;
        rppPlans.loyalityIdCKCJ = null;
    }
    return rppPlans;
}

/**
 * Retrieves and processes customer RPP (Rate Protection Plan) details for CKCJ and CKCS entities.
 *
 * @param {dw.order.Basket} basket - The current basket containing product line items.
 * @returns {Object} rppPlans - Combined CKCJ and CKCS plan details with product info and total plan count.
 */
function getCustomerPlans(basket) {
    var rppPlans = {};
    var totalCKCJ = 0;
    var totalCKCS = 0;
    var ckcjProducts = [];
    var ckcsProducts = [];
    var rppPlansCKCS = {};
    var rppPlansCKCJ = {};

    if (customer.authenticated && customer.profile && !empty(customer.profile.custom.erpCustomerId)) {
        var payload = {
            IvCustomerId: customer.profile.custom.erpCustomerId
        };
        if (!empty(basket) && basket.getAllProductLineItems().toArray().length > 0) {
            var productLineItems = basket.getAllProductLineItems().toArray();
            productLineItems.forEach(function (lineItem) {
                var product = lineItem.product;
                if (!product) return; // Skip if product is null
                var productId = product.ID;
                var entity = product.custom.entity;
                if (entity === 'CKCJ') {
                    ckcjProducts.push({
                        id: productId,
                        lineItem: lineItem
                    });
                } else if (entity === 'CKCS') {
                    ckcsProducts.push({
                        id: productId,
                        lineItem: lineItem
                    });
                }
            });
            if (ckcsProducts.length > 0) {
                rppPlansCKCS = processCKCSPlans(payload);
            }
            if (ckcjProducts.length > 0) {
                rppPlansCKCJ = processCKCJPlans(payload);
            }
        } else {
            rppPlansCKCS = processCKCSPlans(payload);
            rppPlansCKCJ = processCKCJPlans(payload);
        }

        // Merge results and calculate totals
        if (rppPlansCKCS) {
            Object.assign(rppPlans, rppPlansCKCS);
            totalCKCS = rppPlansCKCS.CKCS || 0;
        }
        if (rppPlansCKCJ) {
            Object.assign(rppPlans, rppPlansCKCJ);
            totalCKCJ = rppPlansCKCJ.CKCJ || 0;
        }
        rppPlans.totalPlans = totalCKCJ + totalCKCS;
    }
    return rppPlans;
}

/**
 * Fetches specific plan details from SAP for validation
 * @param {dw.order.Basket} basket - Current basket
 * @param {string} planId - Plan ID to validate
 * @param {string} entity - Entity type (CKCJ or CKCS)
 * @param {string} sapCustomerId - SAP Customer ID
 * @returns {Object|null} - Plan details or null
 */
function getPlanDetails(basket, planId, entity, sapCustomerId) {
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
    var planDetails = null;

    if (!basket || !planId || !entity || !sapCustomerId) {
        return null;
    }

    var groupedLineItems = productPriceHelpers.groupLineItemsByEntity(basket);
    var targetItems = [];

    if (entity === 'CKCS') {
        targetItems = productPriceHelpers.filterOutNonApplicableItems(groupedLineItems.CKCS || []);
    } else if (entity === 'CKCJ') {
        targetItems = productPriceHelpers.filterOutNonApplicableItems(groupedLineItems.CKCJ || []);
    }

    if (targetItems.length === 0) {
        return null; // No items for this entity
    }

    var foundPlan = false;
    var bestPlanDetails = null;

    for (var k = 0; k < targetItems.length; k++) {
        var item = targetItems[k];
        var params = {
            ImKunnr: sapCustomerId,
            ItBatch: {
                item: mapToPayloadItem([item])
            },
            ImVbeln: planId
        };

        var response = null;
        if (entity === 'CKCS') {
            response = sapService.getMatQtyCashCkcpl(JSON.stringify(params));
        } else if (entity === 'CKCJ') {
            response = sapService.getMatQtyCashCkcj(JSON.stringify(params));
        }

        if (response && response.object && response.object.length > 0) {
            for (var i = 0; i < response.object.length; i++) {
                var resultObj = response.object[i];
                if (resultObj.waBen) {
                    var currentPlanDetails = resultObj.waBen;
                    var totAmt = Number(currentPlanDetails.totAmt) || 0;
                    var cashBen = Number(currentPlanDetails.cashBen) || 0;

                    if (totAmt > 0 || cashBen !== 0) {
                        planDetails = currentPlanDetails;
                        planDetails.entity = entity;
                        planDetails.id = planId;
                        foundPlan = true;
                        break;
                    }

                    if (!bestPlanDetails) {
                        bestPlanDetails = currentPlanDetails;
                        bestPlanDetails.entity = entity;
                        bestPlanDetails.id = planId;
                    }
                }
            }
        }
        if (foundPlan) {
            break;
        }
    }

    if (!foundPlan && bestPlanDetails) {
        planDetails = bestPlanDetails;
    }

    return planDetails;
}

/**
 * Calculates the total amount paid across all installments in the bill plan array.
 * @param {Array} billPlanArray - The array of bill plan objects.
 * @returns {Object} The total amount paid and related weights.
 */
function getTotalInstallmentsAmountPaid(billPlanArray) {
    var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var retunObject = {};
    var totalAmountPaid = 0;
    var totalAmountPaidOnTime = 0;
    var totalAccgld18kWeight = 0;
    var totalAccgld22kWeight = 0;
    var totalAccSlvWeight = 0;
    var totalAccPltWeight = 0;
    var nextInstallmentDueDate;
    if (billPlanArray && billPlanArray.length > 0) {
        billPlanArray.forEach(function (installment) {
            if (installment.netwr) {
                totalAmountPaid += parseFloat(installment.netwr.toString().replace(/,/g, ''));
            }
            if (installment.gold18ktWt) {
                totalAccgld18kWeight += parseFloat(installment.gold18ktWt.toString().replace(/,/g, ''));
            }
            if (installment.gold22ktWt) {
                totalAccgld22kWeight += parseFloat(installment.gold22ktWt.toString().replace(/,/g, ''));
            }
            if (installment.silverWt) {
                totalAccSlvWeight += parseFloat(installment.silverWt.toString().replace(/,/g, ''));
            }
            if (installment.platinumWt) {
                totalAccPltWeight += parseFloat(installment.platinumWt.toString().replace(/,/g, ''));
            }
            // checking whether the installment is paid or not.
            if (installment.nextPlanDueDate) {
                nextInstallmentDueDate = installment.nextPlanDueDate;
            }
            var calendar = new Date(installment.afdat);
            var month = calendar.getMonth(); // Months are zero-based in JavaScript Date
            installment.month = months[month];
            if (!installment.delayIndication) {
                // installment paid on time
                totalAmountPaidOnTime += installment.fakwr;
            }
        });
    }
    // '₹ ' + dw.util.StringUtils.formatNumber(totalAmountPaid, '#,##0.00')
    retunObject.totalAmountPaid = totalAmountPaid;
    retunObject.totalAccgld18kWeight = totalAccgld18kWeight;
    retunObject.totalAccgld22kWeight = totalAccgld22kWeight;
    retunObject.totalAccSlvWeight = totalAccSlvWeight;
    retunObject.totalAccPltWeight = totalAccPltWeight;
    retunObject.totalAmountPaidOnTime = totalAmountPaidOnTime;
    retunObject.nextInstallmentDueDate = nextInstallmentDueDate;
    return retunObject;
}

/**
 * Gets the payment type based on the provided payment code.
 * @param {string} paymentCode - The code representing the payment type.
 * @returns {string} The payment type.
 */
function getPaymentType(paymentCode) {
    switch (paymentCode) {
        case 'Z1':
            return 'Monthly';
        case 'Z5':
            return 'One Time Payment';
        case 'Z6':
            return 'Anytime Jewellery Installment';
        default:
            return 'Anytime Jewellery Installment';
    }
}

/**
 * Gets the number of installment months based on the provided months code.
 * @param {string} monthsCode - The code representing the number of months.
 * @returns {number} The number of installment months.
 */
function getinstallmentMonths(monthsCode) {
    var returnObj = {};
    switch (monthsCode) {
        case 'Y1':
            returnObj.months = 3;
            returnObj.extensableMonths = [6, 9, 11];
            return returnObj;
        case 'Y2':
            returnObj.months = 6;
            returnObj.extensableMonths = [9, 11];
            return returnObj;
        case 'Y3':
            returnObj.months = 9;
            returnObj.extensableMonths = [11];
            return returnObj;
        case '60':
            returnObj.months = 11;
            returnObj.extensableMonths = [];
            return returnObj;
        default:
            returnObj.months = 11;
            returnObj.extensableMonths = [];
            return returnObj;
    }
}

/**
 * Checks if the provided date string is beyond today's date.
 * @param {string} dateString - The date string in 'YYYY-MM-DD' format.
 * @returns {boolean} True if the provided date is after today, false otherwise.
 */
function isPlanMatured(dateString) {
    var providedDate = new Date(dateString);
    var today = new Date();

    // Normalize to start of day for accurate date comparison
    today.setHours(0, 0, 0, 0);
    providedDate.setHours(0, 0, 0, 0);

    return providedDate > today;
}

/**
 * Calculates the percentage of completion between a start date and maturity date compared to today's date.
 * @param {string} startDate - The start date string in a parseable format (e.g., 'YYYY-MM-DD').
 * @param {string} maturityDate - The maturity date string in a parseable format (e.g., 'YYYY-MM-DD').
 * @returns {number} The percentage completed (0 to 100).
 */
function calculatePlanMaturityPercentage(startDate, maturityDate) {
    var start = new Date(startDate);
    var maturity = new Date(maturityDate);
    var today = new Date();

    // Normalize to start of day for accurate date comparison
    today.setHours(0, 0, 0, 0);
    start.setHours(0, 0, 0, 0);
    maturity.setHours(0, 0, 0, 0);

    if (maturity <= start) {
        return 100; // If maturity is before or equal to start, consider it 100% complete
    }

    if (today >= maturity) {
        return 100; // If today is on or after maturity, 100% complete
    }

    if (today <= start) {
        return 0; // If today is before start, 0% complete
    }

    var totalMs = maturity.getTime() - start.getTime();
    var elapsedMs = today.getTime() - start.getTime();

    return Math.round((elapsedMs / totalMs) * 100);
}

/**
 * Generates graph data for an individual installment plan.
 * @param {Object} individualPlan - The installment plan object to update.
 */
function getGraphData(individualPlan) {
    var installmentValue = 0;
    var goldValue = 0;

    if (!individualPlan || !individualPlan.etBillPlan) {
        return;
    }

    // Prevent duplicates if called multiple times, and avoid "cannot read property 'push'".
    individualPlan.graphData = [];

    var billPlanArray = individualPlan.etBillPlan;
    if (billPlanArray && typeof billPlanArray.toArray === 'function') {
        billPlanArray = billPlanArray.toArray();
    }

    if (!billPlanArray || !billPlanArray.length) {
        return;
    }

    for (var i = 0; i < billPlanArray.length; i++) {
        var element = billPlanArray[i] || {};

        var fakwr = 0;
        if (element.fakwr !== null && element.fakwr !== undefined) {
            fakwr = Number(String(element.fakwr).replace(/,/g, ''));
            fakwr = isNaN(fakwr) ? 0 : fakwr; // eslint-disable-line no-restricted-globals
        }

        var additionalBenefit = 0;
        if (element.additionalBenefit !== null && element.additionalBenefit !== undefined) {
            additionalBenefit = Number(String(element.additionalBenefit).replace(/,/g, ''));
            additionalBenefit = isNaN(additionalBenefit) ? 0 : additionalBenefit; // eslint-disable-line no-restricted-globals
        }

        installmentValue += fakwr;
        goldValue += fakwr + additionalBenefit;

        individualPlan.graphData.push({
            installmentValue: installmentValue,
            goldValue: goldValue,
            month: element.month || '',
            status: element.status ? 'pass' : 'fail',
            installmentNo: element.installment
        });
    }
}

/** Formats a date string from 'YYYY-MM-DD' to 'DD/MM/YYYY'.
 * @param {string} dateString - The date string in 'YYYY-MM-DD' format.
 * @returns {string} The formatted date string in 'DD/MM/YYYY' format.
 */
function formatDateToDDMMYYYY(dateString) {
    if (!dateString) return '';

    var match = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(dateString);

    var year = match[1];
    var month = match[2];
    var day = match[3];

    return day + '/' + month + '/' + year;
}

/** Formats a date string from 'YYYY-MM-DD' to 'DD.MM.YYYY'.
 * @param {string} dateString - The date string in 'YYYY-MM-DD' format.
 * @returns {string} The formatted date string in 'DD.MM.YYYY' format.
 */
function formatDateToDDMMYYYYDot(dateString) {
    if (!dateString) return '';

    var match = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(dateString);

    var year = match[1];
    var month = match[2];
    var day = match[3];

    return day + '.' + month + '.' + year;
}

/**
 * Updates an individual installment plan with maturity status, saved value, and rate protection details.
 * @param {Object} individualPlan - The installment plan object to update.
 */
function updateIndividualInstallmentPlan(individualPlan) {
    individualPlan.isMatured = isPlanMatured(individualPlan.maturityDate);
    individualPlan.maturityDate = formatDateToDDMMYYYY(individualPlan.maturityDate);
    individualPlan.maturityPercentage = calculatePlanMaturityPercentage(individualPlan.bedat, individualPlan.maturityDate);
    individualPlan.totalInstallmentsMonthsPaid = individualPlan.etBillPlan ? individualPlan.etBillPlan.length : 0;
    var installmentsMonths = getinstallmentMonths(individualPlan.endar);
    individualPlan.totalInstallmentsMonths = installmentsMonths.months;
    individualPlan.paymentType = getPaymentType(individualPlan.perio);
    individualPlan.isOneTimePayment = individualPlan.perio === 'Z5';
    let elgibleforplanextension = false;
    if (individualPlan.perio === 'Z1' && (individualPlan.etBillPlan && individualPlan.etBillPlan.length > 0) && (individualPlan.endar === 'Y1' || individualPlan.endar === 'Y2' || individualPlan.endar === 'Y3')) {
        let paidMonths = installmentsMonths.months - individualPlan.etBillPlan.length;
        if (paidMonths <= 2) {
            elgibleforplanextension = true;
            individualPlan.extensibleMonths = installmentsMonths.extensableMonths;
        }
    }
    individualPlan.elgibleforplanextension = elgibleforplanextension;
    var totalInstallmentsAmountPaid = getTotalInstallmentsAmountPaid(individualPlan.etBillPlan);
    getGraphData(individualPlan);
    individualPlan.totalInstallmentsAmountPaid = dw.util.StringUtils.formatNumber(totalInstallmentsAmountPaid.totalAmountPaid, '#,##0');
    individualPlan.nextInstallmentDueDate = formatDateToDDMMYYYY(totalInstallmentsAmountPaid.nextInstallmentDueDate);
    individualPlan.totalAccgld18kWeight = totalInstallmentsAmountPaid.totalAccgld18kWeight;
    individualPlan.totalAccgld22kWeight = totalInstallmentsAmountPaid.totalAccgld22kWeight;
    individualPlan.totalAccSlvWeight = totalInstallmentsAmountPaid.totalAccSlvWeight;
    individualPlan.totalAccPltWeight = totalInstallmentsAmountPaid.totalAccPltWeight;
    var CustomObjectMgr = require('dw/object/CustomObjectMgr');
    var metalRateCustomObj = CustomObjectMgr.getAllCustomObjects('metalRates');
    var todaysGldRate;
    var todaysSlvRate;
    var todaysPltRate;
    var todays18kGldRate;
    while (metalRateCustomObj.hasNext()) {
        var currentObj = metalRateCustomObj.next();
        if (currentObj.custom.matnr === 'RGLD916') {
            todaysGldRate = currentObj.custom.rate;
        }
        if (currentObj.custom.matnr === 'RSLV925') {
            todaysSlvRate = currentObj.custom.rate;
        }
        if (currentObj.custom.matnr === 'RPLA950') {
            todaysPltRate = currentObj.custom.rate;
        }
        if (currentObj.custom.matnr === 'RGLD750') {
            todays18kGldRate = currentObj.custom.rate;
        }
    }
    let avgGld18kRatePerGram = totalInstallmentsAmountPaid.totalAmountPaidOnTime / totalInstallmentsAmountPaid.totalAccgld18kWeight;
    let gld18kSavedValue = (todays18kGldRate - avgGld18kRatePerGram) * totalInstallmentsAmountPaid.totalAccgld18kWeight;
    let gld18kRatePercentageDifference = avgGld18kRatePerGram !== 0 ? ((todays18kGldRate - avgGld18kRatePerGram) / avgGld18kRatePerGram) * 100 : 0;
    individualPlan.avgGld18kRatePerGram = avgGld18kRatePerGram;
    individualPlan.gld18kSavedValue = '₹ ' + dw.util.StringUtils.formatNumber(gld18kSavedValue, '#,##0.00');
    individualPlan.gld18kRatePercentageDifference = dw.util.StringUtils.formatNumber(gld18kRatePercentageDifference, '#,##0.00') + '%';
    let avgGldRatePerGram = totalInstallmentsAmountPaid.totalAmountPaidOnTime / totalInstallmentsAmountPaid.totalAccgld22kWeight;
    let gldSavedValue = (todaysGldRate - avgGldRatePerGram) * totalInstallmentsAmountPaid.totalAccgld22kWeight;
    let gldRatePercentageDifference = avgGldRatePerGram !== 0 ? ((todaysGldRate - avgGldRatePerGram) / avgGldRatePerGram) * 100 : 0;
    individualPlan.avgGldRatePerGram = avgGldRatePerGram;
    individualPlan.gldSavedValue = '₹ ' + dw.util.StringUtils.formatNumber(gldSavedValue, '#,##0');
    individualPlan.gldRatePercentageDifference = dw.util.StringUtils.formatNumber(gldRatePercentageDifference, '#,##0') + '%';
    let avgSlvRatePerGram = totalInstallmentsAmountPaid.totalAmountPaidOnTime / totalInstallmentsAmountPaid.totalAccSlvWeight;
    let slvSavedValue = (todaysSlvRate - avgSlvRatePerGram) * totalInstallmentsAmountPaid.totalAccSlvWeight;
    let slvRatePercentageDifference = avgSlvRatePerGram !== 0 ? ((todaysSlvRate - avgSlvRatePerGram) / avgSlvRatePerGram) * 100 : 0;
    individualPlan.slvRatePercentageDifference = dw.util.StringUtils.formatNumber(slvRatePercentageDifference, '#,##0') + '%';
    individualPlan.avgSlvRatePerGram = avgSlvRatePerGram;
    individualPlan.slvSavedValue = '₹ ' + dw.util.StringUtils.formatNumber(slvSavedValue, '#,##0');
    let avgPltRatePerGram = totalInstallmentsAmountPaid.totalAmountPaidOnTime / totalInstallmentsAmountPaid.totalAccPltWeight;
    let pltSavedValue = (todaysPltRate - avgPltRatePerGram) * totalInstallmentsAmountPaid.totalAccPltWeight;
    let pltRatePercentageDifference = avgPltRatePerGram !== 0 ? ((todaysPltRate - avgPltRatePerGram) / avgPltRatePerGram) * 100 : 0;
    individualPlan.pltRatePercentageDifference = dw.util.StringUtils.formatNumber(pltRatePercentageDifference, '#,##0') + '%';
    individualPlan.avgPltRatePerGram = avgPltRatePerGram;
    individualPlan.pltSavedValue = '₹ ' + dw.util.StringUtils.formatNumber(pltSavedValue, '#,##0');

    var viewDetailData = {};
    if (individualPlan.etBillPlan && individualPlan.etBillPlan[individualPlan.etBillPlan.length - 1]) {
        var i = individualPlan.etBillPlan.length - 1;
        viewDetailData.month = individualPlan.etBillPlan[i].month;
        viewDetailData.recieptNo = individualPlan.etBillPlan[i].vbeln;
        viewDetailData.dueDate = individualPlan.etBillPlan[i].afdat;
        viewDetailData.paidDate = individualPlan.etBillPlan[i].fkdat;
        viewDetailData.paidAmount = individualPlan.etBillPlan[i].fakwr;
        individualPlan.viewDetailData = viewDetailData;
    }
}

/**
 * Retrieves customer rate protection plans from SAP services based on provided request data.
 * @param {Object} requestData - The request data containing customer and order information.
 * @returns {Object} - The processed customer rate protection plans.
 */
function getCustomerRateProtectionPlans(requestData) {
    var returnObject = {};
    var allPlans = [];
    var planCount = 0;
    var maturedPlanCount = 0;
    var totalSavedValue = 0;
    var customerGAAPPlans = sapHelper.getGAAPCustomerRateProtectionPlans(requestData);
    if (customerGAAPPlans.ok && customerGAAPPlans.object && customerGAAPPlans.object.length > 0) {
        for (let i = 0; i < customerGAAPPlans.object.length; i++) {
            let individualPlan = customerGAAPPlans.object[i];
            individualPlan.id = individualPlan.gaapId || individualPlan.orderNo;
            updateIndividualInstallmentPlan(individualPlan);
            individualPlan.isGAAPPlan = true;
            planCount++;
            if (individualPlan.planStatus === 'SETTLED CLOSED') {
                maturedPlanCount++;
            }
            if (individualPlan.cashBenefit > individualPlan.qtyBenefit) {
                totalSavedValue += individualPlan.cashBenefit;
            } else if (individualPlan.qtyBenefit > individualPlan.cashBenefit) {
                totalSavedValue += individualPlan.qtyBenefit;
            }
            allPlans.push(individualPlan);
        }
    }
    var customerGSTDPlans = sapHelper.getGSTDCustomerRateProtectionPlans(requestData);
    if (customerGSTDPlans.ok && customerGSTDPlans.object && customerGSTDPlans.object.length > 0) {
        for (let i = 0; i < customerGSTDPlans.object.length; i++) {
            let individualPlan = customerGSTDPlans.object[i];
            individualPlan.id = individualPlan.gstdId || individualPlan.orderNo;
            updateIndividualInstallmentPlan(individualPlan);
            individualPlan.isGAAPPlan = false;
            planCount++;
            if (individualPlan.planStatus === 'SETTLED CLOSED') {
                maturedPlanCount++;
            }
            if (individualPlan.cashBenefit > individualPlan.qtyBenefit) {
                totalSavedValue += individualPlan.cashBenefit;
            } else if (individualPlan.qtyBenefit > individualPlan.cashBenefit) {
                totalSavedValue += individualPlan.qtyBenefit;
            }
            allPlans.push(individualPlan);
        }
    }

    // Sort plans by creation date (bedat) in descending order - newest first
    allPlans.sort(function (firstPlan, secondPlan) {
        if (!firstPlan || !secondPlan) return 0;
        var firstDate = firstPlan.bedat ? new Date(firstPlan.bedat) : null;
        var secondDate = secondPlan.bedat ? new Date(secondPlan.bedat) : null;
        if (!firstDate && !secondDate) return 0;
        if (!firstDate) return 1;
        if (!secondDate) return -1;
        return secondDate - firstDate;
    });

    returnObject.planCount = planCount;
    returnObject.maturedPlanCount = maturedPlanCount;
    returnObject.plans = allPlans;
    returnObject.totalSavedValue = '₹ ' + dw.util.StringUtils.formatNumber(totalSavedValue, '#,##0');
    return returnObject;
}

/**
 * Clears all existing temporary baskets.
 * @returns {boolean} True if the operation is successful.
 */
function clearTemperoryBaskets() {
    var tempBaskets = BasketMgr.getTemporaryBaskets();
    if (tempBaskets.length > 0) {
        tempBaskets.toArray().forEach(basket => {
            BasketMgr.deleteTemporaryBasket(basket);
        });
    }

    return true;
}

/**
 * Creates a new temporary basket after deleting any existing temporary baskets.
 * @returns {dw.order.Basket} The newly created temporary basket.
 */
function createNewTemporaryBasket() {
    clearTemperoryBaskets();

    return BasketMgr.createTemporaryBasket();
}

/**
 * Creates service line items in the basket for the given product and amount.
 * @param {dw.order.Basket} currentBasket - The current basket object.
 * @param {dw.catalog.Product} product - The product to add as a line item.
 * @param {dw.catalog.ProductOptionModel} productmodel - The product option model.
 * @param {number|string} amount - The price amount for the line item.
 * @param {Object} params - Additional parameters (e.g., isShowroomOrder).
 * @param {string} form - Fetching Details for Show room orders.
 */
function createServiceLineItems(currentBasket, product, productmodel, amount, params, form) {
    // Add product to basket
    var lineItem = currentBasket.createProductLineItem(product, productmodel, currentBasket.defaultShipment);
    lineItem.setQuantityValue(1);
    lineItem.setPriceValue(Number(amount));
    if (params && params.isShowroomOrder) {
        lineItem.custom.serviceType = 'ShowroomOrder';
        lineItem.custom.itemType = 'ShowroomOrder';
        lineItem.setLineItemText('Showroom Order Service Item');
        lineItem.custom.entity = form && form.entity ? form.entity : '';
        lineItem.custom.customOrder = form && form.orderNo ? form.orderNo : '';
    } else {
        lineItem.custom.serviceType = 'RPPInstallment';
        lineItem.custom.itemType = 'RPPInstallment';
        lineItem.custom.entity = (currentBasket.custom.isGAAPPlan && JSON.parse(currentBasket.custom.isGAAPPlan).isGAAPPlan === 'true') ? 'CKCJ' : 'CKCS';
        lineItem.setLineItemText((currentBasket.custom.isGAAPPlan && JSON.parse(currentBasket.custom.isGAAPPlan).isGAAPPlan === 'true') ? 'GAAP Installment Service Item' : 'GSTD Installment Service Item');
    }
    lineItem.custom.isServiceBasedOrder = true;
}

/**
 * Creates and updates a temporary basket with product and customer details.
 * @param {string} productId - The ID of the product to add to the basket.
 * @param {Object} form - The form data containing installment details.
 * @param {dw.customer.Customer} currentCustomer - The current customer object.
 * @param {Object} params - Additional parameters (e.g., isShowroomOrder).
 * @returns {boolean} True if the operation is successful, false otherwise.
 */
function createAndUpdateTemporaryBasket(productId, form, currentCustomer, params) {
    var ProductMgr = require('dw/catalog/ProductMgr');
    var ShippingMgr = require('dw/order/ShippingMgr');

    params = params || {}; // eslint-disable-line no-param-reassign

    var RPPLogger = Logger.getLogger('RPPPage', 'RPPPage');

    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var currentBasket = serviceOrderHelper.createNewTemporaryBasket(); // eslint-disable-line no-param-reassign

    Transaction.wrap(function () {
        try {
            session.custom.termsAccepted = true;
            // Set customer details
            currentBasket.customerEmail = customer.profile ? customer.profile.email : '';
            currentBasket.customerName = customer.profile ? customer.profile.firstName + ' ' + customer.profile.lastName : 'Guest';

            if (params && params.isShowroomOrder) {
                currentBasket.custom.isShowroomOrder = true;
            } else {
                var planObj = {
                    installmentDetails: JSON.parse(form.installmentDetails),
                    isGAAPPlan: form.isGAAPOrder === 'true' ? 'true' : 'false',
                    orderNo: form.orderNo,
                    installmentAmount: form.installmentAmount
                };
                currentBasket.custom.isGAAPPlan = JSON.stringify(planObj);
            }

            // Get the product
            var product = ProductMgr.getProduct(productId);
            if (!product) {
                throw new Error('Product not found.');
            }

            if (params && params.isShowroomOrder) {
                createServiceLineItems(currentBasket, product, product.optionModel, form.installmentAmount, params, form);
            } else {
                JSON.parse(form.installmentDetails).forEach(element => {
                    createServiceLineItems(currentBasket, product, product.optionModel, element.amount, params);
                });
            }

            // Set up shipping address
            var shipment = currentBasket.defaultShipment;
            shipment.createShippingAddress();
            if (currentCustomer.addressBook && currentCustomer.addressBook.preferredAddress) {
                COHelpers.copyCustomerAddressToShipment(currentCustomer.addressBook.preferredAddress, shipment);
            }

            // Set up billing address
            currentBasket.createBillingAddress();
            COHelpers.copyBillingAddressToBasket(shipment.shippingAddress, currentBasket);

            // Set shipping method if not present
            if (!shipment.shippingMethod) {
                var shippingMethods = ShippingMgr.getAllShippingMethods();
                if (shippingMethods.length > 0) {
                    shipment.setShippingMethod(shippingMethods[0]);
                } else {
                    throw new Error('No shipping method available.');
                }
            }

            // Add payment instrument if none exist
            if (currentBasket.getPaymentInstruments().length === 0) {
                var Money = require('dw/value/Money');
                currentBasket.createPaymentInstrument('RAZORPAY', new Money(Number(form.installmentAmount), currentBasket.currencyCode));
            }

            // Calculate basket totals
            basketCalculationHelpers.calculateTotals(currentBasket);

            // Mark terms as accepted, just to through the razorpay validation.
            session.custom.termsAccepted = true;

            return true;
        } catch (error) {
            if (currentBasket) currentBasket.removeAllPaymentInstruments();
            RPPLogger.error('CreatePlanOrder error: ' + error.message);
            return false;
        }
    });

    return true;
}

/**
 * Sends order details to ERP system for rate protection plans.
 * @param {dw.order.Order} order - The order object.
 * @param {string} planObj - The plan object in JSON string format.
 * @param {string} customerID - The customer ID.
 * @returns {boolean} True if the operation is successful.
 */
function sendOrderDetailsToERP(order, planObj, customerID) {
    var paymentDetails = {};
    var orderAmount = {};
    var paymentInstrument = order.getPaymentInstruments('RAZORPAY')[0];
    orderAmount.totalNetAmount = order.totalNetPrice ? order.totalNetPrice.valueOrNull : 0;
    orderAmount.totalTaxAmount = order.totalTax ? order.totalTax.valueOrNull : 0;
    orderAmount.totalPaidAmount = order.totalGrossPrice ? order.totalGrossPrice.valueOrNull : 0;
    if (paymentInstrument) {
        paymentDetails = {
            paymentStatus: paymentInstrument.custom.razorpayTransactionStatus === 'captured' ? 'Paid' : 'Failed',
            transactionId: paymentInstrument.custom.razorPayPaymentId || 'TXN-987654321',
            razorPayOrderNo: paymentInstrument.custom.razorPayOrderNo || '',
            paymentMethod: paymentInstrument.custom.razorpayMethod || 'RAZORPAY'
        };
    }

    var planDetails = JSON.parse(planObj);
    Transaction.wrap(function () {
        var productLineItems = order.getAllProductLineItems();
        var iter = productLineItems.iterator();
        var index = 0;
        while (iter.hasNext()) {
            var lineItem = iter.next();
            var serviceDetails = {
                serviceType: order.custom.serviceType ? order.custom.serviceType : 'RPPInstallment',
                planDetails: {
                    customerId: customerID,
                    transactionDetails: {
                        razorpayMethod: paymentDetails.paymentMethod,
                        razorpayOrderNo: paymentDetails.razorPayOrderNo,
                        razorpayPaymentId: paymentDetails.transactionId,
                        razorpayTransactionStatus: paymentDetails.paymentStatus
                    },
                    installment: String(planDetails.installmentDetails[index].installment_no),
                    dueDate: formatDateToDDMMYYYYDot(planDetails.installmentDetails[index].due_date),
                    billingDate: paymentInstrument.creationDate,
                    planNumber: planDetails.orderNo,
                    entity: planDetails.isGAAPPlan ? 'CKCJ' : 'CKCS',
                    netAmount: String(planDetails.installmentDetails[index].amount)
                }
            };
            lineItem.custom.serviceDetails = JSON.stringify(serviceDetails) || {};
            rateProtectionLogger.debug('Rate Protection serviceDetails - {0}', JSON.stringify(serviceDetails));
            index += 1;
        }
    });

    return true;
}

/**
 * Prepares the payload for extending a rate protection plan.
 * @param {Object} planObj - installment plan details
 * @param {Object} form - form data
 * @returns {Object} - extension payload
 */
function getExtensionPlanPayload(planObj, form) {
    var payloadObj = {};
    payloadObj.ImEndDate = formatDateToDDMMYYYYDot(planObj.endat);
    if (form.extendedMonths === '6') {
        payloadObj.ImExtendPlan = 'Y2';
    } else if (form.extendedMonths === '9') {
        payloadObj.ImExtendPlan = 'Y3';
    } else {
        payloadObj.ImExtendPlan = '60';
    }
    if (form.isGAAPOrder === 'true') {
        payloadObj.ImGaapNumber = form.orderNo;
    } else {
        payloadObj.ImGstdNumber = form.orderNo;
    }
    payloadObj.ImPeriodicity = planObj.perio;
    payloadObj.ImStartDate = formatDateToDDMMYYYYDot(planObj.bedat);
    return payloadObj;
}

/** Retrieves receipt details for a rate protection plan from SAP.
 * @param {string} isGaapPlan - Indicates if the plan is GAAP or GSTD.
 * @param {string} orderNo - The order number associated with the plan.
 * @returns {Object} - Receipt details from SAP.
 */
function getRPPPlanReceipts(isGaapPlan, orderNo) {
    var receipts;

    if (isGaapPlan === 'true') {
        receipts = sapHelper.getGAAPReceiptDetails(orderNo);
    } else {
        receipts = sapHelper.getGSTDReceiptDetails(orderNo);
    }
    return receipts;
}

module.exports = {
    processBasketForSapPlans: processBasketForSapPlans,
    getCustomerPlans: getCustomerPlans,
    getPlanDetails: getPlanDetails,
    getCustomerRateProtectionPlans: getCustomerRateProtectionPlans,
    createNewTemporaryBasket: createNewTemporaryBasket,
    clearTemperoryBaskets: clearTemperoryBaskets,
    createAndUpdateTemporaryBasket: createAndUpdateTemporaryBasket,
    sendOrderDetailsToERP: sendOrderDetailsToERP,
    getExtensionPlanPayload: getExtensionPlanPayload,
    getRPPPlanReceipts: getRPPPlanReceipts
};
