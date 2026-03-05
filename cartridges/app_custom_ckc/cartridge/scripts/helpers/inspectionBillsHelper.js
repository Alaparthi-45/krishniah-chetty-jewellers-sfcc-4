'use strict';

/**
 * Inspection Bills Helper
 * Contains logic for fetching and processing inspection bills data
 * @module app_custom_ckc/scripts/helpers/inspectionBillsHelper
 */

var Logger = require('dw/system/Logger');
var StringUtils = require('dw/util/StringUtils');
var Calendar = require('dw/util/Calendar');
var Transaction = require('dw/system/Transaction');
var StoreMgr = require('dw/catalog/StoreMgr');
var currentDate = new Date();
var currentDay = ('0' + currentDate.getDate()).slice(-2);
var currentMonth = ('0' + (currentDate.getMonth() + 1)).slice(-2);
var currentYear = currentDate.getFullYear();
/**
 * Format date to DD.MM.YYYY format expected by SAP
 * @param {Date} date - Date object to format
 * @returns {string} - Formatted date string
 */
function formatDateForSAP(date) {
    if (!date) {
        return '';
    }
    try {
        var calendar = new Calendar(date);
        return StringUtils.formatCalendar(calendar, 'dd.MM.yyyy');
    } catch (e) {
        Logger.error('Error formatting date for SAP: {0}', e.message);
        return '';
    }
}

/**
 * Get store name from store ID using SFCC StoreMgr
 * @param {string} storeId - Store ID to lookup
 * @returns {string} - Store name or store ID if not found
 */
function getStoreName(storeId) {
    if (!storeId) {
        return '';
    }
    try {
        var store = StoreMgr.getStore(storeId);
        return store && store.name ? store.name : storeId;
    } catch (e) {
        Logger.error('Error getting store name for ID {0}: {1}', storeId, e.message);
        return storeId;
    }
}

/**
 * Filters inspection bills from a list of orders based on order type and status.
 * Returns only ZIB or ZCIB orders with OPEN status and calculates the due amount for each order.
 * Groups main items with their related stone/component items.
 *
 * @param {Array} orders - Array of order objects to filter
 * @param {string} orders[].orderType - Type of the order (e.g., 'ZIB', 'ZCIB')
 * @param {string} orders[].orderStatus - Status of the order (e.g., 'OPEN')
 * @param {number} orders[].orderItemEstimation - Estimated amount for order items
 * @param {number} orders[].orderAdvance - Advance payment amount for the order
 * @returns {Object} Object containing filtered orders and total due amount
 * @returns {Array} returns.orders - Array of filtered orders with calculated dueAmout property and stoneItems array
 * @returns {number} returns.totalOrderDueAmount - Total due amount across all filtered orders
 */
function filterInspectionBills(orders) {
    var result = [];
    var totalOrderDueAmount = 0;

    if (!orders || typeof orders.length !== 'number') {
        return {
            orders: result,
            totalOrderDueAmount: totalOrderDueAmount
        };
    }

    // Group orders by orderNo and orderSlNo
    for (var i = 0; i < orders.length; i++) {
        var order = orders[i];
        var orderType = order ? order.orderType : null;
        var orderStatus = order ? order.orderStatus : null;

        // Store only ZIB / ZCIB orders with OPEN status (main items)
        if ((orderType === 'ZIB' || orderType === 'ZCIB') && orderStatus === 'OPEN') {
            order.dueAmout = order.orderItemEstimation - order.orderAdvance;
            // Map store ID to store name
            if (order.orderTakenStoreId) {
                order.storeName = getStoreName(order.orderTakenStoreId);
            } else {
                order.storeName = '-';
            }
            totalOrderDueAmount += order.dueAmout;
            // Initialize stone items array
            order.stoneItems = [];
            // Find related stone/component items (next items until next main item or end)
            var j = i + 1;
            while (j < orders.length) {
                var nextOrder = orders[j];
                // Check if it's a related component (same orderNo, no OPEN status, no estimation)
                if (nextOrder.orderNo === order.orderNo
                    && nextOrder.orderStatus !== 'OPEN'
                    && (!nextOrder.orderItemEstimation || nextOrder.orderItemEstimation === 0)) {
                    order.stoneItems.push(nextOrder);
                    j++;
                } else {
                    // Stop when we hit next main item or different order
                    break;
                }
            }
            result.push(order);
        }
    }

    return {
        orders: result,
        totalOrderDueAmount: totalOrderDueAmount
    };
}

/**
 * Get inspection bills for CKCJ entity
 * @param {string} erpCustomerId - ERP customer ID
 * @param {string} startDate - Start date in DD.MM.YYYY format
 * @param {string} endDate - End date in DD.MM.YYYY format
 * @param {Object} sapHelper - SAP helper instance
 * @returns {Object} - Service response object
 */
function getInspectionBillsCKCJ(erpCustomerId, startDate, endDate, sapHelper) {
    var payload = {
        ImCustomerId: erpCustomerId,
        StartDate: startDate,
        EndDate: endDate
    };

    try {
        var serviceResponse = sapHelper.getZibcibOrderDetailCkcj(payload);
        return serviceResponse;
    } catch (e) {
        Logger.error('Error fetching CKCJ inspection bills: {0}', e.message);
        return null;
    }
}

/**
 * Get inspection bills for CKCS/CKCPL entity
 * @param {string} erpCustomerId - ERP customer ID
 * @param {string} startDate - Start date in DD.MM.YYYY format
 * @param {string} endDate - End date in DD.MM.YYYY format
 * @param {Object} sapHelper - SAP helper instance
 * @returns {Object} - Service response object
 */
function getInspectionBillsCKCS(erpCustomerId, startDate, endDate, sapHelper) {
    var payload = {
        ImCustomerId: erpCustomerId,
        StartDate: startDate,
        EndDate: endDate
    };

    try {
        var serviceResponse = sapHelper.getZibcibOrderDetailCkcpl(payload);
        return serviceResponse;
    } catch (e) {
        Logger.error('Error fetching CKCS inspection bills: {0}', e.message);
        return null;
    }
}

/**
 * Get inspection bills data for the customer
 * Fetches data from both CKCJ and CKCS entities and combines results
 * @param {string} erpCustomerId - ERP customer ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Object} - Combined inspection bills data
 */
function getInspectionBillsData(erpCustomerId, startDate, endDate) {
    var sapHelper = require('int_sap/cartridge/scripts/services/sapHelper');
    var result = {
        success: false,
        bills: [],
        totalDueAmount: 0,
        error: null
    };

    if (!erpCustomerId) {
        result.error = 'ERP Customer ID is required';
        return result;
    }

    // Format dates for SAP
    var formattedStartDate = formatDateForSAP(startDate);
    var formattedEndDate = formatDateForSAP(endDate);

    if (!formattedStartDate || !formattedEndDate) {
        result.error = 'Valid start and end dates are required';
        return result;
    }

    var ckcjBills = [];
    var ckcsBills = [];
    var ckcjTotalDue = 0;
    var ckcsTotalDue = 0;

    // Fetch from CKCJ
    var ckcjResponse = getInspectionBillsCKCJ(erpCustomerId, formattedStartDate, formattedEndDate, sapHelper);
    if (ckcjResponse && ckcjResponse.ok && ckcjResponse.object) {
        var ckcjFiltered = filterInspectionBills(ckcjResponse.object);
        ckcjBills = ckcjFiltered.orders || [];
        ckcjTotalDue = ckcjFiltered.totalOrderDueAmount || 0;
    } else if (ckcjResponse && !ckcjResponse.ok) {
        Logger.error('CKCJ inspection bills service error: {0}', ckcjResponse.errorMessage || 'Unknown error');
    }

    // Fetch from CKCS
    var ckcsResponse = getInspectionBillsCKCS(erpCustomerId, formattedStartDate, formattedEndDate, sapHelper);
    if (ckcsResponse && ckcsResponse.ok && ckcsResponse.object) {
        var ckcsFiltered = filterInspectionBills(ckcsResponse.object);
        ckcsBills = ckcsFiltered.orders || [];
        ckcsTotalDue = ckcsFiltered.totalOrderDueAmount || 0;
    } else if (ckcsResponse && !ckcsResponse.ok) {
        Logger.error('CKCS inspection bills service error: {0}', ckcsResponse.errorMessage || 'Unknown error');
    }

    // Combine results using push instead of concat
    result.bills = [];
    var i;
    if (ckcjBills && ckcjBills.length > 0) {
        for (i = 0; i < ckcjBills.length; i++) {
            result.bills.push(ckcjBills[i]);
        }
    }
    if (ckcsBills && ckcsBills.length > 0) {
        for (i = 0; i < ckcsBills.length; i++) {
            result.bills.push(ckcsBills[i]);
        }
    }

    // Calculate total due amount across all orders
    result.totalDueAmount = ckcjTotalDue + ckcsTotalDue;
    result.success = true;

    result.bills.sort(function (oldOrder, newOrder) {
        if (oldOrder.orderDate > newOrder.orderDate) return -1;
        if (oldOrder.orderDate < newOrder.orderDate) return 1;
        return 0;
    });

    return result;
}

/**
 * Create inspection bills order confirmation details
 * @param {Object} currentOrder - Order object
 * @param {string} erpCustomerId - ERP customer ID
 */
function createInspectionBillsOrderConfirmation(currentOrder, erpCustomerId) {
    var paymentDetails = {};
    var orderAmount = {};
    var order = currentOrder;
    var paymentInstrument = order.getPaymentInstruments('RAZORPAY')[0];
    orderAmount.totalNetAmount = order.totalNetPrice ? order.totalNetPrice.valueOrNull : 0;
    orderAmount.totalTaxAmount = order.totalTax ? order.totalTax.valueOrNull : 0;
    orderAmount.totalPaidAmount = order.totalGrossPrice ? order.totalGrossPrice.valueOrNull : 0;
    if (paymentInstrument) {
        paymentDetails = {
            paymentStatus: paymentInstrument.custom.razorpayTransactionStatus === 'captured' ? 'Paid' : 'Failed',
            transactionId: paymentInstrument.custom.razorPayPaymentId || 'TXN-987654321',
            razorPayOrderNo: paymentInstrument.custom.razorPayOrderNo || '',
            paymentMethod: paymentInstrument.custom.razorpayMethod || 'RAZORPAY'
        };
    }
    // Update line items with payment and response details
    Transaction.wrap(function () {
        var productLineItems = order.getAllProductLineItems();
        var iter = productLineItems.iterator();
        while (iter.hasNext()) {
            var lineItem = iter.next();
            var serviceDetails = {
                serviceType: order.custom.serviceType ? order.custom.serviceType : 'InspectionBillPayment',
                customerID: erpCustomerId,
                transactionStatus: paymentDetails.paymentStatus,
                transactionID: paymentDetails.transactionId,
                razorPayOrderNo: paymentDetails.razorPayOrderNo,
                paymentMethod: paymentDetails.paymentMethod,
                amountPaid: orderAmount.totalPaidAmount,
                netAmount: orderAmount.totalNetAmount,
                totalAmount: orderAmount.totalPaidAmount,
                gst: orderAmount.totalTaxAmount,
                billingDate: currentDay + '.' + currentMonth + '.' + currentYear
            };
            lineItem.custom.serviceDetails = JSON.stringify(serviceDetails) || {};
        }
    });
}
module.exports = {
    getInspectionBillsData: getInspectionBillsData,
    formatDateForSAP: formatDateForSAP,
    filterInspectionBills: filterInspectionBills,
    createInspectionBillsOrderConfirmation: createInspectionBillsOrderConfirmation,
    getStoreName: getStoreName
};
