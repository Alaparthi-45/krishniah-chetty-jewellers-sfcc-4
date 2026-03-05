'use strict';

var Transaction = require('dw/system/Transaction');
var OrderMgr = require('dw/order/OrderMgr');
var Order = require('dw/order/Order');
var Money = require('dw/value/Money');
var Logger = require('dw/system/Logger');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

/**
 * calculates non giftcert total
 * @param {string} lineItemCtnr local instance of currenbasket
 * @param {string}  methodToleave paymentMethod to skip
 * @returns {Object} subtracted total
 */
function calculateNonGiftCertificateAmount(lineItemCtnr, methodToleave) {
    var giftCertTotal = new Money(0.0, lineItemCtnr.currencyCode);
    var gcPaymentInstrs = lineItemCtnr.getPaymentInstruments();
    var iter = gcPaymentInstrs.iterator();
    var orderPI = null;
    var orderTotal;
    var result = { error: false };
    try {
        while (iter.hasNext()) {
            orderPI = iter.next();
            if (orderPI.paymentMethod !== methodToleave && orderPI.custom.redeemable !== false) {
                giftCertTotal = giftCertTotal.add(orderPI.getPaymentTransaction().getAmount());
            }
        }
        if (giftCertTotal) {
            orderTotal = lineItemCtnr.totalGrossPrice;
            return orderTotal.subtract(giftCertTotal);
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
    }
    return lineItemCtnr.totalGrossPrice;
}

/**
 * create PaymentInstrument for razorpay
 * @param {string} basket local instance of currenbasket
 * @param {string}  paymentType local instance of  paymentType
 * @returns {Object} a the partricualr preference
 */
function createPaymentInstrument(basket, paymentType) {
    var PaymentMgr = require('dw/order/PaymentMgr');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var paymentInstr = null;
    var result = { error: false };
    try {
        var skipRoundOff = false;
        var allLineItems = basket.getAllProductLineItems().iterator();
        while (allLineItems.hasNext()) {
            var lineItem = allLineItems.next();
            if ('serviceType' in lineItem.custom && (lineItem.custom.serviceType === 'RPPNewEnrollment' || lineItem.custom.serviceType === 'RPPInstallment' || lineItem.custom.serviceType === 'InspectionBillPayment')) {
                skipRoundOff = true;
                break;
            }
        }

        Transaction.wrap(function () {
            if (COHelpers.createRoundOffAdjustment && !skipRoundOff) {
                COHelpers.createRoundOffAdjustment(basket);
            }
        });
        var amount = calculateNonGiftCertificateAmount(basket, paymentType);
        var paymentProcessor = PaymentMgr.getPaymentMethod(paymentType).getPaymentProcessor();
        Transaction.wrap(function () {
            basket.removeAllPaymentInstruments();
            paymentInstr = basket.createPaymentInstrument(paymentType, amount);
            paymentInstr.paymentTransaction.setPaymentProcessor(paymentProcessor);
        });
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
        result.errorMessage = error.message;
    }
    return result;
}

/**
 * Saves a Razorpay order.
 *
 * @param {Object} orderbody - Order object.
 * @returns {Object} calling the service and get the values from razorpayServices.
 */
function getRazorPayDetails(orderbody) {
    var razorPayServices = require('*/cartridge/services/razorPayService');
    var widgetrazorpayService = razorPayServices.getRazorpayService('/orders/', 'POST');
    var text;
    var result = {};
    try {
        var resultObj = widgetrazorpayService.call(orderbody);
        var response = resultObj.object;
        if (resultObj.status === 'OK') {
            if (response.statusCode === 200) {
                text = response.text;
            } else {
                text = '';
            }
        } else {
            // Error handling
            return ('Razorpar : An error occured from web service with status :' + JSON.parse(resultObj.errorMessage).error.description);
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
    }
    return text;
}

/**
 * Saves a Razorpay order.
 *
 * @param {Object} order - Order object.
 * @returns {Object} Result of saving the order.
 */
function saveRazorpayOrder(order) {
    var resultObj = {};
    var result = {};
    var orderbody = {};
    result.error = false;
    try {
        if (order) {
            var skipRoundOff = false;
            if ('serviceType' in order.custom && (order.custom.serviceType === 'RPPNewEnrollment' || order.custom.serviceType === 'InspectionBillPayment')) {
                skipRoundOff = true;
            } else {
                var allLineItems = order.getAllProductLineItems().iterator();
                while (allLineItems.hasNext()) {
                    var lineItem = allLineItems.next();
                    if ('serviceType' in lineItem.custom && (lineItem.custom.serviceType === 'RPPInstallment' || lineItem.custom.serviceType === 'InspectionBillPayment')) {
                        skipRoundOff = true;
                        break;
                    }
                }
            }

            var amountVal = order.totalGrossPrice.value;
            if (!skipRoundOff) {
                var roundedAmount = productPriceHelpers.roundToNearest10(order.totalGrossPrice);
                amountVal = roundedAmount.value;
            }

            orderbody = {
                receipt: order.currentOrderNo,
                currency: order.currencyCode,
                amount: Math.round(amountVal * 100)
            };
        }
        resultObj = getRazorPayDetails(orderbody);
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
    }
    return resultObj;
}
/**
 * Verifies the signature from Razorpay response.
 *
 * @param {string} signature - Signature from Razorpay response.
 * @param {string} razorPayPaymentId - Razorpay payment ID.
 * @param {string} orderid - Order ID.
 * @param {string} secretKey - Secret key.
 * @returns {boolean} True if the signature is valid, false otherwise.
 */
function verifySignature(signature, razorPayPaymentId, orderid, secretKey) {
    var result = {};
    var Encoding = require('dw/crypto/Encoding');
    var Mac = require('dw/crypto/Mac');
    var mac = new Mac(Mac.HMAC_SHA_256);
    try {
        var sha = mac.digest(orderid + '|' + razorPayPaymentId, secretKey);
        var hmac = Encoding.toHex(sha);
        var razorpaySignature = signature;
        if (hmac === razorpaySignature) {
            return true;
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
    }
    return false;
}

/**
 * Gets the payment status from Razorpay.
 *
 * @param {string} orderNo - Order number.
 * @returns {Object} Payment status.
 */
function getpaymentStatus(orderNo) {
    var serviceGetPayment = require('*/cartridge/services/razorPayService');
    var result = {};
    result.error = false;
    try {
        if (orderNo) {
            var customObj = { orderNo: orderNo };
            var razorpayServiceResult = serviceGetPayment.getRazorpayService('/orders/' + orderNo + '/payments', 'GET');
            var serviceResult = razorpayServiceResult.call(customObj);
            if (serviceResult.ok && serviceResult.object) {
                result.serviceResults = serviceResult;
            } else {
                return ('Razorpay : An error occured from web service with status ' + result.errorMessage);
            }
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        result.error = true;
    }
    return result;
}

/**
 * Saves the order status in SFCC.
 *
 * @param {Object} order - Order object.
 * @param {Object} paymentDetails - Payment details.
 * @param {string} razorPayOrderNo - Razorpay order number.
 * @param {string} razorPayPaymentid - Razorpay payment ID.
 * @returns {Object} Result of saving the order status.
 */
function saveSfccOrderStatus(order, paymentDetails, razorPayOrderNo, razorPayPaymentid) {
    var result = { error: false };
    var lastPaymentTransaction;
    try {
        if (paymentDetails) {
            var saveOrdersDetails = JSON.parse(paymentDetails.serviceResults.object.text);
            if (!empty(saveOrdersDetails)) {
                var lastPaymentTransactionLength = saveOrdersDetails.items.length;
                if (lastPaymentTransactionLength > 0) { lastPaymentTransaction = saveOrdersDetails.items[lastPaymentTransactionLength - 1]; } else {
                    lastPaymentTransaction = saveOrdersDetails.items[0];
                }
            }
        }
        if (order) {
            var paymentInstrument = order.getPaymentInstruments('RAZORPAY')[0];
            if (paymentInstrument != null) {
                Transaction.wrap(function () {
                    paymentInstrument.custom.razorPayOrderNo = razorPayOrderNo;
                    paymentInstrument.custom.razorPayPaymentId = razorPayPaymentid;
                    paymentInstrument.custom.razorpayMethod = lastPaymentTransaction.method;
                    paymentInstrument.custom.razorpayTransactionStatus = lastPaymentTransaction.status;
                });
            }
            if (!lastPaymentTransaction.error_code) {
                Transaction.wrap(function () {
                    if (lastPaymentTransaction.status === 'captured') {
                        order.setPaymentStatus(Order.PAYMENT_STATUS_PAID);
                    }
                    if (lastPaymentTransaction.method === 'netbanking') {
                        paymentInstrument.custom.bankNameRazorpay = lastPaymentTransaction.bank;
                    }
                });
            }
        } else {
            Logger.error('Error: No order found');
            result.error = true;
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        return { error: true };
    }
    return result;
}

/**
 * Handles Razorpay failure response.
 *
 * @param {Object} order - Order object.
 * @param {Object} paymentDetails - Payment details.
 * @returns {Object} Result of handling the failure response.
 */
function saveRazorpayFailureResponse(order, paymentDetails) {
    var paymentInstruments = order.paymentInstruments;
    var paymentTransaction = null;
    var lastPaymentTransaction;
    if (!empty(paymentDetails.serviceResults.object.items)) {
        var lastPaymentTransactionLength = paymentDetails.serviceResults.object.items.length;
        if (lastPaymentTransactionLength > 0) { lastPaymentTransaction = paymentDetails.serviceResults.object.items[lastPaymentTransactionLength - 1]; } else {
            lastPaymentTransaction = paymentDetails.serviceResults.object.items[0];
        }
    }
    var result = {};
    result.error = false;
    if (paymentInstruments.length === 0) {
        Transaction.wrap(function () { OrderMgr.failOrder(order, true); });
    }
    paymentTransaction = order.getPaymentInstruments('RAZORPAY')[0].paymentTransaction;

    if (paymentTransaction !== null) {
        try {
            Transaction.wrap(function () {
                paymentTransaction.custom.razorpayFailOrderResponse = lastPaymentTransaction.error_reason;
                paymentTransaction.custom.errorStep = lastPaymentTransaction.error_step;
            });
        } catch (error) {
            Logger.error('Error:' + error.message + ':' + error.stack);
            result.error = true;
        }
    }
    return result;
}

/**
 * Handles signature failure.
 *
 * @param {Object} order - Order object.
 * @returns {Object} Result of handling the signature failure.
 */
function saveRazorpaySignatureFailure(order) {
    var paymentInstruments = order.paymentInstruments;
    var paymentTransaction = null;
    var result = { error: false };
    if (paymentInstruments.length === 0) {
        Transaction.wrap(function () { OrderMgr.failOrder(order, true); });
    }
    paymentTransaction = order.getPaymentInstruments('RAZORPAY')[0].paymentTransaction;
    if (paymentTransaction !== null) {
        try {
            Transaction.wrap(function () {
                paymentTransaction.custom.razorpayFailOrderResponse = 'Signature Failure';
            });
        } catch (error) {
            Logger.error('Error:' + error.message + ':' + error.stack);
            result.error = true;
        }
    }
    return result;
}

/**
 * Updates the order details.
 *
 * @param {Object} order - Order object.
 * @param {string} razorPayPaymentId - Razorpay payment ID.
 * @returns {Object} Result of updating the order details.
 */
function updateDetails(order, razorPayPaymentId) {
    var paymentDetails;
    var sfccOrderUpdateResult;
    var result = {};
    var Resource = require('dw/web/Resource');
    result.error = false;
    try {
        if (order) {
            paymentDetails = getpaymentStatus(session.privacy.razorPayOrderId);
            if (!paymentDetails.error) {
                sfccOrderUpdateResult = saveSfccOrderStatus(order, paymentDetails, session.privacy.razorPayOrderId, razorPayPaymentId);
                result.paymentDetails = paymentDetails;
                if (sfccOrderUpdateResult.error) {
                    result.error = true;
                    result.errorMessage = Resource.msg('error.technical', 'checkout', null);
                }
            } else {
                result.error = true;
                result.errorMessage = Resource.msg('error.technical', 'checkout', null);
                return result;
            }
        } else {
            result.error = true;
            result.errorMessage = Resource.msg('error.technical', 'checkout', null);
        }
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
        return { error: true };
    }
    return result;
}

/**
 *  prepareRazorpayRefundObject
 * @param {string} order local instance of order
 * @param {string} refundAmount refund amount
 * @returns {Object} a body
 */
function prepareRazorpayRefundObject(order, refundAmount) {
    var paymentInstrument = order.getPaymentInstruments('RAZORPAY')[0];
    var razorPayPaymentId = !empty(paymentInstrument.custom.razorPayPaymentId) ? paymentInstrument.custom.razorPayPaymentId : '';
    var amount = refundAmount && refundAmount.decimalValue >= 0 ? refundAmount.decimalValue * 100 : refundAmount;
    var postMessage = {
        postMessage: {
            amount: amount.toFixed(),
            receipt: order.orderNo,
            speed: 'optimum'
        },
        razorPayPaymentId: razorPayPaymentId
    };

    return postMessage;
}

/**
 * Creates a Razorpay refund for a given payment ID.
 *
 * @param {Object} orderData - Contains Razorpay payment and refund details.
 * @param {string} orderData.razorPayPaymentId - The Razorpay payment ID to be refunded.
 * @param {Object|string} orderData.postMessage - The payload sent in the refund API request.
 * @returns {Object} Refund response object.
 * @returns {string} [return.id] - Razorpay refund ID.
 * @returns {number} [return.amount] - Refunded amount in subunits.
 * @returns {string} [return.error] - Error message if refund fails.
 * @returns {string} [return.status] - Refund status (e.g., "processed", "pending").
 */
function createRazorpayRefundOrder(orderData) {
    var razorpayService = require('*/cartridge/services/razorPayService');
    var razorpayRefundResponse = razorpayService.getRazorpayService('/payments/' + orderData.razorPayPaymentId + '/refund', 'POST').call(orderData.postMessage);
    var responseData = razorpayRefundResponse.ok ? JSON.parse(razorpayRefundResponse.object.text) : razorpayRefundResponse.errorMessage;

    if (responseData.status === 'processed' || responseData.status === 'pending') {
        return {
            id: responseData.id,
            amount: responseData.amount,
            error: '',
            status: responseData.status
        };
    }
    Logger.error('Refund Error: ' + responseData);
    return {
        id: '',
        amount: 0,
        error: responseData
    };
}

/**
 * Check if redeem points are reversed
 * @param {dw.order.Order} order - order object
 * @returns {boolean} - true or false
 */
function checkRedeemReversed(order) {
    var redeemOptions;
    redeemOptions = order.paymentInstruments.toArray().filter(function (paymentInstrument) {
        var isRedeemed = require('*/cartridge/scripts/index').safeGetProp(paymentInstrument.custom, 'redeemed', false);
        if (isRedeemed) {
            isRedeemed = paymentInstrument && paymentInstrument.custom.redeemed ? paymentInstrument.custom.redeemed : '';
        }
        return (isRedeemed === false && paymentInstrument.paymentMethod !== 'RAZORPAY');
    });
    return (redeemOptions.length > 0);
}

/**
 *  getRazorpayPaymentId
 * @param {string} order local instance of currenbasket
 * @returns {Object} a the partricualr preference
 */
function getRazorpayPaymentId(order) {
    var RAZORPAY_PAYMENT_CAPTURED = 'captured';
    var RAZORPAY_PAYMENT_FAILED = 'failed';
    var RAZORPAY_PAYMENT_REFUNDED = 'refunded';
    var paymentInstrument = order.getPaymentInstruments('RAZORPAY')[0];
    var razorpayOrderId = !empty(paymentInstrument.custom.razorPayOrderNo) ? paymentInstrument.custom.razorPayOrderNo : '';
    var razorPayPaymentId = !empty(paymentInstrument.custom.razorPayPaymentId) ? paymentInstrument.custom.razorPayPaymentId : '';
    if (!razorpayOrderId) {
        return { id: '', error: 'Razorpay order id is empty' };
    }

    if (!razorPayPaymentId) {
        var razorpayService = require('*/cartridge/services/razorPayService');
        var razorpayPaymentStatusResponse = razorpayService.getRazorpayService(razorpayOrderId);
        var result = razorpayPaymentStatusResponse.call(razorpayOrderId);
        var response = result.object;
        if (result.status !== 'OK') {
            if (response.statusCode !== 200) {
                return ('Razorpar : An error occured from web service with status ' + result.errorMessage);
            }
        }
        var responseData = '';

        if (razorpayPaymentStatusResponse.ok) {
            responseData = JSON.parse(razorpayPaymentStatusResponse.getObject());

            for (var pi = 0; pi < responseData.items.length; pi += 1) {
                if ((responseData.items[pi].id) && responseData.items[pi].status === RAZORPAY_PAYMENT_CAPTURED) {
                    // eslint-disable-next-line no-loop-func
                    Transaction.wrap(function () {
                        paymentInstrument.custom.razorPayPaymentId = responseData.items[pi].id; // store the payment id if it is captured
                    });

                    return { id: responseData.items[pi].id, error: '' };
                } if ((responseData.items.length - 1) === pi) {
                    if ((responseData.items[pi].id) && responseData.items[pi].status === RAZORPAY_PAYMENT_REFUNDED) {
                        // eslint-disable-next-line no-loop-func
                        Transaction.wrap(function () {
                            paymentInstrument.custom.razorPayPaymentId = responseData.items[pi].id; // store the payment id if it is refunded
                        });
                        return { id: '', error: ('Razorpay payment was refunded') };
                    } if (responseData.items[pi].status === RAZORPAY_PAYMENT_FAILED) {
                        return { id: '', error: ('Razorpay payment was failed, order id' + razorpayOrderId + ', status: ' + responseData.items[pi].status + ', id: ' + responseData.items[pi].id) };
                    }
                    return { id: '', error: ('Razorpay payment is not captured' + razorpayOrderId + ', status: ' + responseData.items[pi].status + ', id: ' + responseData.items[pi].id) };
                }
            }

            if (responseData.count === 0 || order.totalGrossPrice.value === 0.0) {
                return { id: '', error: ('Razorpay payment id is empty or order total is zero, order id' + razorpayOrderId + ', count: ' + responseData.count) };
            }
        } else {
            responseData = razorpayPaymentStatusResponse.errorMessage;
            return { id: '', error: responseData };
        }
    } else {
        return { id: razorPayPaymentId, error: '' }; // The stored payment id should be a captured one
    }
    return '';
}

module.exports = {
    saveRazorpayOrder: saveRazorpayOrder,
    createPaymentInstrument: createPaymentInstrument,
    calculateNonGiftCertificateAmount: calculateNonGiftCertificateAmount,
    verifySignature: verifySignature,
    getpaymentStatus: getpaymentStatus,
    saveSfccOrderStatus: saveSfccOrderStatus,
    saveRazorpayFailureResponse: saveRazorpayFailureResponse,
    updateDetails: updateDetails,
    prepareRazorpayRefundObject: prepareRazorpayRefundObject,
    createRazorpayRefundOrder: createRazorpayRefundOrder,
    checkRedeemReversed: checkRedeemReversed,
    getRazorpayPaymentId: getRazorpayPaymentId,
    saveRazorpaySignatureFailure: saveRazorpaySignatureFailure
};
