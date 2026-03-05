'use strict';

var Money = require('dw/value/Money');
var Logger = require('dw/system/Logger');

/**
 * clear all the payment instrument after failing the order and preserving basket return next();
 * @return {void}
 */
function clearBasketPaymentInstrument() {
    var BasketMgr = require('dw/order/BasketMgr');
    var Transaction = require('dw/system/Transaction');
    var currentBasket = BasketMgr.getCurrentBasket();

    if (currentBasket) {
        try {
            Transaction.wrap(function () {
                currentBasket.removeAllPaymentInstruments();
            });
        } catch (error) {
            Logger.error('Error: ' + error.message + ' : ' + error.stack);
            return { error: true };
        }
        return { error: false };
    }
    // Always return a value if no basket exists
    return { error: true };
}

/**
 *  returns non redeemable amount
 * @param {Object} lineItemCtnr the order to be processes for redemption
 * @return {void}
 */
function calculateNonGiftCertificateAmount(lineItemCtnr) {
    var giftCertTotal = new Money(0.0, lineItemCtnr.currencyCode);
    var gcPaymentInstrs = lineItemCtnr.getPaymentInstruments();
    var iter = gcPaymentInstrs.iterator();
    var orderPI = null;
    var orderTotal;
    try {
        while (iter.hasNext()) {
            orderPI = iter.next();
            if (orderPI.custom.redeemable === true) {
                giftCertTotal = giftCertTotal.add(orderPI.getPaymentTransaction().getAmount());
            }
        }
        orderTotal = lineItemCtnr.totalGrossPrice;
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        return { error: true };
    }

    return orderTotal.subtract(giftCertTotal);
}

module.exports = {
    calculateNotGCOrderValue: calculateNonGiftCertificateAmount,
    clearBasketPaymentInstrument: clearBasketPaymentInstrument

};
