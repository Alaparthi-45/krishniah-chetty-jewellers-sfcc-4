/* eslint-disable */
'use strict';

var server = require('server');

server.extend(module.superModule);

const Resource = require('dw/web/Resource');
const URLUtils = require('dw/web/URLUtils');
const Logger = require('dw/system/Logger');
const OrderMgr = require('dw/order/OrderMgr');
var Transaction = require('dw/system/Transaction');
var PreferencesUtil = require('*/cartridge/scripts/utils/PreferencesUtil');
/**
 * Cancel order endpoint
 *
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 * @param {Function} next - Next middleware function
 */
server.get('CancelRequest', server.middleware.https, function (req, res, next) {
    var orderNo = req.querystring.orderNo ? req.querystring.orderNo : '';
    var orderCancelled = false;
    var refunded = false;
    var orderObj = orderNo ? OrderMgr.getOrder(orderNo) : '';

    if (!orderNo || empty(orderObj)) {
        res.json({
            error: true,
            errorMessage: Resource.msg('order.details.noorder.found', 'order', null),
            redirectUrl: URLUtils.url('Order-History').toString()
        });
        return next();
    }

    try {
        Transaction.wrap(function () {
            orderCancelled = OrderMgr.cancelOrder(orderObj);
            if (!orderCancelled.error) {
                orderObj.custom.orderCancelledByCustomer = true;
            }
        });
        if (!orderCancelled.error && PreferencesUtil.getValue('razorPayRefundEnabled')) {
            var refundHelpers = require('*/cartridge/scripts/helpers/refundHelper');
            var amount = orderObj.totalGrossPrice;
            try {
                refunded = refundHelpers.refund(orderObj, amount);
            } catch (error) {
                Logger.error('Order-Cancel, Failed to refund the order' + error);
            }
        }
        res.json({
            error: false,
            orderCancelled: orderCancelled,
            refunded: refunded
        });
    } catch (error) {
        Logger.error('Order-Cancel, Failed to cancel the order' + error);
    }
    next();
});

module.exports = server.exports();
