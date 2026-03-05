'use strict';

var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var logisticsHelpers = require('*/cartridge/scripts/helpers/logisticsAPIHelpers');
var serviceabilityHelpers = require('*/cartridge/scripts/helpers/serviceabilityHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Update estimated delivery date for India shipments using BlueDart
 * @param {dw.order.Shipment} shipment - The shipment to update
 * @returns {dw.system.Status} - Status
 */
exports.updateDeliveryDate = function (shipment) {
    try {
        var shippingLineItems = serviceabilityHelpers.validateAndGetShippingLineItems(shipment);
        if (!shippingLineItems) {
            return new Status(Status.OK);
        }

        var shippingAddress = shipment.getShippingAddress();
        var pincode = shippingAddress.getPostalCode();

        var blueDartJWTToken = logisticsHelpers.getBlueDartJWTToken();
        if (empty(blueDartJWTToken)) {
            Logger.error('BlueDart JWT Token not available');
            return new Status(Status.OK);
        }

        var deliveryCheck = logisticsHelpers.getServicesFromPincode(blueDartJWTToken, pincode);
        var deliveryDateStr = null;

        if (!empty(deliveryCheck) && deliveryCheck.eTailPrePaidAirInbound === 'Yes' && deliveryCheck.Embargo === 'No') {
            var expectedDeliveryDate = preferenceHelper.getCustomPreference('expectedDeliveryDate') || 0;
            var days = deliveryCheck.AdditionalTTDays || expectedDeliveryDate;
            deliveryDateStr = serviceabilityHelpers.formatDeliveryDateForCheckout(days);
        }

        serviceabilityHelpers.updateShippingLineItemDeliveryDate(shippingLineItems, deliveryDateStr);
    } catch (e) {
        Logger.error('Error in updateDeliveryDateIndia: {0}', e.message);
    }

    return new Status(Status.OK);
};
