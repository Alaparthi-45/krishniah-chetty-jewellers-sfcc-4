'use strict';

var ServiceMgr = require('*/cartridge/scripts/services/somServiceMgr');
var somPreferences = require('*/cartridge/config/somPreferences');
var Order = require('dw/order/Order');
var OrderMgr = require('dw/order/OrderMgr');
var Logger = require('dw/system/Logger');
var collections = require('*/cartridge/scripts/util/collections');
var omsReturnOrders = Logger.getLogger('omsReturnOrders', 'omsReturnOrders');
var omsCancelOrders = Logger.getLogger('omsCancelOrders', 'omsCancelOrders');
var omsShipmentStatus = Logger.getLogger('omsShipmentStatus', 'omsShipmentStatus');
var omsOnlineOrders = Logger.getLogger('omsOnlineOrders', 'omsOnlineOrders');
var omsOnlinefullFillment = Logger.getLogger('omsFullFillment', 'omsFullFillment');
var omsTrackingNumber = Logger.getLogger('omsTracking', 'omsTracking');
var shippmentStatus = Logger.getLogger('shippmentStatus', 'shippmentStatus');

/**
 * Creates the SOM query to get the OrderItemSummaries
 * @returns {string} api query.
 */
function getOrderItemSummariesQuery() {
    var orderItemSummariesQuery;

    if (
        somPreferences.orderHistoryQuery
        && somPreferences.orderHistoryQuery.orderItemSummaries
    ) {
        orderItemSummariesQuery = somPreferences.orderHistoryQuery.orderItemSummaries;
    } else {
        orderItemSummariesQuery = 'SELECT+OrderItemSummary.Id,'
            + 'OrderItemSummary.ProductCode,'
            + 'OrderItemSummary.Description,'
            + 'OrderItemSummary.OrderDeliveryGroupSummaryId,'
            + 'OrderItemSummary.Quantity,'
            + 'OrderItemSummary.QuantityAvailableToFulfill,'
            + 'OrderItemSummary.QuantityAvailableToCancel,'
            + 'OrderItemSummary.QuantityAvailableToReturn,'
            + 'OrderItemSummary.QuantityOrdered,'
            + 'OrderItemSummary.QuantityCanceled,'
            + 'OrderItemSummary.QuantityReturned,'
            + 'OrderItemSummary.TotalPrice,'
            + 'OrderItemSummary.UnitPrice,'
            + 'OrderItemSummary.TotalTaxAmount,'
            + 'OrderItemSummary.Type,'
            + 'OrderItemSummary.TypeCode+'
            + 'FROM+OrderItemSummaries';
    }

    return orderItemSummariesQuery;
}

/**
 * Creates the SOM query to get the OrderDeliveryGroupSummaries
 * @returns {string} api query.
 */
function getOrderDeliveryGroupSummariesQuery() {
    var orderDeliveryGroupSummariesQuery;

    if (
        somPreferences.orderHistoryQuery
        && somPreferences.orderHistoryQuery.orderDeliveryGroupSummaries
    ) {
        orderDeliveryGroupSummariesQuery = somPreferences.orderHistoryQuery.orderDeliveryGroupSummaries;
    } else {
        orderDeliveryGroupSummariesQuery = 'SELECT+OrderDeliveryGroupSummary.id,+'
            + 'OrderDeliveryGroupSummary.DeliverToName,+'
            + 'OrderDeliveryGroupSummary.DeliverToCountry,+'
            + 'OrderDeliveryGroupSummary.DeliverToAddress,'
            + 'OrderDeliveryGroupSummary.OrderDeliveryMethodId+'
            + 'OrderDeliveryGroupSummary.PhoneNumber+'
            + 'OrderDeliveryGroupSummary.EmailAddress+'
            + 'FROM+OrderDeliveryGroupSummaries';
    }
    return orderDeliveryGroupSummariesQuery;
}

/**
 * Creates the SOM query to get the OrderDeliveryGroupSummaries
 * @returns {string} api query.
 */
function getOrderPaymentSummariesQuery() {
    var orderPaymentSummariesQuery;

    if (
        somPreferences.orderHistoryQuery
        && somPreferences.orderHistoryQuery.orderPaymentSummariesQuery
    ) {
        orderPaymentSummariesQuery = somPreferences.orderHistoryQuery.orderPaymentSummariesQuery;
    } else {
        orderPaymentSummariesQuery = 'SELECT+'
            + 'OrderPaymentSummary.PaymentMethodId,+'
            + 'OrderPaymentSummary.FullName,+'
            + 'OrderPaymentSummary.Method+'
            + 'FROM+OrderPaymentSummaries';
    }

    return orderPaymentSummariesQuery;
}

/**
 * Creates the SOM query to get the CancelOrderProducts
 * @returns {string} api query.
 */
function getReturnOrderQuery() {
    var returnOrdersQuery = 'SELECT+Id,+'
        + 'QuantityExpected,+'
        + 'OrderItemSummary.Product2.StockKeepingUnit,+'
        + 'OrderItemSummary.OrderDeliveryGroupSummary.customerTitle__c,+'
        + 'OrderItemSummary.OrderDeliveryGroupSummary.mobileDialingCode__c,+'
        + 'OrderItemSummary.OrderDeliveryGroupSummary.PhoneNumber,+'
        + 'OrderItemSummary.OrderDeliveryGroupSummary.DeliverToName,+'
        + 'TotalAmount+'
        + 'FROM+ReturnOrderLineItems';
    return returnOrdersQuery;
}

/**
 * Creates the SOM query to get the CancelOrderProducts
 * @returns {string} api query.
 */
function getCancelOrderQuery() {
    var cancelOrdersQuery = 'SELECT+Id,+'
    + 'Quantity__c,+'
    + 'Order_Product_Summary__r.ProductCode,+'
    + 'Order_Product_Summary__r.OrderDeliveryGroupSummaryId,+'
    + 'Order_Product_Summary__r.OrderDeliveryGroupSummary.DeliverToName,+'
    + 'Order_Product_Summary__r.OrderDeliveryGroupSummary.mobileDialingCode__c,+'
    + 'Order_Product_Summary__r.OrderDeliveryGroupSummary.customerTitle__c,+'
    + 'Order_Product_Summary__r.OrderDeliveryGroupSummary.DeliverToAddress,+'
    + 'Order_Product_Summary__r.OrderDeliveryGroupSummary.PhoneNumber+'
    + 'FROM+Cancel_Order_Products__r';
    return cancelOrdersQuery;
}

/**
 * Creates the SOM query to get the Shipping Address
 * @returns {string} api query.
 */
// function getShippingAddressQuery() {
//     var shippingAddressQuery = 'SELECT+Id,+'
//     + 'ShipFromAddress,+'
//     + '(SELECT+ID,+TrackingNumber,+TrackingUrl+FROM+ReturnOrderShipments)';
//     return shippingAddressQuery;
// }

/**
 * Creates the SOM query to get the Cancel Orders by order summary ID
 * @param {string} orderSummaryId - order summary ID.
 * @returns {string} api query.
 */
function getCancelOrderSummariesQuery(orderSummaryId) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var orderBy = '';
    var subQuery = getCancelOrderQuery();
    select = 'SELECT+Id,+Name,'
        + 'Cancel_Status__c,+'
        + 'Change_Order__r.GrandTotalAmount,+'
        + 'Order_Summary__r.OrderedDate,+'
        + 'Order_Summary__r.OrderNumber,+'
        + 'Order_Summary__r.Billing_Name__c,+'
        + 'Order_Summary__r.BillingAddress,+'
        + 'Order_Summary__r.billingInformation__c,+'
        + '('
        + subQuery
        + ')';
    from = 'FROM+Cancel_Order__c';
    where = "WHERE+Order_Summary__r.Id+=+'" + orderSummaryId + "'";
    orderBy = 'ORDER+BY+Order_Summary__r.OrderedDate+DESC+NULLS+LAST';

    if (where.length <= 4000) {
        query = select + '+' + from + '+' + where + '+' + orderBy;
        return query;
    }
    if (where.length > 4000) {
        Logger.error(
            'Where clause has exceeded length limit of 4000 characters'
        );
        return null;
    }
    return null;
}

/**
 * Builds a SOQL query to fetch the latest ReturnOrder status details for a given order number.
 * Includes a nested subquery (from getReturnOrderQuery()) in the SELECT clause.
 *
 * @param {string} orderNumber - The Order Summary order number to filter by.
 * @returns {string|null} The full SOQL query string, or null if the where clause exceeds 4000 characters.
 */
function getReturnOrderStatusQuery(orderNumber) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var orderBy = '';
    var subQuery = getReturnOrderQuery();
    // var shippingAddress = getShippingAddressQuery();

    select = 'SELECT+Id,'
        + 'Return_Status__c,+'
        + 'ShipFromAddress,+'
        + 'CreatedDate,OrderSummaryId,+'
        + 'OrderSummary.OrderNumber,+'
        + '('
        + subQuery
        + '),'
        + '(SELECT+ID,+TrackingNumber,+TrackingUrl+FROM+ReturnOrderShipments)';
    from = 'FROM+ReturnOrder';
    where = "WHERE+OrderSummary.OrderNumber+=+'" + orderNumber + "'";
    orderBy = 'ORDER+BY+OrderSummary.OrderedDate+DESC+NULLS+LAST';

    if (where.length <= 4000) {
        query = select + '+' + from + '+' + where + '+' + orderBy;
        return query;
    }
    if (where.length > 4000) {
        Logger.error(
            'Where clause has exceeded length limit of 4000 characters'
        );
        return null;
    }
    return null;
}

/* eslint-disable */
/**
 * Creates the SOM query to get the Gift Voucher Summaries by order numbers
 * @param {dw.util.SeekableIterator} customerOrders - orders connected to current customer
 * @param {Object} filters - filters to apply to the query.
 * @returns {string} api query.
 */
function getGiftVoucherSummariesQuery(customerOrders, filters) {
    var orders = collections.map(customerOrders, function (customerOrder) {
        return customerOrder.orderNo;
    });
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var ordersStr = '';
    var filtersObj = filters || {};

    select = 'SELECT+Id,+Name,+'
    + 'Quantity__c,+Order_Product_Summary__r.Product2.StockKeepingUnit,+'
    + 'Order_Summary__r.OrderNumber,+'
    + 'Order_Product_Summary__r.Prepaid_Gift_Voucher_Order_ID__c,+'
    + 'Order_Product_Summary__r.Bill_ID__c,+'
    + 'BarCodeIdPlain__c,+Article_Code__c,+'
    + 'Denomination__c,+Issued_on__c,+Valid_Upto__c+';

    if (orders && typeof orders === 'object' && orders.length) {
        orders.forEach(function (orderNo) {
            ordersStr += "'" + orderNo + "'";
            if (orders.length > 1 && orderNo !== orders[orders.length - 1]) {
                ordersStr += ',';
            }
        });
    }
    from = 'FROM+Gift_Voucher_Denomination__c+';
    where = 'WHERE+Order_Summary__r.OrderNumber+In+(+' + ordersStr + '+)';

    if ('fromDate' in filtersObj) {
        where += '+AND+CreatedDate+>+' + filtersObj.fromDate;
    }

    if ('toDate' in filtersObj) {
        where += '+AND+CreatedDate+<+' + filtersObj.toDate;
    }

    if ('year' in filtersObj) {
        where += '+AND+CALENDAR_YEAR(CreatedDate)+=+' + filtersObj.year;
    }

    if (Object.keys(filtersObj).length === 0) {
        where += '+AND+CreatedDate+<>+NULL';
    }

    if (where.length <= 4000) {
        query = select + '+' + from + '+' + where;
        return query;
    }

    Logger.error('Where clause has exceeded length limit of 4000 characters');
    return null;
}

// eslint-enable
/**
 * Creates the SOM query to get the Cancel Orders by order numbers
 * @param {array} orders - order numbers.
 * @returns {string} api query.
 */
function getCancelOrder(orders) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var orderBy = '';
    var subQuery = getCancelOrderQuery();

    var ordersStr = '';
    if (orders && typeof orders === 'object' && orders.length) {
        orders.forEach(function (orderNo) {
            ordersStr += "'" + orderNo + "'";
            if (orders.length > 1 && orderNo !== orders[orders.length - 1]) {
                ordersStr += ',';
            }
        });
    }

    select = 'SELECT+Id,+Name,'
        + 'Cancel_Status__c,+'
        + 'Change_Order__r.GrandTotalAmount,+'
        + 'Order_Summary__r.OrderedDate,+'
        + 'Order_Summary__r.OrderNumber,+'
        + 'Order_Summary__r.Billing_Name__c,+'
        + 'Order_Summary__r.BillingAddress,+'
        + 'Order_Summary__r.billingInformation__c,+'
        + '('
        + subQuery
        + ')';
    from = 'FROM+Cancel_Order__c';
    where = 'WHERE+Order_Summary__r.OrderNumber+IN+(+' + ordersStr + '+)';
    orderBy = 'ORDER+BY+Order_Summary__r.OrderedDate+DESC+NULLS+LAST';

    if (where.length <= 4000) {
        query = select + '+' + from + '+' + where + '+' + orderBy;
        return query;
    }
    if (where.length > 4000) {
        Logger.error(
            'Where clause has exceeded length limit of 4000 characters'
        );
        return null;
    }
    return null;
}

function getReturnOrder(orders) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var orderBy = '';
    var subQuery = getReturnOrderQuery();

    var ordersStr = '';
    if (orders && typeof orders === 'object' && orders.length) {
        orders.forEach(function (orderNo) {
            ordersStr += "'" + orderNo + "'";
            if (orders.length > 1 && orderNo !== orders[orders.length - 1]) {
                ordersStr += ',';
            }
        });
    }

    select = 'SELECT+Id,Return_Status__c,'
    + 'CreatedDate,OrderSummaryId,'
    +  'OrderSummary.OrderNumber,'
    + '('
    + subQuery
    + ')';
    from = 'FROM+ReturnOrder';
    where = 'WHERE+OrderSummary.OrderNumber+IN+(+' + ordersStr + '+)';
    orderBy = 'ORDER+BY+OrderSummary.OrderedDate+DESC+NULLS+LAST';

    if (where.length <= 4000) {
        query = select + '+' + from + '+' + where + '+' + orderBy;
        return query;
    }
    if (where.length > 4000) {
        Logger.error(
            'Where clause has exceeded length limit of 4000 characters'
        );
        return null;
    }
    return null;
}

/**
 * Creates the SOM query to get the order history, if there is an error this function will return null
 * @param {array} orderNumbers - order numbers.
 * @param {string} orderSummaryId - SOM order summary ID
 * @param {Object} filters - filters to apply to the query.
 * @returns {string} api query.
 */
function getOrderSummaryQuery(orderNumbers, orderSummaryId, filters) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var orderBy = '';
    var filtersObj = filters || {};

    var orderItemSummaries = getOrderItemSummariesQuery();
    var orderDeliveryGroupSummaries = getOrderDeliveryGroupSummariesQuery();
    var orderPaymentSummaries = getOrderPaymentSummariesQuery();

    select = 'SELECT+Id,+'
        + 'AccountId,+'
        + 'OrderNumber,+'
        + 'OrderedDate,+'
        + 'Status,+'
        + 'Billing_Name__c,+'
        + 'BillingAddress,+'
        + 'BillingPhoneNumber,+'
        + 'BillingEmailAddress,+'
        + 'GrandTotalAmount,+'
        + 'BillingCountry,+'
        + 'mobileDialingCode__c,+'
        + 'customerTitle__c,+'
        + 'TotalAmount,+'
        + 'TotalTaxAmount,+'
        + 'TotalAdjustedDeliveryAmount,+'
        + 'TotalAdjustedProductAmount,+'
        + 'TotalDeliveryAdjDistAmount,+'
        + 'TotalProductAdjDistAmount,+'
        + '('
        + orderPaymentSummaries
        + '),+'
        + '('
        + orderItemSummaries
        + '),+'
        + '('
        + orderDeliveryGroupSummaries
        + ')';

    from = 'FROM+OrderSummary';

    if (orderNumbers) {
        var ordersStr = '';
        if (orderNumbers && typeof orderNumbers === 'object') {
            // if there is an array of order id's
            orderNumbers.forEach(function (orderNo) {
                ordersStr += "'" + orderNo + "'";
                if (
                    orderNumbers.length > 1
                    && orderNo !== orderNumbers[orderNumbers.length - 1]
                ) {
                    ordersStr += ',';
                }
            });
        }

        where = 'WHERE+OrderNumber+IN+(+' + ordersStr + '+)+AND+paymentMode__c+!=+\'COD\'';
    } else {
        where = "WHERE+Id+=+'" + orderSummaryId + "'" + '+AND+paymentMode__c+!=+\'COD\'';
    }

    orderBy = 'ORDER+BY+OrderedDate+DESC+NULLS+LAST';

    if ('fromDate' in filtersObj) {
        where += '+AND+OrderedDate+>+' + filtersObj.fromDate;
    }

    if ('toDate' in filtersObj) {
        where += '+AND+OrderedDate+<+' + filtersObj.toDate;
    }

    if ('year' in filtersObj) {
        where += '+AND+CALENDAR_YEAR(OrderedDate)+=+' + filtersObj.year;
    }

    if (Object.keys(filtersObj).length === 0) {
        where += '+AND+OrderedDate+<>+NULL';
    }

    if (where.length <= 4000) {
        query = select + '+' + from + '+' + where + '+' + orderBy;
        return query;
    }
    if (where.length > 4000) {
        Logger.error(
            'Where clause has exceeded length limit of 4000 characters'
        );
        return null;
    }
    return null;
}

/**
 * Creates the SOM query to get the FulfillmentOrderLineItem
 * @returns {string} api query.
 */
function getFulfillmentOrderLineItemsQuery() {
    var fulfillmentOrderLineItemsQuery;

    if (
        somPreferences.orderHistoryQuery
        && somPreferences.orderHistoryQuery.fulfillmentOrderLineItems
    ) {
        fulfillmentOrderLineItemsQuery = somPreferences.orderHistoryQuery.fulfillmentOrderLineItems;
    } else {
        fulfillmentOrderLineItemsQuery = 'SELECT+FulfillmentOrderLineItem.Id,'
            + 'FulfillmentOrderLineItem.OrderItemSummaryId,'
            + 'FulfillmentOrderLineItem.Quantity,'
            + 'FulfillmentOrderLineItem.TotalPrice,'
            + 'FulfillmentOrderLineItem.TotalTaxAmount+'
            + 'FROM+FulfillmentOrderLineItems+'
            + "WHERE+FulfillmentOrderLineItem.TypeCode='Product'";
    }

    return fulfillmentOrderLineItemsQuery;
}

/**
 * Creates the SOM query to get the FulfillmentOrderShipments
 * @param {array} fulfillmentOrderIDs - an array of IDs referencing the Fulfullment Orders
 * @returns {string} api query.
 */
function getOrderShipmentsQuery(fulfillmentOrderIDs) {
    var orderShipmentsQuery;
    if (
        somPreferences.orderHistoryQuery
        && somPreferences.orderHistoryQuery.fulfillmentOrderShipments
    ) {
        orderShipmentsQuery = somPreferences.orderHistoryQuery.fulfillmentOrderShipments;
    } else {
        orderShipmentsQuery = 'SELECT+'
            + 'Shipment.FulfillmentOrderId,'
            + 'Shipment.Id,'
            + 'Shipment.CreatedDate,'
            + 'Shipment.ShipmentNumber,'
            + 'Shipment.LastModifiedDate,'
            + 'Shipment.ShipToName,'
            + 'Shipment.Status,'
            + 'Shipment.Order_Status__c,'
            + 'Shipment.ActualDeliveryDate,'
            + 'Shipment.ExpectedDeliveryDate,'
            + 'Shipment.TrackingUrl,'
            + 'Shipment.TrackingNumber+';

        if (fulfillmentOrderIDs && fulfillmentOrderIDs.length) {
            orderShipmentsQuery += 'FROM+Shipment+';
            var formattedFulfillmentOrderIDs = [];
            fulfillmentOrderIDs.forEach(function (fulfillmentOrderID) {
                formattedFulfillmentOrderIDs.push(
                    "'" + fulfillmentOrderID + "'"
                );
            });
            orderShipmentsQuery
                += 'WHERE+Shipment.FulfillmentOrderId IN ('
                + formattedFulfillmentOrderIDs.join(',')
                + ')';
        } else {
            orderShipmentsQuery += 'FROM+FulfillmentOrderShipments';
        }
    }
    return orderShipmentsQuery;
}

/**
 * Creates the SOM query to get the FulfillmentOrderShipments
 * @param {string} accounIdRef - a ID referencing the result.
 * @returns {string} api query.
 */
function getAccountQuery(accounIdRef) {
    var accountQuery;
    if (
        somPreferences.orderHistoryQuery
        && somPreferences.orderHistoryQuery.accountQuery
    ) {
        accountQuery = somPreferences.orderHistoryQuery.accountQuery;
    } else {
        accountQuery = 'SELECT+'
            + 'FirstName,'
            + 'LastName,'
            + 'PersonEmail,'
            + 'BillingAddress,'
            + 'BillingCity,'
            + 'BillingCountry,'
            + 'Mobile_No_Extension__c,'
            + 'Salutation,'
            + 'BillingPostalCode,'
            + 'BillingState,'
            + 'BillingStreet,'
            + 'Phone+'
            + 'FROM+Account';
        if (accounIdRef) {
            accountQuery += "+WHERE+Id+=+'" + accounIdRef + "'";
        }
    }
    return accountQuery;
}

/**
 * Creates the SOM query to get the fulfillment information from SOM FulfillmentOrder.
 * @param {string} orderSummaryIdRef - a ID referencing the result of the OrderSummary query.
 * @param {string} ordersummariesIDsStr - SOM order IDs
 * @param {string} fulfillmentId - SOM fulfillment ID
 * @returns {string} api query.
 */
function getFulfillmentQuery(
    orderSummaryIdRef,
    ordersummariesIDsStr,
    fulfillmentId
) {
    var query;
    var select;
    var from;
    var where;

    var fulfillmentOrderLineItems = getFulfillmentOrderLineItemsQuery();
    var orderShipments = getOrderShipmentsQuery();

    select = 'SELECT+'
        + 'FulfillmentOrder.OrderSummaryId,'
        + 'FulfillmentOrder.id,'
        + 'FulfillmentOrder.DeliveryMethodId,'
        + 'FulfillmentOrder.CreatedDate,'
        + 'FulfillmentOrder.ItemCount,'
        + 'FulfillmentOrder.Status,'
        + 'FulfillmentOrder.StatusCategory,'
        + 'FulfillmentOrder.FulfilledToAddress,'
        + 'FulfillmentOrder.TotalAmount,'
        + 'FulfillmentOrder.TotalTaxAmount,'
        + '('
        + fulfillmentOrderLineItems
        + ')';

    select += ',(' + orderShipments + ')';

    from = 'FROM+FulfillmentOrder';

    where = '';

    if (orderSummaryIdRef) {
        where = "WHERE+FulfillmentOrder.OrderSummaryId+=+'"
            + orderSummaryIdRef
            + "'";
    } else if (ordersummariesIDsStr) {
        where = 'WHERE+FulfillmentOrder.OrderSummaryId+in+('
            + ordersummariesIDsStr
            + ')';
    } else {
        where = "WHERE+FulfillmentOrder.Id+=+'" + fulfillmentId + "'";
    }
    where += " AND FulfillmentOrder.Status != 'Cancelled'";

    query = select + '+' + from + '+' + where;

    return query;
}

/**
 * Creates the SOM query to get the FulfillmentOrderLineItem
 * @param {string} ref - a ID referencing the result of the OrderSummary query.
 * @returns {string} api query.
 */
function getPaymentMethodQuery(ref) {
    var query;
    var select;
    var from;
    var where;

    select = 'SELECT+'
        + 'CardPaymentMethod.Id,'
        + 'CardPaymentMethod.DisplayCardNumber,'
        + 'CardPaymentMethod.CardHolderName,'
        + 'CardPaymentMethod.ExpiryMonth,'
        + 'CardPaymentMethod.ExpiryYear,'
        + 'CardPaymentMethod.CardCategory,'
        + 'CardPaymentMethod.CardType,'
        + 'CardPaymentMethod.CardTypeCategory';
    from = 'FROM+CardPaymentMethod';
    where = '';
    if (ref) {
        where = "+ WHERE+CardPaymentMethod.Id+=+'" + ref + "'";
    }
    query = select + '+' + from + where;
    return query;
}

/**
 * Creates the SOM query to get the FulfillmentOrderLineItem
 * @param {string} ref - a ID referencing the result of the OrderSummary query.
 * @returns {string} api query.
 */
function getDeliveryMethodQuery(ref) {
    var query;
    var select;
    var from;
    var where;

    select = 'SELECT+Id,Name,Description,ProductId,ReferenceNumber';
    from = 'FROM+OrderDeliveryMethod';
    where = "WHERE+OrderDeliveryMethod.Id+=+'" + ref + "'";

    query = select + '+' + from + '+' + where;
    return query;
}

/**
 * Forms a query to get orderSummaries and fulfillments from SOM
 * @param {dw.util.SeekableIterator} customerOrders - orders connected to current customer
 * @param {Object} filters - filter object
 * @returns {string} query string.
 */
function getOrdersWithOneRequest(customerOrders, filters) {
    var apiResponse;
    var orders = collections.map(customerOrders, function (customerOrder) {
        return customerOrder.orderNo;
    });
    var svc = ServiceMgr.restComposite();
    var query = getOrderSummaryQuery(orders, null, filters);
    var cancelOrderSummariesQuery = getCancelOrder(orders);
    var returnOrderSummariesQuery = getReturnOrder(orders);
    if (query && query.length && query.length < 100000) {
        var payload;
        var fulfillmentQuery;
        payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url: ServiceMgr.restEndpoints.query + '/?q=' + query,
                    referenceId: 'refOrderSummaries'
                },
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + cancelOrderSummariesQuery,
                    referenceId: 'refCancelOrderSummaries'
                },
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + returnOrderSummariesQuery,
                    referenceId: 'refReturnOrderSummaries'
                }
            ]
        };
        // build the composite queries for fulfillments
        for (var i = 0; i < orders.length; i++) {
            fulfillmentQuery = getFulfillmentQuery(
                '@{refOrderSummaries.records[' + i + '].Id}',
                null
            );
            if (
                fulfillmentQuery
                && fulfillmentQuery.length > 0
                && fulfillmentQuery.length < 100000
            ) {
                payload.compositeRequest.push({
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + fulfillmentQuery,
                    referenceId: 'refFulfillmentOrders' + i
                });
            } else if (fulfillmentQuery && fulfillmentQuery.length > 100000) {
                omsCancelOrders.error(
                    'Fulfillment has exceeded length limit of 100000 characters'
                );
            }
        }
        var req = JSON.stringify(payload);
        omsCancelOrders.debug('Composite API request: {0}', JSON.stringify(req));
        apiResponse = svc.call(req);
        omsCancelOrders.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
        omsOnlineOrders.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
        if (!apiResponse || !apiResponse.ok) {
            omsCancelOrders.error('Error getting orders and fulfillments.');
        }
    } else if (query && query.length > 100000) {
        omsCancelOrders.error('Query has exceeded length limit of 100000 characters');
    }

    return apiResponse;
}

/**
 * make Payload For Order Item Summary Change
 * @param {Object} data - ordered items data
 * @param {boolean} shippingReductionFlag - shipping Reduction Flag
 * @returns {string} - response from SOM query
 */
function makePayloadForOrderItemSummaryChange(data, shippingReductionFlag) {
    var orderItems = data.lineItems;
    var payload = {
        inputs: [
            {
                orderSummaryId: data.summaryId,
                orderItemSummaryLineItemsToChangeInput: {
                    changeItems: []
                }
            }
        ]
    };
    for (var i = 0; i < orderItems.length; i++) {
        payload.inputs[0].orderItemSummaryLineItemsToChangeInput.changeItems.push(
            {
                orderItemSummaryId: orderItems[i].id,
                quantity: orderItems[i].quantity,
                reason: orderItems[i].reason,
                shippingReductionFlag: shippingReductionFlag || false
            }
        );
    }
    return payload;
}

/**
 * make Payload For Create Return Order
 * @param {Object} data - ordered items data
 * @param {boolean} canReduceShippingFlag - can reduce shipping flag
 * @returns {string} - response from SOM query
 */
function makePayloadForCreateReturnOrder(data, canReduceShippingFlag) {
    var orderItems = data.lineItems;
    var payload = {
        inputs: [
            {
                returnOrderInput: {
                    orderSummaryId: data.summaryId,
                    returnOrderLifeCycleType:
                        somPreferences.returnOrderLifeCycleType,
                    returnOrderLineItems: [],
                    status: 'Submitted'
                }
            }
        ]
    };

    for (var i = 0; i < orderItems.length; i++) {
        payload.inputs[0].returnOrderInput.returnOrderLineItems.push({
            canReduceShipping: canReduceShippingFlag || false,
            orderItemSummaryId: orderItems[i].id,
            quantityExpected: orderItems[i].quantity.toString(),
            reasonForReturn: orderItems[i].reason
        });
    }
    return payload;
}

/**
 * Gets the expected financial value for the proposed cancel action
 * and verifies that the action is eligible for the selected products.
 * @param {Object} cancelData - data for cancel ordered items
 * @returns {string} - response from SOM query
 */
function preCancelOrderItems(cancelData) {
    var apiResponse;
    var svc = ServiceMgr.restApi(somPreferences.somApiEndpoints.preCancelation);
    var payload = makePayloadForOrderItemSummaryChange(
        cancelData,
        somPreferences.cancelShippingReductionFlag
    );

    var req = JSON.stringify(payload);
    omsCancelOrders.debug('Pre Cancel Request: {0}', JSON.stringify(req));
    apiResponse = svc.call(req);
    omsCancelOrders.debug('Pre Cancel Response: {0}', JSON.stringify(apiResponse));
    return apiResponse;
}

/**
 * Change ordered items to cancel status, and a set of its financial values.
 * @param {Object} cancelData - data for cancel ordered items
 * @returns {string} - response from SOM query
 */
function cancelOrderItems(cancelData) {
    var apiResponse;
    var svc = ServiceMgr.restApi(somPreferences.somApiEndpoints.submitCancel);
    var payload = makePayloadForOrderItemSummaryChange(
        cancelData,
        somPreferences.cancelShippingReductionFlag
    );

    var req = JSON.stringify(payload);
    omsCancelOrders.debug('Submit Cancel Request: {0}', JSON.stringify(req));
    apiResponse = svc.call(req);
    omsCancelOrders.debug('Submit Cancel Response: {0}', JSON.stringify(apiResponse));
    return apiResponse;
}

/**
 * Gets the expected financial value for the proposed cancel action
 * and verifies that the action is eligible for the selected products.
 * @param {Object} returnData - data for return ordered items
 * @returns {string} - response from SOM query
 */
function preReturnOrderItems(returnData) {
    var apiResponse;
    var svc = ServiceMgr.restApi(somPreferences.somApiEndpoints.preReturn);
    var payload = makePayloadForOrderItemSummaryChange(
        returnData,
        somPreferences.returnShippingReductionFlag
    );

    var req = JSON.stringify(payload);
    apiResponse = svc.call(req);
    omsReturnOrders.debug('Pre Return Response: {0}', JSON.stringify(apiResponse));
    return apiResponse;
}

/**
 * Change ordered items to return status, and a set of its financial values.
 * @param {Object} returnData - data for return ordered items
 * @returns {string} - response from SOM query
 */
function returnOrderItems(returnData) {
    var apiResponse;
    var svc = ServiceMgr.restApi(somPreferences.somApiEndpoints.submitReturn);
    var payload = makePayloadForOrderItemSummaryChange(
        returnData,
        somPreferences.returnShippingReductionFlag
    );

    var req = JSON.stringify(payload);
    apiResponse = svc.call(req);
    omsReturnOrders.debug('Submit Return Response: {0}', JSON.stringify(apiResponse));
    return apiResponse;
}

/**
 * Creeate a return order
 * @param {Object} returnOrderData - data for return order
 * @returns {string} - response from SOM query
 */
function createReturnOrder(returnOrderData) {
    var apiResponse;
    var svc = ServiceMgr.restApi(
        somPreferences.somApiEndpoints.createReturnOrder
    );
    var payload = makePayloadForCreateReturnOrder(
        returnOrderData,
        somPreferences.returnShippingReductionFlag
    );
    var req = JSON.stringify(payload);
    apiResponse = svc.call(req);
    omsReturnOrders.debug('Pre Return Response: {0}', JSON.stringify(apiResponse));
    return apiResponse;
}

/**
 * Performs two queries to get orders summaries then fulfillments from SOM
 * @param {dw.util.SeekableIterator} customerOrders - orders connected to current customer
 * @param {Object} filters - filter Obj
 * @returns {Object} with two properties apiResponseOrdersummaries & apiResponseFulfillments.
 */
function getOrdersWithTwoRequests(customerOrders, filters) {
    var apiResponseOrdersummaries;
    var apiResponseFulfillments;
    var orders = collections.map(customerOrders, function (customerOrder) {
        return customerOrder.orderNo;
    });
    var query = getOrderSummaryQuery(orders, null, filters);
    var cancelOrderSummariesQuery = getCancelOrder(orders);
    var returnOrderSummariesQuery = getReturnOrder(orders);

    if (query && query.length && query.length < 100000) {
        var svc = ServiceMgr.restComposite();
        var svcfulfillment = ServiceMgr.restComposite();
        var orderSummariespayload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url: ServiceMgr.restEndpoints.query + '/?q=' + query,
                    referenceId: 'refOrderSummaries'
                },
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + cancelOrderSummariesQuery,
                    referenceId: 'refCancelOrderSummaries'
                },
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + returnOrderSummariesQuery,
                    referenceId: 'refReturnOrderSummaries'
                }
            ]
        };
        var req = JSON.stringify(orderSummariespayload);
        apiResponseOrdersummaries = svc.call(req);
        omsOnlineOrders.debug('Composite API response: {0}', JSON.stringify(apiResponseOrdersummaries.object));
        if (apiResponseOrdersummaries.ok) {
            var ordersummaries = apiResponseOrdersummaries.object.responseObj
                .compositeResponse[0].body.records;
            if (ordersummaries) {
                var orderSummariesArray = ordersummaries.map(
                    function (orderSummary) {
                        return orderSummary.Id;
                    }
                );
                // form a string order id's for the second query to get fulfillments
                var orderSummariesIDsStr = '';
                for (var i = 0; i < orderSummariesArray.length; i++) {
                    orderSummariesIDsStr += "'" + orderSummariesArray[i] + "'";
                    if (i < orderSummariesArray.length - 1) {
                        orderSummariesIDsStr += ',';
                    }
                }
                var fulFillmentsQuery = getFulfillmentQuery(
                    null,
                    orderSummariesIDsStr
                );
                var fulfillmentpayload = {
                    compositeRequest: [
                        {
                            method: 'GET',
                            url:
                                ServiceMgr.restEndpoints.query
                                + '/?q='
                                + fulFillmentsQuery,
                            referenceId: 'refFulfillments'
                        }
                    ]
                };
                req = JSON.stringify(fulfillmentpayload);
                apiResponseFulfillments = svcfulfillment.call(req);
                omsOnlinefullFillment.debug('Composite API response: {0}', JSON.stringify(apiResponseFulfillments.object));
                if (!apiResponseFulfillments.ok) {
                    Logger.error('Error getting fulfillments.');
                }
            } else {
                Logger.error('Error getting Order Summaries.');
            }
        } else {
            Logger.error('Error getting Order Summaries.');
        }
    } else if (query && query.length > 100000) {
        Logger.error('Query has exceeded length limit of 100000 characters');
    }
    return {
        apiResponseOrdersummaries: apiResponseOrdersummaries,
        apiResponseFulfillments: apiResponseFulfillments
    };
}

/**
 * Return an object containing response from SOM for orders and fulfillments by customer
 * @param {dw.customer.Customer} customer - current customer number
 * @param {Object} filters - filters object
 * @returns {Object} apiResponse - response from SOM query
 */
function getOrders(customer, filters) {
    // NOTE: currently we are using an existing orderID from within
    // digital to fill out the SOQL query string
    var orderHistory = customer.getOrderHistory();
    var customerOrders = orderHistory.getOrders(
        'status!={0}',
        'creationDate desc',
        Order.ORDER_STATUS_REPLACED
    );

    var apiResponse;
    var numberOfOrders = customerOrders.getCount();

    if (numberOfOrders > 0 && numberOfOrders <= 4) {
        // will make one request to SOM
        apiResponse = getOrdersWithOneRequest(customerOrders, filters);
        var compositeResponse = [];
        if (apiResponse && apiResponse.ok) {
            if (apiResponse.object.responseObj.compositeResponse) {
                for (
                    var k = 0;
                    k < apiResponse.object.responseObj.compositeResponse.length;
                    k++
                ) {
                    if (
                        apiResponse.object.responseObj.compositeResponse[k]
                            .httpStatusCode === 200
                    ) {
                        compositeResponse.push(
                            apiResponse.object.responseObj.compositeResponse[k]
                        );
                    }
                }
                apiResponse.object.responseObj.compositeResponse = compositeResponse;
            }

            if (
                apiResponse.object.responseObj.compositeResponse[0].body
                    .totalSize
                && apiResponse.object.responseObj.compositeResponse.length > 2
            ) {
                // combines the results from queries to produce an apiResponse that is uniform for mapping fulfillments and order summaries
                for (
                    var i = 2;
                    i < apiResponse.object.responseObj.compositeResponse.length;
                    i++
                ) {
                    var fulfillments = apiResponse.object.responseObj.compositeResponse[i].body
                        .records;
                    for (var j = 0; j < fulfillments.length; j++) {
                        apiResponse.object.responseObj.compositeResponse[1].body.records.push(
                            fulfillments[j]
                        );
                    }
                }
            }
        } else {
            Logger.error('Problem getting orders from SOM.');
        }
    } else if (numberOfOrders > 4) {
        // will make two requests to SOM
        var apiResponseObject = getOrdersWithTwoRequests(
            customerOrders,
            filters
        );
        if (
            apiResponseObject
            && apiResponseObject.apiResponseOrdersummaries
            && apiResponseObject.apiResponseFulfillments
        ) {
            apiResponse = apiResponseObject.apiResponseOrdersummaries;
            // combines the results from queries to produce an apiResponse that is uniform for mapping fulfillments and order summaries
            apiResponse.object.responseObj.compositeResponse.push(
                apiResponseObject.apiResponseFulfillments.object.responseObj
                    .compositeResponse[0]
            );
        } else {
            Logger.error('Problem getting both orders and fulfillments.');
        }
    }

    return apiResponse;
}

/**
 * Return an object containing response from SOM for orders and fulfillments by orderNumbers
 * @param {array} orderNumbers - order numbers
 * @returns {OrderSummary} order summary instance.
 */
function getOrdersSummary(orderNumbers) {
    var fulfillmentQuery;
    var paymentMethodQuery;
    var deliveryMethodQuery;
    var accountQuery;
    var apiResponse;
    var payload;
    var svc = ServiceMgr.restComposite();
    var query = getOrderSummaryQuery(orderNumbers, null, null);

    if (query && query.length && query.length < 100000) {
        var orderSummaryIdRef = '@{refOrderSummaries.records[0].Id}';
        var accountIdRef = '@{refOrderSummaries.records[0].AccountId}';
        var orderPaymentMethodRef = '@{refOrderSummaries.records[0].OrderPaymentSummaries.records[0].PaymentMethodId}';
        var orderDeliveryMethodRef = '@{refOrderSummaries.records[0].OrderDeliveryGroupSummaries.records[0].OrderDeliveryMethodId}';

        fulfillmentQuery = getFulfillmentQuery(orderSummaryIdRef, null);
        paymentMethodQuery = getPaymentMethodQuery(orderPaymentMethodRef);
        deliveryMethodQuery = getDeliveryMethodQuery(orderDeliveryMethodRef);
        accountQuery = getAccountQuery(accountIdRef);

        if (
            fulfillmentQuery
            && fulfillmentQuery.length > 0
            && fulfillmentQuery.length < 100000
        ) {
            payload = {
                compositeRequest: [
                    {
                        method: 'GET',
                        url: ServiceMgr.restEndpoints.query + '/?q=' + query,
                        referenceId: 'refOrderSummaries'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + fulfillmentQuery,
                        referenceId: 'refFulfillmentOrders0'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + paymentMethodQuery,
                        referenceId: 'paymentMethod'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + accountQuery,
                        referenceId: 'account'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + deliveryMethodQuery,
                        referenceId: 'deliveryMethod'
                    },
                    {
                        // for workaround
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + getOrderShipmentsQuery([
                                '@{refFulfillmentOrders0.records[0].Id}'
                            ]),
                        referenceId: 'shipment'
                    }
                ]
            };
            var req = JSON.stringify(payload);
            apiResponse = svc.call(req);
            omsOnlineOrders.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
        } else if (fulfillmentQuery && fulfillmentQuery.length > 100000) {
            Logger.error(
                'Fulfillment has exceeded length limit of 100000 characters'
            );
        }
    } else if (query && query.length > 100000) {
        Logger.error('Query has exceeded length limit of 100000 characters');
    }

    return apiResponse;
}

/**
 * Return an object containing response from SOM for order and fulfillment by orderSummaryId and fulfillmentId
 * @param {string} orderSummaryId - SOM order summary ID
 * @param {string} fulfillmentId - SOM fulfillment ID
 * @returns {Object} apiResponse - response from SOM query
 */
function getOrderAndFulfillment(orderSummaryId, fulfillmentId) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var orderSummaryQuery = getOrderSummaryQuery(null, orderSummaryId, null);

    if (
        orderSummaryQuery
        && orderSummaryQuery.length
        && orderSummaryQuery.length < 100000
    ) {
        var orderSummaryIdRef = '@{refOrderSummaries.records[0].Id}';
        var accountIdRef = '@{refOrderSummaries.records[0].AccountId}';
        var orderPaymentMethodRef = '@{refOrderSummaries.records[0].OrderPaymentSummaries.records[0].PaymentMethodId}';
        var orderDeliveryMethodRef = '@{refOrderSummaries.records[0].OrderDeliveryGroupSummaries.records[0].OrderDeliveryMethodId}';
        var fulfillmentQuery;
        var paymentMethodQuery;
        var deliveryMethodQuery;
        var accountQuery;

        if (fulfillmentId) {
            fulfillmentQuery = getFulfillmentQuery(null, null, fulfillmentId);
        } else {
            fulfillmentQuery = getFulfillmentQuery(orderSummaryIdRef);
        }

        paymentMethodQuery = getPaymentMethodQuery(orderPaymentMethodRef);
        accountQuery = getAccountQuery(accountIdRef);
        deliveryMethodQuery = getDeliveryMethodQuery(orderDeliveryMethodRef);
        if (
            fulfillmentQuery
            && fulfillmentQuery.length > 0
            && fulfillmentQuery.length < 100000
        ) {
            var payload = {
                compositeRequest: [
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + orderSummaryQuery,
                        referenceId: 'refOrderSummaries'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + fulfillmentQuery,
                        referenceId: 'refFulfillmentOrders0'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + paymentMethodQuery,
                        referenceId: 'paymentMethod'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + accountQuery,
                        referenceId: 'account'
                    },
                    {
                        method: 'GET',
                        url:
                            ServiceMgr.restEndpoints.query
                            + '/?q='
                            + deliveryMethodQuery,
                        referenceId: 'deliveryMethod'
                    }
                ]
            };
            var req = JSON.stringify(payload);
            apiResponse = svc.call(req);
            omsOnlinefullFillment.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
        } else if (fulfillmentQuery && fulfillmentQuery.length > 100000) {
            Logger.error(
                'fulfillmentQuery in getOrderAndFulfillment has exceeded length limit of 100000 characters'
            );
        }
    } else if (orderSummaryQuery && orderSummaryQuery.length > 100000) {
        Logger.error(
            'orderSummaryQuery in getOrderAndFulfillment has exceeded length limit of 100000 characters'
        );
    }
    return apiResponse;
}

/** * Return an object containing response from SOM for order and fulfillment by orderSummaryId
 * @param {string} orderSummaryId - SOM order summary ID
 * @returns {Object} apiResponse - response from SOM query
 */
function getCustomOrderAndFulfillment(orderSummaryId) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var cancelOrderSummariesQuery;

    if (orderSummaryId) {
        cancelOrderSummariesQuery = getCancelOrderSummariesQuery(orderSummaryId);
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + cancelOrderSummariesQuery,
                    referenceId: 'refCancelOrderSummaries'
                }
            ]
        };
        var req = JSON.stringify(payload);
        apiResponse = svc.call(req);
        omsCancelOrders.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
    } else {
        Logger.error(
            'orderSummaryQuery in getCustomOrderAndFulfillment has exceeded length limit of 100000 characters'
        );
    }
    return apiResponse;
}

/**
 * Return an object containing response from SOM for shipment status dates by shipment numbers
 * @param {array} shipmentNumbers - shipment numbers for the shipments
 * @returns {Object} apiResponse - response from SOM query
 */
function getShippingStatusDatesQuery(shipmentNumbers) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';

    select = 'SELECT+Id,'
    + 'NewValue,+'
    + 'ShipmentId,+'
    + 'CreatedDate,+'
    + 'Field';
    from = 'FROM+ShipmentHistory';
    where =
        "WHERE+Shipment.ShipmentNumber+in+('" + shipmentNumbers.join("','") + "')+AND+Field+='Status'";
        query = select + '+' + from + '+' + where;
        return query;
}

/**
 * Return an object containing response from SOM for cancel status dates by cancel order item summary names
 * @param {array} cancelOrderItemSummaryName - cancel order item summary names for the cancelled items
 * @returns {Object} apiResponse - response from SOM query
 */
function getCancelStatusDatesQuery(cancelOrderItemSummaryName) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';

    var names = cancelOrderItemSummaryName;
    if (!Array.isArray(names)) {
        names = [names];
    }

    select = 'SELECT+Id,'
    + 'Field,+'
    + 'NewValue,+'
    + 'Parent.Name,+'
    + 'CreatedDate';
    from = 'FROM+Cancel_Order__History';
    where =
        "WHERE+Field+=+'status__c'+AND+Parent.Name+IN+('" + names.join("','") + "')";
    query = select + '+' + from + '+' + where;
    return query;
}

/**
 * Return an object containing response from SOM for return status dates by return order item summary names
 * @param {array} returnOrderIds - return order item summary names for the returned items
 * @returns {Object} apiResponse - response from SOM query
 */
function getReturnStatusDatesQuery(returnOrderIds) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';

    var ids = returnOrderIds;
    if (!Array.isArray(ids)) {
        ids = [ids];
    }

    select = 'SELECT+Id,'
    + 'ReturnOrder.ReturnOrderNumber,+'
    + 'NewValue,+'
    + 'CreatedDate,+'
    + 'Field';
    from = 'FROM+ReturnOrderHistory';
    where =
        "WHERE+Field+=+'Status'+AND+ReturnOrderId+IN+('" + ids.join("','") + "')";
    query = select + '+' + from + '+' + where;
    return query;
}

/**
 * Return an object containing response from SOM for shipment status dates by shipment numbers
 * @param {array} shipmentNumbers - shipment numbers for the shipments
 * @returns {Object} apiResponse - response from SOM query
 */
function getShippingStatusDates(shipmentNumbers) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var shippingStatusDatesQuery;

    if (shipmentNumbers && shipmentNumbers.length) {
        shippingStatusDatesQuery = getShippingStatusDatesQuery(shipmentNumbers);
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + shippingStatusDatesQuery,
                    referenceId: 'refShippingStatusDates'
                }
            ]
        };
        var req = JSON.stringify(payload);
        apiResponse = svc.call(req);
        omsShipmentStatus.debug('Shipping Status Dates Query: {0}', shippingStatusDatesQuery);
        omsShipmentStatus.debug('Shipping Status Dates Response: {0}', JSON.stringify(apiResponse.object));
    } else {
        omsShipmentStatus.error(
            'shippingStatusDatesQuery in getShippingStatusDates has exceeded length limit of 100000 characters'
        );
    }
    return apiResponse;
}

/**
 * Return an object containing response from SOM for cancel status dates by cancel order item summary names
 * @param {array} cancelOrderItemSummaryName - cancel order item summary names for the cancelled items
 * @returns {Object} apiResponse - response from SOM query
 */
function getCancelStatusDates(cancelOrderItemSummaryName) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var cancelStatusDatesQuery;

    if (cancelOrderItemSummaryName) {
        cancelStatusDatesQuery = getCancelStatusDatesQuery(cancelOrderItemSummaryName);
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + cancelStatusDatesQuery,
                    referenceId: 'refCancelStatusDates'
                }
            ]
        };
        var req = JSON.stringify(payload);
        apiResponse = svc.call(req);
        omsShipmentStatus.debug('Cancel Status Dates Query: {0}', cancelStatusDatesQuery);
        omsShipmentStatus.debug('Cancel Status Dates Response: {0}', JSON.stringify(apiResponse.object));
    } else {
        omsShipmentStatus.error(
            'cancelStatusDatesQuery in getCancelStatusDates has exceeded length limit of 100000 characters'
        );
    }
    return apiResponse;
}

/**
 * Return an object containing response from SOM for return status dates by return order item summary names
 * @param {array} returnOrderIds - return order item summary names for the returned items
 * @returns {Object} apiResponse - response from SOM query
 */
function getReturnStatusDates(returnOrderItemId) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var returnStatusDatesQuery;

    if (returnOrderItemId) {
        returnStatusDatesQuery = getReturnStatusDatesQuery(returnOrderItemId);
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + returnStatusDatesQuery,
                    referenceId: 'refReturnStatusDates'
                }
            ]
        };
        var req = JSON.stringify(payload);
        apiResponse = svc.call(req);
        omsShipmentStatus.debug('Return Status Dates Query: {0}', returnStatusDatesQuery);
        omsShipmentStatus.debug('Return Status Dates Response: {0}', JSON.stringify(apiResponse.object));
    } else {
        omsShipmentStatus.error(
            'returnStatusDatesQuery in getReturn StatusDates has exceeded length limit of 100000 characters'
        );
    }
    return apiResponse;
}

/** * Return an object containing response from SOM for tracking number summaries by tracking number
 * @param {string} trackingNumber - tracking number for the shipment
 * @param {string} phoneNumber - phone number associated with the shipment
 * @returns {Object} apiResponse - response from SOM query
 */
function getTrackingNumberSummariesQuery(trackingNumber, phoneNumber, countryCode) {
    var query = '';
    var select = '';
    var from = '';
    var where = '';
    var erpCustomerID;
    if (customer) {
       erpCustomerID = customer && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId ? customer.profile.custom.erpCustomerId : '';
       select = 'SELECT+Id,OrderSummaryId,TrackingUrl,'
               + 'OrderSummary.OrderNumber';
       from = 'FROM+Shipment';
       where = "WHERE+TrackingNumber+=+'" + trackingNumber + "'+AND+FulfillmentOrder.FulfilledToPhone+=+'" + phoneNumber + "'+AND+FulfillmentOrder.OrderSummary.mobileDialingCode__c+=+'" + countryCode + "'" + "+AND+FulfillmentOrder.Account.erpCustomerId__c+=+'" + erpCustomerID + "'";
       if (where.length <= 4000) {
           query = select + '+' + from + '+' + where;
           return query;
       }
       if (where.length > 4000) {
           Logger.error(
               'Where clause has exceeded length limit of 4000 characters'
           );
           return null;
       }
    }

    return null;
}

/** * Return an object containing response from SOM for tracking number status
 * @param {string} trackingNumber - tracking number for the shipment
 * @param {string} phoneNumber - phone number associated with the shipment
 * @returns {Object} apiResponse - response from SOM query
 */
function getTrackingNumberStatus(trackingNumber, phoneNumber, countryCode) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var trackingNumberSummariesQuery;

    if (trackingNumber && phoneNumber) {
        trackingNumberSummariesQuery = getTrackingNumberSummariesQuery(trackingNumber, phoneNumber, countryCode);
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + trackingNumberSummariesQuery,
                    referenceId: 'refTrackingNumberSummaries'
                }
            ]
        };
        var req = JSON.stringify(payload);
        omsTrackingNumber.debug('Composite API request: {0}', req);
        apiResponse = svc.call(req);
        omsTrackingNumber.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
    } else {
        Logger.error(
            'trackingNumber in getTrackingNumberStatus is invalid or missing'
        );
    }
    return apiResponse;
}

/**
 * Return an object containing response from SOM for gift voucher details by customer
 * @param {dw.customer.Customer} customer - current customer number
 * @param {Object} filters - filters object
 * @returns {Object} apiResponse - response from SOM query
 */
function getGiftVoucherDetails(customer, filters) {
    var orderHistory = customer.getOrderHistory();
    var customerOrders = orderHistory.getOrders(
        'status!={0}',
        'creationDate desc',
        Order.ORDER_STATUS_REPLACED
    );
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var giftVoucherOrderSummariesQuery;
    var numberOfOrders = customerOrders.getCount();
    if (numberOfOrders > 0 && numberOfOrders <= 4) {
        giftVoucherOrderSummariesQuery = getGiftVoucherSummariesQuery(customerOrders, filters);
        var singlePayload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + giftVoucherOrderSummariesQuery,
                    referenceId: 'refGiftVoucherOrderSummaries'
                }
            ]
        };
        var reqSingle = JSON.stringify(singlePayload);
        apiResponse = svc.call(reqSingle);
    } else if (numberOfOrders > 4) {
        // will make two requests to SOM
        giftVoucherOrderSummariesQuery = getGiftVoucherSummariesQuery(customerOrders, filters);
        var multiplePayload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + giftVoucherOrderSummariesQuery,
                    referenceId: 'refGiftVoucherOrderSummaries'
                }
            ]
        };
        var reqMultiple = JSON.stringify(multiplePayload);
        apiResponse = svc.call(reqMultiple);
    }
    return apiResponse;
}

/**
 * Gets the return order status for a given SFCC order ID
 * @param {string} orderID - SFCC order ID
 * @returns {Object} result - object containing return order statuses
 */
function getReturnOrderStatus(orderID) {
    var result = {
        ok: false,
        orderNo: orderID,
        items: [],
        statusesByReturnOrderId: {}
    };

    try {
        var sfccOrder = OrderMgr.getOrder(orderID);
        if (empty(sfccOrder)) {
            omsReturnOrders.warn('getReturnOrderStatus: SFCC Order not found for orderNo {0}', orderID);
            return result;
        }

        var plis = sfccOrder.getAllProductLineItems();
        if (empty(plis)) {
            result.ok = true;
            return result;
        }

        var returnOrderIds = [];
        var pliIt = plis.iterator();
        while (pliIt.hasNext()) {
            var pli = pliIt.next();
            var customReturnOrderId = pli && pli.custom && pli.custom.returnOrderID;
            if (!empty(customReturnOrderId)) {
                returnOrderIds.push(String(customReturnOrderId));
            }
        }

        if (!returnOrderIds.length) {
            result.ok = true;
            return result;
        }

        // De-dupe ids
        var seen = {};
        var uniqueReturnOrderIds = [];
        returnOrderIds.forEach(function (id) {
            if (!seen[id]) {
                seen[id] = true;
                uniqueReturnOrderIds.push(id);
            }
        });

        // Query SOM ReturnOrder for each returnOrderId
        uniqueReturnOrderIds.forEach(function (returnOrderId) {
            var select = 'SELECT+Return_Status__c';
            var from = 'FROM+ReturnOrder';
            var where = "WHERE+Id+=+'" + returnOrderId + "'";
            var query = select + '+' + from + '+' + where;

            if (where.length > 4000) {
                omsReturnOrders.error('getReturnOrderStatus: Where clause exceeded length limit for returnOrderId {0}', returnOrderId);
                result.statusesByReturnOrderId[returnOrderId] = null;
                return;
            }

            var svc = ServiceMgr.restComposite();
            var payload = {
                compositeRequest: [
                    {
                        method: 'GET',
                        url: ServiceMgr.restEndpoints.query + '/?q=' + query,
                        referenceId: 'refReturnOrder'
                    }
                ]
            };

            var req = JSON.stringify(payload);
            var apiResponse = svc.call(req);
            omsReturnOrders.debug('getReturnOrderStatus: API response for returnOrderId {0}: {1}', returnOrderId, JSON.stringify(apiResponse, null, 4));

            if (apiResponse && apiResponse.ok && apiResponse.object && apiResponse.object.responseObj && apiResponse.object.responseObj.compositeResponse && apiResponse.object.responseObj.compositeResponse[0]) {
                var comp = apiResponse.object.responseObj.compositeResponse[0];
                var status = null;
                if (comp.httpStatusCode === 200 && comp.body && comp.body.records && comp.body.records.length) {
                    status = comp.body.records[0].Return_Status__c || null;
                }
                result.statusesByReturnOrderId[returnOrderId] = status;
            } else {
                omsReturnOrders.error('getReturnOrderStatus: Error querying ReturnOrder status for returnOrderId {0}. Response: {1}', returnOrderId, JSON.stringify(apiResponse, null, 4));
                result.statusesByReturnOrderId[returnOrderId] = null;
            }
        });

        // Build per-line-item status list
        var pliIt2 = sfccOrder.getAllProductLineItems().iterator();
        while (pliIt2.hasNext()) {
            var pli2 = pliIt2.next();
            var roid = pli2 && pli2.custom && pli2.custom.returnOrderID;
            if (!empty(roid)) {
                roid = String(roid);
                result.items.push({
                    productId: pli2.productID,
                    uuid: pli2.UUID,
                    returnOrderId: roid,
                    returnStatus: result.statusesByReturnOrderId[roid] || null
                });
            }
        }

        result.ok = true;
        return result;
    } catch (e) {
        omsReturnOrders.error('getReturnOrderStatus: Unexpected error for orderNo {0}. Error: {1}', orderID, e && e.message);
        return result;
    }
}

function getReturnOrderItemStatus(orderID) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;
    var returnOrderQuery;
    if (orderID) {
        returnOrderQuery = getReturnOrderStatusQuery(orderID);

        var svc = ServiceMgr.restComposite();
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url: ServiceMgr.restEndpoints.query + '/?q='
                    + returnOrderQuery,
                    referenceId: 'refReturnOrder'
                }
            ]
        };

        var req = JSON.stringify(payload);
        apiResponse = svc.call(req);
        omsReturnOrders.debug('getReturnOrderItemStatus: API response for orderID {0}: {1}', orderID, JSON.stringify(apiResponse, null, 4));

        if (apiResponse && apiResponse.ok && apiResponse.object && apiResponse.object.responseObj && apiResponse.object.responseObj.compositeResponse && apiResponse.object.responseObj.compositeResponse[0]) {
            return apiResponse;
        } else {
            omsReturnOrders.error('getReturnOrderItemStatus: Error querying ReturnOrder item status for orderID {0}. Response: {1}', orderID, JSON.stringify(apiResponse, null, 4));
            return null;
        }
    } else {
        omsReturnOrders.warn('getReturnOrderItemStatus: No orderID provided');
        return null;
    }
}

/**
 * Gets shipments for a given Fulfillment Order
 *
 * @param {array} fulfillmentOrderIDs - Fulfillment order ID associated with shipment
 * @returns {Object} apiResponse - response from SOM query
 */
function getShipments(fulfillmentOrderIDs) {
    var svc = ServiceMgr.restComposite();
    var apiResponse;

    if (fulfillmentOrderIDs && fulfillmentOrderIDs.length) {
        var payload = {
            compositeRequest: [
                {
                    method: 'GET',
                    url:
                        ServiceMgr.restEndpoints.query
                        + '/?q='
                        + getOrderShipmentsQuery(fulfillmentOrderIDs),
                    referenceId: 'shipment'
                }
            ]
        };
        var req = JSON.stringify(payload);
        apiResponse = svc.call(req);
        shippmentStatus.debug('Composite API response: {0}', JSON.stringify(apiResponse.object));
    }

    return apiResponse;
}

/**
 * Return customer most recent order, in the case of an error this function can return undefined
 * @param {dw.customer.Customer} customer - current customer number
 * @returns {OrderSummary} order summary instance.
 */
function getLastOrder(customer) {
    // NOTE: currently we are using an existing orderID from within
    // digital to fill out the SOQL query string
    var orderHistory = customer.getOrderHistory();
    var customerOrders = orderHistory.getOrders(
        'status!={0}',
        'creationDate desc',
        Order.ORDER_STATUS_REPLACED
    );

    var apiResponse;
    if (customerOrders.getCount() > 0) {
        var order = customerOrders.first();
        apiResponse = getOrdersSummary([order.orderNo]);
    }

    return apiResponse;
}

module.exports = {
    getLastOrder: getLastOrder,
    getOrders: getOrders,
    getOrdersSummary: getOrdersSummary,
    getOrdersWithOneRequest: getOrdersWithOneRequest,
    getOrdersWithTwoRequests: getOrdersWithTwoRequests,
    getOrderAndFulfillment: getOrderAndFulfillment,
    getCustomOrderAndFulfillment: getCustomOrderAndFulfillment,
    getShipments: getShipments,
    getCancelOrderSummariesQuery: getCancelOrderSummariesQuery,
    getOrderSummaryQuery: getOrderSummaryQuery,
    preCancelOrderItems: preCancelOrderItems,
    cancelOrderItems: cancelOrderItems,
    preReturnOrderItems: preReturnOrderItems,
    returnOrderItems: returnOrderItems,
    createReturnOrder: createReturnOrder,
    getReturnOrderStatus: getReturnOrderStatus,
    getGiftVoucherDetails: getGiftVoucherDetails,
    getGiftVoucherSummariesQuery: getGiftVoucherSummariesQuery,
    getReturnOrderItemStatus: getReturnOrderItemStatus,
    getTrackingNumberStatus: getTrackingNumberStatus,
    getShippingStatusDates: getShippingStatusDates,
    getCancelStatusDates: getCancelStatusDates,
    getReturnStatusDates: getReturnStatusDates
};
