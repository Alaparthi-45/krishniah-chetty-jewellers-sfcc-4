'use strict';

/**
 * Server-side script for handling order confirmation.
 */

/**
 * Handles the order confirmation.
 *
 * @param {Object} req - The request object.
 * @param {Object} res - The response object.
 * @param {Function} next - The next function in the middleware chain.
 */
const server = require('server');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
server.get(
    'Confirm',
    csrfProtection.generateToken,
    server.middleware.https,
    function (req, res, next) {
        var reportingUrlsHelper = require('*/cartridge/scripts/reportingUrls');
        var OrderMgr = require('dw/order/OrderMgr');
        var OrderModel = require('*/cartridge/models/order');
        var Locale = require('dw/util/Locale');
        var Resource = require('dw/web/Resource');
        var URLUtils = require('dw/web/URLUtils');
        var order;
        if (empty(req.querystring.orderID) || empty(req.querystring.orderToken)) {
            res.render('/error', {
                message: Resource.msg('error.confirmation.error', 'confirmation', null)
            });
            return next();
        }
        order = OrderMgr.getOrder(req.querystring.orderID, req.querystring.orderToken);
        const registeredCust = req.currentCustomer.raw.authenticated ? req.currentCustomer.raw.profile : null;
        if (registeredCust && (!order || order.customer.ID !== registeredCust.customer.ID)) {
            res.redirect(URLUtils.url('Home-Show'));
        } else if (!order || order.customer.ID !== req.currentCustomer.raw.ID) {
            res.render('/error', {
                message: Resource.msg('error.confirmation.error', 'confirmation', null)
            });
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
        var passwordForm;
        var reportingURLs = reportingUrlsHelper.getOrderReportingURLs(order);

        if (!req.currentCustomer.profile) {
            passwordForm = server.forms.getForm('newPasswords');
            passwordForm.clear();
            res.render('checkout/confirmation/confirmation', {
                order: orderModel,
                returningCustomer: false,
                passwordForm: passwordForm,
                reportingURLs: reportingURLs,
                orderUUID: order.getUUID()
            });
        } else {
            res.render('checkout/confirmation/confirmation', {
                order: orderModel,
                returningCustomer: true,
                reportingURLs: reportingURLs,
                orderUUID: order.getUUID()
            });
        }
        req.session.raw.custom.orderID = req.querystring.OrderId;
        return next();
    }
);
module.exports = server.exports();
