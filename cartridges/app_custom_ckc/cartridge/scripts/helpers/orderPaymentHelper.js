'use strict';

var PaymentMgr = require('dw/order/PaymentMgr');

/**
 * Build a lightweight representation of payment information for an order.
 * @param {dw.order.Order} order - Current order instance.
 * @returns {Object} details with totals and payment instruments.
 */
function getOrderPaymentDetails(order) {
    var paymentDetails = {
        isRazorpay: false,
        instruments: [],
        totalGrossPrice: order ? order.getTotalGrossPrice() : null,
        currencyCode: order ? order.getCurrencyCode() : null
    };

    if (!order) {
        return paymentDetails;
    }

    var paymentInstruments = order.getPaymentInstruments();

    if (empty(paymentInstruments)) {
        return paymentDetails;
    }

    var instrumentIterator = paymentInstruments.iterator();

    while (instrumentIterator.hasNext()) {
        var paymentInstrument = instrumentIterator.next();
        var paymentMethodId = paymentInstrument ? paymentInstrument.getPaymentMethod() : null;

        if (paymentMethodId === 'RAZORPAY') {
            paymentDetails.isRazorpay = true;
        } else {
            paymentDetails.COD = true;
            return paymentDetails;
        }

        var paymentMethod = paymentMethodId ? PaymentMgr.getPaymentMethod(paymentMethodId) : null;
        paymentDetails.instruments.push({
            paymentMethodId: paymentMethodId,
            paymentMethodName: paymentMethod ? paymentMethod.getName() : paymentMethodId,
            razorpayMethod: paymentInstrument.custom.razorpayMethod,
            razorpayOrderNo: paymentInstrument.custom.razorPayOrderNo,
            razorpayPaymentId: paymentInstrument.custom.razorPayPaymentId,
            razorpayTransactionStatus: paymentInstrument.custom.razorpayTransactionStatus
        });
    }

    return paymentDetails;
}

module.exports = {
    getOrderPaymentDetails: getOrderPaymentDetails
};
