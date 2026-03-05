'use strict';

var Resource = require('dw/web/Resource');
var razorpayHelpers = require('*/cartridge/scripts/helpers/razorpayHelpers');
var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
const commonHelpers = require('*/cartridge/scripts/helpers/commonHelpers');

var razorpayConstants = {
    CREATED: 'created',
    AUTHORIZED: 'authorized',
    PROCESSED: 'processed',
    FAILED: 'failed',
    REFUNDED: 'refunded',
    CAPTURED: 'captured',
    PENDING: 'pending',
    CANCELLED: 'cancelled'
};

/**
 * handles creation of payment instrument If the information is valid
 * razorpay payment instrument is created
 * @param {dw.order.Basket} basket Current users's basket
 * @param {string} paymentMethodID Current users's basket
 * @return {Object} returns an error object
 */
function Handle(basket, paymentMethodID) {
    var result = {};
    result.error = false;
    var method = paymentMethodID || 'RAZORPAY';
    try {
        if (basket && basket.totalGrossPrice > 0) {
            result = razorpayHelpers.createPaymentInstrument(basket, method, false);
        } else {
            result.error = true;
            result.errorMessage = Resource.msg('error.order.total.or.basket', 'checkout', null);
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
        result.errorMessage = error.message;
    }
    return result;
}

/**
 * Authorizes a payment using a credit card. Customizations may use other processors and custom
 *      logic to authorize credit card payment.
 * @param {number} orderNumber - The current order's number
 * @param {dw.order.OrderPaymentInstrument} paymentInstrument -  The payment instrument to authorize
 * @param {dw.order.PaymentProcessor} paymentProcessor -  The payment processor of the current
 *      payment method
 * @return {Object} returns an error object
 */
/* eslint-disable */
function Authorize(orderNumber, paymentInstrument, paymentProcessor) {
    var serverErrors = [];
    var fieldErrors = {};
    var error = false; // eslint-disable-line
    try {
        Transaction.wrap(function () {
            var PaymentTransaction = require('dw/order/PaymentTransaction');
            var paymentTransaction = paymentInstrument.getPaymentTransaction();
            if (paymentTransaction) {
                paymentTransaction.setTransactionID(orderNumber.toString());
                paymentTransaction.setPaymentProcessor(paymentProcessor);
                paymentTransaction.setType(PaymentTransaction.TYPE_CAPTURE);
            }
        });
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        error = true; // eslint-disable-line
        serverErrors.push(
            Resource.msg('error.technical', 'checkout', null)
        );
    }
    return { fieldErrors: fieldErrors, serverErrors: serverErrors, error: error };
}
/* eslint-enable */
/**
 * process the request coming from to the the common callback url for the payment gatways
 * @param {number} OrderNo - The current order's number
 * @param {dw.order.PaymentInstrument} paymentInstrument -  The payment instrument to authorize
 * @param {dw.order.PaymentProcessor} paymentProcessor -  The payment processor of the current
 *      payment method
 * @param {Object} parametermap The payment processor of the current
 * @param {dw.order.order} order -  The payment processor of the current
 * @return {Object} returns an error object
 */
function ProcessRequest(
    OrderNo,
    paymentInstrument,
    paymentProcessor,
    parametermap,
    order
) {
    var razorPayHelpers = require('*/cartridge/scripts/helpers/razorpayHelpers');
    var Site = require('dw/system/Site');
    var result = {};
    result.error = false;
    var errorMetadata;
    // eslint-disable-next-line no-redeclare
    var parametermaps = parametermap;
    var errorVal = parametermaps.get('error[code]');

    var errormeta = parametermaps.get('error[metadata]');
    if (!errormeta.empty) {
        errormeta = parametermaps.get('error[metadata]').values[0];
        errorMetadata = JSON.parse(errormeta);
    }
    var errorDesc = parametermaps.get('error[description]');
    var errorReason = parametermaps.get('error[resaon]');
    var razorPayPaymentId;
    session.privacy.razorPayOrderId = parametermaps.razorpay_order_id.value;
    var secretKey = Site.getCurrent().getCustomPreferenceValue('razorpaySecretKey');
    var failureResponseSaveResult;
    var signatureFailureResult;
    try {
        if (!empty(parametermaps) && session.privacy.razorPayOrderId && secretKey) {
            var updateorderDetails;
            if (!errorVal.empty || !errormeta.empty || !errorDesc.empty || !errorReason.empty) {
                updateorderDetails = razorpayHelpers.updateDetails(order, errorMetadata.payment_id);
                if (updateorderDetails.error) {
                    result.errorMessage = Resource.msg('error.unabletosaveresponse', 'checkout', null);
                }
                failureResponseSaveResult = razorPayHelpers.saveRazorpayFailureResponse(order, updateorderDetails.paymentDetails);
                if (failureResponseSaveResult.error) {
                    result.errorMessage = Resource.msg('error.unabletosavefailureresponse', 'checkout', null);
                }
                result.error = true;
                result.errorMsg = 'payment Failed.Please Try Again';
                return result;
            }
            var verificationResult = razorPayHelpers.verifySignature(parametermaps.razorpay_signature.stringValue, parametermaps.razorpay_payment_id, session.privacy.razorPayOrderId, secretKey);
            if (!verificationResult) {
                // saves Razorpay response attributes.
                updateorderDetails = razorpayHelpers.updateDetails(order, razorPayPaymentId);
                if (updateorderDetails.error) {
                    result.errorMessage = Resource.msg('error.unabletosaveresponse', 'checkout', null);
                }
                signatureFailureResult = razorPayHelpers.saveRazorpaySignatureFailure(order);
                if (signatureFailureResult.error) {
                    result.error = true;
                    result.errorMessage = Resource.msg('error.technical', 'checkout', null);
                }
                result.error = true;
            } else if (verificationResult) {
                updateorderDetails = razorpayHelpers.updateDetails(order, parametermaps.razorpay_payment_id);
                if (updateorderDetails.error) {
                    result.errorMessage = Resource.msg('error.unabletosaveresponse', 'checkout', null);
                }
            } else {
                result.error = true;
            }
        } else {
            result.error = true;
            result.errorMessage = Resource.msg('error.requesterror', 'checkout', null);
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        return { error: true };
    }
    return result;
}
/**
 * refund the amount associated with the payment instrument
 * @param {Object} order users's  order
 * @param {Object} paymentInstrument razorpaypaymentinstrument
 * @param {Object} refundAmount paymentinstrument refundAmount
 * @return {Object} returns an error object
 */
function Refund(order, paymentInstrument, refundAmount) {
    var OrderData;
    var response;
    try {
        response = razorpayHelpers.getRazorpayPaymentId(order);
        if (response.id) {
            OrderData = razorpayHelpers.prepareRazorpayRefundObject(order, refundAmount);
        } else {
            Logger.error('Failed to prepare Razorpay Refund payload for Order: ' + order.orderNo);
            return { error: true };
        }
    } catch (e) {
        Logger.error('Failed to prepare Razorpay Refund payload for Order: ' + order.orderNo);
        return { error: true };
    }
    if (OrderData) {
        try {
            response = razorpayHelpers.createRazorpayRefundOrder(OrderData);
            commonHelpers.addOrderNotes(order, 'RazorPay Refund Object', JSON.stringify(response));
        } catch (errorDetails) {
            Logger.error('Failed to make Razorpay Refund for Order: ' + order.orderNo + ' Error: ' + errorDetails);
            return { error: true };
        }
        // commonHelpers.addOrderNotes(order, 'Refund Order Status', JSON.stringify(response));
        var paymentInstruments = order.getPaymentInstruments('RAZORPAY')[0];
        if (response.id !== '') {
            var Money = require('dw/value/Money');
            var amount = new Money(response.amount, order.getCurrencyCode());
            Transaction.wrap(function () {
                order.custom.razorpayRefundId = response.id;
                order.custom.refundStatus = 'refund ' + response.status;
                order.custom.refundAmount = amount.divide(100.0);
                if (response.status === razorpayConstants.PROCESSED) {
                    paymentInstruments.custom.razorpayTransactionStatus = razorpayConstants.REFUNDED;
                }
            });
        }
    }
    return { error: false };
}

exports.Handle = Handle;
exports.Authorize = Authorize;
exports.ProcessRequest = ProcessRequest;
exports.refund = Refund;
