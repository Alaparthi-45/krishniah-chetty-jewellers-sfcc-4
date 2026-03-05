'use strict';

/**
 * MyDayDiscount Helper
 * Contains logic for calculating MyDayDiscount
 * @module app_custom_ckc/scripts/MyDayDiscountHelper
 */

/**
 * Helper to get CKCJ discount result from SAP.
 *
 * @param {string} customerNo - Customer number for which discount is fetched.
 * @param {Array} itemsCKCJ - List of CKCJ items to check discounts for.
 * @param {Object} sapHelper - SAP helper instance used to call discount API.
 * @returns {Object|null} Discount result object from SAP if available, otherwise null.
 */
function getCKCJDiscountResult(customerNo, itemsCKCJ, sapHelper) {
    var payloadCKCJ = {
        ImKunnr: customerNo,
        ItBatch: { item: itemsCKCJ }
    };
    return sapHelper.getMyDayDetailsCkcj(payloadCKCJ);
}

/**
 * Helper to get CKCS discount result from SAP.
 *
 * @param {string} customerNo - Customer number for which discount is fetched.
 * @param {Array} itemsCKCS - List of CKCS items to check discounts for.
 * @param {Object} sapHelper - SAP helper instance used to call discount API.
 * @returns {Object|null} Discount result object from SAP if available, otherwise null.
 */
function getCKCSDiscountResult(customerNo, itemsCKCS, sapHelper) {
    var payloadCKCS = {
        ImKunnr: customerNo,
        ItBatch: { item: itemsCKCS }
    };
    return sapHelper.getMyDayDetailsCkcpl(payloadCKCS);
}

/**
 * Calculates MyDayDiscount for the current basket/customer/session
 * @param {Object} basket - The current basket object
 * @returns {Object} Discount result object
 */
function getMyDayDiscount(basket) {
    var Transaction = require('dw/system/Transaction');
    var sapHelper = require('int_sap/cartridge/scripts/services/sapHelper');
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    var normalizeCharg = function (value) {
        if (!value) {
            return null;
        }
        var normalized = String(value).trim();
        normalized = productHelpers.getCleanProductID(normalized);
        return normalized ? String(normalized).trim().toUpperCase() : null;
    };
    var itemsCKCJ = [];
    var itemsCKCS = [];
    var result = {};
    if (customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId && basket) {
        var erpCustomerId = (customer.profile && customer.profile.custom.erpCustomerId);
        var productLineItems = basket.productLineItems;
        for (let i = 0; i < productLineItems.length; i += 1) {
            let pli = productLineItems[i];
            let rawProductId = pli.productID;
            let cleanProductId = productHelpers.getCleanProductID(rawProductId);
            let entity = pli.product && pli.product.custom && pli.product.custom.entity ? pli.product.custom.entity : null;

            let itemObj = {
                Charg: cleanProductId
            };

            if (entity === 'CKCJ') {
                itemsCKCJ.push(itemObj);
            } else if (entity === 'CKCS') {
                itemsCKCS.push(itemObj);
            }
        }

        var discountResultCKCJObject = [];
        var discountResultCKCSObject = [];
        var discountResultCKCJ = null;
        var discountResultCKCS = null;
        if (erpCustomerId && (itemsCKCJ.length > 0 || itemsCKCS.length > 0)) {
            if (itemsCKCJ.length > 0) {
                discountResultCKCJ = getCKCJDiscountResult(erpCustomerId, itemsCKCJ, sapHelper);
                discountResultCKCJObject.push(discountResultCKCJ);
            }
            if (itemsCKCS.length > 0) {
                discountResultCKCS = getCKCSDiscountResult(erpCustomerId, itemsCKCS, sapHelper);
                discountResultCKCSObject.push(discountResultCKCS);
            }

            if (discountResultCKCJObject && discountResultCKCJObject.length > 0) {
                var totalCKCJDiscountAmount = 0;
                var ckcjResultCombined = {};
                for (let c = 0; c < discountResultCKCJObject.length; c++) {
                    var discountResultsCKCJ = discountResultCKCJObject[c] && discountResultCKCJObject[c].object;
                    if (discountResultsCKCJ) {
                        for (let j = 0; j < discountResultsCKCJ.length; j += 1) {
                            let detCKCJ = discountResultsCKCJ[j].mydayDet;
                            let msgCKCJ = discountResultsCKCJ[j].mydayMsg;
                            let apiChargMapCKCJ = {};
                            if (discountResultsCKCJ[j].mydayZstbatch && discountResultsCKCJ[j].mydayZstbatch.length > 0) {
                                for (let b = 0; b < discountResultsCKCJ[j].mydayZstbatch.length; b += 1) {
                                    let apiChargCKCJ = discountResultsCKCJ[j].mydayZstbatch[b] && discountResultsCKCJ[j].mydayZstbatch[b].charg ? discountResultsCKCJ[j].mydayZstbatch[b].charg : null;
                                    let normalizedApiChargCKCJ = normalizeCharg(apiChargCKCJ);
                                    if (normalizedApiChargCKCJ) {
                                        apiChargMapCKCJ[normalizedApiChargCKCJ] = true;
                                    }
                                }
                            }
                            if (msgCKCJ && msgCKCJ.status === '1' && detCKCJ && detCKCJ.percentage > 0 && Object.keys(apiChargMapCKCJ).length > 0) {
                                let validTill = detCKCJ.validTill ? detCKCJ.validTill : null;
                                let randomId = detCKCJ.randomId || null;
                                /* eslint-disable no-loop-func */
                                Transaction.wrap(function () {
                                    basket.custom.myDayDiscountValidityDate = new Date(validTill);
                                    for (let k = 0; k < basket.productLineItems.length; k += 1) {
                                        let pli = basket.productLineItems[k];
                                        let lineEntity = pli.product && pli.product.custom && pli.product.custom.entity ? pli.product.custom.entity : null;
                                        let lineCleanProductId = normalizeCharg(pli.productID);
                                        if (lineEntity === 'CKCJ' && lineCleanProductId && apiChargMapCKCJ[lineCleanProductId]) {
                                            pli.custom.myDayDiscountAvailablePercentage = detCKCJ.percentage;
                                            pli.custom.myDayReferenceId = randomId;
                                            // Store the first discount details for reference
                                            if (Object.keys(ckcjResultCombined).length === 0) {
                                                ckcjResultCombined = Object.assign({}, detCKCJ);
                                            }
                                            let myDayTotalDiscounts = 0;
                                            var inscriptionAmount = 0;
                                            var priceAdjustments = pli.getPriceAdjustments().toArray();
                                            priceAdjustments.forEach(function (adj) {
                                                var type = adj.custom.adjustmentType;
                                                if (type === 'MyDayDiscount') {
                                                    myDayTotalDiscounts += adj.custom.myDayDiscountAmount ? adj.custom.myDayDiscountAmount : 0;
                                                } else if (type === 'Inscription' || adj.promotionID === 'INSCRIPTION_SURCHARGE') {
                                                    inscriptionAmount += adj.price ? adj.price.value : 0;
                                                }
                                            });
                                            let priceForDiscount = pli.adjustedPrice.value - inscriptionAmount;
                                            let currentDiscountAmount = myDayTotalDiscounts !== 0 ? myDayTotalDiscounts : (detCKCJ.percentage * (priceForDiscount / 100));
                                            totalCKCJDiscountAmount += currentDiscountAmount;
                                        }
                                    }
                                });
                            /* eslint-enable no-loop-func */
                            }
                        }
                    }
                }
                if (totalCKCJDiscountAmount > 0) {
                    ckcjResultCombined.discountAmount = totalCKCJDiscountAmount;
                    result.CKCJ = ckcjResultCombined;
                }
            }

            if (discountResultCKCSObject && discountResultCKCSObject.length > 0) {
                var totalCKCSDiscountAmount = 0;
                var ckcsResultCombined = {};
                for (let d = 0; d < discountResultCKCSObject.length; d++) {
                    var discountResultsCKCS = discountResultCKCSObject[d] && discountResultCKCSObject[d].object;
                    if (discountResultsCKCS) {
                        for (let j = 0; j < discountResultsCKCS.length; j += 1) {
                            let detCKCS = discountResultsCKCS[j].mydayDet;
                            let msgCKCS = discountResultsCKCS[j].mydayMsg;
                            let apiChargMapCKCS = {};
                            if (discountResultsCKCS[j].mydayZstbatch && discountResultsCKCS[j].mydayZstbatch.length > 0) {
                                for (let b = 0; b < discountResultsCKCS[j].mydayZstbatch.length; b += 1) {
                                    let apiChargCKCS = discountResultsCKCS[j].mydayZstbatch[b] && discountResultsCKCS[j].mydayZstbatch[b].charg ? discountResultsCKCS[j].mydayZstbatch[b].charg : null;
                                    let normalizedApiChargCKCS = normalizeCharg(apiChargCKCS);
                                    if (normalizedApiChargCKCS) {
                                        apiChargMapCKCS[normalizedApiChargCKCS] = true;
                                    }
                                }
                            }
                            if (msgCKCS && msgCKCS.status === '1' && detCKCS && detCKCS.percentage > 0 && Object.keys(apiChargMapCKCS).length > 0) {
                                let validTill = detCKCS.validTill ? detCKCS.validTill : null;
                                let randomId = detCKCS.randomId || null;
                                /* eslint-disable no-loop-func */
                                Transaction.wrap(function () {
                                    basket.custom.myDayDiscountValidityDate = new Date(validTill);
                                    for (let k = 0; k < basket.productLineItems.length; k += 1) {
                                        let pli = basket.productLineItems[k];
                                        let lineEntity = pli.product && pli.product.custom && pli.product.custom.entity ? pli.product.custom.entity : null;
                                        let lineCleanProductId = normalizeCharg(pli.productID);
                                        if (lineEntity === 'CKCS' && lineCleanProductId && apiChargMapCKCS[lineCleanProductId]) {
                                            pli.custom.myDayDiscountAvailablePercentage = detCKCS.percentage;
                                            pli.custom.myDayReferenceId = randomId;
                                            // Store the first discount details for reference
                                            if (Object.keys(ckcsResultCombined).length === 0) {
                                                ckcsResultCombined = Object.assign({}, detCKCS);
                                            }
                                            let myDayTotalDiscounts = 0;
                                            var inscriptionAmount = 0;
                                            var priceAdjustments = pli.getPriceAdjustments().toArray();
                                            priceAdjustments.forEach(function (adj) {
                                                var type = adj.custom.adjustmentType;
                                                if (type === 'MyDayDiscount') {
                                                    myDayTotalDiscounts += adj.custom.myDayDiscountAmount ? adj.custom.myDayDiscountAmount : 0;
                                                } else if (type === 'Inscription' || adj.promotionID === 'INSCRIPTION_SURCHARGE') {
                                                    inscriptionAmount += adj.price ? adj.price.value : 0;
                                                }
                                            });
                                            let priceForDiscount = pli.adjustedPrice.value - inscriptionAmount;
                                            let currentDiscountAmount = myDayTotalDiscounts !== 0 ? myDayTotalDiscounts : (detCKCS.percentage * (priceForDiscount / 100));
                                            totalCKCSDiscountAmount += currentDiscountAmount;
                                        }
                                    }
                                });
                            /* eslint-enable no-loop-func */
                            }
                        }
                    }
                }
                if (totalCKCSDiscountAmount > 0) {
                    ckcsResultCombined.discountAmount = totalCKCSDiscountAmount;
                    result.CKCS = ckcsResultCombined;
                }
            }

            if (Object.keys(result).length > 0) {
                result.hasDiscount = true;
                result.totalDiscountAmount = 0;
                if (result.CKCJ && result.CKCJ.discountAmount) {
                    result.totalDiscountAmount += result.CKCJ.discountAmount;
                }
                if (result.CKCS && result.CKCS.discountAmount) {
                    result.totalDiscountAmount += result.CKCS.discountAmount;
                }
                result.totalDiscountAmount = parseFloat(result.totalDiscountAmount.toFixed(2));
                return result;
            }
        }
    }

    return result;
}

module.exports = {
    getMyDayDiscount: getMyDayDiscount
};
