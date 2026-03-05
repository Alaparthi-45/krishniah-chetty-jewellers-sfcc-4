'use strict';

var server = require('server');
server.extend(module.superModule);

var Logger = require('dw/system/Logger');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var Transaction = require('dw/system/Transaction');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var rppEnrollLogger = Logger.getLogger('RPPEnrollment', 'RPPEnrollment');
var ckcLogger = Logger.getLogger('ckc', 'RazorpayOrder');

/**
 * RazorpayOrder-Confirm : Order confirmation endpoint
 * @name RazorpayOrder-Confirm
 * @function
 * @memberof RazorpayOrder
 * @param {Function} req
 * @param {Function} res
 * @param {Function} next
 */
server.replace(
    'Confirm',
    currencyUpdate,
    csrfProtection.generateToken,
    server.middleware.https,
    function (req, res, next) {
        var reportingUrlsHelper = require('*/cartridge/scripts/reportingUrls');
        var OrderMgr = require('dw/order/OrderMgr');
        var OrderModel = require('*/cartridge/models/order');
        var Locale = require('dw/util/Locale');
        var URLUtils = require('dw/web/URLUtils');
        var CustomObjectMgr = require('dw/object/CustomObjectMgr');

        var postOrderInventoryUpdateSFCCOCI = require('*/cartridge/scripts/helpers/postOrderInventoryUpdate');
        var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');

        var order;
        if (empty(req.querystring.orderID) || empty(req.querystring.orderToken)) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }
        var getCustomObject = CustomObjectMgr.getCustomObject('PersonalizationServices', 'GiftWrap');
        var bowPreviewImagePath = (getCustomObject && 'bowPreviewImagePath' in getCustomObject.custom) ? getCustomObject.custom.bowPreviewImagePath.URL : '';

        order = OrderMgr.getOrder(req.querystring.orderID, req.querystring.orderToken);
        var registeredCust = req.currentCustomer.raw.authenticated ? req.currentCustomer.raw.profile : null;
        if (registeredCust && (!order || order.customer.ID !== registeredCust.customer.ID)) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }
        if (!order || order.customer.ID !== req.currentCustomer.raw.ID) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }

        var lastOrderID = Object.prototype.hasOwnProperty.call(req.session.raw.custom, 'orderID') ? req.session.raw.custom.orderID : null;
        if (lastOrderID === req.querystring.ID) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }

        var config = {
            numberOfLineItems: '*'
        };
        var currentLocale = Locale.getLocale(req.locale.id);
        var orderModel = new OrderModel(
            order,
            { config: config, countryCode: currentLocale.country, containerView: 'order' }
        );
        var reportingURLs = reportingUrlsHelper.getOrderReportingURLs(order);

        var viewData = {
            order: orderModel,
            reportingURLs: reportingURLs,
            orderUUID: order.getUUID(),
            bowPreviewImagePath: bowPreviewImagePath
        };

        if (!req.currentCustomer.profile) {
            var passwordForm = server.forms.getForm('newPasswords');
            passwordForm.clear();
            viewData.returningCustomer = false;
            viewData.passwordForm = passwordForm;
        } else {
            viewData.returningCustomer = true;
        }

        viewData.totals = viewData.order.totals;
        var confirmationDateTime;
        if (viewData.order.creationDate) {
            confirmationDateTime = orderHelpers.getConfirmationDateTime(viewData.order.creationDate);
        }
        viewData.confirmationDateTime = confirmationDateTime;

        postOrderInventoryUpdateSFCCOCI.postOrderInventoryUpdate(viewData);

        // Set PAN/Form60 submitted flags after successful order placement
        Transaction.wrap(function () {
            if (order.custom.panCardHolderName && order.custom.panCardNumber) {
                order.custom.panCardSubmitted = true;
                order.custom.form60Submitted = false;

                // Update customer profile if authenticated
                if (registeredCust) {
                    registeredCust.custom.panCardSubmitted = true;
                }
            } else if (order.custom.form60FileBase64) {
                order.custom.form60Submitted = true;
                order.custom.panCardSubmitted = false;

                // Update customer profile if authenticated
                if (registeredCust) {
                    registeredCust.custom.form60Submitted = true;
                }
            }
        });

        // Send SMS and WhatsApp notifications
        try {
            var orderNotificationHelper = require('*/cartridge/scripts/helpers/orderNotificationHelper');
            orderNotificationHelper.sendOrderNotifications(order);
        } catch (notificationError) {
            ckcLogger.error('Error sending order notifications for {0}: {1}', order.orderNo, notificationError.message);
        }

        if (order.custom && order.custom.isServiceBasedOrder === true) {
            // Read the RPP enrollment payload stored on the (single) ProductLineItem (JSON string)
            var rppEnrollmentPayloadFromLineItem = null;
            var pliIt = order.getAllProductLineItems().iterator();
            var pli = pliIt.hasNext() ? pliIt.next() : null;
            if (pli && pli.custom && pli.custom.RPPNewEnrollment) {
                rppEnrollmentPayloadFromLineItem = JSON.parse(String(pli.custom.RPPNewEnrollment));
            }

            var pliRppDetails;
            var orderAmount = {
                totalNetAmount: order.totalNetPrice ? order.totalNetPrice.valueOrNull : 0,
                totalTaxAmount: order.totalTax ? order.totalTax.valueOrNull : 0,
                totalPaidAmount: order.totalGrossPrice ? order.totalGrossPrice.valueOrNull : 0
            };
            pliRppDetails = {};
            pliRppDetails.NomineeDetails = rppEnrollmentPayloadFromLineItem.IsContactpersonDetails;
            pliRppDetails.planDetails = {};
            pliRppDetails.planDetails.billingDate = order.paymentTransaction.creationDate;
            pliRppDetails.planDetails.transactionDetails = {
                razorpayMethod: order.paymentInstrument.custom.razorpayMethod,
                razorpayOrderNo: order.paymentInstrument.custom.razorPayOrderNo,
                razorpayPaymentId: order.paymentInstrument.custom.razorPayPaymentId,
                razorpayTransactionStatus: order.paymentInstrument.custom.razorpayTransactionStatus
            };
            pliRppDetails.planDetails.customerId = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.Kunnr);
            pliRppDetails.planDetails.amountPaid = String(orderAmount.totalPaidAmount);
            pliRppDetails.planDetails.netAmount = String(orderAmount.totalNetAmount);
            pliRppDetails.planDetails.totalAmount = String(orderAmount.totalPaidAmount);
            pliRppDetails.planDetails.gst = String(orderAmount.totalTaxAmount);
            pliRppDetails.planDetails.installment = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.installment);
            pliRppDetails.planDetails.planNumber = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.planNumber);
            pliRppDetails.planDetails.startDate = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.StartDate);
            pliRppDetails.planDetails.endDate = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.EndDate);
            pliRppDetails.planDetails.PlanDuration = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.GstdPlan);
            pliRppDetails.planDetails.Periodicity = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.Periodicity);
            pliRppDetails.planDetails.entity = String(rppEnrollmentPayloadFromLineItem.IsGstdDetails.planType) === 'gstd' ? 'CKCS' : 'CKCJ';
            Transaction.wrap(function () {
                order.custom.isServiceBasedOrder = true;
                order.custom.serviceType = 'RPPNewEnrollment';
                order.custom.paymentMode = (order.paymentInstruments.length > 0 && order.paymentInstruments[0].getPaymentMethod()) ? order.paymentInstruments[0].getPaymentMethod() : '';
                order.productLineItems[0].custom.serviceDetails = JSON.stringify(pliRppDetails);
            });
            rppEnrollLogger.debug('RPP Enrollment serviceDetails - {0}', JSON.stringify(pliRppDetails));
            rppEnrollLogger.debug('RPP Enrollment isServiceBasedOrder serviceType - {0}, {1}', order.custom.isServiceBasedOrder, order.custom.serviceType);

            res.render(
                'rpp/enrollmentConfirmation',
                {
                    planType: rppEnrollmentPayloadFromLineItem.IsGstdDetails.planType,
                    period: pliRppDetails.planDetails.Periodicity,
                    duration: rppEnrollmentPayloadFromLineItem.IsGstdDetails.GstdPlan
                }
            );
        } else {
            res.render('checkout/confirmation/confirmation', viewData);
        }

        req.session.raw.custom.orderID = req.querystring.OrderId;
        return next();
    }
);

module.exports = server.exports();
