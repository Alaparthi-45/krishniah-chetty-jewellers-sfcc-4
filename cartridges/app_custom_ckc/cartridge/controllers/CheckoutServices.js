'use strict';

/**
 * @namespace CheckoutServices
 * Extends base CheckoutServices controller to add PAN visibility logic
 */

var server = require('server');
server.extend(module.superModule);

var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');

/**
 * CheckoutServices-Get : Append PAN visibility logic to the response
 */
server.append('Get', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var Resource = require('dw/web/Resource');
    var paymentsHelper = require('*/cartridge/scripts/helpers/paymentsHelper');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        return next();
    }

    var viewData = res.getViewData();
    viewData.customer = viewData.customer || {};
    var billingAddress = currentBasket.billingAddress;

    // Detect missing shipping address on any shipment (multi-ship aware)
    var hasMissingShippingAddress = false;
    if (currentBasket.shipments && !currentBasket.shipments.empty) {
        var shipmentIterator = currentBasket.shipments.iterator();
        while (shipmentIterator.hasNext()) {
            var shipment = shipmentIterator.next();
            if (shipment && !shipment.shippingAddress) {
                hasMissingShippingAddress = true;
                break;
            }
        }
    }

    if (COHelpers.hasUnavailableProducts(currentBasket)) {
        viewData.error = true;
        viewData.message = Resource.msg(
            'error.message.products.unavailable',
            'checkout',
            'Some items in your cart are unavailable. Please remove them to proceed.'
        );
        return next();
    }

    // Check for non-serviceable items
    var hasNonServiceableItems = COHelpers.validateServiceability(currentBasket);

    if (hasNonServiceableItems) {
        viewData.error = true;
        viewData.message = Resource.msg('label.non.serviceable.products', 'common', null);
        return next();
    }

    if (hasMissingShippingAddress && !billingAddress) {
        viewData.error = true;
        viewData.shippingAddressMissing = true;
        viewData.billingAddressMissing = true;
        viewData.message = Resource.msg(
            'error.message.shippingbilling.missing',
            'checkout',
            'Please fill shipping and billing before proceeding'
        );
        res.setViewData(viewData);
        return next();
    }

    if (!viewData.error && !billingAddress) {
        viewData.error = true;
        viewData.message = Resource.msg(
            'error.message.billingaddress.missing',
            'checkout',
            'Billing address is missing. Please provide a billing address to proceed.'
        );
        res.setViewData(viewData);
        return next();
    }

    var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');
    if (!viewData.error && currentBasket) {
        if (usingMultiShipping === true && COHelpers.isMultiShippingToDifferentCountries(currentBasket)) {
            viewData.error = true;
            viewData.message = Resource.msg(
                'error.message.multiship.multiplecountries',
                'checkout',
                'Multi shipping to multiple countries is not allowed.'
            );
        }
    }

    if (!viewData.error) {
        var shipmentCount = currentBasket.shipments.getLength ? currentBasket.shipments.getLength() : currentBasket.shipments.length;
        if (shipmentCount > 5) {
            viewData.error = true;
            viewData.message = Resource.msg(
                'error.message.shipments.limit',
                'checkout',
                'A maximum of 5 shipments is allowed.'
            );
            res.setViewData(viewData);
            return next();
        }
    }

    var flags = paymentsHelper.getCheckoutFlags(currentBasket);

    if (!viewData.error && flags.nonIndiaShippingRestrited) {
        viewData.error = true;
        viewData.message = Resource.msg('error.non.india.shipping.restricted', 'cart', null);
        return next();
    }

    viewData.customer.showPanForm = flags.showPanForm;
    viewData.customer.showGstnForm = flags.showGstnForm;
    viewData.customer.enableCOD = flags.enableCOD;
    viewData.customer.showCOD = flags.showCOD;

    res.setViewData(viewData);

    return next();
});

/**
 * CheckoutServices-UpdateCODCharge : Apply/remove COD charge when payment option changes.
 */
server.post(
    'UpdateCODCharge',
    server.middleware.https,
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var BasketMgr = require('dw/order/BasketMgr');
        var Transaction = require('dw/system/Transaction');
        var URLUtils = require('dw/web/URLUtils');

        var paymentsHelper = require('*/cartridge/scripts/helpers/paymentsHelper');
        var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

        var currentBasket = BasketMgr.getCurrentBasket();
        if (!currentBasket) {
            res.json({
                error: true,
                cartError: true,
                redirectUrl: URLUtils.url('Cart-Show').toString()
            });
            return next();
        }

        var paymentOption = req.form && req.form.paymentOption ? String(req.form.paymentOption) : '';
        var apply = paymentOption === 'COD';

        Transaction.wrap(function () {
            if (apply) {
                paymentsHelper.applyCodCharge(currentBasket);
            } else {
                paymentsHelper.removeCodCharge(currentBasket);
            }
            basketCalculationHelpers.calculateTotals(currentBasket);
        });

        var productPriceHelpersLocal = require('*/cartridge/scripts/helpers/productPriceHelpers');
        var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
        var totalGrossPrice = currentBasket.totalGrossPrice;
        var grandTotalNumeric = (totalGrossPrice && totalGrossPrice.value > 0)
            ? productPriceHelpersLocal.roundToNearest10(totalGrossPrice).value
            : 0;

        var roundedMoney = (totalGrossPrice && totalGrossPrice.value > 0)
            ? productPriceHelpersLocal.roundToNearest10(totalGrossPrice)
            : new dw.value.Money(0, currentBasket.currencyCode);

        var grandTotalFormatted = moneyHelpers.formatMoney(roundedMoney);

        res.json({
            error: false,
            grandTotalNumeric: grandTotalNumeric,
            grandTotal: grandTotalFormatted,
            prepaidVoucherApplied: !!(currentBasket.custom && currentBasket.custom.prepaidVoucherApplied)
        });

        return next();
    }
);

/**
 * PlaceZeroAmountOrderPrepaidVoucher : Place order when total is 0, fully paid by prepaid gift voucher
 */
server.post('PlaceZeroAmountOrderPrepaidVoucher', server.middleware.https, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var Resource = require('dw/web/Resource');
    var Transaction = require('dw/system/Transaction');
    var URLUtils = require('dw/web/URLUtils');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var hooksHelper = require('*/cartridge/scripts/helpers/hooks');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var validationHelpers = require('*/cartridge/scripts/helpers/basketValidationHelpers');
    var OrderMgr = require('dw/order/OrderMgr');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.json({
            error: true,
            cartError: true,
            fieldErrors: [],
            serverErrors: [],
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    var totalGrossPrice = currentBasket.totalGrossPrice;
    var roundedTotalGrossPrice = productPriceHelpers.roundToNearest10(totalGrossPrice);

    if (roundedTotalGrossPrice.value > 0) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.technical', 'checkout', null)
        });
        return next();
    }

    if (!currentBasket.custom.prepaidVoucherApplied) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.technical', 'checkout', null)
        });
        return next();
    }

    var validatedProducts = validationHelpers.validateProducts(currentBasket);
    if (validatedProducts.error) {
        res.json({
            error: true,
            cartError: true,
            fieldErrors: [],
            serverErrors: [],
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    if (currentBasket.defaultShipment.shippingAddress === null) {
        res.json({
            error: true,
            errorStage: {
                stage: 'shipping',
                step: 'address'
            },
            errorMessage: Resource.msg('error.no.shipping.address', 'checkout', null)
        });
        return next();
    }

    if (!currentBasket.billingAddress) {
        res.json({
            error: true,
            errorStage: {
                stage: 'payment',
                step: 'billingAddress'
            },
            errorMessage: Resource.msg('error.no.billing.address', 'checkout', null)
        });
        return next();
    }

    Transaction.wrap(function () {
        if (COHelpers.createRoundOffAdjustment) {
            COHelpers.createRoundOffAdjustment(currentBasket);
        }
        basketCalculationHelpers.calculateTotals(currentBasket);
    });

    var order = COHelpers.createOrder(currentBasket);
    if (!order) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.technical', 'checkout', null)
        });
        return next();
    }

    if (order.paymentInstruments.length > 0) {
        var handlePaymentResult = COHelpers.handlePayments(order, order.orderNo);
        if (handlePaymentResult.error) {
            res.json({
                error: true,
                errorMessage: Resource.msg('error.technical', 'checkout', null)
            });
            return next();
        }
    } else {
        Transaction.wrap(function () {
            var Money = require('dw/value/Money');
            var paymentInstrument = order.createPaymentInstrument('PREPAID_GIFT_VOUCHER', new Money(0.0, order.currencyCode));
            paymentInstrument.paymentTransaction.setTransactionID(order.orderNo);
        });
    }

    var fraudDetectionStatus = hooksHelper('app.fraud.detection', 'fraudDetection', currentBasket, require('*/cartridge/scripts/hooks/fraudDetection').fraudDetection);
    if (fraudDetectionStatus.status === 'fail') {
        Transaction.wrap(function () { OrderMgr.failOrder(order, true); });

        // Send payment failure email
        var Logger = require('dw/system/Logger');
        if (order && order.customerEmail) {
            try {
                var orderEmailHelper = require('*/cartridge/scripts/helpers/orderEmailHelper');
                orderEmailHelper.sendPaymentFailureEmail(order);
            } catch (e) {
                Logger.error('Failed to send payment failure email for order {0}: {1}', order.orderNo || 'unknown', e.message);
            }
        }

        req.session.privacyCache.set('fraudDetectionStatus', true);
        res.json({
            error: true,
            cartError: true,
            redirectUrl: URLUtils.url('Error-ErrorCode', 'err', '01').toString(),
            errorMessage: Resource.msg('error.technical', 'checkout', null)
        });
        return next();
    }

    var placeOrderResult = COHelpers.placeOrder(order, fraudDetectionStatus);
    if (placeOrderResult.error) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.technical', 'checkout', null)
        });
        return next();
    }

    COHelpers.sendConfirmationEmail(order);

    delete session.custom.termsAccepted;

    res.json({
        error: false,
        orderID: order.orderNo,
        orderToken: order.orderToken,
        continueUrl: URLUtils.url('RazorpayOrder-Confirm', 'orderID', order.orderNo, 'orderToken', order.orderToken).toString()
    });

    return next();
});

module.exports = server.exports();
