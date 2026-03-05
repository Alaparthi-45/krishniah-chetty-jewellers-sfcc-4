'use strict';

/* eslint-disable */
/**
 * Order Cancellation Helpers
 */

var Logger = require('dw/system/Logger').getLogger('orderCancel', 'orderCancel');
var ociService = require('*/cartridge/scripts/services/ociservice');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var ociLocationGraphService = require('*/cartridge/scripts/helpers/ociHelper');

/**
 * Build order cancellation payload for SAP service
 * @param {Object} orderData - Order cancellation data
 * @param {string} ociLocationGraphUploadedID - OCI location graph ID (not used in final payload)
 * @returns {Object} Formatted payload for cancellation API
 */
function buildOrderCancelPayload(orderData) {
    try {
        var payload = {
            OrderReferenceNumber: orderData.orderNumber,
            OrderProduct: []
        };

        if (orderData.lineItems && orderData.lineItems.length > 0) {
            orderData.lineItems.forEach(function (item) {
                payload.OrderProduct.push({
                    productSku: item.productSku || item.productId || '',
                    Quantity: String(item.quantity || '1'), // Always pass the entire line item quantity (No partial item cancellation)
                    Reason: item.cancellationReason || '', // Only pre-configured values will accept, provide the values to us to configure in OMS
                    Description: item.additionalComments || '', // If any additional comments
                    AppointmentNumber: orderData.appointmentId || ''
                });
            });
        } else {
             payload.OrderProduct.push({
                productSku: orderData.productSku || orderData.productId || '',
                Quantity: String(orderData.quantity || '1'), // Always pass the entire line item quantity (No partial item cancellation)
                Reason: orderData.cancellationReason || '', // Only pre-configured values will accept, provide the values to us to configure in OMS
                Description: orderData.additionalComments || '', // If any additional comments
                AppointmentNumber: orderData.appointmentId || ''
            });
        }

        Logger.info('Built order cancel payload for order: {0}', orderData.orderNumber);
        Logger.debug('Cancel payload: {0}', JSON.stringify(payload));
        return payload;
    } catch (e) {
        Logger.error('Error building order cancel payload: {0}', e.message);
        throw new Error('Failed to build cancellation payload: ' + e.message);
    }
}

/**
 * Cancels an order using the complete CKC cancellation flow
 * @param {Object} orderData - Order cancellation data
 * @param {string} orderData.orderNumber - Order number to cancel
 * @param {Array} orderData.lineItems - Array of line items to cancel
 * @param {string} orderData.lineItems[].productSku - Product SKU
 * @param {string|number} orderData.lineItems[].quantity - Quantity to cancel
 * @param {string} orderData.lineItems[].reason - Cancellation reason
 * @param {string} orderData.lineItems[].description - Additional description
 * @returns {Object} Cancellation result with success/error information
 */
function cancelOrderComplete(orderData) {
    try {
        Logger.debug('Starting order cancellation process for order: {0}', orderData.orderNumber);

        // Step 1: Get OCI Admin Token
        var tokenCreated = cacheHelper.getOciAdminToken();
        if (!tokenCreated) {
            Logger.error('Failed to get OCI admin token');
            return {
                success: false,
                error: 'Failed to authenticate with order management system',
                errorCode: 'TOKEN_ERROR'
            };
        }

        Logger.debug('Successfully obtained OCI admin token');

        // Step 3: Call order cancellation API
        Logger.info('Step 3: Calling order cancellation API for order: {0}', orderData.orderNumber);
        var cancelPayload = buildOrderCancelPayload(orderData);
        var cancelService = ociService.cancelOrder(cancelPayload, orderData.orderNumber);
        var cancelResult = cancelService.call(tokenCreated);

        if (cancelResult && cancelResult.ok) {
            var responseData = cancelResult.object;
            var cancellationId = null;
            try {
                if (responseData && typeof responseData === 'object') {
                    cancellationId = responseData.cancellationId || null;
                }
            } catch (readErr) {
                Logger.warn('Unable to read cancellationId from response for order: {0} - {1}', orderData.orderNumber, (readErr && readErr.message) || readErr);
                cancellationId = null;
            }

            if (cancellationId) {
                Logger.info('Order cancellation successful for order: {0}', orderData.orderNumber);
                return {
                    success: true,
                    orderNumber: orderData.orderNumber,
                    cancellationId: cancellationId,
                    message: 'Order cancelled successfully',
                    responseData: responseData || null
                };
            } else {
                Logger.info('Order cancellation successful for order: {0}', orderData.orderNumber);
                return {
                    success: true,
                    orderNumber: orderData.orderNumber,
                    message: 'Order cancelled successfully',
                    responseData: responseData
                };
            }
        } else {
            var errorMessage = (cancelResult && cancelResult.errorMessage) || 'Order cancellation service failed';
            Logger.error('Order cancellation failed: {0}', errorMessage);

            return {
                success: false,
                error: 'Unable to cancel order at this time',
                errorCode: 'CANCELLATION_SERVICE_ERROR',
                serviceError: errorMessage
            };
        }

    } catch (e) {
        var error = e;
        Logger.error('Exception during order cancellation: {0}', e.message);
        return {
            success: false,
            error: 'An unexpected error occurred during cancellation',
            errorCode: 'EXCEPTION',
            exception: e.message
        };
    }
}

/**
 * Prepares line items for cancellation from order item data
 * @param {Object} orderItem - Single order item object
 * @param {string} selectedReason - Selected cancellation reason
 * @param {string} additionalComments - Additional comments from user
 * @returns {Array} Formatted line items for cancellation
 */
function prepareLineItemsForCancellation(orderItem, selectedReason, additionalComments) {
    var lineItem = {
        productSku: orderItem.ID || orderItem.sku || orderItem.id || orderItem.sfccProductId || '',
        quantity: orderItem.quantityOrdered || orderItem.quantity || '1',
        cancellationReason: selectedReason || 'Order Created by Mistake',
        additionalComments: additionalComments || 'Customer requested cancellation'
    };

    return [lineItem];
}

/**
 * Validates cancellation request data
 * @param {Object} orderData - Order data to validate
 * @returns {Object} Validation result
 */
function validateCancellationRequest(orderData) {
    if (!orderData.orderNumber) {
        return {
            valid: false,
            error: 'Order number is required'
        };
    }

    if (!orderData.lineItems || !Array.isArray(orderData.lineItems) || orderData.lineItems.length === 0) {
        return {
            valid: false,
            error: 'Line items are required'
        };
    }

    for (var i = 0; i < orderData.lineItems.length; i++) {
        var item = orderData.lineItems[i];
        if (!item.productSku) {
            return {
                valid: false,
                error: 'Product SKU is required for all line items'
            };
        }
        if (!item.cancellationReason) {
            return {
                valid: false,
                error: 'Cancellation reason is required for all line items'
            };
        }
    }

    return {
        valid: true
    };
}

/**
 * Resolve a single current status id from shipments.
 * Prefer the furthest status found in the configured flow order.
 * @param {string|Array} shipments - shipments or status id
 * @param {Array} flowStatuses - configured order flow statuses
 * @returns {string|null} status id
 */
function resolveCurrentShipmentStatus(shipments, flowStatuses) {
    if (!shipments) {
        return null;
    }

    // Backward compatibility: old payload may already provide a status id string
    if (typeof shipments === 'string') {
        return shipments;
    }

    if (!Array.isArray(shipments) || shipments.length === 0) {
        return null;
    }

    // Collect potential status strings from shipment objects
    var shipmentStatuses = [];
    for (var i = 0; i < shipments.length; i++) {
        var shipment = shipments[i];
        if (!shipment) {
            continue;
        }

        var statusValue = shipment.Order_Status__c || shipment.shipmentStatus || shipment.fulfillmentStatus || shipment.orderLineItemStatus;
        if (statusValue) {
            shipmentStatuses.push(statusValue);
        }
    }

    if (shipmentStatuses.length === 0) {
        return null;
    }

    // If we have a configured flow order, pick the furthest progressed one
    if (flowStatuses && Array.isArray(flowStatuses) && flowStatuses.length > 0) {
        var bestMatch = null;
        for (var j = 0; j < flowStatuses.length; j++) {
            var flowStatus = flowStatuses[j];
            if (!flowStatus || !flowStatus.id) {
                continue;
            }
            for (var k = 0; k < shipmentStatuses.length; k++) {
                if (shipmentStatuses[k] === flowStatus.id) {
                    bestMatch = flowStatus.id;
                }
            }
        }
        return bestMatch || shipmentStatuses[0];
    }

    return shipmentStatuses[0];
}

/**
 * Build the order flow (in-progress) status map for a single fulfillment group.
 * This enables per-fulfillment/per-product status rendering.
 *
 * @param {Object} fulfillmentGroup - SOM fulfillment group (e.g. SomFulfillmentOrder)
 * @param {Object} statusObjects - status config object
 * @returns {Array} Array of {id, active, completed}
 */
function getInProgressStatusMapForGroup(fulfillmentGroup, statusObjects) {
    var inProgressStatusMap = [];

    if (!fulfillmentGroup) {
        return inProgressStatusMap;
    }
    if (!statusObjects || !statusObjects.orderFlow || !Array.isArray(statusObjects.orderFlow.orderStatus)) {
        return inProgressStatusMap;
    }

    var inProgressStatuses = statusObjects.orderFlow.orderStatus;

    // Determine candidates from shipments or group status
    var candidateStatuses = [];
    var resolvedStatus = resolveCurrentShipmentStatus(fulfillmentGroup.shipments, inProgressStatuses);
    if (resolvedStatus) {
        candidateStatuses.push(resolvedStatus);
    }

    var directStatus = fulfillmentGroup.Order_Status__c || fulfillmentGroup.fulfillmentStatus || fulfillmentGroup.orderLineItemStatus;
    if (directStatus) {
        candidateStatuses.push(directStatus);
    }

    var currentInProgressStatus = null;
    if (candidateStatuses.length > 0) {
        // Pick the furthest progressed status according to configured flow order
        for (var s = 0; s < inProgressStatuses.length; s++) {
            var flowStatus = inProgressStatuses[s];
            if (!flowStatus || !flowStatus.id) {
                continue;
            }
            for (var c = 0; c < candidateStatuses.length; c++) {
                if (candidateStatuses[c] === flowStatus.id) {
                    currentInProgressStatus = flowStatus.id;
                }
            }
        }
        currentInProgressStatus = currentInProgressStatus || candidateStatuses[0];
    }

    var reachedCurrentInProgress = false;
    for (var l = 0; l < inProgressStatuses.length; l++) {
        var statusObjInProgress = inProgressStatuses[l];
        if (!statusObjInProgress || !statusObjInProgress.id) {
            continue;
        }
        var isCurrent = currentInProgressStatus && statusObjInProgress.id === currentInProgressStatus;
        if (isCurrent) {
            reachedCurrentInProgress = true;
        }
        inProgressStatusMap.push({
            id: statusObjInProgress.id,
            completed: isCurrent ? true : (reachedCurrentInProgress ? false : true),
            active: isCurrent ? true : false
        });
    }

    // If we couldn't match a current status, apply safe defaults
    if (!reachedCurrentInProgress && inProgressStatusMap.length > 0) {
        var hasOrderedCandidate = false;
        for (var cs = 0; cs < candidateStatuses.length; cs++) {
            if (candidateStatuses[cs] && String(candidateStatuses[cs]).toLowerCase() === 'ordered') {
                hasOrderedCandidate = true;
                break;
            }
        }

        if (hasOrderedCandidate) {
            var orderConfirmIndex = -1;
            for (var ip = 0; ip < inProgressStatusMap.length; ip++) {
                inProgressStatusMap[ip].active = false;
                inProgressStatusMap[ip].completed = false;
                if (String(inProgressStatusMap[ip].id) === 'Order Confirm') {
                    orderConfirmIndex = ip;
                }
            }

            if (orderConfirmIndex === -1) {
                orderConfirmIndex = 0;
            }

            inProgressStatusMap[orderConfirmIndex].active = true;
            inProgressStatusMap[orderConfirmIndex].completed = true;
        } else {
            inProgressStatusMap[0].active = true;
            inProgressStatusMap[0].completed = false;
        }
    }

    return inProgressStatusMap;
}

/**
 * Backward compatible alias used by some controllers.
 * @param {Object} order - SOM order model
 * @param {Object} statusObjects - status config object
 * @returns {Object} status maps
 */
function getOrderStatus(order, statusObjects) {
    return mapOrderStatus(order, statusObjects);
}

/**
 * Check if any provided fields contain a truthy value on item or group objects.
 * @param {Array} fields - field names to inspect
 * @param {Object} item - line item object
 * @param {Object} group - group object
 * @returns {boolean} true when any field is present with a value
 */
function hasAnyFieldValue(fields, item, group) {
    if (!fields || fields.length === 0) {
        return false;
    }

    for (var idx = 0; idx < fields.length; idx++) {
        var fieldName = fields[idx];
        if (!fieldName) {
            continue;
        }
        if ((item && item[fieldName]) || (group && group[fieldName])) {
            return true;
        }
    }

    return false;
}

/**
 * Collect status entries for a group set and push into the output list.
 * @param {Array} list - accumulator for product status rows
 * @param {Array} groupItems - group collection from SOM payload
 * @param {Array} flowStatuses - matching status flow definitions
 * @param {Object} options - control flags for status resolution
 */
function appendStatusesForGroups(list, groupItems, flowStatuses, options) {
    if (!list || !groupItems || !Array.isArray(groupItems) || groupItems.length === 0) {
        return;
    }

    var useShipments = !options || options.useShipments !== false;
    var itemStatusFields = (options && options.itemStatusFields && Array.isArray(options.itemStatusFields)) ? options.itemStatusFields : [];
    var groupStatusFields = (options && options.groupStatusFields && Array.isArray(options.groupStatusFields)) ? options.groupStatusFields : itemStatusFields;

    for (var g = 0; g < groupItems.length; g++) {
        var group = groupItems[g];
        if (!group || !group.orderItems || !Array.isArray(group.orderItems.orderItems)) {
            continue;
        }

        var groupStatus = '';
        for (var gsIndex = 0; gsIndex < groupStatusFields.length; gsIndex++) {
            var groupStatusCandidate = group[groupStatusFields[gsIndex]];
            if (groupStatusCandidate) {
                groupStatus = groupStatusCandidate;
                break;
            }
        }
        if (!groupStatus) {
            groupStatus = group.Order_Status__c || group.fulfillmentStatus || group.orderLineItemStatus || '';
        }

        var items = group.orderItems.orderItems;

        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item) {
                continue;
            }

            var productId = item.sfccProductId || item.productId || item.productID || item.ID || item.id || item.productCode;
            if (!productId) {
                continue;
            }

            var candidateStatuses = [];
            var shipments = null;
            var hadShipmentData = false;
            if (useShipments) {
                shipments = item.shipments ? item.shipments : (group.shipments ? group.shipments : null);
                if (typeof shipments === 'string' && shipments) {
                    hadShipmentData = true;
                } else if (shipments && Array.isArray(shipments) && shipments.length > 0) {
                    hadShipmentData = true;
                }

                var shipmentResolved = resolveCurrentShipmentStatus(shipments, flowStatuses);
                if (shipmentResolved) {
                    candidateStatuses.push(shipmentResolved);
                }
            }

            for (var itemFieldIndex = 0; itemFieldIndex < itemStatusFields.length; itemFieldIndex++) {
                var itemValue = item[itemStatusFields[itemFieldIndex]];
                if (itemValue) {
                    candidateStatuses.push(itemValue);
                }
            }

            for (var groupFieldIndex = 0; groupFieldIndex < groupStatusFields.length; groupFieldIndex++) {
                var groupValue = group[groupStatusFields[groupFieldIndex]];
                if (groupValue) {
                    candidateStatuses.push(groupValue);
                }
            }

            var commonItemValue = item.Order_Status__c || item.fulfillmentStatus || item.orderLineItemStatus;
            if (commonItemValue) {
                candidateStatuses.push(commonItemValue);
            }
            if (groupStatus) {
                candidateStatuses.push(groupStatus);
            }

            var resolvedStatus = null;
            if (flowStatuses && Array.isArray(flowStatuses) && flowStatuses.length > 0 && candidateStatuses.length > 0) {
                for (var s = 0; s < flowStatuses.length; s++) {
                    var flowStatus = flowStatuses[s];
                    if (!flowStatus || !flowStatus.id) {
                        continue;
                    }
                    for (var c = 0; c < candidateStatuses.length; c++) {
                        if (candidateStatuses[c] === flowStatus.id) {
                            resolvedStatus = flowStatus.id;
                        }
                    }
                }

                if (!resolvedStatus) {
                    var hasOrderedCandidate = false;
                    for (var oc = 0; oc < candidateStatuses.length; oc++) {
                        if (candidateStatuses[oc] && String(candidateStatuses[oc]).toLowerCase() === 'ordered') {
                            hasOrderedCandidate = true;
                            break;
                        }
                    }

                    if (hasOrderedCandidate) {
                        for (var f = 0; f < flowStatuses.length; f++) {
                            if (flowStatuses[f] && String(flowStatuses[f].id) === 'Order Confirm') {
                                resolvedStatus = flowStatuses[f].id;
                                break;
                            }
                        }
                        resolvedStatus = resolvedStatus || (flowStatuses[0] && flowStatuses[0].id) || null;
                    }
                }
            }

            if (!resolvedStatus && useShipments && (!hadShipmentData || !shipments) && options && options.defaultShipmentStatus) {
                var defaultShipmentFields = options.defaultShipmentStatusFields || ['Order_Status__c'];
                if (!options.defaultShipmentStatusFields || hasAnyFieldValue(defaultShipmentFields, item, group)) {
                    resolvedStatus = options.defaultShipmentStatus;
                }
            }

            if (!resolvedStatus && options && options.defaultStatus) {
                if (!options.defaultStatusFields || hasAnyFieldValue(options.defaultStatusFields, item, group)) {
                    resolvedStatus = options.defaultStatus;
                }
            }

            resolvedStatus = resolvedStatus || (candidateStatuses.length > 0 ? candidateStatuses[0] : null) || groupStatus || '';

            var existingIndex = -1;
            for (var liIndex = list.length - 1; liIndex >= 0; liIndex--) {
                if (list[liIndex] && list[liIndex].product === productId) {
                    existingIndex = liIndex;
                    break;
                }
            }

            if (existingIndex !== -1) {
                list[existingIndex].status = resolvedStatus;
            } else {
                list.push({
                    product: productId,
                    status: resolvedStatus
                });
            }
        }
    }
}

/**
 * Build a status timeline for a specific group collection.
 * @param {Array} groupItems - SOM status groups
 * @param {Array} flowStatuses - configured order flow statuses
 * @param {string|null} defaultStatusId - fallback status id
 * @param {string|null} orderedDate - ordered Date
 * @returns {Array} timeline entries [{id, completed, active}]
 */
function buildStatusTimelineForGroups(groupItems, flowStatuses, defaultStatusId, orderedDate) {
    var timeline = [];
    if (!groupItems || !Array.isArray(groupItems) || groupItems.length === 0) {
        return timeline;
    }
    if (!flowStatuses || !Array.isArray(flowStatuses) || flowStatuses.length === 0) {
        return timeline;
    }

    var orderCandidateStatuses = [];
    var candidateStatusSet = {};
    var hasOrderedCandidate = false;
    var statusDates = {};

    if (orderedDate) {
        statusDates['Order Confirm'] = orderedDate;
    }

    for (var og = 0; og < groupItems.length; og++) {
        var statusGroup = groupItems[og];
        if (!statusGroup) {
            continue;
        }

        if (statusGroup.shipments && statusGroup.shipments.length > 0) {
            for (var s = 0; s < statusGroup.shipments.length; s++) {
                var shipment = statusGroup.shipments[s];
                if (shipment.pickupDate) {
                    statusDates['Order Picked'] = shipment.pickupDate;
                    statusDates['Order Picked'] = shipment.pickupDate;
                    statusDates['Order Picked'] = shipment.pickupDate;
                }
                if (shipment.inTransitDate) {
                    statusDates['In Transit'] = shipment.inTransitDate;
                    statusDates['InTransit'] = shipment.inTransitDate;
                }
                if (shipment.outForDeliveryDate) {
                    statusDates['Out of Delivery'] = shipment.outForDeliveryDate;
                    statusDates['Out for Delivery'] = shipment.outForDeliveryDate;
                    if (statusDates['Order Picked'] === undefined) {
                        statusDates['Order Picked'] = shipment.outForDeliveryDate;
                    }
                    if (statusDates['In Transit'] === undefined) {
                        statusDates['In Transit'] = shipment.outForDeliveryDate;
                        statusDates['InTransit'] = shipment.outForDeliveryDate;
                    }
                }
                if (shipment.deliveredDate) {
                    statusDates.Delivered = shipment.deliveredDate;
                    if (statusDates['Order Picked'] === undefined) {
                        statusDates['Order Picked'] = shipment.deliveredDate;
                    }
                    if (statusDates['In Transit'] === undefined) {
                        statusDates['In Transit'] = shipment.deliveredDate;
                        statusDates['InTransit'] = shipment.deliveredDate;
                    }
                    if (statusDates['Out of Delivery'] === undefined) {
                        statusDates['Out of Delivery'] = shipment.deliveredDate;
                    }
                    if (statusDates['Out for Delivery'] === undefined) {
                        statusDates['Out for Delivery'] = shipment.deliveredDate;
                    }
                }
            }
        }

        var shipmentDerivedStatus = resolveCurrentShipmentStatus(statusGroup.shipments, flowStatuses);
        if (shipmentDerivedStatus) {
            orderCandidateStatuses.push(shipmentDerivedStatus);
            if (!hasOrderedCandidate && String(shipmentDerivedStatus).toLowerCase() === 'ordered') {
                hasOrderedCandidate = true;
            }
        }

        var groupStatusCandidate = statusGroup.Order_Status__c
            || statusGroup.fulfillmentStatus
            || statusGroup.orderLineItemStatus;
        if (groupStatusCandidate) {
            orderCandidateStatuses.push(groupStatusCandidate);
            if (!hasOrderedCandidate && String(groupStatusCandidate).toLowerCase() === 'ordered') {
                hasOrderedCandidate = true;
            }
        }

        if (statusGroup.orderItems && statusGroup.orderItems.orderItems && Array.isArray(statusGroup.orderItems.orderItems)) {
            for (var oi = 0; oi < statusGroup.orderItems.orderItems.length; oi++) {
                var orderItem = statusGroup.orderItems.orderItems[oi];
                if (!orderItem) {
                    continue;
                }
                var itemStatusCandidate = orderItem.Order_Status__c
                    || orderItem.fulfillmentStatus
                    || orderItem.orderLineItemStatus;
                if (itemStatusCandidate) {
                    orderCandidateStatuses.push(itemStatusCandidate);
                    if (!hasOrderedCandidate && String(itemStatusCandidate).toLowerCase() === 'ordered') {
                        hasOrderedCandidate = true;
                    }
                }
            }
        }
    }

    if (orderCandidateStatuses.length === 0 && defaultStatusId) {
        orderCandidateStatuses.push(defaultStatusId);
        if (String(defaultStatusId).toLowerCase() === 'ordered') {
            hasOrderedCandidate = true;
        }
    }

    var candidateList = [];
    for (var cs = 0; cs < orderCandidateStatuses.length; cs++) {
        var candidateStatusId = orderCandidateStatuses[cs];
        if (!candidateStatusId) {
            continue;
        }
        var candidateStatusKey = String(candidateStatusId);
        if (!candidateStatusSet[candidateStatusKey]) {
            candidateStatusSet[candidateStatusKey] = true;
            candidateList.push(candidateStatusId);
        }
    }

    var currentIndex = -1;
    var currentOrderStatus = null;
    for (var of = 0; of < flowStatuses.length; of++) {
        var flowEntry = flowStatuses[of];
        if (!flowEntry || !flowEntry.id) {
            continue;
        }
        if (candidateStatusSet[String(flowEntry.id)]) {
            currentIndex = of;
            currentOrderStatus = flowEntry.id;
        }
    }

    if (currentIndex === -1 && candidateList.length > 0) {
        currentOrderStatus = candidateList[0];
        for (var fb = 0; fb < flowStatuses.length; fb++) {
            var fallbackEntry = flowStatuses[fb];
            if (!fallbackEntry || !fallbackEntry.id) {
                continue;
            }
            if (fallbackEntry.id === currentOrderStatus) {
                currentIndex = fb;
                break;
            }
        }
    }

    for (var fo = 0; fo < flowStatuses.length; fo++) {
        var orderFlowStatusEntry = flowStatuses[fo];
        if (!orderFlowStatusEntry || !orderFlowStatusEntry.id) {
            continue;
        }
        var isCurrentOrder = currentIndex !== -1 && fo === currentIndex;
        var isCompleted = currentIndex !== -1 && fo <= currentIndex;
        var statusDate = null;
        if (statusDates[orderFlowStatusEntry.id]) {
            statusDate = statusDates[orderFlowStatusEntry.id];
        }

        // Final fallback: if confirmed completed/active but missing specific date, use ordered date or previous available date
        if ((isCompleted || isCurrentOrder) && !statusDate) {
             // Try to find ANY date from previous steps
             for (var prev = fo - 1; prev >= 0; prev--) {
                 var prevId = flowStatuses[prev].id;
                 if (statusDates[prevId]) {
                     statusDate = statusDates[prevId];
                     break;
                 }
             }
             // If still null, use orderedDate
             if (!statusDate) {
                 statusDate = orderedDate;
             }
        }

        timeline.push({
            id: orderFlowStatusEntry.id,
            completed: isCompleted,
            active: isCurrentOrder ? true : false,
            date: statusDate
        });
    }

    if (currentIndex === -1 && timeline.length > 0) {
        for (var resetIdx = 0; resetIdx < timeline.length; resetIdx++) {
            timeline[resetIdx].active = false;
            timeline[resetIdx].completed = false;
        }

        if (hasOrderedCandidate) {
            var orderConfirmIdx = -1;
            for (var ocf = 0; ocf < timeline.length; ocf++) {
                if (String(timeline[ocf].id) === 'Order Confirm') {
                    orderConfirmIdx = ocf;
                    break;
                }
            }
            if (orderConfirmIdx === -1) {
                orderConfirmIdx = 0;
            }
            timeline[orderConfirmIdx].active = true;
            timeline[orderConfirmIdx].completed = true;
        } else {
            timeline[0].active = true;
            timeline[0].completed = false;
        }
    }

    return timeline;
}

/**
 * Build a flat list of per-product statuses for an order.
 * Example: [{ product: 'SKU123', status: 'Ordered' }, ...]
 *
 * @param {Object} order - SOM order model
 * @returns {Array} list of {product, status}
 */
function getProductStatusListForOrder(order, statusObjects) {
    var list = [];
    if (!order) {
        return list;
    }

    var orderFlowStatuses = (statusObjects && statusObjects.orderFlow && Array.isArray(statusObjects.orderFlow.orderStatus))
        ? statusObjects.orderFlow.orderStatus
        : null;
    var cancelFlowStatuses = (statusObjects && statusObjects.cancelFlow && Array.isArray(statusObjects.cancelFlow.cancelStatus))
        ? statusObjects.cancelFlow.cancelStatus
        : null;
    var returnFlowStatuses = (statusObjects && statusObjects.returnFlow && Array.isArray(statusObjects.returnFlow.returnStatus))
        ? statusObjects.returnFlow.returnStatus
        : null;

    appendStatusesForGroups(list, order.orderedStatusGroupItems, orderFlowStatuses, {
        itemStatusFields: ['status', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['status', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: true,
        defaultStatus: 'Order Confirm',
        defaultStatusFields: ['status', 'Order_Status__c']
    });

    appendStatusesForGroups(list, order.inProgressStatusGroupItems, orderFlowStatuses, {
        itemStatusFields: ['Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: true,
        defaultStatus: 'Order Confirm',
        defaultShipmentStatusFields: ['status', 'Order_Status__c']
    });

    appendStatusesForGroups(list, order.shippedStatusGroupItems, orderFlowStatuses, {
        itemStatusFields: ['Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: true,
        defaultShipmentStatus: 'Order Confirm',
        defaultShipmentStatusFields: ['Order_Status__c']
    });

    appendStatusesForGroups(list, order.canceledItemsGroup, cancelFlowStatuses, {
        itemStatusFields: ['status', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['status', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: false,
        defaultStatus: 'Canceled',
        defaultStatusFields: ['status']
    });

    appendStatusesForGroups(list, order.returnInitiatedStatusGroupItems, returnFlowStatuses, {
        itemStatusFields: ['Return_Status__c', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['Return_Status__c', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: false,
        defaultStatus: 'Return',
        defaultStatusFields: ['Return_Status__c']
    });

    appendStatusesForGroups(list, order.returnedStatusGroupItems, returnFlowStatuses, {
        itemStatusFields: ['Return_Status__c', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['Return_Status__c', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: false,
        defaultStatus: 'Return',
        defaultStatusFields: ['Return_Status__c']
    });

    appendStatusesForGroups(list, order.returnItemsGroup, returnFlowStatuses, {
        itemStatusFields: ['returnOrderStatus', 'Return_Status__c', 'status', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        groupStatusFields: ['returnOrderStatus', 'Return_Status__c', 'status', 'Order_Status__c', 'fulfillmentStatus', 'orderLineItemStatus'],
        useShipments: false,
        defaultStatus: 'Return',
        defaultStatusFields: ['returnOrderStatus', 'Return_Status__c', 'status']
    });

    return list;
}

function mapOrderStatus(order, statusObjects) {
    var orderGroupStatus = {};
    var cancelStatusMap = [];
    var inProgressStatusMap = [];
    var returnStatusMap = [];

    var cancelFlowStatuses = (statusObjects && statusObjects.cancelFlow && Array.isArray(statusObjects.cancelFlow.cancelStatus))
        ? statusObjects.cancelFlow.cancelStatus
        : [];
    var orderFlowStatuses = (statusObjects && statusObjects.orderFlow && Array.isArray(statusObjects.orderFlow.orderStatus))
        ? statusObjects.orderFlow.orderStatus
        : [];
    var returnFlowStatuses = (statusObjects && statusObjects.returnFlow && Array.isArray(statusObjects.returnFlow.returnStatus))
        ? statusObjects.returnFlow.returnStatus
        : [];
    var defaultOrderStatus = (orderFlowStatuses && orderFlowStatuses[0] && orderFlowStatuses[0].id)
        ? orderFlowStatuses[0].id
        : null;

    if (order && Array.isArray(order.canceledItemsGroup) && order.canceledItemsGroup.length > 0 && cancelFlowStatuses.length > 0) {
        var cancelGroups = order.canceledItemsGroup;
        var defaultCancelStatus = cancelFlowStatuses[0] && cancelFlowStatuses[0].id ? cancelFlowStatuses[0].id : null;
        var currentCancelStatus = defaultCancelStatus;
        var statusDates = {};
        for (var cg = 0; cg < cancelGroups.length; cg++) {
            var cancelGroupStatus = cancelGroups[cg];
            var groupStatus = cancelGroups[cg]
                && (cancelGroups[cg].status
                    || cancelGroups[cg].Order_Status__c
                    || cancelGroups[cg].fulfillmentStatus
                    || cancelGroups[cg].orderLineItemStatus);
            if (cancelGroupStatus.cancelStatusDates) {
                var cancelDates = cancelGroupStatus.cancelStatusDates;
                if (cancelDates.cancelDate) {
                    statusDates['Cancelled'] = cancelDates.cancelDate;
                }
                if (cancelDates.refundInitiatedDate) {
                    statusDates['Refund Initiated'] = cancelDates.refundInitiatedDate;
                    if (statusDates['Cancelled'] === undefined) {
                        statusDates['Cancelled'] = cancelDates.refundInitiatedDate;
                    }
                }
                if (cancelDates.refundDoneDate) {
                    statusDates['Refund Done'] = cancelDates.refundDoneDate;
                    if (statusDates['Refund Initiated'] === undefined) {
                        statusDates['Refund Initiated'] = cancelDates.refundDoneDate;
                    }
                    if (statusDates['Cancelled'] === undefined) {
                        statusDates['Cancelled'] = cancelDates.refundDoneDate;
                    }
                }
            }
            if (groupStatus) {
                currentCancelStatus = groupStatus;
                break;
            }
        }

        var reachedCancelCurrent = false;
        for (var cs = 0; cs < cancelFlowStatuses.length; cs++) {
            var cancelStatus = cancelFlowStatuses[cs];
            if (!cancelStatus || !cancelStatus.id) {
                continue;
            }
            var isCurrentCancel = currentCancelStatus && cancelStatus.id === currentCancelStatus;
            if (isCurrentCancel) {
                reachedCancelCurrent = true;
            }
            var statusDate = statusDates[cancelStatus.id] || null;
            cancelStatusMap.push({
                id: cancelStatus.id,
                completed: isCurrentCancel ? true : (reachedCancelCurrent ? false : true),
                active: isCurrentCancel ? true : false,
                date: statusDate
            });
        }

        orderGroupStatus.cancelStatusMap = cancelStatusMap;
    }

    if (order && order.orderedStatusGroupItems) {
        for (var i = 0; i < order.orderedStatusGroupItems.length; i++) {
            var group = order.orderedStatusGroupItems[i];
            group.inProgressItemOrderStatus = buildStatusTimelineForGroups([group], orderFlowStatuses, defaultOrderStatus, order.orderedDate);
        }
    }

    if (order && order.inProgressStatusGroupItems) {
        for (var j = 0; j < order.inProgressStatusGroupItems.length; j++) {
            var group = order.inProgressStatusGroupItems[j];
            group.inProgressItemOrderStatus = buildStatusTimelineForGroups([group], orderFlowStatuses, defaultOrderStatus, order.orderedDate);

            // Calculate per-item status within the group
            if (group.orderItems && group.orderItems.orderItems && Array.isArray(group.orderItems.orderItems)) {
                for (var ji = 0; ji < group.orderItems.orderItems.length; ji++) {
                    var item = group.orderItems.orderItems[ji];
                    // Create a temporary group structure that only contains this item to reuse logic
                    var singleItemGroup = {
                        shipments: item.shipments || group.shipments, // Inherit shipments if needed, or item specific
                        Order_Status__c: item.Order_Status__c,
                        fulfillmentStatus: item.fulfillmentStatus,
                        orderLineItemStatus: item.orderLineItemStatus,
                        orderItems: {
                            orderItems: [item]
                        }
                    };
                    item.inProgressItemOrderStatus = buildStatusTimelineForGroups([singleItemGroup], orderFlowStatuses, defaultOrderStatus, order.orderedDate);
                }
            }
        }
    }

    if (order && order.shippedStatusGroupItems) {
        for (var k = 0; k < order.shippedStatusGroupItems.length; k++) {
            var group = order.shippedStatusGroupItems[k];
            group.inProgressItemOrderStatus = buildStatusTimelineForGroups([group], orderFlowStatuses, defaultOrderStatus, order.orderedDate);
        }
    }

    var orderedStatusMap = buildStatusTimelineForGroups(order ? order.orderedStatusGroupItems : null, orderFlowStatuses, defaultOrderStatus, order ? order.orderedDate : null);
    var inProgressStatusMap = buildStatusTimelineForGroups(order ? order.inProgressStatusGroupItems : null, orderFlowStatuses, defaultOrderStatus, order ? order.orderedDate : null);
    var shippedStatusMap = buildStatusTimelineForGroups(order ? order.shippedStatusGroupItems : null, orderFlowStatuses, defaultOrderStatus, order ? order.orderedDate : null);

    orderGroupStatus.orderProgressStatusMap = orderedStatusMap;
    orderGroupStatus.inProgressStatusMap = inProgressStatusMap;
    orderGroupStatus.shippedProgressStatusMap = shippedStatusMap;

    var aggregateReturnGroups = [];
    if (order && Array.isArray(order.returnItemsGroup) && order.returnItemsGroup.length > 0) {
        aggregateReturnGroups = aggregateReturnGroups.concat(order.returnItemsGroup);
    }

    if (aggregateReturnGroups.length > 0 && returnFlowStatuses.length > 0) {
        var defaultReturnStatus = returnFlowStatuses[0] && returnFlowStatuses[0].id ? returnFlowStatuses[0].id : null;
        var returnCandidateStatuses = [];

        for (var rg = 0; rg < aggregateReturnGroups.length; rg++) {
            var returnGroup = aggregateReturnGroups[rg];
            if (!returnGroup) {
                continue;
            }

            var resolvedReturnStatus = resolveCurrentShipmentStatus(returnGroup.shipments ? returnGroup.shipments : returnGroup, returnFlowStatuses);
            if (resolvedReturnStatus) {
                returnCandidateStatuses.push(resolvedReturnStatus);
            }

            var groupReturnStatus = returnGroup.returnOrderStatus
                || returnGroup.Return_Status__c
                || returnGroup.fulfillmentStatus
                || returnGroup.orderLineItemStatus
                || returnGroup.Order_Status__c;
            if (groupReturnStatus) {
                returnCandidateStatuses.push(groupReturnStatus);
            }

            if (returnGroup.orderItems && returnGroup.orderItems.orderItems && Array.isArray(returnGroup.orderItems.orderItems)) {
                for (var ri = 0; ri < returnGroup.orderItems.orderItems.length; ri++) {
                    var returnItemStatus = returnGroup.orderItems.orderItems[ri]
                        && (returnGroup.orderItems.orderItems[ri].returnStatus
                            || returnGroup.orderItems.orderItems[ri].returnOrderStatus
                            || returnGroup.orderItems.orderItems[ri].Return_Status__c
                            || returnGroup.orderItems.orderItems[ri].Order_Status__c);
                    if (returnItemStatus) {
                        returnCandidateStatuses.push(returnItemStatus);
                    }
                }
            }
        }

        if (returnCandidateStatuses.length === 0 && defaultReturnStatus) {
            returnCandidateStatuses.push(defaultReturnStatus);
        }

        var currentReturnStatus = null;
        if (returnCandidateStatuses.length > 0) {
            for (var rf = 0; rf < returnFlowStatuses.length; rf++) {
                var returnFlowStatus = returnFlowStatuses[rf];
                if (!returnFlowStatus || !returnFlowStatus.id) {
                    continue;
                }
                for (var rc = 0; rc < returnCandidateStatuses.length; rc++) {
                    if (returnCandidateStatuses[rc] === returnFlowStatus.id) {
                        currentReturnStatus = returnFlowStatus.id;
                    }
                }
            }
            if (!currentReturnStatus) {
                currentReturnStatus = returnCandidateStatuses[0];
            }
        }

        var reachedReturnCurrent = false;
        for (var rfm = 0; rfm < returnFlowStatuses.length; rfm++) {
            var statusReturnFlow = returnFlowStatuses[rfm];
            if (!statusReturnFlow || !statusReturnFlow.id) {
                continue;
            }

            var isCurrentReturn = currentReturnStatus && statusReturnFlow.id === currentReturnStatus;
            if (isCurrentReturn) {
                reachedReturnCurrent = true;
            }

            returnStatusMap.push({
                id: statusReturnFlow.id,
                completed: isCurrentReturn ? true : (reachedReturnCurrent ? false : true),
                active: isCurrentReturn ? true : false
            });
        }

        if (!reachedReturnCurrent && returnStatusMap.length > 0) {
            returnStatusMap[0].active = true;
            returnStatusMap[0].completed = false;
        }

        orderGroupStatus.returnStatusMap = returnStatusMap;
    }

    return orderGroupStatus;
}

module.exports = {
    cancelOrderComplete: cancelOrderComplete,
    prepareLineItemsForCancellation: prepareLineItemsForCancellation,
    validateCancellationRequest: validateCancellationRequest,
    buildOrderCancelPayload: buildOrderCancelPayload,
    mapOrderStatus: mapOrderStatus,
    getOrderStatus: getOrderStatus,
    getInProgressStatusMapForGroup: getInProgressStatusMapForGroup,
    getProductStatusListForOrder: getProductStatusListForOrder
};
