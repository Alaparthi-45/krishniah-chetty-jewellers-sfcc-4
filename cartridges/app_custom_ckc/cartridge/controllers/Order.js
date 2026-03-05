'use strict';

var server = require('server');
var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var ProductMgr = require('dw/catalog/ProductMgr');
var Logger = require('dw/system/Logger');
var OrderMgr = require('dw/order/OrderMgr');
var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var somLoggedIn = require('*/cartridge/scripts/middleware/somLoggedIn');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');
var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var orderCancelHelpers = require('*/cartridge/scripts/helpers/orderCancelHelpers');
var Transaction = require('dw/system/Transaction');
var orderPaymentHelper = require('*/cartridge/scripts/helpers/orderPaymentHelper');
var trackorderLogger = Logger.getLogger('trackorder', 'trackorder');

server.extend(module.superModule);

/**
 * Order-Charts : This endpoint returns order history data grouped by category
 * @name Base/Order-Charts
 * @function
 * @memberof Order
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.get(
    'Charts',
    function (req, res, next) {
        var logger = Logger.getLogger('OrderCharts');
        try {
            if (!req.currentCustomer || !req.currentCustomer.raw || !req.currentCustomer.raw.profile || !req.currentCustomer.raw.profile.custom) {
                res.json({ error: Resource.msg('error.customer.profile.unavailable', 'order', null) });
                return next();
            }
            var IvCustomerId = req.currentCustomer.raw.profile.custom.erpCustomerId;
            if (!IvCustomerId) {
                res.json({ error: Resource.msg('error.customer.id.notfound', 'order', null) });
                return next();
            }
            var serviceResponse = sapHelper.historyOfCustomerTransaction(IvCustomerId);

            if (!serviceResponse || !serviceResponse.object || !serviceResponse.object[0] || !serviceResponse.object[0].gtBillDet) {
                logger.debug('Invalid service response or missing gtBillDet data');
                res.json({ error: Resource.msg('error.order.data.unavailable', 'order', null) });
                return next();
            }

            var pastOrders = serviceResponse.object[0].gtBillDet;

            if (!pastOrders || pastOrders.length === 0) {
                logger.debug('Customer has no orders');
                res.json({ error: Resource.msg('error.order.no.past.orders', 'order', null) });
                return next();
            }

            logger.debug('Past orders count: {0}', pastOrders.length);

            var noBatchCount = 0;
            var noProductCount = 0;
            var withJewelTypeCount = 0;

            var extractedData = pastOrders.map(function (order) {
                if (!order) {
                    return null;
                }
                if (!order.batchNumber) {
                    noBatchCount++;
                    logger.debug('Batch ID not found for serverName: {0}, skipping this product', order.serverName);
                    return null;
                }

                if (!order.serverName) {
                    logger.debug('Server name not found, skipping this product');
                    return null;
                }
                var productSku = order.serverName + '_' + order.batchNumber;
                var product = ProductMgr.getProduct(productSku);

                if (!product) {
                    noProductCount++;
                    logger.debug('Product not found for SKU: {0}, skipping', productSku);
                    return null;
                }

                var jewelTypeMaster = null;
                if (product.custom && product.custom.jewelTypeMaster) {
                    jewelTypeMaster = product.custom.jewelTypeMaster.displayValue;
                    withJewelTypeCount++;
                }

                return {
                    serverName: order.serverName,
                    batchNumber: order.batchNumber,
                    productSku: productSku,
                    jewelTypeMaster: jewelTypeMaster
                };
            }).filter(function (item) {
                return item !== null;
            });

            var groupedProducts = {};
            extractedData.forEach(function (item) {
                var groupKey = item.jewelTypeMaster || 'Unknown';

                if (!groupedProducts[groupKey]) {
                    groupedProducts[groupKey] = {
                        category: groupKey,
                        count: 0
                    };
                }
                groupedProducts[groupKey].count++;
            });

            res.json({
                summary: {
                    totalProducts: pastOrders.length,
                    productsWithJewelType: withJewelTypeCount,
                    productsWithoutProductData: noProductCount,
                    productsWithoutBatchNo: noBatchCount
                },
                groupedByJewelType: Object.values(groupedProducts).sort(function (a, b) {
                    return b.count - a.count;
                })
            });
        } catch (e) {
            logger.error('Error in Order-Charts: {0}', e.message);
            res.json({
                error: Resource.msg('error.order.charts.general', 'order', null)
            });
        }

        return next();
    }
);

/**
 * Order-PastTransactions : This endpoint shows the shopper's historical transactions.
 *
 * Data Source: SAP service ZCUS_BILL_DET (service-id: int.sap.zcus_bill_det_ckcj)
 *
 * @name Base/Order-PastTransactions
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - userLoggedIn.validateLoggedIn
 * @category sensitive
 * @serverfunction GET
 */
server.get(
    'PastTransactions',
    consentTracking.consent,
    server.middleware.https,
    userLoggedIn.validateLoggedIn,
    function (req, res, next) {
        var logger = Logger.getLogger('orders-pasttxns', 'Orders');

        var orderTransactionHelpers = require('*/cartridge/scripts/helpers/orderTransactionHelpers');

        var erpCustomerId = req.currentCustomer
            && req.currentCustomer.raw
            && req.currentCustomer.raw.profile
            && req.currentCustomer.raw.profile.custom
            && req.currentCustomer.raw.profile.custom.erpCustomerId;

        var transactions = [];
        var serviceMessage = '';
        var serviceError = '';
        var tiles = [];
        var transactionsRecordsLength;
        var currencySymbol = '';
        var chartDataProcessed = [];
        var totalChartItems = 0;

        try {
            if (!erpCustomerId) {
                res.json({
                    errorMessage: Resource.msg('error.account.erpCustomerId.missing', 'account', null)
                });
            } else {
                var serviceResponse = sapHelper.getCustomerBillDetailsCkcj({ IvCustomerId: erpCustomerId });

                if (!serviceResponse.ok) {
                    res.json({
                        errorMessage: 'getCustomerBillDetailsCkcj service error: ' + serviceResponse.errorMessage
                    });
                    return next();
                }

                var normalized = orderTransactionHelpers.extractTransactionsFromSapResponse(serviceResponse);
                transactions = normalized.transactions;
                transactionsRecordsLength = transactions.length;
                serviceMessage = normalized.serviceMessage;
                serviceError = normalized.serviceError;

                if (!serviceError && transactions && transactions.length) {
                    tiles = orderTransactionHelpers.buildTiles(transactions);

                    // bar and pie chart data processing
                    var chartData = orderTransactionHelpers.processChartData(tiles);
                    chartDataProcessed = chartData.categories;
                    totalChartItems = chartData.total;

                    // Filter by date range if provided
                    var fromDateParam = req.querystring.fromDate;
                    var toDateParam = req.querystring.toDate;
                    tiles = orderTransactionHelpers.filterTransactionsByDate(tiles, fromDateParam, toDateParam);
                }
            }
        } catch (e) {
            logger.error('Order-PastTransactions error: {0} \nstack: {1}', e.message, e.stack);
            serviceError = Resource.msg('error.account.unexpected.error', 'account', null);
        }

        try {
            // req.session.currency is typically dw.util.Currency
            if (req.session && req.session.currency && req.session.currency.symbol) {
                currencySymbol = req.session.currency.symbol;
            }
        } catch (e2) {
            // ignore
            logger.error('Error retrieving currency symbol: {0} \nstack: {1}', e2.message, e2.stack);
        }

        res.render('account/order/pastTransactions', {
            tiles: tiles,
            currencySymbol: currencySymbol,
            serviceMessage: serviceMessage,
            serviceError: serviceError,
            chartData: {
                categories: chartDataProcessed,
                total: totalChartItems
            },
            transactionsRecordsLength
        });

        return next();
    }
);

server.get('ShowroomOrders', function (req, res, next) {
    var ckcjOrders;
    var ckcplOrders;
    var designOrders;
    var template;
    var pastMonthDateRange = orderHelpers.getPastMonthDateRange();

    var customerNo;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId) {
        customerNo = req.currentCustomer.raw.profile.custom.erpCustomerId;
    } else {
        customerNo = req.querystring.customerNo;
    }

    // Ensure date format is dd-mm-yyyy
    var formatDate = function (dateStr) {
        if (!dateStr) return '';
        // Handle YYYY-MM-DD (standard input)
        if (dateStr.indexOf('-') === 4) {
            var parts = dateStr.split('-');
            return parts[2] + '-' + parts[1] + '-' + parts[0];
        }
        // Handle DD.MM.YYYY (from helper)
        if (dateStr.indexOf('.') > -1) {
            return dateStr.replace(/\./g, '-');
        }
        return dateStr;
    };

    var requestData = {
        StartDate: formatDate(req.querystring.startDate ? req.querystring.startDate : pastMonthDateRange.startDate),
        EndDate: formatDate(req.querystring.endDate ? req.querystring.endDate : pastMonthDateRange.endDate),
        ImCustomerId: customerNo
    };

    var filteredOrders;
    if (req.querystring.designOrders === 'true') {
        designOrders = sapHelper.getDesignPendingOrdersCkcj(requestData);
        filteredOrders = orderHelpers.filterShowroomDesignOrders(designOrders.object[0]);
        template = 'orders/showroomDesignOrders';
    } else {
        ckcjOrders = sapHelper.getZibcibOrderDetailCkcj(requestData);
        ckcplOrders = sapHelper.getZibcibOrderDetailCkcpl(requestData);
        template = 'orders/showroomOrders';
        filteredOrders = orderHelpers.combineAndFilterOrders(ckcplOrders, ckcjOrders);
    }

    res.render(template, {
        filteredOrders: filteredOrders
    });
    return next();
});

server.post('EstimateFinalValue', server.middleware.https, function (req, res, next) {
    var erpCustomerId = '';
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId) {
        erpCustomerId = req.currentCustomer.raw.profile.custom.erpCustomerId;
    }

    var entity = req.form.entity;
    var params = orderHelpers.buildSimulationPayload(req.form, erpCustomerId);

    var serviceResponse;
    if (entity === 'CKCJ') {
        serviceResponse = sapHelper.simulateMadeToOrderCkcj(params);
    } else {
        serviceResponse = sapHelper.simulateMadeToOrderCkcpl(params);
    }

    if (serviceResponse && serviceResponse.ok && serviceResponse.object) {
        res.json({
            success: true,
            data: serviceResponse.object[0]
        });
    } else {
        res.json({
            success: false,
            message: Resource.msg('error.order.estimate.value.failed', 'order', null)
        });
    }

    return next();
});

server.post('CreateShowroomOrder', function (req, res, next) {
    var params = {};
    params.isShowroomOrder = true;

    var form = req.form;

    form.installmentAmount = Number(form.estimationAmount) - Number(form.advanceAmount);

    var rateProtectionHelper = require('*/cartridge/scripts/helpers/rateProtectionHelper');
    var serviceBasedOrderCustomProducts = preferenceHelper.getCustomPreference('serviceBasedOrderCustomProducts') ? JSON.parse(preferenceHelper.getCustomPreference('serviceBasedOrderCustomProducts')) : '';
    var productId = serviceBasedOrderCustomProducts.showroomOrder ? serviceBasedOrderCustomProducts.showroomOrder : 'test-rpp-installment-new1';
    var result = rateProtectionHelper.createAndUpdateTemporaryBasket(productId, form, req.currentCustomer, params);

    if (result) {
        res.json({
            success: true,
            message: 'Payment successful! Your payment has been processed.'
        });
    } else {
        res.json({
            success: false,
            message: 'Loading payment failed. Please try again.'
        });
    }

    return next();
});

/**
 * Order-History : This endpoint is invoked to get Order History for the logged in shopper
 * @name Order-History
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn
 * @param {category} - sensitive
 * @param {serverfunction} - get
 */
server.replace(
    'History',
    consentTracking.consent,
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var breadcrumbs = orderHelpers.getBreadcrumbs('History', true, req);
        var ordersResult = orderHelpers.getOrders(req.currentCustomer, req.querystring, req.locale.id);
        var orders = ordersResult.orders;
        var statusObjects = JSON.parse(preferenceHelper.getCustomPreference('omsOrderStatusObjects'));

        // Build per-fulfillment status maps so each product/group shows its own progress.
        for (var i = 0; i < orders.length; i++) {
            orders[i].productStatusList = orderCancelHelpers.getProductStatusListForOrder(orders[i], statusObjects);
            orders[i].invoiceDetails = orderHelpers.getAllInvoiceDetails(orders[i]);
        }
        var filterValues = ordersResult.filterValues;

        for (var j = 0; j < orders.length; j++) {
            var order = OrderMgr.getOrder(orders[j].sfccOrderNumber);
            orders[j].stoneDetails = orderHelpers.getOrderStoneDetails(order);
        }

        // Render different templates for open orders and full order history
        if (req.querystring.openOrders) {
            res.render('account/order/openOrders', {
                exitLinkText: Resource.msg('link.orderdetails.orderhistory', 'account', null),
                exitLinkUrl: URLUtils.https('Account-Show').toString(),
                breadcrumbs: breadcrumbs,
                apiResponseOk: ordersResult.ok,
                orders: orders,
                orderCardContext: 'history',
                filterValues: filterValues,
                orderFilter: req.querystring.orderFilter,
                accountlanding: false
            });
        } else {
            res.render('account/order/history', {
                exitLinkText: Resource.msg('link.orderdetails.orderhistory', 'account', null),
                exitLinkUrl: URLUtils.https('Account-Show').toString(),
                breadcrumbs: breadcrumbs,
                apiResponseOk: ordersResult.ok,
                orders: orders,
                orderCardContext: 'history',
                filterValues: filterValues,
                orderFilter: req.querystring.orderFilter,
                accountlanding: false
            });
        }
        next();
    }
);

/** * Order-PaperGoldOrders : This endpoint is called to get Paper Gold Orders
 * @name Order-PaperGoldOrders
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn
 * @param {category} - sensitive
 * @param {serverfunction} - get
 */
server.get(
    'GiftCardOrders',
    consentTracking.consent,
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var ordersResult = orderHelpers.getGiftCardOrders(req.currentCustomer, req.querystring, req.locale.id);
        var orders = ordersResult.orders;
        var filterValues = ordersResult.filterValues;

        res.render('account/order/giftVoucherGroupItems', {
            apiResponseOk: ordersResult.ok,
            orders: orders,
            filterValues: filterValues
        });
        next();
    }
);

/**
 * Order-PaperGoldOrders : This endpoint is called to get Paper Gold Orders
 * @name Order-PaperGoldOrders
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn
 * @param {category} - sensitive
 * @param {serverfunction} - get
 */
server.get(
    'PaperOrders',
    consentTracking.consent,
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var ordersResult = orderHelpers.getPaperGoldOrders(req.currentCustomer, req.querystring);
        var orders = ordersResult.orders;
        var paperGoldOrders = ordersResult.paperGoldOrders;
        var paperSilverOrders = ordersResult.paperSilverOrders;
        var filterValues = ordersResult.filterValues;

        res.render('account/order/paperGoldSilverOrderItems', {
            apiResponseOk: ordersResult.ok,
            orders: orders,
            paperGoldOrders: paperGoldOrders,
            paperSilverOrders: paperSilverOrders,
            filterValues: filterValues,
            orderFilter: req.querystring.orderFilter
        });
        next();
    }
);

/**
 * Order-Details : This endpoint is called to get Order Details
 * @name Order-Details
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn,
 * @param {querystringparameter} - orderID - Order ID
 * @param {querystringparameter} - orderFilter - Order Filter ID
 * @param {category} - sensitive
 * @param {serverfunction} - get
 */
server.replace(
    'Details',
    consentTracking.consent,
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var breadcrumbs = orderHelpers.getBreadcrumbs('Details', !!req.currentCustomer.profile);
        var order = OrderMgr.getOrder(req.querystring.orderID);
        var orderCustomerNo;
        var currentCustomerNo;
        if (req.currentCustomer.profile) {
            currentCustomerNo = order.customer.profile.customerNo;
            orderCustomerNo = req.currentCustomer.profile.customerNo;
        }
        var omsOrder = orderHelpers.getOrderDetails(req);
        var statusObjects = JSON.parse(preferenceHelper.getCustomPreference('omsOrderStatusObjects'));
        var itemOrderStatus = null;
        if (omsOrder && statusObjects) {
            itemOrderStatus = orderCancelHelpers.mapOrderStatus(omsOrder, statusObjects);
        }

        var orderedItemCurrentStatus = itemOrderStatus ? orderHelpers.getCurrentStatus(itemOrderStatus.orderProgressStatusMap) : null;
        var shippedCurrentStatus = itemOrderStatus ? orderHelpers.getCurrentStatus(itemOrderStatus.shippedProgressStatusMap) : null;
        var inProgressCurrentStatus = itemOrderStatus ? orderHelpers.getCurrentStatus(itemOrderStatus.inProgressStatusMap) : null;
        var returnCurrentStatus = itemOrderStatus ? orderHelpers.getCurrentStatus(itemOrderStatus.returnStatusMap) : null;
        var cancelCurrentStatus = itemOrderStatus ? orderHelpers.getCurrentStatus(itemOrderStatus.cancelStatusMap) : null;

        var orderPaymentDetails = orderPaymentHelper.getOrderPaymentDetails(order);
        var stoneDetails = orderHelpers.getOrderStoneDetails(order);
        var invoiceDetails = orderHelpers.getOrderInvoiceDetails(omsOrder);

        var displayReturnCancel = orderHelpers.isDisplayReturnCancel(order);

        if (order && (order.customer.profile === null || (orderCustomerNo && currentCustomerNo && orderCustomerNo === currentCustomerNo))) {
            res.render('account/orderDetails', {
                exitLinkText: Resource.msg('link.orderdetails.orderhistory', 'account', null),
                exitLinkUrl: breadcrumbs[breadcrumbs.length - 1].url,
                breadcrumbs: breadcrumbs,
                order: omsOrder,
                orderID: req.querystring.orderID,
                orderSummaryId: req.querystring.orderSummaryId,
                fulfillmentId: req.querystring.fulfillmentId,
                orderedItemOrderStatus: itemOrderStatus && itemOrderStatus.orderProgressStatusMap ? itemOrderStatus.orderProgressStatusMap : null,
                shippedItemsOrderStatus: itemOrderStatus && itemOrderStatus.shippedProgressStatusMap ? itemOrderStatus.shippedProgressStatusMap : null,
                inProgressItemOrderStatus: itemOrderStatus && itemOrderStatus.inProgressStatusMap ? itemOrderStatus.inProgressStatusMap : null,
                returnItemOrderStatus: itemOrderStatus && itemOrderStatus.returnStatusMap ? itemOrderStatus.returnStatusMap : null,
                cancelItemOrderStatus: itemOrderStatus && itemOrderStatus.cancelStatusMap ? itemOrderStatus.cancelStatusMap : null,
                orderedItemCurrentStatus: orderedItemCurrentStatus,
                shippedCurrentStatus: shippedCurrentStatus,
                inProgressCurrentStatus: inProgressCurrentStatus,
                returnCurrentStatus: returnCurrentStatus,
                cancelCurrentStatus: cancelCurrentStatus,
                orderPaymentDetails: orderPaymentDetails,
                stoneDetails: stoneDetails,
                invoiceDetails: invoiceDetails,
                displayReturnCancel: displayReturnCancel
            });
        } else {
            res.redirect(URLUtils.https('Account-Show'));
        }
        next();
    }
);

/**
 * Order-ReturnAccept : This endpoint is called to post Order ReturnAccept
 * @name Order-ReturnAccept
 * @function
 * @memberof Order
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn
 * @param {serverfunction} - post
 */
server.replace(
    'ReturnAccept',
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var returnData = JSON.parse(req.form.returnData);
        var orderItems = orderHelpers.getProductItems(returnData.lineItems, returnData.currencyCode);
        var preReturnSomRes;
        var somRes;
        var changeBalances;

        if (orderHelpers.orderIsImmediateReturn(orderItems)) {
            // Do an immediate return. The balance change is returned.
            somRes = orderHelpers.returnOrderItems(returnData, orderItems);
            changeBalances = somRes.object.responseObj[0].outputValues.submitReturnOutput.changeBalances;
        } else {
            // First preprocess return items to get expected balance change
            preReturnSomRes = orderHelpers.preReturnOrderItems(returnData, orderItems);
            changeBalances = preReturnSomRes.object.responseObj[0].outputValues.previewReturnOutput.changeBalances;

            // Now create the return order
            somRes = orderHelpers.createReturnOrder(returnData, orderItems);
        }

        if (somRes.ok && somRes.object.responseObj[0].isSuccess) {
            var responseObj = somRes.object && somRes.object.responseObj;
            var returnOrderID;

            var returnProductCounts = {};
            if (returnData && Array.isArray(returnData.lineItems)) {
                returnData.lineItems.forEach(function (lineItem) {
                    if (lineItem && lineItem.sfccProductId) {
                        if (!returnProductCounts[lineItem.sfccProductId]) {
                            returnProductCounts[lineItem.sfccProductId] = 0;
                        }
                        returnProductCounts[lineItem.sfccProductId] += 1;
                    }
                });
            }

            // Expected to be returned from SOM / MB in createReturnOrder response.
            if (responseObj && responseObj[0] && responseObj[0].outputValues) {
                returnOrderID = (responseObj[0].outputValues.createReturnOrderOutput && responseObj[0].outputValues.createReturnOrderOutput.returnOrderID)
                    || (responseObj[0].outputValues.createReturnOrderOutput && responseObj[0].outputValues.createReturnOrderOutput.returnOrderId)
                    || (responseObj[0].outputValues.returnOrderOutput && responseObj[0].outputValues.returnOrderOutput.returnOrderID)
                    || (responseObj[0].outputValues.returnOrderOutput && responseObj[0].outputValues.returnOrderOutput.returnOrderId)
                    || responseObj[0].outputValues.returnOrderID
                    || responseObj[0].outputValues.returnOrderId;
            }

            // Store response + returnOrderID at SFCC order level
            try {
                var sfccOrder = OrderMgr.getOrder(returnData.orderId);
                if (!empty(sfccOrder)) {
                    Transaction.wrap(function () {
                        sfccOrder.custom.returnOrderResponse = JSON.stringify(responseObj || {});
                        if (returnOrderID) {
                            sfccOrder.custom.returnOrderID = String(returnOrderID);

                            // Store returnOrderID at product line item level ONLY for matching product IDs.
                            var matchedAny = false;
                            var plis = sfccOrder.getAllProductLineItems();
                            if (!empty(plis)) {
                                var pliIt = plis.iterator();
                                while (pliIt.hasNext()) {
                                    var pli = pliIt.next();
                                    var productId = pli && pli.productID;

                                    if (productId && returnProductCounts[productId] && returnProductCounts[productId] > 0) {
                                        pli.custom.returnOrderID = String(returnOrderID);
                                        returnProductCounts[productId] -= 1;
                                        matchedAny = true;
                                    }
                                }
                            }

                            if (!matchedAny) {
                                Logger.warn('ReturnAccept: No matching product IDs found to store returnOrderID on line items for orderNo {0}', returnData.orderId);
                            }
                        }
                    });
                } else {
                    Logger.warn('ReturnAccept: SFCC Order not found for orderNo {0}', returnData.orderId);
                }
            } catch (e) {
                Logger.error('ReturnAccept: Failed to store returnOrderID/response for orderNo {0}. Error: {1}', returnData.orderId, e && e.message);
            }

            res.json({
                url: URLUtils.https('Order-ReturnSuccess').toString(),
                success: true,
                changeBalances: changeBalances
            });
        } else {
            res.json({
                url: URLUtils.https('Order-History').toString(),
                success: false
            });
        }
        next();
    }
);

/**
 * Order-Invoice : This endpoint is used to download invoice for a placed Order
 * @name Order-Invoice
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn
 * @param {querystringparameter} - orderSummaryId - Order Summary ID
 * @param {querystringparameter} - orderID - Order ID
 * @param {querystringparameter} - orderFilter - Order Filter
 * @param {category} - sensitive
 * @param {renders} - json
 * @param {serverfunction} - post
 */
server.post(
    'Invoice',
    consentTracking.consent,
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var invoiceLog = require('dw/system/Logger').getLogger('invoice', 'invoice');
        var invoiceHelpers = require('*/cartridge/scripts/helpers/invoiceHelpers');

        // Support both querystring (legacy GET) and form params (AJAX POST)
        // Also support different client-side param naming (orderNumber/orderID, orderSummaryID/orderSummaryId)
        // var orderSummaryId = req.form.orderSummaryId || req.form.orderSummaryID || req.form.ordersummaryId || req.querystring.orderSummaryId;
        // var orderID = req.form.orderID || req.form.orderNumber || req.form.orderId || req.querystring.orderID;
        var billID = req.form.invoiceBillID || req.form.invoiceBillID || req.form.billId || req.querystring.invoiceBillID;
        var productID = req.form.productID || req.form.productId || req.querystring.productID;
        var skipPid = (req.form.skipPid === 'true') || (req.querystring.skipPid === 'true');
        var entity = req.form.entity || req.querystring.entity || '';

        try {
            // Call invoice service using helper
            var invoiceResult = invoiceHelpers.callInvoiceService(billID, productID, skipPid, entity);

            if (invoiceResult.success) {
                res.json({
                    success: true,
                    pdfContent: invoiceResult.pdfContent[0],
                    fileName: invoiceResult.fileName,
                    mimeType: invoiceResult.mimeType
                });
            } else {
                res.json({
                    success: false,
                    error: Resource.msg('error.invoice.general', 'som', null),
                    errorCode: invoiceResult.errorCode
                });
            }
        } catch (e) {
            invoiceLog.error('Exception in Order-Invoice: {0}', e.message);
            res.json({
                success: false,
                error: Resource.msg('error.invoice.general', 'som', null)
            });
        }

        next();
    }
);

/**
 * Order-CancelConfirm : This endpoint handles order cancellation confirmation and processes the cancellation
 * @name Order-CancelConfirm
 * @function
 * @memberof Order
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - server.middleware.https
 * @param {middleware} - somLoggedIn.validateGuestOrUserLoggedIn
 * @param {querystringparameter} - orderSummaryId - Order Summary ID
 * @param {querystringparameter} - orderID - Order ID
 * @param {formparameter} - cancelReason - Selected cancellation reason
 * @param {formparameter} - additionalComments - Additional comments from user
 * @param {formparameter} - lineItemId - Line item ID (optional for individual item cancellation)
 * @param {category} - sensitive
 * @param {renders} - json
 * @param {serverfunction} - post
 */
server.post(
    'CancelConfirm',
    consentTracking.consent,
    server.middleware.https,
    somLoggedIn.validateGuestOrUserLoggedIn,
    function (req, res, next) {
        var orderCancelProcessor = require('*/cartridge/scripts/helpers/orderCancelProcessor');

        var orderSummaryId = req.querystring.orderSummaryId || req.form.orderSummaryId;
        var orderID = req.querystring.orderID || req.form.orderID;
        var lineItemid = OrderMgr.getOrder(orderID).allProductLineItems[0].productID; // Default to first line item ID if not provided
        var cancelReason = req.form.cancelReason;
        var appointmentid = req.form.appointmentid;
        var additionalComments = req.form.additionalComments || '';
        var lineItemId = req.form.lineItemId || lineItemid; // Optional for individual item cancellation
        var cancelResult;

        // Build OMS cancel request object
        var omsCancelRequest = {
            orderSummaryId: orderSummaryId,
            orderNumber: orderID,
            cancellationReason: cancelReason,
            additionalComments: additionalComments,
            productId: lineItemId,
            appointmentId: appointmentid ? appointmentid : ''//eslint-disable-line
        };

        try {
            // Process cancellation through helper
            if (omsCancelRequest.orderSummaryId) {
                cancelResult = orderCancelProcessor.processOrderCancellation(omsCancelRequest);
            } else {
                cancelResult = orderCancelProcessor.processOrderAppointmentCancellation(omsCancelRequest);
            }
            // Return service response
            res.json(cancelResult);
        } catch (e) {
            res.json({
                success: false,
                error: Resource.msg('error.cancel.general', 'order', null),
                errorCode: Resource.msg('error.cancel.unexpected_error', 'order', null)
            });
        }
        next();
    }
);

/**
 * Order-CancelSuccessModal : This endpoint serves the cancel success modal template
 * @name Order-CancelSuccessModal
 * @function
 * @memberof Order
 * @param {middleware} - server.middleware.https
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.get(
    'CancelSuccessModal',
    server.middleware.https,
    function (req, res, next) {
        res.render('account/order/orderCancelSuccessModal');
        next();
    }
);

/**
 * Order-TrackOrder : This endpoint serves the track order modal template
 * @name Order-TrackOrder
 * @function
 * @memberof Order
 * @param {middleware} - server.middleware.https
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.get(
    'TrackOrder',
    server.middleware.https,
    function (req, res, next) {
        res.render('account/order/trackOrderModal');
        next();
    }
);

/**
 * Order-TrackOrderStatus : This endpoint is called to get tracking information for an order based on the provided tracking number
 * @name Order-TrackOrderStatus
 * @function
 * @memberof Order
 * @param {middleware} - server.middleware.https
 * @param {querystringparameter} - trackingNumber - Tracking number for the order
 * @param {category} - sensitive
 * @param {renders} - json
 * @param {serverfunction} - get
 */
server.get(
    'TrackOrderStatus',
    server.middleware.https,
    function (req, res, next) {
        var serviceResponse;
        var trackingNumber = req.querystring.trackingNumber || '80149525315';
        var phoneNumber = req.querystring.phoneNumber || '';
        var countryCode = req.querystring.countryCode || '';
        if (countryCode) {
            countryCode = countryCode.replace(/\+/g, '%2B');
        }
        if (trackingNumber && phoneNumber) {
            serviceResponse = orderHelpers.trackOrderStatus(trackingNumber, phoneNumber, countryCode);
            trackorderLogger.debug('TrackOrderStatus called with trackingNumber: {0} and phoneNumber: {1}. Service response: {2}', trackingNumber, phoneNumber, JSON.stringify(serviceResponse));
            if (serviceResponse && serviceResponse.orderNumber && serviceResponse.orderSummaryId) {
                var trackingUrl = URLUtils.https(
                    'Order-Details',
                    'orderID',
                    serviceResponse.orderNumber,
                    'orderSummaryId',
                    serviceResponse.orderSummaryId
                ).toString();
                res.json({
                    success: true,
                    orderNumber: serviceResponse.orderNumber,
                    orderSummaryId: serviceResponse.orderSummaryId,
                    trackingInfo: serviceResponse.trackingRecords,
                    redirectUrl: URLUtils.https(
                        'Account-Show',
                        'page',
                        'orders',
                        'trackingUrl',
                        trackingUrl,
                        'trackingNumber',
                        trackingNumber
                    ).toString()
                });
                return next();
            }
            res.json({
                success: false,
                error: Resource.msg('error.trackorder.invalidtrackingnumber', 'order', null)
            });
        } else {
            res.json({
                success: false,
                error: Resource.msg('error.trackorder.invalidtrackingnumber', 'order', null)
            });
            return next();
        }
        return next();
    }
);

module.exports = server.exports();
