'use strict';

var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
var commonHelpers = require('*/cartridge/scripts/helpers/commonHelpers');

/**
 *  processes the call back request and reeturns result
 * @param {Object} parametermap request psrametermap
 *  @param {dw.order.Order} order  current order
 * @return {Object} returns a result for transaction creation
 */
function razorpayPaymentRequest(parametermap, order) {
    var PaymentMgr = require('dw/order/PaymentMgr');
    var HookMgr = require('dw/system/HookMgr');
    var OrderMgr = require('dw/order/OrderMgr');
    var result = {};
    result.error = false;
    try {
        if (order.totalNetPrice !== 0.00) {
            var paymentInstruments = order.paymentInstruments;
            if (paymentInstruments.length === 0) {
                Transaction.wrap(function () { OrderMgr.failOrder(order, true); });
                commonHelpers.addOrderNotes(order, 'Payment Instruments Count - Zero', 'Payment Instruments Count - ' + paymentInstruments.length);
                result.error = true;
            }
            if (!result.error) {
                for (var i = 0; i < paymentInstruments.length; i += 1) {
                    var paymentInstrument = paymentInstruments[i];
                    var paymentProcessor = PaymentMgr
                        .getPaymentMethod(paymentInstrument.paymentMethod)
                        .paymentProcessor;
                    var authorizationResult = { error: false };
                    if (HookMgr.hasHook('app.payment.processor.'
                        + paymentProcessor.ID.toLowerCase())) {
                        authorizationResult = HookMgr.callHook(
                            'app.payment.processor.' + paymentProcessor.ID.toLowerCase(),
                            'ProcessRequest',
                            order.orderNo,
                            paymentInstrument,
                            paymentProcessor,
                            parametermap,
                            order
                        );
                    } else {
                        result.error = false;
                    }
                    if (authorizationResult.error) {
                        Transaction.wrap(function () { OrderMgr.failOrder(order, true); });
                        commonHelpers.addOrderNotes(order, 'Payment Process Request', JSON.stringify(authorizationResult));
                        result.error = true;
                        result.errorMsg = authorizationResult.errorMsg;
                        break;
                    }
                }
            }
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
    }
    return result;
}

module.exports = {
    razorpayPaymentRequest: razorpayPaymentRequest
};
