'use strict';

var Totals = require('*/cartridge/models/somTotals');
var Billing = require('*/cartridge/models/somBilling');
var FulfillmentOrder = require('*/cartridge/models/somFulfillmentOrder');
var SomCancelFulfillmentOrder = require('*/cartridge/models/somCancelFulfillmentOrder');
var SomReturnedFulfillmentOrder = require('*/cartridge/models/somReturnedFulfillmentOrder');
var loginValidationHelper = require('*/cartridge/scripts/helpers/loginHelperForValidation');
var OrderMgr = require('dw/order/OrderMgr');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var utilHelpers = require('*/cartridge/scripts/helpers/utilHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

var somHelpers = require('*/cartridge/scripts/helpers/somHelpers');
var somPreferences = require('*/cartridge/config/somPreferences');
var som = require('*/cartridge/scripts/som');

/**
 * Collect Canceled Items
 * @param {Object} orderSummary - OrderSummary object from SOM API in JSON format
 */
function fillCanceledItemsGroup(orderSummary) {
    var STATUSCANCELED = somPreferences.statusCanceled;
    var config = {
        orderItemSummaries: orderSummary.OrderItemSummaries.records,
        currencyCode: this.currencyCode,
        hasCanceled: true
    };
    var orderLineItems = somHelpers.getNoneFulfillOrderLineItems(config);
    if (orderLineItems.length > 0) {
        var fulfillmentOrderDetails = {
            orderSummaryId: this.id,
            sfccOrderNumber: this.sfccOrderNumber,
            fulfillmentStatus: STATUSCANCELED,
            orderLineItems: orderLineItems
        };
        var item = new FulfillmentOrder(fulfillmentOrderDetails);
        this.canceledStatusGroupItems.push(item);
    }
}

/**
 * Collect Canceled Items
 * @param {Object} orderSummary - OrderSummary object from SOM API in JSON format
 * @param {boolean} loadDetailedStatus - Flag to load detailed order status tracking info
 */
function fillCanceledItems(orderSummary, loadDetailedStatus) {
    if (orderSummary && orderSummary.body && orderSummary.body.records.length > 0) {
        var config = {
            cancelOrderItems: orderSummary.body.records,
            currencyCode: this.currencyCode,
            hasCanceled: true
        };
        var orderLineItems = somHelpers.getCancelOrderLineItems(config);
        if (orderLineItems.length > 0) {
            for (var i = 0; i < orderLineItems.length; i++) {
                var cancelOrderLineItems = {
                    orderSummaryId: orderLineItems[i].cancelOrderItemId,
                    cancelOrderItemSummaryName: orderLineItems[i].cancelOrderItemSummaryName,
                    sfccOrderNumber: orderLineItems[i].productCode,
                    cancelItemStatus: orderLineItems[i].cancelOrderStatus,
                    cancelProductPrice: orderLineItems[i].cancelProductPrice,
                    orderLineItems: orderLineItems,
                    fulfilledToAddress: orderLineItems[i].cancelShippingAddress
                };
                var cancelStatusDates = null;
                if (loadDetailedStatus) {
                    cancelStatusDates = som.getCancelStatusDates(orderLineItems[i].cancelOrderItemSummaryName);
                }

                if (cancelStatusDates && cancelStatusDates.ok && cancelStatusDates.object
                    && cancelStatusDates.object.responseObj
                    && cancelStatusDates.object.responseObj.compositeResponse
                    && cancelStatusDates.object.responseObj.compositeResponse[0]
                    && cancelStatusDates.object.responseObj.compositeResponse[0].body
                    && cancelStatusDates.object.responseObj.compositeResponse[0].body.records
                    && cancelStatusDates.object.responseObj.compositeResponse[0].body.records.length > 0
                ) {
                    var statusDates = cancelStatusDates.object.responseObj.compositeResponse[0].body.records;
                    var cancelDates = {};
                    for (var r = 0; r < statusDates.length; r++) {
                        var statusDate = statusDates[r];
                        if (statusDate.Parent && statusDate.Parent.Name === orderLineItems[i].cancelOrderItemSummaryName
                        ) {
                            var shippingStatus = statusDate.NewValue;
                            var dateObj = utilHelpers.convertDateStringToDateObject(statusDate.CreatedDate);
                            var date = StringUtils.formatCalendar(new Calendar(dateObj), 'dd/MM/yyyy');
                            if (shippingStatus === 'Created') {
                                cancelDates.cancelDate = date;
                            } else if (shippingStatus === 'Refund Initiated') {
                                cancelDates.refundInitiatedDate = date;
                                if (!cancelDates.cancelDate) {
                                    cancelDates.cancelDate = date;
                                }
                            } else if (shippingStatus === 'Succeed') {
                                cancelDates.refundDoneDate = date;
                                if (!cancelDates.refundInitiatedDate) {
                                    cancelDates.refundInitiatedDate = date;
                                }
                                if (!cancelDates.cancelDate) {
                                    cancelDates.cancelDate = date;
                                }
                            }
                        }
                    }
                    if (Object.keys(cancelDates).length > 0) {
                        cancelOrderLineItems.cancelDates = cancelDates;
                    }
                }
                var countryCode = loginValidationHelper.getCountryNameFromCode(cancelOrderLineItems.fulfilledToAddress.country);
                cancelOrderLineItems.fulfilledToAddress.country = countryCode;
                cancelOrderLineItems.fulfilledToAddress.title = orderLineItems[i].customerTitle;
                cancelOrderLineItems.fulfilledToAddress.mobileDialingCode = orderLineItems[i].mobileDialingCode;
                cancelOrderLineItems.fulfilledToAddress.phoneNumber = orderLineItems[i].phoneNumber;
                cancelOrderLineItems.fulfilledToAddress.deliverToName = orderLineItems[i].deliverToName;
                cancelOrderLineItems.cancelStatusDates = cancelStatusDates;
                var item = new SomCancelFulfillmentOrder(cancelOrderLineItems);
                this.canceledItemsGroup.push(item);
            }
        }
    }
}

/**
 * Collect Canceled Items from Cancel Orders
 * @param {Object} orderSummary - Cancel Order records from SOM API in JSON format
 * @param {boolean} loadDetailedStatus - Flag to load detailed order status tracking info
 */
function fillReturnedItems(orderSummary, loadDetailedStatus) {
    if (orderSummary && orderSummary.body && orderSummary.body.records.length > 0) {
        var config = {
            returnedOrderItems: orderSummary.body.records,
            currencyCode: this.currencyCode,
            hasReturned: true
        };
        var orderLineItems = somHelpers.getReturnedOrderLineItems(config);
        if (orderLineItems.length > 0) {
            for (var i = 0; i < orderLineItems.length; i++) {
                var returnOrderLineItems = {
                    orderSummaryId: orderLineItems[i].returnOrderItem.OrderSummaryId,
                    returnOrderItemSummaryName: orderLineItems[i].returnOrderItemSummaryName,
                    sfccOrderNumber: orderLineItems[i].productCode,
                    returnOrderStatus: orderLineItems[i].returnOrderStatus,
                    orderLineItems: orderLineItems,
                    fulfilledToAddress: orderLineItems[i].returnShippingAddress
                };
                if (returnOrderLineItems.fulfilledToAddress) {
                    var countryCode = loginValidationHelper.getCountryNameFromCode(returnOrderLineItems.fulfilledToAddress.country);
                    returnOrderLineItems.fulfilledToAddress.country = countryCode;
                    returnOrderLineItems.fulfilledToAddress.title = orderLineItems[i].customerTitle;
                    returnOrderLineItems.fulfilledToAddress.mobileDialingCode = orderLineItems[i].mobileDialingCode;
                    returnOrderLineItems.fulfilledToAddress.phoneNumber = orderLineItems[i].phoneNumber;
                    returnOrderLineItems.fulfilledToAddress.deliverToName = orderLineItems[i].deliverToName;
                }
                var returnStatusDates = null;
                if (loadDetailedStatus) {
                    returnStatusDates = som.getReturnStatusDates(orderLineItems[i].returnOrderItemId);
                }
                returnOrderLineItems.returnStatusDates = returnStatusDates;
                var item = new SomReturnedFulfillmentOrder(returnOrderLineItems);
                this.returnItemsGroup.push(item);
            }
        }
    }
}

/* eslint-disable */
/**
 * Create a SOM order model
 * @constructor
 * @classdesc class that represents a SOM Order object
 * @param  {Object} somApiOrderSummary - details to create somOrder model
 * @param  {Object} somOrderToOrderItemSummariesMap - map of orderSummaryId to orderItemSummaries
 * @param  {Object} somOrderToFulfillmentMap - map of orderSummaryId to fulfillmentOrders
 * @param  {Object} somOrderToOrderPaymentSummariesMap - map of orderSummaryId to orderPaymentSummaries
 * @param  {Object} shipmentMap - map of fulfillmentId to shipments
 * @param  {Object} somCancelOrders - details to create somCancelOrder model
 * @param  {Object} returnOrderStatus - return status details
 * @param  {boolean} loadDetailedStatus - Flag to load detailed order status tracking info
 */
function SomOrderModel(somApiOrderSummary, somOrderToOrderItemSummariesMap, somOrderToFulfillmentMap, somOrderToOrderPaymentSummariesMap, shipmentMap, somCancelOrders, returnOrderStatus, loadDetailedStatus) {
    var STATUSORDERED = somPreferences.statusOrdered;
    var STATUSINPROGRESS = somPreferences.statusInProgress;

    var STATUSRETURNINITIATED = somPreferences.statusReturnInitiated;
    var STATUSRETURNED = somPreferences.statusReturned;

    this.id = null;
    this.sfccOrderNumber = null;
    this.orderedDate = null;
    this.currencyCode = null;
    this.billing = null;
    this.totals = null;

    this.orderedStatusGroupItems = [];
    this.inProgressStatusGroupItems = [];
    this.shippedStatusGroupItems = [];
    this.shippingStatusGroupItems = [];
    this.canceledStatusGroupItems = [];
    this.canceledItemsGroup = [];
    this.returnInitiatedStatusGroupItems = [];
    this.returnedStatusGroupItems = [];
    this.returnItemsGroup = [];

    if (somApiOrderSummary) {
        // get the currency code from eCom order as the code is not easily available in SOM
        var ecomOrder = OrderMgr.getOrder(somApiOrderSummary.OrderNumber);

        this.currencyCode = ecomOrder.currencyCode;
        this.id = somApiOrderSummary.Id;
        this.paymentMethodId = somApiOrderSummary.OrderPaymentSummaries.records[0].PaymentMethodId;
        this.sfccOrderNumber = somApiOrderSummary.OrderNumber;
        var utilDateObj = utilHelpers.convertDateStringToDateObject(somApiOrderSummary.OrderedDate);
        this.orderedDate = StringUtils.formatCalendar(new Calendar(utilDateObj), 'dd/MM/yyyy');
        this.orderedTime = utilDateObj.toLocaleTimeString('en-US', { hour12: true });
        this.totals = new Totals(somApiOrderSummary, this.currencyCode);
        if (typeof somApiOrderSummary.DeliveryMethod !== 'undefined') {
            this.deliveryMethodName = somApiOrderSummary.DeliveryMethod.Name;
            this.deliveryMethodDescription = somApiOrderSummary.DeliveryMethod.Description;
        }

        if (somApiOrderSummary.Account) {
            this.billing = new Billing(somApiOrderSummary, somOrderToOrderPaymentSummariesMap);
        }

        var somApiFulfillmentOrders;
        var fulfillmentOrderDetails;
        var orderLineItems;
        var config;
        var item;

        var processedOrderItemSummaryIds = {};

        if (somOrderToFulfillmentMap) {
            somApiFulfillmentOrders = somOrderToFulfillmentMap['_' + this.id];
        }

        // construct data need to create fulfillment model
        if (somApiFulfillmentOrders) {
            // There is one or more fulfillment(s)

            // First create fulfillment order model for items in each fulfillment
            var fulfillmentOrderIds = Object.keys(somApiFulfillmentOrders);
            var hasProcessedReturnItems = false;

            for (var i = 0, len = fulfillmentOrderIds.length; i < len; i++) {
                var fulfillmentOrderId = fulfillmentOrderIds[i];
                var somApiFulfillmentOrder = somApiFulfillmentOrders[fulfillmentOrderId];
                var shipments = [];
                if (shipmentMap && fulfillmentOrderId in shipmentMap) {
                    shipments = shipmentMap[fulfillmentOrderId];
                }
                var shipmentNumbers = [];
                if (shipments && shipments.length > 0) {
                    for (var s = 0; s < shipments.length; s++) {
                        var shipmentNum = shipments[s].shipmentNumber;
                        shipmentNumbers.push(shipmentNum);
                    }
                }
                var shippingStatusDates = null;
                if (loadDetailedStatus) {
                    shippingStatusDates = som.getShippingStatusDates(shipmentNumbers);
                }
                if (shippingStatusDates && shippingStatusDates.ok && shippingStatusDates.object
                    && shippingStatusDates.object.responseObj
                    && shippingStatusDates.object.responseObj.compositeResponse
                    && shippingStatusDates.object.responseObj.compositeResponse[0]
                    && shippingStatusDates.object.responseObj.compositeResponse[0].body
                    && shippingStatusDates.object.responseObj.compositeResponse[0].body.records
                    && shippingStatusDates.object.responseObj.compositeResponse[0].body.records.length > 0
                ) {
                    var statusDates = shippingStatusDates.object.responseObj.compositeResponse[0].body.records;
                    for (var k = 0; k < shipments.length; k++) {
                        var currentShipment = shipments[k];
                        for (var m = 0; m < statusDates.length; m++) {
                            var statusDate = statusDates[m];
                            if (statusDate.ShipmentId === currentShipment.id) {
                                var shippingStatus = statusDate.NewValue;
                                var dateObj = utilHelpers.convertDateStringToDateObject(statusDate.CreatedDate);
                                var date = StringUtils.formatCalendar(new Calendar(dateObj), 'dd/MM/yyyy');
                                if (shippingStatus === 'Pickup' || shippingStatus === 'Picked Up' || shippingStatus === 'Picked') {
                                    currentShipment.pickupDate = date;
                                } else if (shippingStatus === 'In Transit' || shippingStatus === 'InTransit') {
                                    currentShipment.inTransitDate = date;
                                    // if (!currentShipment.pickupDate) {
                                    //     currentShipment.pickupDate = date;
                                    // }
                                } else if (shippingStatus === 'Out of Delivery' || shippingStatus === 'OutForDelivery') {
                                    currentShipment.outForDeliveryDate = date;
                                } else if (shippingStatus === 'Delivered') {
                                    currentShipment.deliveredDate = date;
                                }
                            }
                        }
                        // Fallback logic after checking all history records for this shipment
                        if (currentShipment.deliveredDate) {
                            if (!currentShipment.outForDeliveryDate) currentShipment.outForDeliveryDate = currentShipment.deliveredDate;
                            if (!currentShipment.inTransitDate) currentShipment.inTransitDate = currentShipment.deliveredDate;
                            if (!currentShipment.pickupDate) currentShipment.pickupDate = currentShipment.deliveredDate;
                        } else if (currentShipment.outForDeliveryDate) {
                            if (!currentShipment.inTransitDate) currentShipment.inTransitDate = currentShipment.outForDeliveryDate;
                            if (!currentShipment.pickupDate) currentShipment.pickupDate = currentShipment.outForDeliveryDate;
                        } else if (currentShipment.inTransitDate) {
                            if (!currentShipment.pickupDate) currentShipment.pickupDate = currentShipment.inTransitDate;
                        } else if (currentShipment.pickupDate) {
                            // nothing to fallback
                        }
                    }
                }

                config = {
                    somOrderSummaryId: this.id,
                    sfccOrderNumber: this.sfccOrderNumber,
                    somApiFulfillmentOrder: somApiFulfillmentOrder,
                    currencyCode: this.currencyCode,
                    somOrderToOrderItemSummariesMap: somOrderToOrderItemSummariesMap
                };

                orderLineItems = somHelpers.getFulfillOrderLineItems(config);
                if (orderLineItems.length > 0) {
                    for (var oli = 0; oli < orderLineItems.length; oli++) {
                        var processedSummaryId = orderLineItems[oli].orderItemSummaryId;
                        if (processedSummaryId) {
                            processedOrderItemSummaryIds[processedSummaryId] = true;
                        }
                    }
                    // create FulfillmentOrder Model
                    // var fulfillmentAddress = somApiFulfillmentOrder.FulfilledToAddress;
                    var fulfillmentAddress = null;
                    if (somApiOrderSummary.OrderDeliveryGroupSummaries
                        && somApiOrderSummary.OrderDeliveryGroupSummaries.records
                        && somApiOrderSummary.OrderDeliveryGroupSummaries.records.length > 0
                    ) {
                        var customerTitle = somApiOrderSummary.customerTitle__c;
                        var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
                        for ( var salutationPreferenceKey in salutationPreference) {
                            if (salutationPreference[salutationPreferenceKey].code === customerTitle) {
                                customerTitle = salutationPreference[salutationPreferenceKey].title;
                                break;
                            }
                        }
                        if (orderLineItems.length > 0) {
                            var deliveryGroupId = orderLineItems[0].OrderDeliveryGroupSummaryId;
                            if (deliveryGroupId) {
                                for (var k = 0; k < somApiOrderSummary.OrderDeliveryGroupSummaries.records.length; k++) {
                                    var deliveryGroup = somApiOrderSummary.OrderDeliveryGroupSummaries.records[k];
                                    if (deliveryGroup.Id === deliveryGroupId) {
                                        fulfillmentAddress = deliveryGroup.DeliverToAddress;
                                        var countryCode = loginValidationHelper.getCountryNameFromCode(fulfillmentAddress.country);
                                        fulfillmentAddress.country = countryCode;
                                        fulfillmentAddress.phoneNumber = deliveryGroup.PhoneNumber;
                                        fulfillmentAddress.deliverToName = deliveryGroup.DeliverToName;
                                        fulfillmentAddress.title = customerTitle;
                                        fulfillmentAddress.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
                                        break;
                                    }
                                }
                            }
                        }
                        if (!fulfillmentAddress) {
                            fulfillmentAddress = somApiFulfillmentOrder.FulfilledToAddress;
                            var countryCode = loginValidationHelper.getCountryNameFromCode(fulfillmentAddress.country);
                            fulfillmentAddress.country = countryCode;
                            fulfillmentAddress.title = customerTitle;
                            fulfillmentAddress.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
                        }
                    }
                    fulfillmentOrderDetails = {
                        id: somApiFulfillmentOrder.Id,
                        orderSummaryId: this.id,
                        sfccOrderNumber: this.sfccOrderNumber,
                        somApiOrderAccount: somApiOrderSummary.Account,
                        fulfillmentStatus: somHelpers.getFulfillmentStatus(somApiFulfillmentOrder),
                        fulfilledToAddress: fulfillmentAddress,
                        orderLineItems: orderLineItems,
                        checkNonRMA: somPreferences.checkNonRMA,
                        checkNonReturnOrderRMA: somPreferences.checkNonReturnOrderRMA,
                        shipments: shipments
                    };
                    item = new FulfillmentOrder(fulfillmentOrderDetails);

                    if (fulfillmentOrderDetails.fulfillmentStatus === STATUSINPROGRESS) {
                        this.inProgressStatusGroupItems.push(item);
                    } else if (fulfillmentOrderDetails.fulfillmentStatus === somPreferences.statusShipped) {
                        this.shippedStatusGroupItems.push(item);
                    } else if (fulfillmentOrderDetails.fulfillmentStatus === somPreferences.statusShipping) {
                        this.shippingStatusGroupItems.push(item);
                    } else {
                        this.shippedStatusGroupItems.push(item);
                    }
                }

                // RETURN INITIATED ITEMS
                config = {
                    somOrderSummaryId: this.id,
                    sfccOrderNumber: this.sfccOrderNumber,
                    somApiOrderAccount: somApiOrderSummary.Account,
                    somApiFulfillmentOrder: somApiFulfillmentOrder,
                    somApiOrderReturnItems: somApiOrderSummary,
                    fulfillmentStatus: STATUSRETURNINITIATED,
                    currencyCode: this.currencyCode,
                    somOrderToOrderItemSummariesMap: somOrderToOrderItemSummariesMap,
                    hasReturned: false,
                    hasReturnInitiated: true,
                    hasOrdered: false,
                    shipments: shipments
                };
                somHelpers.addFulfillmentOrderItemsToGroup(this.returnInitiatedStatusGroupItems, config);
                if (!hasProcessedReturnItems && returnOrderStatus) {
                    fillReturnedItems.call(this, returnOrderStatus, loadDetailedStatus);
                    hasProcessedReturnItems = true;
                }

                // RETURNED ITEMS
                config = {
                    somOrderSummaryId: this.id,
                    sfccOrderNumber: this.sfccOrderNumber,
                    somApiOrderAccount: somApiOrderSummary.Account,
                    somApiFulfillmentOrder: somApiFulfillmentOrder,
                    fulfillmentStatus: STATUSRETURNED,
                    currencyCode: this.currencyCode,
                    somOrderToOrderItemSummariesMap: somOrderToOrderItemSummariesMap,
                    hasReturned: true,
                    hasReturnInitiated: false,
                    hasOrdered: false,
                    shipments: shipments
                };
                somHelpers.addFulfillmentOrderItemsToGroup(this.returnedStatusGroupItems, config);

                // ORDERED ITEMS
                config = {
                    somOrderSummaryId: this.id,
                    sfccOrderNumber: this.sfccOrderNumber,
                    somApiOrderAccount: somApiOrderSummary.Account,
                    somApiFulfillmentOrder: somApiFulfillmentOrder,
                    fulfillmentStatus: STATUSORDERED,
                    currencyCode: this.currencyCode,
                    somOrderToOrderItemSummariesMap: somOrderToOrderItemSummariesMap,
                    hasReturned: false,
                    hasReturnInitiated: false,
                    hasOrdered: true,
                    shipments: shipments
                };
            }

            var unmappedOrderItemSummaries = [];
            if (
                somApiOrderSummary
                && somApiOrderSummary.OrderItemSummaries
                && Array.isArray(somApiOrderSummary.OrderItemSummaries.records)
            ) {
                var summaryRecords = somApiOrderSummary.OrderItemSummaries.records;
                for (var si = 0; si < summaryRecords.length; si++) {
                    var summaryRecord = summaryRecords[si];
                    if (!summaryRecord || !summaryRecord.Id) {
                        continue; // eslint-disable-line no-continue
                    }

                    if (processedOrderItemSummaryIds[summaryRecord.Id]) {
                        continue; // eslint-disable-line no-continue
                    }

                    unmappedOrderItemSummaries.push(summaryRecord);
                }
            }

            if (unmappedOrderItemSummaries.length > 0) {
                var pendingConfig = {
                    orderItemSummaries: unmappedOrderItemSummaries,
                    currencyCode: this.currencyCode,
                    hasFulfillment: true,
                    hasCanceled: false
                };
                var pendingOrderItems = somHelpers.getNoneFulfillOrderLineItems(pendingConfig);
                var fulfillmentAddress = null;
                if (
                    somApiOrderSummary.OrderDeliveryGroupSummaries
                    && somApiOrderSummary.OrderDeliveryGroupSummaries.records
                    && somApiOrderSummary.OrderDeliveryGroupSummaries.records.length > 0
                ) {
                    var customerTitle = somApiOrderSummary.customerTitle__c;
                        var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
                        for ( var salutationPreferenceKey in salutationPreference) {
                            if (salutationPreference[salutationPreferenceKey].code === customerTitle) {
                                customerTitle = salutationPreference[salutationPreferenceKey].title;
                                break;
                            }
                        }
                    if (pendingOrderItems.length > 0) {
                        var deliveryGroupAddressId = pendingOrderItems[0].OrderDeliveryGroupSummaryId;
                        if (deliveryGroupAddressId) {
                            for (var j = 0; j < somApiOrderSummary.OrderDeliveryGroupSummaries.records.length; j++) {
                                var deliveryGroup = somApiOrderSummary.OrderDeliveryGroupSummaries.records[j];
                                if (deliveryGroup.Id === deliveryGroupAddressId) {
                                    fulfillmentAddress = deliveryGroup.DeliverToAddress;
                                    var countryCode = loginValidationHelper.getCountryNameFromCode(fulfillmentAddress.country);
                                    fulfillmentAddress.country = countryCode;
                                    fulfillmentAddress.phoneNumber = deliveryGroup.PhoneNumber;
                                    fulfillmentAddress.deliverToName = deliveryGroup.DeliverToName;
                                    fulfillmentAddress.title = customerTitle;
                                    fulfillmentAddress.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
                                    break;
                                }
                            }
                        }
                    }
                    if (!fulfillmentAddress) {
                        fulfillmentAddress = somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].DeliverToAddress;
                        var countryCode = loginValidationHelper.getCountryNameFromCode(fulfillmentAddress.country);
                        fulfillmentAddress.country = countryCode;
                        fulfillmentAddress.phoneNumber = somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].PhoneNumber;
                        fulfillmentAddress.deliverToName = somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].DeliverToName;
                        fulfillmentAddress.title = customerTitle;
                        fulfillmentAddress.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
                    }
                }
                if (pendingOrderItems.length > 0) {
                    fulfillmentOrderDetails = {
                        orderSummaryId: this.id,
                        sfccOrderNumber: this.sfccOrderNumber,
                        fulfillmentStatus: STATUSORDERED,
                        fulfilledToAddress: fulfillmentAddress,
                        orderLineItems: pendingOrderItems,
                        somApiOrderAccount: somApiOrderSummary.Account,
                        checkNonRMA: somPreferences.checkNonRMA,
                        checkNonReturnOrderRMA: somPreferences.checkNonReturnOrderRMA,
                        shipments: []
                    };
                    item = new FulfillmentOrder(fulfillmentOrderDetails);
                    this.orderedStatusGroupItems.push(item);
                }
            }

            fillCanceledItemsGroup.call(this, somApiOrderSummary);
            fillCanceledItems.call(this, somCancelOrders, loadDetailedStatus);
        } else {
            // There is NO fulfillment for the order. Treat items in OrderItemSummary as a form fulfillment of Ordered status
            config = {
                orderItemSummaries: somApiOrderSummary.OrderItemSummaries.records,
                currencyCode: this.currencyCode,
                hasFulfillment: false
            };
            orderLineItems = somHelpers.getNoneFulfillOrderLineItems(config);
            if (orderLineItems.length > 0) {
                var deliveryAddressNoFulfillment = null;
                if (
                    somApiOrderSummary.OrderDeliveryGroupSummaries
                    && somApiOrderSummary.OrderDeliveryGroupSummaries.records
                    && somApiOrderSummary.OrderDeliveryGroupSummaries.records.length > 0
                ) {
                    var customerTitle = somApiOrderSummary.customerTitle__c;
                        var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
                        for ( var salutationPreferenceKey in salutationPreference) {
                            if (salutationPreference[salutationPreferenceKey].code === customerTitle) {
                                customerTitle = salutationPreference[salutationPreferenceKey].title;
                                break;
                            }
                        }
                   if (orderLineItems.length > 0) {
                        var deliveryGroupAddressId = orderLineItems[0].OrderDeliveryGroupSummaryId;
                        if (deliveryGroupAddressId) {
                            for (var j = 0; j < somApiOrderSummary.OrderDeliveryGroupSummaries.records.length; j++) {
                                var deliveryGroup = somApiOrderSummary.OrderDeliveryGroupSummaries.records[j];
                                if (deliveryGroup.Id === deliveryGroupAddressId) {
                                    deliveryAddressNoFulfillment = deliveryGroup.DeliverToAddress;
                                    var countryCode = loginValidationHelper.getCountryNameFromCode(deliveryAddressNoFulfillment.country);
                                    deliveryAddressNoFulfillment.phoneNumber = deliveryGroup.PhoneNumber;
                                    deliveryAddressNoFulfillment.deliverToName = deliveryGroup.DeliverToName;
                                    deliveryAddressNoFulfillment.title = customerTitle;
                                    deliveryAddressNoFulfillment.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
                                    deliveryAddressNoFulfillment.country = countryCode;
                                    break;
                                }
                            }
                        }
                    }
                    if (!deliveryAddressNoFulfillment) {
                        deliveryAddressNoFulfillment = somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].DeliverToAddress;
                        deliveryAddressNoFulfillment.title = customerTitle;
                        deliveryAddressNoFulfillment.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
                        deliveryAddressNoFulfillment.country = loginValidationHelper.getCountryNameFromCode(somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].DeliverToCountry);
                        // Add phone number to fulfillment address from OrderDeliveryGroupSummaries if available
                        if (deliveryAddressNoFulfillment && somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].PhoneNumber) {
                            deliveryAddressNoFulfillment.phoneNumber = somApiOrderSummary.OrderDeliveryGroupSummaries.records[0].PhoneNumber;
                        }
                    }
                }
                fulfillmentOrderDetails = {
                    orderSummaryId: this.id,
                    sfccOrderNumber: this.sfccOrderNumber,
                    fulfillmentStatus: STATUSORDERED,
                    orderLineItems: orderLineItems,
                    somApiOrderAccount: somApiOrderSummary.Account,
                    fulfilledToAddress: deliveryAddressNoFulfillment
                };
                item = new FulfillmentOrder(fulfillmentOrderDetails);
                this.orderedStatusGroupItems.push(item);
            }

            fillCanceledItemsGroup.call(this, somApiOrderSummary);
            fillCanceledItems.call(this, somCancelOrders, loadDetailedStatus);
        }
    }
}

module.exports = SomOrderModel;
