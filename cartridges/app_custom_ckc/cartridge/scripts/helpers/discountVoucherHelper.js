'use strict';

var Money = require('dw/value/Money');
var logger = require('dw/system/Logger').getLogger('discountVoucherHelper');
var Resource = require('dw/web/Resource');
/**
 * Helper to get CKCJ discount result from SAP.
 *
 * @param {string} customerNo - Customer number for which discount is fetched.
 * @param {Array} itemsCKCJ - List of CKCJ items to check discounts for.
 * @param {Object} Dvnum - List of discount voucher numbers or objects to validate.
 * @param {Object} sapHelper - SAP helper instance used to call discount API.
 * @returns {Object|null} Discount result object from SAP if available, otherwise null.
 */
function getCKCJDiscountVoucherResult(customerNo, itemsCKCJ, Dvnum, sapHelper) {
    var payloadCKCJ = {
        ImKunnr: customerNo,
        ItBatch: {
            item: itemsCKCJ
        },
        ItDv: {
            item: Dvnum
        }
    };
    return sapHelper.validateDiscountVoucherCkcj(payloadCKCJ);
}

/**
 * Helper to get CKCS discount result from SAP.
 *
 * @param {string} customerNo - Customer number for which discount is fetched.
 * @param {Array} itemsCKCS - List of CKCS items to check discounts for.
 * @param {Object} Dvnum - List of discount voucher numbers or objects to validate.
 * @param {Object} sapHelper - SAP helper instance used to call discount API.
 * @returns {Object|null} Discount result object from SAP if available, otherwise null.
 */
function getCKCSDiscountVoucherResult(customerNo, itemsCKCS, Dvnum, sapHelper) {
    var payloadCKCS = {
        ImKunnr: customerNo,
        ItBatch: {
            item: itemsCKCS
        },
        ItDv: {
            item: Dvnum
        }
    };
    return sapHelper.validateDiscountVoucherCkcpl(payloadCKCS);
}

/**
 * Retrieves discount voucher details from SAP based on the basket and voucher number.
 *
 * @param {dw.order.Basket} basket - The current shopper’s basket.
 * @param {string} voucherNum - The discount voucher number entered by the customer.
 * @returns {Object|null} Discount result object from SAP if available, otherwise null.
 */
function getDiscountVoucher(basket, voucherNum) {
    logger.debug('Entering getDiscountVoucher with voucherNum: ' + voucherNum);
    var sapHelper = require('int_sap/cartridge/scripts/services/sapHelper');
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    var customerNo = customer.profile && customer.profile.custom.erpCustomerId ? customer.profile.custom.erpCustomerId : '';
    var itemsCKCJ = [];
    var itemsCKCS = [];
    // var Dvnum = [];
    var voucherInfo = [];
    if (!empty(basket)) {
        let dvObj = {
            Dvnum: voucherNum,
            Amount: ''
        };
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
                // Dvnum.push(dvObj);
            } else if (entity === 'CKCS') {
                itemsCKCS.push(itemObj);
                // Dvnum.push(dvObj);
            }
        }
        logger.debug('Discount Voucher Items CKCJ: ' + JSON.stringify(itemsCKCJ));
        logger.debug('Discount Voucher Items CKCS: ' + JSON.stringify(itemsCKCS));
        logger.debug('Discount Voucher Dvnum: ' + JSON.stringify(dvObj));
        logger.debug('Customer Number for Discount Voucher: ' + customerNo);
        if (itemsCKCJ.length > 0) {
            var responseDispountResultCKCJ = {};
            var serviceResponseCKCJ = getCKCJDiscountVoucherResult(customerNo, itemsCKCJ, dvObj, sapHelper);
            logger.debug('Discount Voucher Response CKCJ: ' + JSON.stringify(serviceResponseCKCJ));
            if (serviceResponseCKCJ && serviceResponseCKCJ.ok && serviceResponseCKCJ.object && serviceResponseCKCJ.object.length > 0) {
                responseDispountResultCKCJ = serviceResponseCKCJ.object[0];
                responseDispountResultCKCJ.entity = 'CKCJ';
                voucherInfo.push(responseDispountResultCKCJ);
            }
            // return responseDispountResultCKCJ;
        }
        if (itemsCKCS.length > 0) {
            var responseDispountResultCKCS = {};
            var serviceResponseCKCS = getCKCSDiscountVoucherResult(customerNo, itemsCKCS, dvObj, sapHelper);
            logger.debug('Discount Voucher Response CKCS: ' + JSON.stringify(serviceResponseCKCS));
            if (serviceResponseCKCS && serviceResponseCKCS.ok && serviceResponseCKCS.object && serviceResponseCKCS.object.length > 0) {
                responseDispountResultCKCS = serviceResponseCKCS.object[0];
                responseDispountResultCKCS.entity = 'CKCS';
                voucherInfo.push(responseDispountResultCKCS);
            }
            // return responseDispountResultCKS;
        }
    }
    logger.debug('No customer number or items found for discount voucher retrieval.');
    return voucherInfo;
}

/**
 * Remove a discount voucher price adjustment from the basket by its price adjustment UUID.
 * Encapsulates logic previously in Cart-RemoveDiscountVoucher route.
 *
 * @param {dw.order.Basket} basket - Current basket
 * @param {string} adjID - Price Adjustment UUID to remove
 * @param {string} voucherCode - Discount voucher code to remove
 * @returns {Object} result - { success:Boolean, message:String, removedValue:Number, basketModel:Object, vouchersRemaining:Array }
 */
function removeDiscountVoucherByUUID(basket, adjID, voucherCode) {
    var result = {
        success: false,
        message: '',
        removedValue: 0,
        vouchersRemaining: []
    };
    var currencyCode = basket && basket.currencyCode ? basket.currencyCode : 'INR';
    var Transaction = require('dw/system/Transaction');
    // var CartModel = require('*/cartridge/models/cart');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
    var removeVoucherAdj = false;
    var removedValue = 0;
    var totalProductValue = 0;
    var voucherArray = [];
    try {
        var plis = basket.getAllProductLineItems().iterator();
        var adjustmentsToRemove = [];
        while (plis.hasNext()) {
            var pli = plis.next();
            if (basket.custom.discountVoucherApplied) {
                if (basket.custom.discountVoucherApplied) {
                    var adjs = pli.getPriceAdjustments().iterator();
                    var toRemove = [];
                    while (adjs.hasNext()) {
                        var adj = adjs.next();
                        if (adj.UUID === adjID && adj.custom.externalAdjustmentId === voucherCode && adj.custom.adjustmentType === 'DiscountVoucher') {
                            removedValue += Number(adj.custom && adj.custom.discountVoucherAmountApplied ? adj.custom.discountVoucherAmountApplied : 0);
                            toRemove.push({
                                pli: pli,
                                adj: adj
                            });
                        }
                    }
                    var appliedVouchers = basket.custom.appliedDiscountVoucherIDs;
                    let voucherCodeToRemove = voucherCode;
                    if (appliedVouchers) {
                        voucherArray = Array.isArray(appliedVouchers) ? appliedVouchers : [appliedVouchers];
                        voucherArray = voucherArray.filter(function (code) {
                            return code !== voucherCodeToRemove;
                        });
                    }
                    adjustmentsToRemove = adjustmentsToRemove.concat(toRemove);
                }
            }
            totalProductValue += pli.adjustedPrice.value * pli.quantityValue;
        }
        Transaction.wrap(function () {
            adjustmentsToRemove.forEach(function (item) {
                item.pli.removePriceAdjustment(item.adj);
                removeVoucherAdj = true;
                basket.custom.appliedDiscountVoucherIDs = voucherArray;
            });
            basketCalculationHelpers.calculateTotals(basket);
        });
    } catch (e) { // eslint-disable-line no-shadow
        result.message = (e && e.message) ? e.message : Resource.msg('error.remove.voucher', 'cart', null);
        return result;
    }
    if (!removeVoucherAdj) {
        result.message = Resource.msg('error.voucher.adjustment.not.found', 'cart', null);
        return result;
    }
    result.success = true;
    result.message = Resource.msg('msg.discount.voucher.remove.success', 'cart', null);
    result.removedValue = removedValue;
    result.totalProductValue = moneyHelpers.formatMoney(new Money(totalProductValue, currencyCode));
    return result;
}

module.exports = {
    getDiscountVoucher: getDiscountVoucher,
    removeDiscountVoucherByUUID: removeDiscountVoucherByUUID
};
