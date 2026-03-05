'use strict';

var Resource = require('dw/web/Resource');
var Logger = require('dw/system/Logger');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var logisticsHelpers = require('*/cartridge/scripts/helpers/logisticsAPIHelpers');

var apiPriorityList = preferenceHelper.getCustomPreference('serviceabilityAPIPriority');
var expectedDeliveryDate = preferenceHelper.getCustomPreference('expectedDeliveryDate') || 0;
var dhlProductName = preferenceHelper.getCustomPreference('dhlProductName');

/**
 * Formats delivery date based on expected delivery days
 * @param {number} days - Number of days for delivery
 * @returns {string} Formatted delivery date
 */
function formatDeliveryDate(days) {
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    var deliveryCalendar = new Calendar();
    deliveryCalendar.add(Calendar.DAY_OF_MONTH, parseInt(days, 10));

    var day = deliveryCalendar.get(Calendar.DAY_OF_MONTH);
    var month = StringUtils.formatCalendar(deliveryCalendar, 'MMM');
    var year = deliveryCalendar.get(Calendar.YEAR);

    var suffix = productHelpers.getDaySuffix(day);

    return day + suffix + ' ' + month + ' ' + year;
}

/**
 * Converts an ISO date string into a human-readable format.
 *
 * Example output: "09/10/2025"
 *
 * @param {string} isoDate - The ISO date string to format (e.g., "2025-10-09T17:30:00Z").
 * @returns {string} A formatted date string in the format "dd/MM/yyyy"
 */
function formatISODateForCheckout(isoDate) {
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    // Create a Calendar object from ISO date
    var cal = new Calendar();
    cal.setTime(new Date(isoDate));

    return StringUtils.formatCalendar(cal, 'dd/MM/yyyy');
}

/**
 * Formats delivery date based on expected delivery days for checkout (dd/MM/yyyy)
 * @param {number} days - Number of days for delivery
 * @returns {string} Formatted delivery date
 */
function formatDeliveryDateForCheckout(days) {
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    var deliveryCalendar = new Calendar();
    deliveryCalendar.add(Calendar.DAY_OF_MONTH, parseInt(days, 10));

    return StringUtils.formatCalendar(deliveryCalendar, 'dd/MM/yyyy');
}

/**
 * Converts an ISO date string into a human-readable format with an ordinal day suffix.
 *
 * Example output: "9th Oct 2025"
 *
 * @param {string} isoDate - The ISO date string to format (e.g., "2025-10-09T17:30:00Z").
 * @returns {string} A formatted date string in the format "day<ordinal> MMM YYYY"
 *                   where <ordinal> is st, nd, rd, or th (e.g., "1st Jan 2025").
 */
function formatISODate(isoDate) {
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    // Create a Calendar object from ISO date
    var cal = new Calendar();
    cal.setTime(new Date(isoDate));

    // Get day, month, year
    var day = cal.get(Calendar.DAY_OF_MONTH);
    var month = StringUtils.formatCalendar(cal, 'MMM');
    var year = cal.get(Calendar.YEAR);

    /**
     * Returns the ordinal suffix for a day.
     *
     * @param {number} d - Day of the month.
     * @returns {string} 'st', 'nd', 'rd', or 'th'.
     */
    function getSuffix(d) {
        if (d > 3 && d < 21) return 'th';
        switch (d % 10) {
            case 1: return 'st';
            case 2: return 'nd';
            case 3: return 'rd';
            default: return 'th';
        }
    }

    return `${day}${getSuffix(day)} ${month} ${year}`;
}

/**
 * Calls BlueDart API for serviceability check
 * @param {Object} locationObj - Location object
 * @returns {Object} Service response
 */
function callBlueDartAPI(locationObj) {
    try {
        var blueDartJWTToken = logisticsHelpers.getBlueDartJWTToken();

        if (empty(blueDartJWTToken)) {
            throw new Error(Resource.msg('error.bluedart.jwt.token.not.available', 'cart', null));
        }

        var deliveryCheck = logisticsHelpers.getServicesFromPincode(blueDartJWTToken, locationObj.pincode);

        if (!empty(deliveryCheck)) {
            var isDeliveryAvailable = deliveryCheck.eTailPrePaidAirInbound === 'Yes'
                && deliveryCheck.Embargo === 'No';

            return {
                success: true,
                isDeliveryAvailable: isDeliveryAvailable,
                isCodAvailable: deliveryCheck.eTailCODAirInbound === 'Yes',
                deliveryDate: formatDeliveryDate(deliveryCheck.AdditionalTTDays || expectedDeliveryDate),
                message: Resource.msg('label.expected.delivery.msg', 'common', null)
            };
        }

        return {
            success: false,
            serviceableMessage: Resource.msg('label.non.serviceable', 'common', null)
        };
    } catch (e) {
        Logger.error('BlueDart API error: {0}', e.message);
        return {
            success: false,
            message: Resource.msg('message.bluedart.service.unavailable', 'cart', null)
        };
    }
}

/**
 * Calls customService API for serviceability check
 * @returns {Object} Service response
 */
function callCustomServiceAPI() {
    // Simulated stub response – currently always fails
    return {
        success: false,
        isDeliveryAvailable: false,
        isCodAvailable: false,
        deliveryDate: null,
        message: Resource.msg('message.ecomexpress.api.stub', 'common', null)
    };
}

/**
 * Checks DHL international delivery for a given location.
 *
 * @param {Object} locationObj - Destination details (countryCode, pincode).
 * @returns {Object} Delivery status and messages:
 *   success {boolean}, isDeliveryAvailable {boolean}, deliveryDate {string|null}, message {string}, serviceableMessage {string}.
 */
function callDhlAPI(locationObj) {
    try {
        var dhlResponse = logisticsHelpers.getInternationalServices(locationObj);

        if (!empty(dhlResponse) && dhlResponse.products && dhlResponse.products.length > 0) {
            var expressDeliveryDate;
            for (let index = 0; index < dhlResponse.products.length; index++) {
                if (dhlResponse.products[index].productName === dhlProductName) {
                    expressDeliveryDate = dhlResponse.products[index].deliveryCapabilities.estimatedDeliveryDateAndTime;
                    break;
                }
            }

            return {
                success: true,
                isDeliveryAvailable: true,
                deliveryDate: expressDeliveryDate || null,
                message: Resource.msgf('label.expected.delivery.msg', 'common', null)

            };
        }

        return {
            success: false,
            isDeliveryAvailable: false,
            serviceableMessage: Resource.msg('label.non.serviceable', 'common', null)
        };
    } catch (e) {
        Logger.error('DHL API error: {0}', e.message);
        return {
            success: false,
            isDeliveryAvailable: false,
            serviceableMessage: Resource.msg('label.non.serviceable', 'common', null)
        };
    }
}

/**
 * Routes service calls to appropriate provider
 * @param {Object} serviceProvider - Service provider configuration
 * @param {Object} locationObj - Location object
 * @returns {Object} Service response
 */
function callServiceProvider(serviceProvider, locationObj) {
    switch (serviceProvider) {
        case 'enableBlueDart':
            return callBlueDartAPI(locationObj);
        case 'enableDHL':
            return callDhlAPI(locationObj);
        case 'customService':
            return callCustomServiceAPI();
        default:
            throw new Error(Resource.msg('message.unknown.service.provider', 'cart', null) + serviceProvider);
    }
}

/**
 * Handles domestic delivery serviceability checks
 * @param {Object} locationObj - Location object
 * @param {Object} result - Result object to populate
 * @returns {Object} Updated result object
 */
function handleDomesticDelivery(locationObj, result) {
    var sortedPriorityList = apiPriorityList.sort(function (a, b) {
        return a.priority - b.priority;
    });

    for (var i = 0; i < sortedPriorityList.length; i += 1) {
        var serviceProvider = sortedPriorityList[i];
        var enabledLogisticService = preferenceHelper.getCustomPreference(serviceProvider);

        try {
            if (enabledLogisticService) {
                var serviceResult = callServiceProvider(serviceProvider, locationObj);

                if (!empty(serviceResult) && serviceResult.success) {
                    result.isDeliveryAvailable = serviceResult.isDeliveryAvailable;
                    result.isCodAvailable = serviceResult.isCodAvailable || false;
                    result.deliveryDate = serviceResult.deliveryDate || formatDeliveryDate(expectedDeliveryDate);
                    result.message = serviceResult.message || Resource.msgf('msg.expected.delivery', 'common', null, formatDeliveryDate(expectedDeliveryDate));
                    result.success = true;

                    Logger.info('Serviceability check successful with provider: {0}', serviceProvider);
                    return result;
                }
            }
        } catch (e) {
            Logger.error('Error with service provider {0}: {1}', serviceProvider, e.message);
        }
    }

    result.success = false;
    result.message = Resource.msg('error.not.serviceable', 'common', null);
    result.serviceableMessage = Resource.msg('label.non.serviceable', 'common', null);

    Logger.warn('No service provider could handle pincode: {0}', locationObj.pincode);
    return result;
}

/**
 * Checks international delivery availability using DHL and updates the result object.
 *
 * @param {Object} locationObj - Object containing delivery location details (country, postal code, city, etc.).
 * @param {Object} result - Object to be updated with delivery status, date, message, and success flag.
 * @returns {Object} Service response
 */
function handleInternationalDelivery(locationObj, result) {
    var serviceResult = callDhlAPI(locationObj);

    if (!empty(serviceResult) && serviceResult.success) {
        result.isDeliveryAvailable = serviceResult.isDeliveryAvailable;
        result.deliveryDate = formatISODate(serviceResult.deliveryDate) || formatDeliveryDate(expectedDeliveryDate);
        result.message = serviceResult.message || Resource.msgf('msg.expected.delivery', 'common', null, formatDeliveryDate(expectedDeliveryDate));
        result.success = true;
        return result;
    }
    result.success = false;
    result.isDeliveryAvailable = false;
    result.message = Resource.msg('error.not.serviceable', 'common', null);
    result.serviceableMessage = Resource.msg('label.non.serviceable', 'common', null);
    return result;
}

/**
 * Checks serviceability for a given location using priority-based service providers
 * @param {Object} locationObj - Location object containing pincode, productId, isDomestic
 * @returns {Object} Serviceability result with delivery information
 */
function checkServiceability(locationObj) {
    var isInternational = !locationObj.isDomestic;
    var result = {
        deliveryDate: null,
        isDeliveryAvailable: false,
        isCodAvailable: false,
        isDomestic: !isInternational,
        success: false,
        message: '',
        instock: '',
        storeName: '',
        serviceableMessage: ''
    };

    try {
        if (isInternational) {
            return handleInternationalDelivery(locationObj, result);
        }
        return handleDomesticDelivery(locationObj, result);
    } catch (e) {
        result.success = false;
        result.message = Resource.msg('error.serviceability.general', 'common', null);
        return result;
    }
}

/**
 * Returns shipping line items only when the shipment has a valid shippable address.
  * Validates shipping address and clears estimated delivery date if invalid.
 * Also checks if shippingLineItems is empty.
 * @param {dw.order.Shipment} shipment - The shipment to check
 * @returns {dw.util.Collection|null} - Returns shippingLineItems if valid, null otherwise
 */
function validateAndGetShippingLineItems(shipment) {
    var shippingLineItems = shipment.getShippingLineItems();
    if (shippingLineItems.isEmpty()) {
        return null;
    }

    var Transaction = require('dw/system/Transaction');
    var shippingAddress = shipment.getShippingAddress();

    if (!shippingAddress || !shippingAddress.getCountryCode() || !shippingAddress.getCountryCode().value || !shippingAddress.getPostalCode()) {
        Transaction.wrap(function () {
            var shippingLineItemsIter = shippingLineItems.iterator();
            while (shippingLineItemsIter.hasNext()) {
                var shippingLineItem = shippingLineItemsIter.next();
                shippingLineItem.custom.estimatedDeliveryDate = null;
            }
        });
        return null;
    }
    return shippingLineItems;
}

/**
 * Updates the estimated delivery date for all shipping line items
 * @param {dw.util.Collection} shippingLineItems - The shipping line items
 * @param {string} deliveryDateStr - The formatted delivery date string
 */
function updateShippingLineItemDeliveryDate(shippingLineItems, deliveryDateStr) {
    var Transaction = require('dw/system/Transaction');
    Transaction.wrap(function () {
        var shippingLineItemsIter = shippingLineItems.iterator();
        while (shippingLineItemsIter.hasNext()) {
            var shippingLineItem = shippingLineItemsIter.next();
            shippingLineItem.custom.estimatedDeliveryDate = deliveryDateStr || '';
        }
    });
}

module.exports = {
    checkServiceability: checkServiceability,
    formatDeliveryDate: formatDeliveryDate,
    formatISODateForCheckout: formatISODateForCheckout,
    formatDeliveryDateForCheckout: formatDeliveryDateForCheckout,
    validateAndGetShippingLineItems: validateAndGetShippingLineItems,
    updateShippingLineItemDeliveryDate: updateShippingLineItemDeliveryDate
};
