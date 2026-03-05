/* eslint-disable */
'use strict';

const OrderMgr = require('dw/order/OrderMgr');
const Order = require('dw/order/Order');
const Logger = require('dw/system/Logger');
const Transaction = require('dw/system/Transaction');
const Mail = require('dw/net/Mail');
const commonHelpers = require('int_razorpay/cartridge/scripts/helpers/commonHelpers');
const razorpayHelper = require('*/cartridge/scripts/helpers/razorpayHelpers');

// const variable
const RAZORPAY_PAYMENT_CAPTURED = 'captured';
const RAZORPAY_PAYMENT_CREATED = 'created';
const RAZORPAY_PAYMENT_REFUNDED = 'refunded';

/**
 * @description send the email
 * @param {string} ordersList orders
 * @param {string} to to email address
 * @param {string} from from email address
 */
function sendEmail(ordersList, to, from) {
    var email = new Mail();
    email.addTo(to);
    email.setSubject('Order! order status pending from razorpay end!');
    email.setFrom(from);
    email.setContent(ordersList);
    email.send();
}

/**
 * @description fetch last payment status from razorpay end
 * @param {string} razorpayPaymentStatus params
 * @return {string} razorpayPaymentStatus params
 */
function razorpayLastStatus(razorpayPaymentStatus) {
    const lastPaymentTransaction = JSON.parse(razorpayPaymentStatus.serviceResults.object.text);
    const paymentItems = lastPaymentTransaction.items.length ? lastPaymentTransaction.items : '';

    // Find the last captured payment item
    const capturedPaymentItem = paymentItems.length > 0 ? paymentItems.find((item) => item.status === 'captured') : '';

    // If no captured item is found, return the last item in the array
    return capturedPaymentItem || paymentItems[paymentItems.length - 1];
}

/**
 * @description refund for the failed and created status
 * @param {dw.order.Order} order - The order object to be placed
 */
// eslint-disable-functions/no-shadow
function unredeemPaymentOptions(order) {
    const redemptionHelpers = require('*/cartridge/scripts/helpers/redemptionHelper');

    if (order.paymentInstruments.length > 0) {
        const paymentOptions = order.paymentInstruments.toArray().filter(paymentInstrument =>
            !!require('*/cartridge/scripts/index').safeGetProp(paymentInstrument.custom, 'edeemed', false)
        );
        if (paymentOptions.length > 0) {
            const result = redemptionHelpers.unRedeemRedeemedGiftCert(order);
            if (result.isPaymentOptionsReversed) {
                Transaction.wrap(() => {
                    order.custom.isPaymentRefunded = true;
                });
            }
        }
    }
}

//eslint-enable-functions/no-shadow
/**
 * @description failed order
 * @param {Object} order Order
 * @param {Object} razorpayPaymentStatus razorpay payment status
 * @param {string} errorMessage - string
 */
function failOrder(order, razorpayPaymentStatus) {
    var RazorPay = require('*/cartridge/scripts/hooks/payment/processor/RazorPay');

    unredeemPaymentOptions(order);
    if (razorpayPaymentStatus.serviceResults && razorpayPaymentStatus.serviceResults.object && !empty(razorpayPaymentStatus.serviceResults.object.text)) {
        var razorpayStatus = razorpayLastStatus(razorpayPaymentStatus);
        if (razorpayStatus && razorpayStatus.status === RAZORPAY_PAYMENT_CAPTURED) {
            var refundAmount = razorpayStatus.amount;
            RazorPay.refund(order, order.paymentInstruments, refundAmount);
        }
    }
    if (order.status.value !== Order.ORDER_STATUS_FAILED) {
        Transaction.wrap(function () {
            OrderMgr.failOrder(order, false);
            order.addNote('Order Failed by job', 'Order Failed By Job');
        });
    }
}
/**
 * @param {dw.order.Order} order - The order object to be placed
 * @returns {boolean} true if RazorPay payment instrument exists, false otherwise
 */
function checkIfRazorPayExists(order) {
    return order.paymentInstruments.toArray().some(function (paymentInstrument) {
        return paymentInstrument.paymentMethod === 'RAZORPAY';
    });
}
/**
 * @description Checks if the order was cancelled by the customer.
 * @param {dw.order.Order} order - The order object to be checked.
 * @return {boolean} True if the order was cancelled by the customer, false otherwise.
 */
var isCustomerCancelledOrder = function (order) {
    if (order && 'orderCancelledByCustomer' in order.custom && order.custom.orderCancelledByCustomer) {
        return true;
    }
    return false;
}

/**
 * @description Processes an order based on the Razorpay payment status.
 * @param {dw.order.Order} order - The order object to be processed.
 * @param {Object} razorpayPaymentInstrument - The Razorpay payment instrument.
 * @param {Object} razorpayLastPaymentStatus - The last payment status from Razorpay.
 * @param {string} processingOrderList - A list of order numbers that were processed.
 * @param {Object} razorpayPaymentStatus - The payment status from Razorpay.
 */
function processOrder(order, razorpayPaymentInstrument, razorpayLastPaymentStatus, processingOrderList, razorpayPaymentStatus) {
    Transaction.wrap(function () {
        razorpayPaymentInstrument.custom.razorpayTransactionStatus = razorpayLastPaymentStatus.status;
        razorpayPaymentInstrument.custom.razorPayPaymentId = razorpayLastPaymentStatus.id;
    });
    if (razorpayLastPaymentStatus.status === RAZORPAY_PAYMENT_CAPTURED) {
        // Just in case payment captured and sfcc did not receive the correct payment id from razorpay. Extra layer to save the captured payment id
        Transaction.wrap(function () {
            order.custom.razorPayPaymentId = razorpayLastPaymentStatus.id;
        });
    } else if (razorpayLastPaymentStatus.status === RAZORPAY_PAYMENT_CREATED) {
        processingOrderList += order.orderNo + ' ';
    } else if (razorpayLastPaymentStatus.status === RAZORPAY_PAYMENT_REFUNDED) {
        Transaction.wrap(function () {
            order.custom.RefundStatus = razorpayLastPaymentStatus.entity + ' ' + razorpayLastPaymentStatus.status;
            razorpayPaymentInstrument.custom.razorpayTransactionStatus = 'refunded';
        });
        unredeemPaymentOptions(order);
        Transaction.wrap(function () {
            order.addNote('Unable to Reorder', 'Reason: Order is already refunded');
        });
    } else {
        failOrder(order, razorpayPaymentStatus);
        Transaction.wrap(function () {
            order.addNote('Unable to Reorder', 'Reason: Payment is not captured for this order');
        });
    }
}
/**
 * @description Gets the Razorpay payment status for an order.
 * @param {dw.order.Order} order - The order object to get the payment status for.
 * @return {Object} The Razorpay payment status.
 */
// function getRazorpayPaymentStatus(order) {
//     var razorpayPaymentStatus = { error: true };
//     var razorpayOrderId = order.getPaymentInstruments('RAZORPAY')[0].custom.razorPayOrderNo;
//     return order && !empty(razorpayOrderId) ? razorpayHelper.getpaymentStatus(razorpayOrderId) : razorpayPaymentStatus;
// }
/**
 * @description Gets the last Razorpay payment status for an order.
 * @param {Object} razorpayPaymentStatus - The payment status from Razorpay.
 * @return {Object} The last payment status from Razorpay.
 */
function getRazorpayLastPaymentStatus(razorpayPaymentStatus, order) {
    if (razorpayPaymentStatus && razorpayPaymentStatus.serviceResults && !empty(razorpayPaymentStatus.serviceResults.object) && razorpayPaymentStatus.serviceResults.object.text.length > 0) {
        commonHelpers.addOrderNotes(order, 'Razorpay Payment Status', JSON.stringify(razorpayPaymentStatus.serviceResults.object));
        return razorpayLastStatus(razorpayPaymentStatus);
    }
    return null;
}
/**
 * @description refund for the failed and created status
 * @param {string} params params
 */
function run(params) {
    Logger.info('***** Job Started *****');
    const utilHelpers = require('*/cartridge/scripts/helpers/utilHelpers');
    const collections = require('*/cartridge/scripts/util/collections');
    var processingOrderList = '';

    try {
        const orderPriorToMinutes = params.orderPriorToMinutes;
        const orderFromDays = params.orderFromDays;
        var date = utilHelpers.subtractMinutes(orderPriorToMinutes);
        var orderFromDate = utilHelpers.datesFrom(orderFromDays);
        var OrderList = OrderMgr.searchOrders('status = {0} AND creationDate < {2} AND creationDate > {3} AND custom.orderCancelledByCustomer = {4} AND custom.RefundStatus = {5} OR (status = {1} AND creationDate < {2} AND creationDate > {3} AND custom.RefundStatus = {5} AND custom.orderCancelledByCustomer = {4})',
            null,
            Order.ORDER_STATUS_FAILED,
            Order.ORDER_STATUS_CANCELLED,
            date,
            orderFromDate,
            true,
            null,
        );

        while (OrderList.hasNext()) {
            var order = OrderList.next();
            var razorpayPaymentStatus;
            var razorpayLastPaymentStatus;
            Logger.info('refundPayment.js : Order processing ID: {0}', order.orderNo);
            var razorpayPayment = checkIfRazorPayExists(order);
            if (razorpayPayment) {
                let razorpayPaymentInstrument = collections.find(order.paymentInstruments, function (paymentInstrument) {
                    return paymentInstrument.paymentMethod === 'RAZORPAY' ? paymentInstrument : '';
                });
                if (razorpayPaymentInstrument.custom.razorpayTransactionStatus !== RAZORPAY_PAYMENT_REFUNDED) {
                    razorpayPaymentStatus = razorpayPaymentInstrument.custom.razorPayOrderNo ? razorpayHelper.getpaymentStatus(razorpayPaymentInstrument.custom.razorPayOrderNo) : null;
                    if (razorpayPaymentStatus && !razorpayPaymentStatus.error) {
                        razorpayLastPaymentStatus = getRazorpayLastPaymentStatus(razorpayPaymentStatus, order);
                        if (razorpayLastPaymentStatus) {
                            if (razorpayLastPaymentStatus.status === RAZORPAY_PAYMENT_CAPTURED && isCustomerCancelledOrder(order)) {
                                var RazorPay = require('*/cartridge/scripts/hooks/payment/processor/RazorPay');
                                var refundAmount = razorpayLastPaymentStatus.amount;
                                RazorPay.refund(order, order.paymentInstruments, refundAmount,);
                            } else {
                                processOrder(order, razorpayPaymentInstrument, razorpayLastPaymentStatus, processingOrderList, razorpayPaymentStatus);
                            }
                        } else {
                            failOrder(order, razorpayPaymentStatus);
                            Transaction.wrap(function () {
                                order.addNote('Unable to Reorder', 'Reason: Payment is not captured for this order');
                            });
                        }
                    } else {
                        failOrder(order, razorpayPaymentStatus);
                        Transaction.wrap(function () {
                            order.addNote('Unable to Reorder', 'Reason: There is no payment done for this order');
                        });
                    }
                }
            }
        }
        OrderList.close();
    } catch (error) {
        Logger.error('refundPayment.js : error in script {0}', error);
    }

    if (processingOrderList) {
        sendEmail(processingOrderList, params.toEmail, params.fromEmail);
    }

    Logger.info('***** Job End *****');
}

module.exports.run = run;
