'use strict';

/**
 * Hook for calculating shipping costs for INR currency based on postal code zones
 * @module hooks/cart/inrShipping
 */

var Site = require('dw/system/Site');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var Transaction = require('dw/system/Transaction');
var ShippingMgr = require('dw/order/ShippingMgr');

var log = Logger.getLogger('inrShipping', 'inrShipping');

/**
 * Gets the shipping zone (A, B, or C) for a given postal code using external service
 * @param {string} postalCode - Indian postal code
 * @returns {Object} - {success: boolean, zone: string, error: string}
 */
function getShippingZone(postalCode) {
    if (!postalCode) {
        return { success: false, error: 'Postal code is required' };
    }

    try {
        var logisticsHelpers = require('*/cartridge/scripts/helpers/logisticsAPIHelpers');
        var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
        var serviceabilityHelper = require('*/cartridge/scripts/helpers/serviceabilityHelpers');
        var expectedDeliveryDate = preferenceHelper.getCustomPreference('expectedDeliveryDate') || 0;
        var blueDartJWTToken = logisticsHelpers.getBlueDartJWTToken();

        if (empty(blueDartJWTToken)) {
            return {
                success: false,
                error: 'Unable to determine shipping zone'
            };
        }

        var deliveryCheck = logisticsHelpers.getServicesFromPincode(blueDartJWTToken, postalCode);

        if (!empty(deliveryCheck)) {
            var isDeliveryAvailable = deliveryCheck.eTailPrePaidAirInbound === 'Yes' && deliveryCheck.Embargo === 'No';

            if (!isDeliveryAvailable) {
                return {
                    success: false,
                    error: 'Pincode not serviceable'
                };
            }

            return {
                success: true,
                isDeliveryAvailable: true,
                isCodAvailable: deliveryCheck.eTailCODAirInbound === 'Yes',
                deliveryDate: serviceabilityHelper.formatDeliveryDate(deliveryCheck.AdditionalTTDays || expectedDeliveryDate),
                zone: deliveryCheck.ECOMZone
            };
        }

        return {
            success: false,
            error: 'Unable to determine shipping zone'
        };
    } catch (e) {
        log.error('Error calling shipping zone service for postal code {0}: {1}', postalCode, e.message);
        return {
            success: false,
            error: e.message
        };
    }
}

/**
 * Gets the shipping price for a given zone from site preferences
 * @param {string} zone - Zone identifier (A, B, or C)
 * @param {dw.order.Shipment} shipment - The shipment to calculate price for
 * @returns {Object} - {price: number, vchcCharge: number, totalWeight: number}
 */
function getShippingPriceForZone(zone, shipment) {
    var shippingPricesJSON = Site.current.getCustomPreferenceValue('DomesticBlueDartZoneRates');

    if (!shippingPricesJSON) {
        log.warn('INR shipping prices by zone not configured in site preferences');
        return { price: 0, vchcCharge: 0, totalWeight: 0 };
    }

    try {
        var shippingPrices = JSON.parse(shippingPricesJSON);
        var basePrice = shippingPrices[zone];

        if (typeof basePrice !== 'number' || basePrice < 0) {
            log.warn('Invalid or missing shipping price for zone {0}', zone);
            return { price: 0, vchcCharge: 0, totalWeight: 0 };
        }

        // Get box weight from site preferences
        var boxWeightPref = Site.current.getCustomPreferenceValue('shippingBoxWeight');
        var boxWeight = 0;
        if (boxWeightPref) {
            boxWeight = parseFloat(boxWeightPref);
            if (Number.isNaN(boxWeight)) {
                boxWeight = 0;
            }
        }

        // Calculate total product weight from shipment
        var productWeight = 0;
        var productLineItems = [];
        if (shipment) {
            productLineItems = shipment.getProductLineItems();
            for (var i = 0; i < productLineItems.length; i += 1) {
                var lineItem = productLineItems[i];
                var product = lineItem.getProduct();
                if (product && product.custom && product.custom.grossItemWeight) {
                    var grossWeight = parseFloat(product.custom.grossItemWeight);
                    if (!Number.isNaN(grossWeight)) {
                        productWeight += grossWeight * lineItem.getQuantityValue();
                    }
                }
            }
        }

        // Total weight = product weight + box weight (in grams)
        var totalWeight = productWeight + boxWeight;

        // Calculate price based on weight tiers
        // First 500g uses base price
        // Every additional 500g adds the base price again
        var price = basePrice;
        if (totalWeight > 500) {
            var additionalWeight = totalWeight - 500;
            var additional500gUnits = Math.ceil(additionalWeight / 500);
            price = basePrice * (1 + additional500gUnits);
        }

        // Calculate VCHC charges if applicable
        var vchcCharge = 0;
        if (shipment) {
            // Get VCHC threshold values from site preferences
            var vchcWeightThreshold = Site.current.getCustomPreferenceValue('vchcWeightThresholdGrams');
            var vchcValueThreshold = Site.current.getCustomPreferenceValue('vchcValueThreshold');
            var vchcMinCharge = Site.current.getCustomPreferenceValue('vchcMinimumCharge');
            var vchcPercentage = Site.current.getCustomPreferenceValue('vchcChargePercentage');

            // Default values if not configured
            if (!vchcWeightThreshold) vchcWeightThreshold = 500;
            if (!vchcValueThreshold) vchcValueThreshold = 15000;
            if (!vchcMinCharge) vchcMinCharge = 400;
            if (!vchcPercentage) vchcPercentage = 0.5;

            // Calculate shipment value per weight unit
            var shipmentValue = 0;
            for (var j = 0; j < productLineItems.length; j += 1) {
                var pli = productLineItems[j];
                shipmentValue += pli.getAdjustedPrice().getValue();
            }

            var valuePer500g = (shipmentValue / totalWeight) * vchcWeightThreshold;

            // Apply VCHC charge if value per 500g exceeds threshold
            if (valuePer500g > vchcValueThreshold) {
                var percentageCharge = shipmentValue * (vchcPercentage / 100);
                vchcCharge = Math.max(percentageCharge, vchcMinCharge);
                log.debug(
                    'VCHC applied: Shipment value={0}, Value per 500g={1}, Percentage charge={2}, Min charge={3}, VCHC charge={4}',
                    shipmentValue,
                    valuePer500g,
                    percentageCharge,
                    vchcMinCharge,
                    vchcCharge
                );
            }
        }

        log.debug(
            'Zone {0}: Product weight={1}g, Box weight={2}g, Total weight={3}g, Base price={4}, VCHC charge={5}',
            zone,
            productWeight,
            boxWeight,
            totalWeight,
            basePrice,
            vchcCharge
        );

        return { price: price, vchcCharge: vchcCharge, totalWeight: totalWeight };
    } catch (e) {
        log.error('Error parsing INR shipping prices configuration: {0}', e.message);
        return { price: 0, vchcCharge: 0, totalWeight: 0 };
    }
}

/**
 * Calculates shipping costs for INR currency based on postal code zones
 * @param {dw.order.Basket} basket - The current basket
 * @returns {dw.system.Status} - Status object
 */
function calculateBlueDartShipping(basket) {
    if (basket && basket.custom && basket.custom.isServiceBasedOrder) {
        ShippingMgr.applyShippingCost(basket);
        return new Status(Status.OK);
    }
    if (!basket) {
        return new Status(Status.ERROR, 'ERROR', 'Basket is required');
    }

    var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
    var serviceTaxPercent = preferenceHelper.getCustomPreference('serviceTaxPercentage');

    var shipments = basket.getShipments();

    if (!shipments || shipments.length === 0) {
        log.debug('No shipments found in basket');
        return new Status(Status.OK);
    }

    Transaction.wrap(function () {
        for (var i = 0; i < shipments.length; i += 1) {
            var shipment = shipments[i];

            // Shipment containing ONLY no-shipping-charge items => no shipping charges.
            if (!shippingBopisShippingHelper.shipmentHasAnyShippingChargeItem(shipment)) {
                shippingBopisShippingHelper.zeroOutShipmentShipping(shipment);
            } else {
                var shippingAddress = shipment.getShippingAddress();

                if (!shippingAddress) {
                    log.warn('No shipping address found for shipment {0}', shipment.getID());
                    // Without an address we cannot determine zone-based pricing.
                    // Keep shipping at 0 to avoid showing stale/previous shipping values.
                    shippingBopisShippingHelper.zeroOutShipmentShipping(shipment);

                    // Ensure any extra surcharge line (if present) is removed.
                    var noAddrSLIs = shipment.getShippingLineItems();
                    for (var na = 0; na < noAddrSLIs.length; na += 1) {
                        if (noAddrSLIs[na].getID() === 'VCHC_CHARGE') {
                            shipment.removeShippingLineItem(noAddrSLIs[na]);
                            break;
                        }
                    }
                } else {
                    var postalCode = shippingAddress.getPostalCode();

                    if (!postalCode) {
                        log.warn('No postal code found for shipment {0}', shipment.getID());
                        // Without a postal code we cannot determine zone-based pricing.
                        // Keep shipping at 0 to avoid showing stale/previous shipping values.
                        shippingBopisShippingHelper.zeroOutShipmentShipping(shipment);

                        // Ensure any extra surcharge line (if present) is removed.
                        var noPincodeSLIs = shipment.getShippingLineItems();
                        for (var np = 0; np < noPincodeSLIs.length; np += 1) {
                            if (noPincodeSLIs[np].getID() === 'VCHC_CHARGE') {
                                shipment.removeShippingLineItem(noPincodeSLIs[np]);
                                break;
                            }
                        }
                    } else {
                        // Get zone from service
                        var zoneResult = getShippingZone(postalCode);
                        // Get  shipping line item
                        if (!zoneResult.success) {
                            var shippingLineItemsToRemove = shipment.getShippingLineItems();
                            for (var r = shippingLineItemsToRemove.length - 1; r >= 0; r--) {
                                shipment.removeShippingLineItem(shippingLineItemsToRemove[r]);
                            }
                            shippingBopisShippingHelper.zeroOutShipmentShipping(shipment);
                        } else {
                            var shipmentShippingLineItems = shipment.getShippingLineItems();
                            var shippingLineItem = null;
                            for (var j = 0; j < shipmentShippingLineItems.length; j += 1) {
                                if (shipmentShippingLineItems[j].getID() === 'STANDARD_SHIPPING') {
                                    shippingLineItem = shipmentShippingLineItems[j];
                                    break;
                                }
                            }
                            if (!shippingLineItem) {
                                shippingLineItem = shipment.createShippingLineItem('STANDARD_SHIPPING');
                            }
                            var zone = zoneResult.zone;
                            var shippingResult = getShippingPriceForZone(zone, shipment);
                            var shippingPrice = shippingResult.price;
                            var vchcCharge = shippingResult.vchcCharge;

                            log.debug('Postal code {0} is in zone {1} with shipping price {2}, VCHC charge {3}', postalCode, zone, shippingPrice, vchcCharge);
                            if (shippingLineItem) {
                                shippingLineItem.custom.itemType = 'SHIPPING_CHARGE';
                                shippingLineItem.custom.entity = 'CKCJ';
                                // Set the shipping cost on line item
                                var multiplicationFactorJSON = Site.current.getCustomPreferenceValue('DomesticShippingRateMultiplicationFactor');
                                var enableDomesticShippingRateMultiplier = Site.current.getCustomPreferenceValue('enableDomesticShippingRateMultiplier');
                                var multiplicationFactor = 1;
                                if (enableDomesticShippingRateMultiplier && multiplicationFactorJSON) {
                                    try {
                                        var factors = JSON.parse(multiplicationFactorJSON);
                                        if (factors && factors[zone]) {
                                            multiplicationFactor = factors[zone];
                                        }
                                    } catch (e) {
                                        log.error('Error parsing DomesticShippingRateMultiplicationFactor: {0}', e.message);
                                    }
                                }

                                // Create Money object for shipping price
                                var currency = basket.getCurrencyCode();
                                var shippingPriceMoney;
                                // Apply tax to standard shipping line item
                                var taxRate = serviceTaxPercent ? serviceTaxPercent / 100 : 0.18;
                                shippingLineItem.setTaxClassID('GST_18.0');
                                shippingLineItem.updateTax(taxRate);
                                if (currency !== 'INR') {
                                    var shippingPriceCurrency = require('*/cartridge/scripts/helpers/feedHelpers').priceByCurrency(shippingPrice * multiplicationFactor, currency + 'PriceBook');
                                    shippingPriceMoney = shippingPriceCurrency ? new dw.value.Money(shippingPriceCurrency, currency) : new dw.value.Money(0, currency);
                                    shippingLineItem.setPriceValue(shippingPriceMoney.value);
                                } else {
                                    require('*/cartridge/scripts/checkout/checkoutHelpers').createShippingRoundOffAdjustment(shippingLineItem, 'ShippingPriceRoundOffAdjustment');
                                    shippingPriceMoney = new dw.value.Money(shippingPrice * multiplicationFactor, currency);
                                    shippingLineItem.setPriceValue(shippingPriceMoney.value);
                                }

                                // Add VCHC charge as a shipping line item if applicable
                                // Remove existing VCHC shipping line items
                                var existingShippingLineItems = shipment.getShippingLineItems();
                                for (var k = 0; k < existingShippingLineItems.length; k += 1) {
                                    var sli = existingShippingLineItems[k];
                                    if (sli.getID() === 'VCHC_CHARGE') {
                                        shipment.removeShippingLineItem(sli);
                                    }
                                }

                                // Create new VCHC shipping line item if charge is applicable
                                if (vchcCharge > 0) {
                                    var vchcShippingLineItem = shipment.createShippingLineItem('VCHC_CHARGE');
                                    vchcShippingLineItem.setPriceValue(vchcCharge);
                                    vchcShippingLineItem.custom.itemType = 'VCHC_CHARGE';
                                    vchcShippingLineItem.custom.entity = 'CKCJ';
                                    // var taxRate = serviceTaxPercent ? serviceTaxPercent / 100 : 0.18;
                                    vchcShippingLineItem.updateTax(taxRate);
                                    log.debug('Added VCHC surcharge shipping line item of {0} to shipment {1}, taxRate {2}', vchcCharge, shipment.getID(), taxRate);
                                    require('*/cartridge/scripts/checkout/checkoutHelpers').createShippingRoundOffAdjustment(vchcShippingLineItem, 'VCHCPriceRoundOffAdjustment');
                                }

                                // Store zone information in custom attributes if available
                                if (shippingLineItem.custom && 'shippingZone' in shippingLineItem.custom) {
                                    shippingLineItem.custom.shippingZone = zone;
                                }
                                if (shippingLineItem.custom && 'shippingPostalCode' in shippingLineItem.custom) {
                                    shippingLineItem.custom.shippingPostalCode = postalCode;
                                }
                            }
                        }
                    }
                }
            }
        }
    });

    return new Status(Status.OK);
}

/**
 * Export the hook function
 */
exports.calculateBlueDartShipping = calculateBlueDartShipping;
