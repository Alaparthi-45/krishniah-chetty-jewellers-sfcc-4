'use strict';

/**
 * COD Controller - Handles Cash on Delivery payment flow
 */
var paymentsHelper = require('*/cartridge/scripts/helpers/paymentsHelper');

var server = require('server');

/**
 * Initiates COD payment and places the order
 */
server.post('InitiatePayment', server.middleware.https, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var HookMgr = require('dw/system/HookMgr');
    var Logger = require('dw/system/Logger');
    var OrderMgr = require('dw/order/OrderMgr');
    var PaymentMgr = require('dw/order/PaymentMgr');
    var Resource = require('dw/web/Resource');
    var Transaction = require('dw/system/Transaction');
    var URLUtils = require('dw/web/URLUtils');

    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var validationHelpers = require('*/cartridge/scripts/helpers/basketValidationHelpers');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.json({
            error: true,
            errorMessage: Resource.msg('commonerrors.refreshpage', 'common', null),
            cartError: true
        });
        return next();
    }

    var validation = paymentsHelper.validateRequiredFields(req, currentBasket, {
        gstinNumber: req.form.gstinNumber
    });
    if (validation.error) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.required.fields.missing', 'checkout', null),
            checkboxChecked: validation.checkboxChecked,
            panOrForm60Validated: validation.panOrForm60Validated,
            gstnValidated: validation.gstnValidated,
            missing: validation.missing
        });
        return next();
    }

    var codAvailableForThisOrder = paymentsHelper.getCheckoutFlags(currentBasket).enableCOD;
    if (!codAvailableForThisOrder) {
        res.json({
            error: true,
            errorMessage: Resource.msg('order.not.applicable.for.cod', 'checkout', null)
        });
        return next();
    }

    // Validate basket
    var validatedProducts = validationHelpers.validateProducts(currentBasket);
    if (validatedProducts.error) {
        res.json({
            error: true,
            cartError: true,
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    // Calculate basket totals
    Transaction.wrap(function () {
        paymentsHelper.applyCodCharge(currentBasket);
        basketCalculationHelpers.calculateTotals(currentBasket);
    });

    try {
        // Get COD payment method and processor
        var paymentMethod = PaymentMgr.getPaymentMethod('COD');
        if (!paymentMethod || !paymentMethod.paymentProcessor) {
            throw new Error(Resource.msg('error.payment.processor.missing', 'checkout', null));
        }

        var processorId = paymentMethod.paymentProcessor.ID.toLowerCase();

        // Handle payment instrument creation via hook
        var processorHandle = HookMgr.callHook(
            'app.payment.processor.' + processorId,
            'Handle',
            currentBasket
        );

        if (processorHandle.error) {
            res.json({
                error: true,
                errorMessage: Resource.msg('error.technical', 'checkout', null)
            });
            return next();
        }

        // Create the order
        var order = COHelpers.createOrder(currentBasket);
        if (!order) {
            res.json({
                error: true,
                errorMessage: Resource.msg('error.technical', 'checkout', null)
            });
            return next();
        }

        // Store order info in session
        session.privacy.currentOrderId = order.orderNo;
        session.privacy.currentOrderToken = order.orderToken;

        // Handle payment authorization
        var handlePaymentResult = COHelpers.handlePayments(order, order.orderNo);
        if (handlePaymentResult.error) {
            Transaction.wrap(function () {
                OrderMgr.failOrder(order, true);
            });
            res.json({
                error: true,
                errorMessage: Resource.msg('error.technical', 'checkout', null)
            });
            return next();
        }

        // Place the order
        var placeOrderResult = COHelpers.placeOrder(order, {});
        if (placeOrderResult.error) {
            Transaction.wrap(function () {
                OrderMgr.failOrder(order, true);
            });
            res.json({
                error: true,
                errorMessage: Resource.msg('error.technical', 'checkout', null)
            });
            return next();
        }

        // Send order confirmation email
        COHelpers.sendConfirmationEmail(order, req.locale.id);

        delete session.custom.termsAccepted;

        // Success - redirect to order confirmation
        res.json({
            error: false,
            orderID: order.orderNo,
            orderToken: order.orderToken,
            continueUrl: URLUtils.url('RazorpayOrder-Confirm', 'orderID', order.orderNo, 'orderToken', order.orderToken).toString()
        });
    } catch (error) {
        Logger.warn('COD InitiatePayment Error: ' + error.message + ' | Stack: ' + error.stack);
        res.json({
            error: true,
            errorMessage: Resource.msg('error.technical', 'checkout', null)
        });
    }

    return next();
});

module.exports = server.exports();
