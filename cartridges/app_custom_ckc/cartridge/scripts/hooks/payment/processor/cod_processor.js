'use strict';

// var Money = require('dw/value/Money');
var PaymentMgr = require('dw/order/PaymentMgr');
var Resource = require('dw/web/Resource');
var Transaction = require('dw/system/Transaction');

/**
 * Handles COD payment instrument creation
 * @param {dw.order.Basket} basket Current user's basket
 * @return {Object} returns a response object
 */
function Handle(basket) {
    var currentBasket = basket;
    var response = {
        error: false
    };

    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');

    try {
        Transaction.wrap(function () {
            if (COHelpers.createRoundOffAdjustment) {
                COHelpers.createRoundOffAdjustment(currentBasket);
            }
            currentBasket.removeAllPaymentInstruments();

            // Get the COD payment method
            var codPaymentMethod = PaymentMgr.getPaymentMethod('COD');
            if (!codPaymentMethod) {
                response.error = true;
                response.errorMessage = Resource.msg('error.payment.not.valid', 'checkout', null);
                return;
            }

            // Calculate the amount to be paid via COD
            var amount = currentBasket.totalGrossPrice;

            // Create COD payment instrument
            var paymentInstrument = currentBasket.createPaymentInstrument('COD', amount);
            var paymentProcessor = codPaymentMethod.getPaymentProcessor();

            if (paymentProcessor) {
                paymentInstrument.paymentTransaction.setPaymentProcessor(paymentProcessor);
            }
        });
    } catch (error) {
        response.error = true;
        response.errorMessage = Resource.msg('error.technical', 'checkout', null);
    }

    return response;
}

/**
 * Authorizes COD payment
 * @param {number} orderNumber - The current order's number
 * @param {dw.order.PaymentInstrument} paymentInstrument - The payment instrument to authorize
 * @param {dw.order.PaymentProcessor} paymentProcessor - The payment processor
 * @return {Object} returns an error object
 */
function Authorize(orderNumber, paymentInstrument, paymentProcessor) {
    var serverErrors = [];
    var fieldErrors = {};
    var error = false;

    try {
        Transaction.wrap(function () {
            paymentInstrument.paymentTransaction.setTransactionID(orderNumber);
            paymentInstrument.paymentTransaction.setPaymentProcessor(paymentProcessor);
        });
    } catch (e) {
        error = true;
        serverErrors.push(
            Resource.msg('error.technical', 'checkout', null)
        );
    }

    return {
        fieldErrors: fieldErrors,
        serverErrors: serverErrors,
        error: error
    };
}

/**
 * Gets transaction object for COD - no online transaction needed
 * @return {Object} returns a result for transaction creation
 */
function getTransactionObject() {
    var result = {};
    result.error = false;
    result.payable = false; // COD doesn't need online payment

    return result;
}

module.exports = {
    Handle: Handle,
    Authorize: Authorize,
    getTransactionObject: getTransactionObject
};
