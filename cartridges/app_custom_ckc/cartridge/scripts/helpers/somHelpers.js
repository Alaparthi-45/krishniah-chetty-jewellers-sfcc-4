'use strict';

var utilHelpers = require('*/cartridge/scripts/helpers/utilHelpers');
var somPreferences = require('*/cartridge/config/somPreferences');
var FulfillmentOrder = require('*/cartridge/models/somFulfillmentOrder');
var Shipment = require('*/cartridge/models/somShipment');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * From the given SOM OrderSummary response, create mapping objects for these order relationships
 *   OrderSummary and OrderItemSummary
 *   OrderSummary and OrderDeliveryGroupSummary
 *   OrderSummary and OrderPaymentSummary
 *  This function will return a brand new object containing the different mappings.
 *
 * @param {Object} somOrderSummaries - The OrderSummary response from the SOM composite request
 *                                     containing an array of order summary.
 * @param {Object} somOrderPayment - The OrderPayment response from the SOM composite request
 *                                     containing an array of order payment information.
 * @returns {Object} a object containing multiple objects for mapping order summary information
 *                   OrderSummaryId: OrderItemSummary objects
 *                                   OrderItemSummaryId: OrderItemSummary object
 *                   OrderSummaryId: OrderDeliveryGroupSummary objects
 *                                   OrderDeliveryGroupSummaryId: OrderDeliveryGroupSummary object
 *                   OrderSummaryId: OrderPaymentSummary objects
 *                                   OrderPaymentSummaryID: OrderPaymentSummary object
 */
function createOrderSummaryMapObjects(somOrderSummaries, somOrderPayment) {
    var orderSummaries = {};
    var orderSummaryToOrderItemSummaries = {};
    var orderSummaryToOrderDeliveryGroupSummaries = {};
    var orderSummaryToOrderPaymentSummaries = {};

    somOrderSummaries.body.records.forEach(function (somOrderSummary) {
        orderSummaries['_' + somOrderSummary.Id] = somOrderSummary;

        // Create mapping for orderItemSummary
        var orderItemSummaries = {};
        somOrderSummary.OrderItemSummaries.records.forEach(function (orderItemSummary) {
            orderItemSummaries['_' + orderItemSummary.Id] = orderItemSummary;
        });
        orderSummaryToOrderItemSummaries['_' + somOrderSummary.Id] = orderItemSummaries;

        // Create mapping for orderDeliveryGroupSummary
        var orderDeliveryGroupSummaries = {};
        somOrderSummary.OrderDeliveryGroupSummaries.records.forEach(function (orderDeliveryGroupSummary) {
            orderDeliveryGroupSummaries['_' + orderDeliveryGroupSummary.Id] = orderDeliveryGroupSummary;
        });
        orderSummaryToOrderDeliveryGroupSummaries['_' + somOrderSummary.Id] = orderDeliveryGroupSummaries;

        // Create mapping for orderPaymentSummary
        if (somOrderPayment) {
            var orderPaymentSummaries = {};
            somOrderPayment.body.records.forEach(function (orderPaymentSummary) {
                orderPaymentSummaries['_' + orderPaymentSummary.Id] = orderPaymentSummary;
            });
            orderSummaryToOrderPaymentSummaries['_' + somOrderSummary.Id] = orderPaymentSummaries;
        }
    });

    return {
        orderSummaries: orderSummaries,
        orderSummaryToOrderItemSummaries: orderSummaryToOrderItemSummaries,
        orderSummaryToOrderDeliveryGroupSummaries: orderSummaryToOrderDeliveryGroupSummaries,
        orderSummaryToOrderPaymentSummaries: orderSummaryToOrderPaymentSummaries
    };
}

/**
 * From the given SOM FulfillmentOrder response, create mapping object
 *   OrderSummary and FulfillmentOrder
 * This function handle the case where fulfillment orders are made in separate composite requests
 * in which case the new mapping will be added to the existing mapping.
 *
 * @param {Object} somFulfillmentOrders - The FulfillmentOrder response from the SOM composite request
 *                                          containing an array of fulfillment order.
 * @param {{Object}} existingOrderSummaryToFulfillmentOrders - order summary to fulfillment orders map
 * @returns {Object} a object containing the mapping order summary to fulfillment order
 *                       OrderSummaryId: FulfillmentOrder objects.
 *                   New mapping will be add to the existing map.
 */
function createFulfillmentOrderMapObjects(somFulfillmentOrders, existingOrderSummaryToFulfillmentOrders) {
    var orderSummaryToFulfillmentOrders = existingOrderSummaryToFulfillmentOrders;
    if (existingOrderSummaryToFulfillmentOrders == null) {
        orderSummaryToFulfillmentOrders = {};
    }

    if (somFulfillmentOrders.body.records.length > 0) {
        somFulfillmentOrders.body.records.forEach(function (somFulfillmentOrder) {
            var orderSummaryId = somFulfillmentOrder.OrderSummaryId;
            var fulfillmentOrders;
            if (orderSummaryToFulfillmentOrders['_' + orderSummaryId]) {
                fulfillmentOrders = orderSummaryToFulfillmentOrders['_' + orderSummaryId];
                fulfillmentOrders['_' + somFulfillmentOrder.Id] = somFulfillmentOrder;
            } else {
                fulfillmentOrders = {};
                fulfillmentOrders['_' + somFulfillmentOrder.Id] = somFulfillmentOrder;
                orderSummaryToFulfillmentOrders['_' + orderSummaryId] = fulfillmentOrders;
            }
        });
    }

    return {
        orderSummaryToFulfillmentOrders: orderSummaryToFulfillmentOrders
    };
}

/**
 * Creates a map from fulfillment order ID to shipments list
 * @param {Object} somApiShipments -- Shipments section of API response
 * @returns {Object} FO to shipment map
 */
function createShipmentMapObjects(somApiShipments) {
    var fulfillmentOrderToShipments = {};

    if (
        somApiShipments
        && somApiShipments.httpStatusCode !== 400
        && somApiShipments.body
        && Array.isArray(somApiShipments.body.records)
    ) {
        somApiShipments.body.records.forEach(function (somApiShipment) {
            var shipment = new Shipment(somApiShipment);
            var fulfillmentOrderIdKey = '_' + shipment.fulfillmentOrderId;
            if (fulfillmentOrderIdKey in fulfillmentOrderToShipments) {
                fulfillmentOrderToShipments[fulfillmentOrderIdKey].push(shipment);
            } else {
                fulfillmentOrderToShipments[fulfillmentOrderIdKey] = [shipment];
            }
        });
    }

    return {
        fulfillmentOrderToShipments: fulfillmentOrderToShipments
    };
}

/**
 *
 * @param {Object} somOrderDeliveryMethods - The OrderDelivermethods response from the SOM composite request
 *                                           containing an array of information like deliver method ID,
 *                                           deliver method name.
 * @returns {{}} - an object containing the mapping of deliver method ID to deliver method name
 */
function createOrderDeliveryMethodMapObjects(somOrderDeliveryMethods) {
    var orderDeliveryMethods = {};

    somOrderDeliveryMethods.body.records.forEach(function (somOrderDeliveryMethod) {
        orderDeliveryMethods[somOrderDeliveryMethod.Id] = somOrderDeliveryMethod;
    });
    return orderDeliveryMethods;
}

/**
 *
 * @param {Object} apiFulfillmentOrder - Compute the status of the fulfillment.
 * @returns {string} - a string indicating the fulfillment has a "InProgress" or "Shipped" status
 */
function getFulfillmentStatus(apiFulfillmentOrder) {
    var fulfillmentStatus;
    var FULFILLED = somPreferences.statusFulfilled;
    if (apiFulfillmentOrder.Status === FULFILLED && apiFulfillmentOrder.FulfillmentOrderShipments && apiFulfillmentOrder.FulfillmentOrderShipments.records.length > 0) {
        // If the fulfillment has shipment(s), then fulfillment has a "Shipped" status.
        fulfillmentStatus = somPreferences.statusShipped;
    } else {
        fulfillmentStatus = somPreferences.statusInProgress;
    }
    return fulfillmentStatus;
}

/**
 *
 * @param {Object} config - an object cotaining information to create the list of fulfill items
 * @property {Array} orderItemSummaries - a list of SOM orderItemSummaries object
 * @property {string} currencyCode - the currencyCode
 * @property {boolean} hasFulfillment - a flag indicating fulfillment(s) exist in order
 * @returns {Array} - a list of order items those have not yet fulfilled.
 */
function getNoneFulfillOrderLineItems(config) {
    var orderItemSummaries = config.orderItemSummaries;
    var currencyCode = config.currencyCode;
    var hasFulfillment = config.hasFulfillment;
    var hasCanceled = config.hasCanceled;

    var noneFulfillOrderItemSummaries = [];
    var orderItemDetail;

    for (var i = 0, len = orderItemSummaries.length; i < len; i++) {
        orderItemDetail = {
            orderItemSummaryId: orderItemSummaries[i].Id,
            currencyCode: currencyCode,
            sfccProductId: orderItemSummaries[i].ProductCode,
            billID: orderItemSummaries[i].Bill_ID__c,
            shippingInvoiceBillID: orderItemSummaries[i].COD_VCHC_Shipping_Charges_Bill_ID__c,
            itemType: orderItemSummaries[i].itemType__c,
            isInscribeProduct: orderItemSummaries[i].inscribed__c,
            inscribeBillID: orderItemSummaries[i].inscriptions_Bill_Id__c,
            customizedBillID: orderItemSummaries[i].Advance_Order__c,
            salesOrderID: orderItemSummaries[i].Sales_Order_ID__c,
            isCustomProduct: orderItemSummaries[i].Custom_Order__c,
            advanceOrderBillID: orderItemSummaries[i].Advance_Order__c,
            orderSerialNumber: orderItemSummaries[i].ERP_Serial_Number__c,
            fulfillmentOrderLineItemId: null,
            OrderDeliveryGroupSummaryId: orderItemSummaries[i].OrderDeliveryGroupSummaryId,
            quantityAvailableToCancel: orderItemSummaries[i].QuantityAvailableToCancel,
            quantityAvailableToFulfill: orderItemSummaries[i].QuantityAvailableToFulfill,
            quantityAvailableToReturn: orderItemSummaries[i].QuantityAvailableToReturn,
            quantityOrdered: orderItemSummaries[i].QuantityOrdered,
            quantityCanceled: orderItemSummaries[i].QuantityCanceled,
            quantityReturned: orderItemSummaries[i].QuantityReturned,
            quantity: orderItemSummaries[i].Quantity,
            totalPrice: utilHelpers.calculateTotalPrice(orderItemSummaries[i].GrossUnitPrice, orderItemSummaries[i].Quantity, currencyCode),
            quantityAvailableToReturnTotalPrice: utilHelpers.calculateTotalPrice(orderItemSummaries[i].GrossUnitPrice, orderItemSummaries[i].QuantityAvailableToReturn, currencyCode),
            price: orderItemSummaries[i].GrossUnitPrice
        };

        if (hasFulfillment) {
            if (orderItemSummaries[i].QuantityAvailableToFulfill > 0) {
                orderItemDetail.quantity = orderItemSummaries[i].QuantityAvailableToFulfill;
                orderItemDetail.totalPrice = utilHelpers.calculateTotalPrice(orderItemDetail.price, orderItemDetail.quantity, currencyCode);
                noneFulfillOrderItemSummaries.push(orderItemDetail);
            }
        } else if (hasCanceled) {
            if (orderItemSummaries[i].QuantityCanceled > 0) {
                orderItemDetail.quantity = orderItemSummaries[i].QuantityCanceled;
                orderItemDetail.totalPrice = utilHelpers.calculateTotalPrice(orderItemDetail.price, orderItemDetail.quantity, currencyCode);
                noneFulfillOrderItemSummaries.push(orderItemDetail);
            }
        } else if (orderItemDetail.quantity > 0) {
            noneFulfillOrderItemSummaries.push(orderItemDetail);
        }
    }
    return noneFulfillOrderItemSummaries;
}

/**
 * @param {Object} config - an object cotaining information to create the list of cancel items
 * @property {Array} cancelOrderItems - a list of SOM cancelOrderItems object
 * @property {string} currencyCode - the currencyCode
 * @property {boolean} hasFulfillment - a flag indicating fulfillment(s) exist in order
 * @property {boolean} hasCanceled - a flag indicating if order has canceled items
 * @returns {Array} - a list of canceled order items
 */
function getCancelOrderLineItems(config) {
    var cancelOrderItems = config.cancelOrderItems;
    var currencyCode = config.currencyCode;
    var hasFulfillment = config.hasFulfillment;
    var hasCanceled = config.hasCanceled;

    var cancelOrderItemSummaries = [];

    var cancelOrders;
    if (Array.isArray(cancelOrderItems)) {
        cancelOrders = cancelOrderItems;
    } else if (cancelOrderItems && Array.isArray(cancelOrderItems.records)) {
        cancelOrders = cancelOrderItems.records;
    } else if (cancelOrderItems && cancelOrderItems.body && Array.isArray(cancelOrderItems.body.records)) {
        cancelOrders = cancelOrderItems.body.records;
    } else {
        cancelOrders = [];
    }

    for (var i = 0, len = cancelOrders.length; i < len; i++) {
        var cancelOrder = cancelOrders[i];
        var orderSummary = cancelOrder && cancelOrder.Order_Summary__r;
        var cancelOrderProducts = cancelOrder && cancelOrder.Cancel_Order_Products__r;
        var cancelOrderProductRecords = cancelOrderProducts && Array.isArray(cancelOrderProducts.records)
            ? cancelOrderProducts.records
            : [];

        // Per the screenshot, product info is nested under Cancel_Order_Products__r.records[].Order_Product_Summary__r
        if (cancelOrderProductRecords.length > 0) {
            for (var j = 0, productLen = cancelOrderProductRecords.length; j < productLen; j++) {
                var cancelOrderProduct = cancelOrderProductRecords[j];
                var orderProductSummary = cancelOrderProduct && cancelOrderProduct.Order_Product_Summary__r;
                var orderDeliveryGroupSummary = orderProductSummary && orderProductSummary.OrderDeliveryGroupSummary;
                var customerTitle = orderDeliveryGroupSummary ? orderDeliveryGroupSummary.customerTitle__c : null;
                var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : {};
                var salutationKeys = Object.keys(salutationPreference);
                for (var keyIdx = 0; keyIdx < salutationKeys.length; keyIdx++) {
                    var key = salutationKeys[keyIdx];
                    if (salutationPreference[key].code === customerTitle) {
                        customerTitle = salutationPreference[key].title;
                        break;
                    }
                }
                var orderItemDetail = {
                    cancelOrderItemSummaryName: cancelOrder ? cancelOrder.Name : null,
                    currencyCode: currencyCode,
                    cancelOrderStatus: cancelOrder ? cancelOrder.Cancel_Status__c : null,
                    hasCanceled: hasCanceled,
                    hasFulfillment: hasFulfillment,

                    // Full details
                    cancelOrderItem: cancelOrder,
                    cancelOrderProduct: cancelOrderProduct,

                    // Flattened helpers
                    cancelOrderItemId: cancelOrder ? cancelOrder.Id : null,
                    cancelOrderProductId: cancelOrderProduct ? cancelOrderProduct.Id : null,
                    productCode: orderProductSummary ? orderProductSummary.ProductCode : null,
                    cancelProductPrice: cancelOrder ? cancelOrder.Change_Order__r.GrandTotalAmount : null,
                    orderProductSummary: orderProductSummary || null,
                    orderSummary: orderSummary || null,
                    customerTitle: customerTitle,
                    mobileDialingCode: orderDeliveryGroupSummary ? orderDeliveryGroupSummary.mobileDialingCode__c : null,
                    phoneNumber: orderDeliveryGroupSummary ? orderDeliveryGroupSummary.PhoneNumber : null,
                    cancelShippingAddress: orderDeliveryGroupSummary ? orderDeliveryGroupSummary.DeliverToAddress : null,
                    deliverToName: orderDeliveryGroupSummary ? orderDeliveryGroupSummary.DeliverToName : null,
                    attributes: cancelOrder ? cancelOrder.attributes : null
                };

                cancelOrderItemSummaries.push(orderItemDetail);
            }
        } else {
            // Fallback: push the cancel order itself even if products are not expanded.
            cancelOrderItemSummaries.push({
                cancelOrderItemSummaryName: cancelOrder ? cancelOrder.Name : null,
                currencyCode: currencyCode,
                cancelOrderStatus: cancelOrder ? cancelOrder.Cancel_Status__c : null,
                hasCanceled: hasCanceled,
                hasFulfillment: hasFulfillment,

                cancelOrderItem: cancelOrder,
                cancelOrderItemId: cancelOrder ? cancelOrder.Id : null,
                orderSummary: orderSummary || null,
                attributes: cancelOrder ? cancelOrder.attributes : null
            });
        }
    }
    return cancelOrderItemSummaries;
}

/**
 * @param {Object} config - an object cotaining information to create the list of cancel items
 * @property {Array} cancelOrderItems - a list of SOM cancelOrderItems object
 * @property {string} currencyCode - the currencyCode
 * @property {boolean} hasFulfillment - a flag indicating fulfillment(s) exist in order
 * @property {boolean} hasCanceled - a flag indicating if order has canceled items
 * @returns {Array} - a list of canceled order items
 */
function getReturnedOrderLineItems(config) {
    var returnedOrderItems = config.returnedOrderItems;
    var currencyCode = config.currencyCode;
    var hasFulfillment = config.hasFulfillment;
    var hasReturned = config.hasReturned;

    var returnedOrderItemSummaries = [];

    var returnedOrders;
    if (Array.isArray(returnedOrderItems)) {
        returnedOrders = returnedOrderItems;
    } else if (returnedOrderItems && Array.isArray(returnedOrderItems.records)) {
        returnedOrders = returnedOrderItems.records;
    } else if (returnedOrderItems && returnedOrderItems.body && Array.isArray(returnedOrderItems.body.records)) {
        returnedOrders = returnedOrderItems.body.records;
    } else {
        returnedOrders = [];
    }

    for (var i = 0, len = returnedOrders.length; i < len; i++) {
        var returnOrder = returnedOrders[i];
        var orderSummary = returnOrder && returnOrder.OrderSummary;
        var returnOrderProducts = returnOrder && returnOrder.ReturnOrderLineItems;
        var returnOrderProductRecords = returnOrderProducts && Array.isArray(returnOrderProducts.records)
            ? returnOrderProducts.records
            : [];

        // Per the screenshot, product info is nested under Cancel_Order_Products__r.records[].Order_Product_Summary__r
        if (returnOrderProductRecords.length > 0) {
            for (var j = 0, productLen = returnOrderProductRecords.length; j < productLen; j++) {
                var returnOrderProduct = returnOrderProductRecords[j];
                var orderProductSummary = returnOrderProduct && returnOrderProduct.OrderItemSummary;
                var customerTitle = orderProductSummary && orderProductSummary.OrderDeliveryGroupSummary ? orderProductSummary.OrderDeliveryGroupSummary.customerTitle__c : null;
                var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : {};
                var salutationKeys = Object.keys(salutationPreference);
                for (var keyIdx = 0; keyIdx < salutationKeys.length; keyIdx++) {
                    var key = salutationKeys[keyIdx];
                    if (salutationPreference[key].code === customerTitle) {
                        customerTitle = salutationPreference[key].title;
                        break;
                    }
                }
                var orderItemDetail = {
                    returnOrderItemSummaryName: returnOrder ? returnOrder.Name : null,
                    currencyCode: currencyCode,
                    returnOrderStatus: returnOrder ? returnOrder.Return_Status__c : null,
                    hasReturned: hasReturned,
                    hasFulfillment: hasFulfillment,

                    // Full details
                    returnOrderItem: returnOrder,
                    returnOrderProduct: returnOrderProduct,

                    // Flattened helpers
                    returnOrderItemId: returnOrder ? returnOrder.Id : null,
                    returnOrderProductId: returnOrderProduct ? returnOrderProduct.Id : null,
                    productCode: orderProductSummary ? orderProductSummary.Product2.StockKeepingUnit : null,
                    orderProductSummary: orderProductSummary || null,
                    orderSummary: orderSummary || null,
                    attributes: returnOrder ? returnOrder.attributes : null,
                    mobileDialingCode: orderProductSummary && orderProductSummary.OrderDeliveryGroupSummary ? orderProductSummary.OrderDeliveryGroupSummary.mobileDialingCode__c : null,
                    customerTitle: customerTitle,
                    phoneNumber: orderProductSummary && orderProductSummary.OrderDeliveryGroupSummary ? orderProductSummary.OrderDeliveryGroupSummary.PhoneNumber : null,
                    deliverToName: orderProductSummary && orderProductSummary.OrderDeliveryGroupSummary ? orderProductSummary.OrderDeliveryGroupSummary.DeliverToName : null,
                    returnShippingAddress: returnOrder && returnOrder.ShipFromAddress ? returnOrder.ShipFromAddress : null
                };
                returnedOrderItemSummaries.push(orderItemDetail);
            }
        } else {
            // Fallback: push the return order itself even if products are not expanded.
            returnedOrderItemSummaries.push({
                returnOrderItemSummaryName: returnOrder ? returnOrder.Name : null,
                currencyCode: currencyCode,
                returnOrderStatus: returnOrder ? returnOrder.Return_Status__c : null,
                hasReturned: hasReturned,
                hasFulfillment: hasFulfillment,

                returnOrderItem: returnOrder,
                returnOrderItemId: returnOrder ? returnOrder.Id : null,
                orderSummary: orderSummary || null,
                attributes: returnOrder ? returnOrder.attributes : null
            });
        }
    }
    return returnedOrderItemSummaries;
}

/**
 *
 * @param {Object} config - an object cotaining information to create the list of fulfill items
 * @property {string} somOrderSummaryId - SOM order Summary ID
 * @property {Array} somApiFulfillmentOrder - SOM FulfillmentOrder object (contains line items)
 * @property {string} currencyCode - the currencyCode
 * @property {Array} somOrderToOrderItemSummariesMap - a map of SOM orderSummaryId to OrderItemSummaries
 * @returns {Array} - an array of fulfilled order items
 */
function getFulfillOrderLineItems(config) {
    var hasReturned = config.hasReturned;
    var hasReturnInitiated = config.hasReturnInitiated;
    var hasOrdered = config.hasOrdered;
    var currencyCode = config.currencyCode;
    var somApiFulfillmentOrder = config && config.somApiFulfillmentOrder ? config.somApiFulfillmentOrder : null;
    var fulfillItems = null;
    if (
        somApiFulfillmentOrder
        && somApiFulfillmentOrder.FulfillmentOrderLineItems
        && Array.isArray(somApiFulfillmentOrder.FulfillmentOrderLineItems.records)
    ) {
        fulfillItems = somApiFulfillmentOrder.FulfillmentOrderLineItems.records;
    }

    var fulfillOrderItems = [];
    var orderItemDetail;

    if (fulfillItems && fulfillItems.length) {
        for (var i = 0, len = fulfillItems.length; i < len; i++) {
            var orderItemSummaryId = fulfillItems[i].OrderItemSummaryId;
            var orderSummaryMap = config.somOrderToOrderItemSummariesMap
                && config.somOrderToOrderItemSummariesMap['_' + config.somOrderSummaryId]
                ? config.somOrderToOrderItemSummariesMap['_' + config.somOrderSummaryId]
                : null;

            if (!orderSummaryMap) {
                // eslint-disable-next-line no-continue
                continue;
            }

            var somOrderItemSummary = orderSummaryMap['_' + orderItemSummaryId];

            if (!somOrderItemSummary) {
                // eslint-disable-next-line no-continue
                continue;
            }

            orderItemDetail = {
                orderItemSummaryId: orderItemSummaryId,
                currencyCode: currencyCode,
                sfccProductId: somOrderItemSummary.ProductCode,
                billID: somOrderItemSummary.Bill_ID__c,
                shippingInvoiceBillID: somOrderItemSummary.COD_VCHC_Shipping_Charges_Bill_ID__c,
                itemType: somOrderItemSummary.itemType__c,
                isInscribeProduct: somOrderItemSummary.inscribed__c,
                inscribeBillID: somOrderItemSummary.inscriptions_Bill_Id__c,
                customizedBillID: somOrderItemSummary.Advance_Order__c,
                isCustomProduct: somOrderItemSummary.Custom_Order__c,
                advanceOrderBillID: somOrderItemSummary.Advance_Order__c,
                orderSerialNumber: somOrderItemSummary.ERP_Serial_Number__c,
                salesOrderID: somOrderItemSummary.Sales_Order_ID__c,
                customOrder: somOrderItemSummary.Custom_Order__c,
                advanceOrder: somOrderItemSummary.Advance_Order__c,
                OrderDeliveryGroupSummaryId: somOrderItemSummary.OrderDeliveryGroupSummaryId,
                fulfillmentOrderLineItemId: fulfillItems[i].Id,
                quantity: fulfillItems[i].Quantity,
                quantityAvailableToCancel: somOrderItemSummary.QuantityAvailableToCancel,
                quantityAvailableToFulfill: somOrderItemSummary.QuantityAvailableToFulfill,
                quantityAvailableToReturn: somOrderItemSummary.QuantityAvailableToReturn,
                quantityOrdered: somOrderItemSummary.QuantityOrdered,
                quantityCanceled: somOrderItemSummary.QuantityCanceled,
                quantityReturnInitiated: somOrderItemSummary.QuantityReturnInitiated,
                quantityReturned: somOrderItemSummary.QuantityReturned,
                totalPrice: fulfillItems[i].TotalPrice,
                quantityAvailableToReturnTotalPrice: utilHelpers.calculateTotalPrice(somOrderItemSummary.GrossUnitPrice, fulfillItems[i].Quantity, currencyCode),
                price: somOrderItemSummary.GrossUnitPrice
            };

            if (hasReturnInitiated) {
                // QuantityReturnInititated does not decrement when item goes into returned state. So we need to filter out items where
                // theres a returned count that exceeds the initiated count.
                if (orderItemDetail.quantityReturnInitiated > 0 && orderItemDetail.quantityReturned < orderItemDetail.quantityReturnInitiated) {
                    fulfillOrderItems.push(orderItemDetail);
                }
            } else if (hasReturned) {
                if (orderItemDetail.quantityReturned > 0) {
                    orderItemDetail.quantity = orderItemDetail.quantityReturned;
                    orderItemDetail.totalPrice = utilHelpers.calculateTotalPrice(orderItemDetail.price, orderItemDetail.quantity, currencyCode);
                    fulfillOrderItems.push(orderItemDetail);
                }
                // Return initiated items will still have a quantity and go into the Ordered state bucket unless we filter those out.
            } else if (hasOrdered) {
                if (orderItemDetail.quantity === 0) {
                    fulfillOrderItems.push(orderItemDetail);
                }
            } else if (orderItemDetail.quantity > 0 && orderItemDetail.quantityReturnInitiated < orderItemDetail.quantity) {
                fulfillOrderItems.push(orderItemDetail);
            }
        }
    }

    // Add shipping/charges linked to this fulfillment's delivery group if missing
    var firstItem = fulfillOrderItems.length > 0 ? fulfillOrderItems[0] : null;
    var targetDeliveryGroup = firstItem ? firstItem.OrderDeliveryGroupSummaryId : null;

    if (targetDeliveryGroup && config.somOrderToOrderItemSummariesMap) {
        var allSummaries = config.somOrderToOrderItemSummariesMap['_' + config.somOrderSummaryId];
        if (allSummaries) {
            Object.keys(allSummaries).forEach(function (key) {
                var summary = allSummaries[key];
                var isCharge = summary.TypeCode === 'Charge' || summary.TypeCode === 'DeliveryCharge';
                if (isCharge && (summary.OrderDeliveryGroupSummaryId === targetDeliveryGroup || !summary.OrderDeliveryGroupSummaryId)) {
                    // Check if already exist
                    var exists = false;
                    for (var k = 0; k < fulfillOrderItems.length; k++) {
                        if (fulfillOrderItems[k].orderItemSummaryId === summary.Id) {
                            exists = true;
                            break;
                        }
                    }

                    if (!exists) {
                        var chargeItem = {
                            orderItemSummaryId: summary.Id,
                            currencyCode: currencyCode,
                            sfccProductId: summary.ProductCode,
                            billID: summary.Bill_ID__c,
                            shippingInvoiceBillID: summary.COD_VCHC_Shipping_Charges_Bill_ID__c,
                            itemType: summary.itemType__c,
                            isInscribeProduct: summary.inscribed__c,
                            inscribeBillID: summary.inscriptions_Bill_Id__c,
                            customizedBillID: summary.Advance_Order__c,
                            isCustomProduct: summary.Custom_Order__c,
                            advanceOrderBillID: summary.Advance_Order__c,
                            orderSerialNumber: summary.ERP_Serial_Number__c,
                            salesOrderID: summary.Sales_Order_ID__c,
                            customOrder: summary.Custom_Order__c,
                            advanceOrder: summary.Advance_Order__c,
                            OrderDeliveryGroupSummaryId: summary.OrderDeliveryGroupSummaryId || targetDeliveryGroup,
                            fulfillmentOrderLineItemId: null, // No fulfillment item ID for implicit charges
                            quantity: summary.Quantity,
                            quantityAvailableToCancel: summary.QuantityAvailableToCancel,
                            quantityAvailableToFulfill: summary.QuantityAvailableToFulfill,
                            quantityAvailableToReturn: summary.QuantityAvailableToReturn,
                            quantityOrdered: summary.QuantityOrdered,
                            quantityCanceled: summary.QuantityCanceled,
                            quantityReturnInitiated: summary.QuantityReturnInitiated,
                            quantityReturned: summary.QuantityReturned,
                            totalPrice: utilHelpers.calculateTotalPrice(summary.GrossUnitPrice, summary.Quantity, currencyCode),
                            quantityAvailableToReturnTotalPrice: utilHelpers.calculateTotalPrice(summary.GrossUnitPrice, summary.QuantityAvailableToReturn, currencyCode),
                            price: summary.GrossUnitPrice,
                            TypeCode: summary.TypeCode
                        };
                        fulfillOrderItems.push(chargeItem);
                    }
                }
            });
        }
    }

    return fulfillOrderItems;
}

/**
 * Extracts the first available return status value from a SOM return order payload.
 * @param {Object} returnOrderStatus - SOM return order payload
 * @returns {string|null} return status
 */
function getPrimaryReturnStatus(returnOrderStatus) {
    if (!returnOrderStatus) {
        return null;
    }

    var status = null;

    if (returnOrderStatus.items && returnOrderStatus.items.length) {
        for (var i = 0; i < returnOrderStatus.items.length; i++) {
            var item = returnOrderStatus.items[i];
            if (item && item.returnStatus) {
                status = item.returnStatus;
                break;
            }
        }
    }

    if (!status && returnOrderStatus.statusesByReturnOrderId) {
        var ids = Object.keys(returnOrderStatus.statusesByReturnOrderId);
        for (var idx = 0; idx < ids.length; idx++) {
            var candidate = returnOrderStatus.statusesByReturnOrderId[ids[idx]];
            if (candidate) {
                status = candidate;
                break;
            }
        }
    }

    if (!status && returnOrderStatus.body && returnOrderStatus.body.records && returnOrderStatus.body.records.length) {
        for (var r = 0; r < returnOrderStatus.body.records.length; r++) {
            var record = returnOrderStatus.body.records[r];
            if (record && (record.Return_Status__c || record.returnStatus || record.Status__c)) {
                status = record.Return_Status__c || record.returnStatus || record.Status__c;
                break;
            }
        }
    }

    if (
        !status
        && returnOrderStatus.object
        && returnOrderStatus.object.responseObj
        && returnOrderStatus.object.responseObj.compositeResponse
        && returnOrderStatus.object.responseObj.compositeResponse.length
    ) {
        var composites = returnOrderStatus.object.responseObj.compositeResponse;
        for (var c = 0; c < composites.length; c++) {
            var comp = composites[c];
            if (comp && comp.body && comp.body.records && comp.body.records.length) {
                for (var cr = 0; cr < comp.body.records.length; cr++) {
                    var compRecord = comp.body.records[cr];
                    if (compRecord && (compRecord.Return_Status__c || compRecord.returnStatus || compRecord.Status__c)) {
                        status = compRecord.Return_Status__c || compRecord.returnStatus || compRecord.Status__c;
                        break;
                    }
                }
            }
            if (status) {
                break;
            }
        }
    }

    return status;
}

/**
 * Creates fallback return line items when fulfillment line items are unavailable.
 * @param {Object} config - configuration passed to addFulfillmentOrderItemsToGroup
 * @param {Object} statusMap - map of productId -> {returnOrderId, returnStatus}
 * @returns {Array} synthesized line items
 */
function buildReturnFallbackLineItems(config, statusMap) {
    var orderSummary = config && config.somApiOrderReturnItems ? config.somApiOrderReturnItems : null;
    if (
        !orderSummary
        || !orderSummary.OrderItemSummaries
        || !orderSummary.OrderItemSummaries.records
        || !orderSummary.OrderItemSummaries.records.length
    ) {
        return [];
    }

    var records = orderSummary.OrderItemSummaries.records;
    var fallbackItems = [];

    for (var i = 0; i < records.length; i++) {
        var summary = records[i];
        if (!summary || !summary.ProductCode) {
            continue; // eslint-disable-line no-continue
        }

        var mapEntry = statusMap && statusMap[summary.ProductCode] ? statusMap[summary.ProductCode] : null;
        var summaryReturnStatus = summary.Return_Status__c
            || summary.returnStatus
            || summary.Status__c
            || summary.ReturnStatus
            || (mapEntry ? mapEntry.returnStatus : null);

        var quantity = 0;
        if (config.hasReturnInitiated && summary.QuantityReturnInitiated) {
            quantity = summary.QuantityReturnInitiated;
        } else if (config.hasReturned && summary.QuantityReturned) {
            quantity = summary.QuantityReturned;
        }

        if (!quantity || !summaryReturnStatus) {
            continue; // eslint-disable-line no-continue
        }

        var unitPrice = typeof summary.GrossUnitPrice !== 'undefined' ? summary.GrossUnitPrice : 0;

        fallbackItems.push({
            orderItemSummaryId: summary.Id,
            currencyCode: config.currencyCode,
            sfccProductId: summary.ProductCode,
            billID: summary.Bill_ID__c,
            shippingInvoiceBillID: summary.COD_VCHC_Shipping_Charges_Bill_ID__c,
            itemType: summary.itemType__c,
            isInscribeProduct: summary.inscribed__c,
            inscribeBillID: summary.inscriptions_Bill_Id__c,
            customizedBillID: summary.Advance_Order__c,
            isCustomProduct: summary.Custom_Order__c,
            advanceOrderBillID: summary.Advance_Order__c,
            salesOrderID: summary.Sales_Order_ID__c,
            customOrder: summary.Custom_Order__c,
            orderSerialNumber: summary.ERP_Serial_Number__c,
            fulfillmentOrderLineItemId: null,
            quantity: quantity,
            quantityAvailableToCancel: summary.QuantityAvailableToCancel,
            quantityAvailableToFulfill: summary.QuantityAvailableToFulfill,
            quantityAvailableToReturn: summary.QuantityAvailableToReturn,
            quantityOrdered: summary.QuantityOrdered,
            quantityCanceled: summary.QuantityCanceled,
            quantityReturnInitiated: summary.QuantityReturnInitiated,
            quantityReturned: summary.QuantityReturned,
            totalPrice: utilHelpers.calculateTotalPrice(unitPrice, quantity, config.currencyCode),
            quantityAvailableToReturnTotalPrice: utilHelpers.calculateTotalPrice(
                unitPrice,
                summary.QuantityAvailableToReturn || 0,
                config.currencyCode
            ),
            price: unitPrice,
            returnOrderId: mapEntry && mapEntry.returnOrderId ? mapEntry.returnOrderId : null,
            returnStatus: summaryReturnStatus,
            returnOrderStatus: summaryReturnStatus,
            Return_Status__c: summaryReturnStatus,
            returnStatuses: [summaryReturnStatus]
        });
    }

    return fallbackItems;
}

/**
 * Adds FulfillmentOrder items to the given group array
 * @param {Array} group - Array to add FulfillmentOrder items to
 * @param {Object} config - Configuration object containing necessary data
 * @param {Object} returnOrderStatus - Return order status information from SOM
 */
function addFulfillmentOrderItemsToGroup(group, config, returnOrderStatus) {
    var orderLineItems = getFulfillOrderLineItems(config);
    var statusByProductId = {};
    var summaryByProductCode = {};
    var orderSummary = config && config.somApiOrderReturnItems ? config.somApiOrderReturnItems : null;

    if (
        orderSummary
        && orderSummary.OrderItemSummaries
        && orderSummary.OrderItemSummaries.records
        && orderSummary.OrderItemSummaries.records.length
    ) {
        var orderSummaryRecords = orderSummary.OrderItemSummaries.records;
        for (var os = 0; os < orderSummaryRecords.length; os++) {
            var summaryRecord = orderSummaryRecords[os];
            if (!summaryRecord || !summaryRecord.ProductCode) {
                continue; // eslint-disable-line no-continue
            }

            summaryByProductCode[summaryRecord.ProductCode] = summaryRecord;

            var summaryStatus = summaryRecord.Return_Status__c
                || summaryRecord.returnStatus
                || summaryRecord.ReturnStatus
                || summaryRecord.Status__c;

            if (summaryStatus) {
                statusByProductId[summaryRecord.ProductCode] = {
                    returnOrderId: summaryRecord.Return_Order__c || summaryRecord.ReturnOrderId || null,
                    returnStatus: summaryStatus
                };
            }
        }
    }

    if (returnOrderStatus && returnOrderStatus.items && returnOrderStatus.items.length) {
        for (var s = 0; s < returnOrderStatus.items.length; s++) {
            var statusItem = returnOrderStatus.items[s];
            if (!statusItem || !statusItem.productId) {
                continue; // eslint-disable-line no-continue
            }

            var key = String(statusItem.productId);
            if (!statusByProductId[key] || !statusByProductId[key].returnStatus) {
                statusByProductId[key] = {
                    returnOrderId: statusItem.returnOrderId || null,
                    returnStatus: statusItem.returnStatus || null
                };
            }
        }
    }

    if (orderLineItems && orderLineItems.length) {
        for (var li = 0; li < orderLineItems.length; li++) {
            var lineItem = orderLineItems[li];
            var productKey = lineItem.sfccProductId ? String(lineItem.sfccProductId) : null;
            if (productKey && statusByProductId[productKey]) {
                var mappedStatus = statusByProductId[productKey].returnStatus;
                lineItem.returnOrderId = statusByProductId[productKey].returnOrderId;
                if (mappedStatus) {
                    lineItem.returnStatus = mappedStatus;
                    lineItem.returnOrderStatus = mappedStatus;
                    lineItem.Return_Status__c = lineItem.Return_Status__c || mappedStatus;
                    var mappedStatuses = Array.isArray(lineItem.returnStatuses) ? lineItem.returnStatuses : [];
                    if (mappedStatuses.indexOf(mappedStatus) === -1) {
                        mappedStatuses.push(mappedStatus);
                    }
                    lineItem.returnStatuses = mappedStatuses;
                }
            } else if (productKey && summaryByProductCode[productKey]) {
                var summaryEntry = summaryByProductCode[productKey];
                var summaryReturnStatus = summaryEntry.Return_Status__c
                    || summaryEntry.returnStatus
                    || summaryEntry.ReturnStatus
                    || summaryEntry.Status__c;
                if (summaryReturnStatus) {
                    lineItem.returnStatus = summaryReturnStatus;
                    lineItem.returnOrderStatus = summaryReturnStatus;
                    lineItem.Return_Status__c = lineItem.Return_Status__c || summaryReturnStatus;
                    var summaryStatuses = Array.isArray(lineItem.returnStatuses) ? lineItem.returnStatuses : [];
                    if (summaryStatuses.indexOf(summaryReturnStatus) === -1) {
                        summaryStatuses.push(summaryReturnStatus);
                    }
                    lineItem.returnStatuses = summaryStatuses;
                }
            }
        }
    }

    if (!orderLineItems || !orderLineItems.length) {
        var fallbackItems = buildReturnFallbackLineItems(config, statusByProductId);
        if (fallbackItems.length) {
            orderLineItems = fallbackItems;
        }
    }

    if (orderLineItems && orderLineItems.length) {
        var primaryReturnStatus = getPrimaryReturnStatus(returnOrderStatus);
        if (!primaryReturnStatus && orderLineItems[0] && orderLineItems[0].returnStatus) {
            primaryReturnStatus = orderLineItems[0].returnStatus;
        }

        // create FulfillmentOrder Model
        var somFulfillmentSource = config && config.somApiFulfillmentOrder ? config.somApiFulfillmentOrder : null;
        var fulfillmentOrderDetails = {
            id: somFulfillmentSource && somFulfillmentSource.Id ? somFulfillmentSource.Id : null,
            orderSummaryId: config.somOrderSummaryId,
            sfccOrderNumber: config.sfccOrderNumber,
            fulfillmentStatus: config.fulfillmentStatus,
            fulfilledToAddress: somFulfillmentSource && somFulfillmentSource.FulfilledToAddress ? somFulfillmentSource.FulfilledToAddress : null,
            somApiOrderAccount: config.somApiOrderAccount,
            orderLineItems: orderLineItems,
            checkNonRMA: somPreferences.checkNonRMA,
            checkNonReturnOrderRMA: somPreferences.checkNonReturnOrderRMA,
            shipments: config.shipments || [],
            returnOrderStatus: returnOrderStatus,
            returnStatus: primaryReturnStatus
        };

        var item = new FulfillmentOrder(fulfillmentOrderDetails);
        group.push(item);
    }
}

/**
 * Parse the String JSON string
 * @param {string} jsonString - input json string
 * @param {*} defaultValue - default value
 * @returns {*} Returns null if empty string or exception encountered otherwise return a json object
 */
function expandJSON(jsonString, defaultValue) {
    var output;
    try {
        output = jsonString ? JSON.parse(jsonString) : defaultValue;
    } catch (e) {
        // Catch exception from invalid JSON
        output = defaultValue;
    }
    return output;
}

module.exports = {
    createOrderSummaryMapObjects: createOrderSummaryMapObjects,
    createFulfillmentOrderMapObjects: createFulfillmentOrderMapObjects,
    createShipmentMapObjects: createShipmentMapObjects,
    createOrderDeliveryMethodMapObjects: createOrderDeliveryMethodMapObjects,
    getFulfillmentStatus: getFulfillmentStatus,
    getNoneFulfillOrderLineItems: getNoneFulfillOrderLineItems,
    getCancelOrderLineItems: getCancelOrderLineItems,
    getReturnedOrderLineItems: getReturnedOrderLineItems,
    getFulfillOrderLineItems: getFulfillOrderLineItems,
    addFulfillmentOrderItemsToGroup: addFulfillmentOrderItemsToGroup,
    expandJSON: expandJSON
};
