'use strict';

/**
 * Dashboard Helper
 * Provides utility functions for account dashboard personalization
 */

var Logger = require('dw/system/Logger');
var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var lifeTimeBenefitHelper = require('*/cartridge/scripts/helpers/lifeTimeBenefitHelper');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');

/**
 * Retrieves and calculates lifetime benefit details for a customer from ERP services.
 * Merges CKCJ and CKCS bill data and computes total savings across benefit types.
 * @param {string} erpId - ERP Customer ID.
 * @returns {Object|null} Consolidated lifetime benefit response object.
 */
function lifeTimeBenifits(erpId) {
    var ckcjPayload = {
        erpCustomerId: erpId,
        sdt: '',
        edt: ''
    };
    var serviceResponseCKCJ = sapHelper.LifeTimeBenifitForCKCJ(ckcjPayload);
    var responseCKCJ = serviceResponseCKCJ.object[0] ? serviceResponseCKCJ.object[0].ltBill : [];
    var filteredResponseCKCJ = lifeTimeBenefitHelper.categorizeBills(responseCKCJ, false);

    var serviceResponseCKCS = sapHelper.LifeTimeBenifitForCKCS(ckcjPayload);
    var filteredResponseCKCS = lifeTimeBenefitHelper.categorizeBills(serviceResponseCKCS.object[0].ltBill, true);

    var finalResponse = lifeTimeBenefitHelper.mergeBills(filteredResponseCKCJ, filteredResponseCKCS);
    finalResponse.rppAmount = finalResponse.rpp.map(function (item) { return item.casBen + item.avgBen; }).reduce(function (acc, val) { return acc + val; }, 0);
    finalResponse.loyalAmount = finalResponse.loyal.map(function (item) { return item.loyal; }).reduce(function (acc, val) { return acc + val; }, 0);
    finalResponse.promotionsAmounnt = finalResponse.erpPromotion.map(function (item) { return item.promotion + item.flatDis; }).reduce(function (acc, val) { return acc + val; }, 0);
    finalResponse.myDayAmount = finalResponse.myday.map(function (item) { return item.myDay; }).reduce(function (acc, val) { return acc + val; }, 0);
    finalResponse.starClubAmount = finalResponse.star.map(function (item) { return item.loyal; }).reduce(function (acc, val) { return acc + val; }, 0);
    finalResponse.discountAmount = finalResponse.discount.map(function (item) { return item.zdvrDv; }).reduce(function (acc, val) { return acc + val; }, 0);
    finalResponse.totalAmount = finalResponse.rppAmount + finalResponse.loyalAmount + finalResponse.promotionsAmounnt + finalResponse.myDayAmount + finalResponse.starClubAmount + finalResponse.discountAmount;
    return finalResponse;
}

/**
 * Fetches customer service appointments from CRM and handles authentication/errors.
 * Formats appointment dates, extracts unique service names, and counts scheduled appointments.
 * Also retrieves showroom holidays and sorted store data for display.
 * @returns {Object} Contains appointments, holidays, unique services, stores, status flag, error message, and scheduled count.
 */
function openServiceAppointments() {
    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    var appointmentService = require('*/cartridge/scripts/services/appointmentService');
    var appointmentFetchLogger = Logger.getLogger('appointmentFetch', 'appointmentFetch');
    var customerProfile = customer && customer.profile ? customer.profile : null;
    var customerEmail = customerProfile && customerProfile.email ? customerProfile.email : '';
    var customerPhone = customerProfile && customerProfile.phoneHome ? customerProfile.phoneHome : '';
    var sortedStores = storeHelper.getSortedStores();
    var tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    var holidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);

    appointmentFetchLogger.debug('Fetching appointments - email: {0}, phone: {1}', customerEmail, customerPhone);
    var appointmentsResult = { success: false, appointments: [], error: 'Unable to fetch appointments' };
    try {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        if (tokenCreated) {
            appointmentFetchLogger.debug('CRM auth token generated successfully');
            appointmentsResult = appointmentService.fetchCustomerAppointments(customerEmail, customerPhone, tokenCreated);
            appointmentFetchLogger.debug('Appointments fetch result - success: {0}, count: {1}', appointmentsResult.success, appointmentsResult.appointments ? appointmentsResult.appointments.length : 0);
        } else {
            appointmentFetchLogger.error('Failed to generate CRM access token');
            appointmentsResult.error = 'Authentication failed. Please try again later.';
        }
    } catch (e) {
        appointmentFetchLogger.error('Exception while fetching appointments: {0}', e.message);
        appointmentsResult.error = 'An error occurred while fetching appointments.';
    }

    var customerAppointments = appointmentsResult.appointments || [];
    var uniqueServiceNames = [];
    var seenServiceNames = {};

    for (var appointmentIndex = 0; appointmentIndex < customerAppointments.length; appointmentIndex++) {
        var appointment = customerAppointments[appointmentIndex];

        if (appointment.appointmentDate) {
            var dateParts = appointment.appointmentDate.split('-');
            if (dateParts.length === 3) {
                appointment.formattedAppointmentDate = dateParts[2] + '/' + dateParts[1] + '/' + dateParts[0];
            }
        }

        if (appointment.serviceName && !seenServiceNames[appointment.serviceName]) {
            seenServiceNames[appointment.serviceName] = true;
            uniqueServiceNames.push(appointment.serviceName);
        }
    }

    // ---------------------------
    // Filter Open Appointments
    // ---------------------------
    var openAppointments = [];
    for (var i = 0; i < customerAppointments.length; i++) {
        if (customerAppointments[i].status === 'Scheduled') {
            openAppointments.push(customerAppointments[i]);
        }
    }

    // ---------------------------
    // Find Nearest Open Appointment
    // ---------------------------
    var currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    var nearestAppointment = null;
    var nearestDiffDays = null;
    var nearestLabel = null;

    for (var j = 0; j < openAppointments.length; j++) {
        var appt = openAppointments[j];

        if (appt.appointmentDate) {
            var parts = appt.appointmentDate.split('-'); // YYYY-MM-DD

            if (parts.length === 3) {
                var apptDate = new Date(parts[0], parts[1] - 1, parts[2]);
                apptDate.setHours(0, 0, 0, 0);

                var diffTime = apptDate.getTime() - currentDate.getTime();
                var diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                if (diffDays >= 0) {
                    if (nearestDiffDays === null || diffDays < nearestDiffDays) {
                        nearestDiffDays = diffDays;
                        nearestAppointment = appt;
                    }
                }
            }
        }
    }

    // Create Label for Nearest
    if (nearestDiffDays !== null) {
        if (nearestDiffDays === 0) {
            nearestLabel = 'Today';
        } else if (nearestDiffDays === 1) {
            nearestLabel = 'Tomorrow';
        } else {
            nearestLabel = 'in ' + nearestDiffDays + ' days';
        }
    }

    return {
        appointments: customerAppointments,
        holidays: JSON.stringify(holidays),
        uniqueServiceNames: uniqueServiceNames,
        sortedStores: sortedStores,
        appointmentsError: appointmentsResult.error || null,
        appointmentsSuccess: appointmentsResult.success,
        openAppointments: openAppointments,
        openAppointmentsCount: openAppointments.length || 0,
        nearestAppointment: nearestAppointment,
        nearestAppointmentLabel: nearestLabel
    };
}

/**
 * Gets a sortable numeric start time for a rate protection plan.
 *
 * @param {Object} plan - Rate protection plan object.
 * @returns {number} Sort key; higher values mean later plans.
 */
function planStartTime(plan) {
    if (!plan) {
        return 0;
    }

    if (plan.bedat) {
        var match = String(plan.bedat).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            var year = parseInt(match[1], 10);
            var month = parseInt(match[2], 10);
            var day = parseInt(match[3], 10);
            return new Date(year, month - 1, day).getTime();
        }
    }

    if (plan.orderNo) {
        var orderNoNumeric = parseInt(String(plan.orderNo).replace(/\D/g, ''), 10);
        return Number.isNaN(orderNoNumeric) ? 0 : orderNoNumeric;
    }

    return 0;
}

/**
 * Gets the count of open orders (items with productDisplay === true) for the dashboard tile.
 * @param {Object} currentCustomer - Current customer object.
 * @param {string} localeId - Locale ID.
 * @returns {number} Count of displayed order items.
 */
function getOpenOrdersCount(currentCustomer, localeId) {
    var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');
    var count = 0;

    try {
        var ordersResult = orderHelpers.getOrders(currentCustomer, { openOrders: true }, localeId);

        if (ordersResult.ok && ordersResult.orders && ordersResult.orders.length > 0) {
            var orders = ordersResult.orders;

            for (var i = 0; i < orders.length; i++) {
                var order = orders[i];
                var allGroupedItems = [];

                // Collect all status groups
                if (!empty(order.orderedStatusGroupItems)) {
                    allGroupedItems = allGroupedItems.concat(order.orderedStatusGroupItems);
                }
                if (!empty(order.inProgressStatusGroupItems)) {
                    allGroupedItems = allGroupedItems.concat(order.inProgressStatusGroupItems);
                }
                if (!empty(order.shippedStatusGroupItems)) {
                    allGroupedItems = allGroupedItems.concat(order.shippedStatusGroupItems);
                }
                if (!empty(order.returnInitiatedStatusGroupItems)) {
                    allGroupedItems = allGroupedItems.concat(order.returnInitiatedStatusGroupItems);
                }
                if (!empty(order.returnedStatusGroupItems)) {
                    allGroupedItems = allGroupedItems.concat(order.returnedStatusGroupItems);
                }
                if (!empty(order.canceledItemsGroup)) {
                    allGroupedItems = allGroupedItems.concat(order.canceledItemsGroup);
                }

                // Count items with productDisplay === true
                for (var j = 0; j < allGroupedItems.length; j++) {
                    var groupedItem = allGroupedItems[j];
                    if (groupedItem.orderItems && groupedItem.orderItems.orderItems) {
                        var orderItems = groupedItem.orderItems.orderItems;
                        for (var k = 0; k < orderItems.length; k++) {
                            var orderItem = orderItems[k];
                            if (!empty(orderItem.sfccProductId) && orderItem.productDisplay === true) {
                                count++;
                            }
                        }
                    }
                }
            }
        }
    } catch (e) {
        Logger.getLogger('dashboardHelper', 'dashboardHelper').error('Error getting open orders count: {0}', e.message);
    }

    return count;
}

/**
 * Checks if an appointment can be edited or cancelled based on cutoff days.
 * @param {Object} appointment - The appointment object containing date and time.
 */
function isAppointmentModificationAllowed(appointment) {
    try {
        // Always convert to number
        var configuredDays = parseInt(preferenceHelper.getCustomPreference('AppointmentEditCancelCutoffDays'), 10) || '';

        if (configuredDays !== '') {
            appointment.isActionEnabled = false;
            var maxMilliseconds = configuredDays * 24 * 60 * 60 * 1000;

            // Split Date (YYYY-MM-DD)
            var dateParts = appointment.appointmentDate.split('-');

            // Split Time (4:30 PM)
            var timeParts = appointment.appointmentStartTime.split(' ');
            var hourMinute = timeParts[0].split(':');
            var period = timeParts[1];

            var hours = parseInt(hourMinute[0], 10);
            var minutes = parseInt(hourMinute[1], 10);

            // Convert 12hr → 24hr
            if (period === 'PM' && hours !== 12) {
                hours += 12;
            }
            if (period === 'AM' && hours === 12) {
                hours = 0;
            }

            var appointmentDateTime = new Date(
                parseInt(dateParts[0], 10),
                parseInt(dateParts[1], 10) - 1,
                parseInt(dateParts[2], 10),
                hours,
                minutes,
                0
            );

            var now = new Date();
            now = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));

            var diffInMilliseconds = appointmentDateTime.getTime() - now.getTime();
            // Enabled only if MORE than configured days left
            appointment.isActionEnabled = diffInMilliseconds > maxMilliseconds;
        }
    } catch (e) {
        Logger.getLogger('dashboardHelper', 'dashboardHelper').error('Error checking appointment modification: {0}', e.message);
    }
}

module.exports = {
    planStartTime: planStartTime,
    lifeTimeBenifits: lifeTimeBenifits,
    openServiceAppointments: openServiceAppointments,
    getOpenOrdersCount: getOpenOrdersCount,
    isAppointmentModificationAllowed: isAppointmentModificationAllowed
};
