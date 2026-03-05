'use strict';

/**
 * Server-side script for handling RazorPay payment callbacks and popup dismissals.
 */
const server = require('server');
const URLUtils = require('dw/web/URLUtils');
const Transaction = require('dw/system/Transaction');
const Logger = require('dw/system/Logger');
const OrderMgr = require('dw/order/OrderMgr');
const COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
const redemptionHelpers = require('*/cartridge/scripts/helpers/redemptionHelper');

/**
 * Handles the RazorPay payment callback.
 *
 * @param {Object} req - The request object.
 * @param {Object} res - The response object.
 * @param {Function} next - The next function in the middleware chain.
 */

server.post('HandleCallBack', function (req, res, next) {
    var Resource = require('dw/web/Resource');
    var commonHelper = require('*/cartridge/scripts/commonHelper');
    var handlePaymentResult;
    var Order = require('dw/order/Order');
    var order = null;

    if (session.privacy.currentOrderId && session.privacy.currentOrderToken) {
        order = OrderMgr.getOrder(session.privacy.currentOrderId, session.privacy.currentOrderToken);
    }

    if (order === null || order.status === Order.ORDER_STATUS_NEW) {
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }
    if (request.httpParameterMap.length === 0) {
        res.redirect(URLUtils.https('Checkout-Begin', 'stage', 'payment', 'PlaceOrderError', 'no request paramaeter'));
        return next();
    }
    try {
        var processRequestResult = commonHelper.razorpayPaymentRequest(request.httpParameterMap, order);
        if (processRequestResult && processRequestResult.error === false) {
            handlePaymentResult = COHelpers.handlePayments(order, order.orderNo);
            if (handlePaymentResult.error) {
                Logger.warn('unable to set some processors on orderNo' + order.orderNo);
            }
            var placeOrderResult = COHelpers.placeOrder(order, {});
            if (placeOrderResult.error) {
                redemptionHelpers.clearBasketPaymentInstrument();
                Transaction.wrap(function () {
                    OrderMgr.failOrder(order, true);
                    order.addNote('An error occured while placing order', order.getStatus().displayValue);
                });
                res.redirect(URLUtils.https('Checkout-Begin', 'stage', 'payment', 'PlaceOrderError', Resource.msg('error.technical.paymentfailed', 'checkout', null)));
            } else {
                Transaction.wrap(function () {
                    order.addNote('Order Status', order.getStatus().displayValue);
                });
                // Send order confirmation email
                COHelpers.sendConfirmationEmail(order, req.locale.id);
                // Send SMS and WhatsApp notifications
                try {
                    var notificationIntegration = require('*/cartridge/scripts/helpers/notificationIntegration');
                    notificationIntegration.sendOrderConfirmationNotifications(order);
                } catch (notificationError) {
                    Logger.error('Error sending order notifications for {0}: {1}', order.orderNo, notificationError.message);
                }
            }
            if (req.querystring.isInspectionBill && req.querystring.isInspectionBill === 'true') {
                res.redirect(URLUtils.https('Account-CreateInspectionOrderConfirmation', 'orderID', session.privacy.currentOrderId, 'orderToken', session.privacy.currentOrderToken));
            } else if (req.querystring.isAstraloger && req.querystring.isAstraloger === 'true') {
                res.redirect(URLUtils.https('AstralAppointment-CreateAstralogerOrderConfirmation', 'orderID', session.privacy.currentOrderId, 'orderToken', session.privacy.currentOrderToken));
            } else if (req.querystring.isEarPiercing && req.querystring.isEarPiercing === 'true') {
                res.redirect(URLUtils.https('EarPiercingAppointment-CreateEarPiercingOrderConfirmation', 'orderID', session.privacy.currentOrderId, 'orderToken', session.privacy.currentOrderToken));
            } else if (req.querystring.isRPPPayment && req.querystring.isRPPPayment === 'true') {
                res.redirect(URLUtils.https('RateProtection-CreatePlanOrderConfirmation', 'orderID', session.privacy.currentOrderId, 'orderToken', session.privacy.currentOrderToken));
            } else if (req.querystring.isShowroomOrder && req.querystring.isShowroomOrder === 'true') {
                res.redirect(URLUtils.https('Account-Show', 'page', 'orders', 'orderID', session.privacy.currentOrderId, 'orderToken', session.privacy.currentOrderToken));
            } else {
                res.redirect(URLUtils.https('RazorpayOrder-Confirm', 'orderID', session.privacy.currentOrderId, 'orderToken', session.privacy.currentOrderToken));
            }
            delete session.custom.termsAccepted;
        } else {
            redemptionHelpers.clearBasketPaymentInstrument();
            res.redirect(URLUtils.https('Checkout-Begin', 'stage', 'payment', 'PlaceOrderError', processRequestResult.errorMsg ? processRequestResult.errorMsg : Resource.msg('error.technical.paymentfailed', 'checkout', null)));
        }
    } catch (error) {
        res.redirect(URLUtils.https('Checkout-Begin', 'stage', 'payment', 'PlaceOrderError', Resource.msg('error.technical', 'checkout', null)));
        Logger.error('Error:' + error.message + ':' + error.stack);
    }

    return next();
});
/**
 * Handles the RazorPay popup dismissal.
 *
 * @param {Object} req - The request object.
 * @param {Object} res - The response object.
 * @param {Function} next - The next function in the middleware chain.
 */
server.post('OnRazorPayPopUpDismissal', function (req, res, next) {
    var notificationIntegration = require('*/cartridge/scripts/helpers/notificationIntegration');
    var Resource = require('dw/web/Resource');
    var orderIdToFail = session.privacy.currentOrderId;
    if (!orderIdToFail) {
        res.json({ error: false });
        return next();
    }
    var order = OrderMgr.searchOrder('orderNo = {0}', orderIdToFail);
    if (!order) {
        order = OrderMgr.getOrder(orderIdToFail);
    }
    COHelpers.sendPaymentFailureEmail(order, req.locale.id, 'Payment processing failed');
    notificationIntegration.sendPaymentFailureNotifications(order);
    var Status = require('dw/system/Status');
    var rateProtectionHelper = require('*/cartridge/scripts/helpers/rateProtectionHelper.js');
    rateProtectionHelper.clearTemperoryBaskets();
    try {
        Transaction.wrap(function () {
            var FailOrderStatus = OrderMgr.failOrder(order, true);
            if (FailOrderStatus === Status.ERROR) {
                res.json({ error: true, errorMsg: Resource.msg('error.refresh', 'razorpay', null) });
                return;
            }
            res.json({ error: false });
        });
    } catch (error) {
        Logger.error('Error:' + error.message + ':' + error.stack);
    }
    return next();
});

module.exports = server.exports();
