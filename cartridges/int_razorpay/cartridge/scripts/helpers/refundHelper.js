'use strict';

/**
 * test function to call the reefund hook in payment  cartridge
 * @param {Object} paymentInstrument request psrametermap
 *   @param {Object} order request psrametermap
 *  @param {stringr} amountToRefund  current order amount
 * @param {stringr} refundReason  refund reason
 * @return {Object} returns a result for transaction creation
 */
function callRefundHook(paymentInstrument, order, amountToRefund) {
    var paymentmethod = paymentInstrument.paymentMethod;
    var paymentRefundResult;
    var HookMgr = require('dw/system/HookMgr');
    var PaymentMgr = require('dw/order/PaymentMgr');
    var processorId = PaymentMgr.getPaymentMethod(paymentmethod).getPaymentProcessor().ID.toLowerCase();
    if (HookMgr.hasHook('app.payment.processor.' + processorId)) {
        paymentRefundResult = HookMgr.callHook(
            'app.payment.processor.' + processorId,
            'refund',
            order,
            paymentInstrument,
            amountToRefund
        );
    }
    if (paymentRefundResult.error === false) {
        return { error: false };
    }
    return { error: true };
}

/**
 * test function to call the reefund hook in payment  cartridge

 *   @param {Object} order request psrametermap
 * @param {Object} refundAmount amount to be refunded
 * @return {Object} returns a result for transaction creation
 */
function refund(order, refundAmount) {
    var PaymentInstrument = require('dw/order/PaymentInstrument');
    const collections = require('*/cartridge/scripts/util/collections');
    let result = true;
    var refundReason;
    const paymentInstruments = order.getPaymentInstruments(PaymentInstrument.METHOD_GIFT_CERTIFICATE).toArray();
    collections.forEach(order.getPaymentInstruments(), (pi) => {
        if (pi.getPaymentMethod() !== PaymentInstrument.METHOD_GIFT_CERTIFICATE) {
            paymentInstruments.push(pi);
        }
    });
    for (let i = 0; i < paymentInstruments.length; i += 1) {
        let paymentInstrument = paymentInstruments[i];
        const amountToRefund = refundAmount.compareTo(paymentInstrument.paymentTransaction.amount) > 0
            ? paymentInstrument.paymentTransaction.amount
            : refundAmount;
        // eslint-disable-next-line no-param-reassign
        refundAmount = refundAmount.subtract(amountToRefund);
        const res = callRefundHook(paymentInstrument, order, amountToRefund, refundReason);
        if ((res) && 'error' in res && res.error) {
            result = false;
        }
        if (refundAmount.value <= 0) {
            break;
        }
    }
    return result;
}
module.exports = {
    refund: refund
};
