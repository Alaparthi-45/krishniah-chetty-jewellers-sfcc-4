'use strict';

var paymentsHelper = require('*/cartridge/scripts/helpers/paymentsHelper');
var Logger = require('dw/system/Logger');
/**
 * Initiates the payment process.
 *
 * @param {Object} req - The request object.
 * @param {Object} res - The response object.
 * @param {Function} next - The next function in the middleware chain.
 */

var server = require('server');
server.post('InitiatePayment', function (req, res, next) {
    var PaymentMgr = require('dw/order/PaymentMgr');
    var logger = Logger.getLogger('RazorPay', 'InitiatePayment');
    var Site = require('dw/system/Site');
    var HookMgr = require('dw/system/HookMgr');
    var Resource = require('dw/web/Resource');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var razorPayHelpers = require('*/cartridge/scripts/helpers/razorpayHelpers');
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentBasket();
    var order;
    var customerProfile = {};
    var razorPayOptionObject = {};
    var siteprefvalues = {};

    var validation = paymentsHelper.validateRequiredFields(req, currentBasket, {
        gstinNumber: req.form.gstinNumber
    });
    if (BasketMgr.getTemporaryBaskets().length > 0) {
        currentBasket = BasketMgr.getTemporaryBaskets()[0];
    }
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

    try {
        siteprefvalues = {
            secretKeyID: Site.getCurrent().getCustomPreferenceValue('razorpayKeyId'),
            name: Site.getCurrent().getCustomPreferenceValue('companyName'),
            description: Site.getCurrent().getCustomPreferenceValue('Description'),
            images: Site.getCurrent().getCustomPreferenceValue('razorpayImageUrl')
        };
        var fullName;
        var email;
        var phoneNo;
        var currentAddress;
        if (currentBasket && currentBasket.defaultShipment && currentBasket.defaultShipment.shippingAddress) {
            currentAddress = currentBasket.defaultShipment.shippingAddress;
            fullName = currentBasket && currentBasket.defaultShipment && currentAddress && currentAddress.fullName ? currentAddress.fullName : currentAddress.firstName ? currentAddress.firstName : ''; //eslint-disable-line
            email = currentBasket && currentBasket.customerEmail ? currentBasket.customerEmail : '';
            phoneNo = currentBasket && currentBasket.defaultShipment && currentAddress ? currentAddress.phone : '';
        }
        if (customer.isAuthenticated()) {
            customerProfile = {
                customerName: session.customer.profile.firstName + session.customer.profile.lastName,
                customeremail: session.customer.profile.email,
                customerPhoneNo: session.customer.profile.phoneHome
            };
        } else {
            customerProfile = {
                customerName: fullName,
                customeremail: email,
                customerPhoneNo: phoneNo
            };
        }

        // Ensure the session currency matches the basket currency
        if (currentBasket.currencyCode !== session.currency.currencyCode) {
            var Currency = require('dw/util/Currency');
            session.setCurrency(Currency.getCurrency(currentBasket.currencyCode));
        }

        var processorId = PaymentMgr.getPaymentMethod('RAZORPAY').getPaymentProcessor().ID.toLowerCase();
        var processorHandle = HookMgr.callHook(
            'app.payment.processor.' + processorId,
            'Handle',
            currentBasket
        );
        if (processorHandle.error) {
            res.json({
                error: true,
                errorMessage: 'processor-handle-error: ' + (processorHandle.errorMessage ? processorHandle.errorMessage : Resource.msg('error.processorerror', 'common', null))
            });
            return next();
        }

        order = COHelpers.createOrder(currentBasket);
        if (!order || !order.orderNo) {
            res.json({
                error: true,
                errorMessage: 'order-creation-error: ' + ((order && order.message) ? order.message : Resource.msg('error.technical', 'checkout', null))
            });
            return next();
        }
        session.privacy.currentOrderId = order.orderNo;
        session.privacy.currentOrderToken = order.orderToken;
        razorPayOptionObject = razorPayHelpers.saveRazorpayOrder(order);
    } catch (error) {
        logger.error('Error:' + error.message + ':' + error.stack);
    }

    res.json({
        razorPayOptionObject: razorPayOptionObject,
        siteprefvalues: siteprefvalues,
        customerProfile: customerProfile
    });
    return next();
});

module.exports = server.exports();
