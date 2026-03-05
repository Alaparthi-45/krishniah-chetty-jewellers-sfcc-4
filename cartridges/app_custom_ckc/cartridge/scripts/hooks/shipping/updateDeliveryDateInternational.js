'use strict';

var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var logisticsHelpers = require('*/cartridge/scripts/helpers/logisticsAPIHelpers');
var serviceabilityHelpers = require('*/cartridge/scripts/helpers/serviceabilityHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Update estimated delivery date for International shipments using DHL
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
        var countryCode = shippingAddress.getCountryCode().value;
        var pincode = shippingAddress.getPostalCode();
        var dhlProductName = preferenceHelper.getCustomPreference('dhlProductName');

        var productLineItems = shipment.getProductLineItems();
        var maxDeliveryDate = null;

        // Iterate over PLIs to get accurate date per product (weight/dimensions)
        for (var i = 0; i < productLineItems.length; i++) {
            var pli = productLineItems[i];
            var product = pli.getProduct();

            // if (!product) continue;

            var locationObj = {
                countryCode: countryCode,
                pincode: pincode,
                product: product
            };

            var dhlResponse = logisticsHelpers.getInternationalServices(locationObj);
            var currentDeliveryDate = null;

            if (!empty(dhlResponse) && dhlResponse.products && dhlResponse.products.length > 0) {
                for (var j = 0; j < dhlResponse.products.length; j++) {
                    if (dhlResponse.products[j].productName === dhlProductName) {
                        var dateStr = dhlResponse.products[j].deliveryCapabilities.estimatedDeliveryDateAndTime;
                        if (dateStr) {
                            currentDeliveryDate = new Date(dateStr);
                        }
                        break;
                    }
                }
            }

            if (!maxDeliveryDate || currentDeliveryDate > maxDeliveryDate) {
                maxDeliveryDate = currentDeliveryDate;
            }
        }
        var deliveryDateStr;
        if (maxDeliveryDate) {
            deliveryDateStr = serviceabilityHelpers.formatISODateForCheckout(maxDeliveryDate.toISOString());
        }
        serviceabilityHelpers.updateShippingLineItemDeliveryDate(shippingLineItems, deliveryDateStr);
    } catch (e) {
        Logger.error('Error in updateDeliveryDateInternational: {0}', e.message);
    }

    return new Status(Status.OK);
};
