'use strict';

/**
 * DHL Shipping Hook
 * Calculates shipping rates using DHL API
 */

var Transaction = require('dw/system/Transaction');
var Site = require('dw/system/Site');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var dhlShippingService = require('*/cartridge/scripts/services/DHLShippingService');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

var log = Logger.getLogger('DHLShipping', 'dhlShipping');

/**
 * Zero out shipping charges for a BOPIS-only shipment.
 *
 * NOTE: Kept at module scope to satisfy `no-loop-func`.
 *
 * @param {dw.order.Shipment} shipmentToUpdate - Shipment to zero out.
 * @param {Object} shippingBopisShippingHelper - BOPIS shipping helper module.
 * @returns {void}
 */
function zeroOutBopisOnlyShipmentShipping(shipmentToUpdate, shippingBopisShippingHelper) {
    Transaction.wrap(function () {
        shippingBopisShippingHelper.zeroOutShipmentShipping(shipmentToUpdate);
    });
}

/**
 * Calculate DHL shipping rates for basket
 * @param {dw.order.Basket} basket - The basket to calculate shipping for
 * @returns {dw.system.Status} - Status object
 */
function calculateDHLShipping(basket) {
    try {
        var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');

        // Get site origin address from preferences
        var originCountry = Site.current.getCustomPreferenceValue('dhlOriginCountry') || 'IN';
        var originPostalCode = Site.current.getCustomPreferenceValue('dhlOriginPostalCode') || '560001';
        var originCity = Site.current.getCustomPreferenceValue('dhlOriginCity') || 'Bangalore';
        var originAddress = Site.current.getCustomPreferenceValue('dhlOriginAddress') || 'Shipper Address Line 1';
        var dhlAccountNumber = Site.current.getCustomPreferenceValue('dhlAccountNumber') || '532858931';
        var dhlServiceType = Site.current.getCustomPreferenceValue('dhlServiceType') || 'P';
        var dhlDropOffType = Site.current.getCustomPreferenceValue('dhlDropOffType') || 'REGULAR_PICKUP';

        // Loop through all shipments in the basket
        var shipments = basket.getShipments().iterator();

        while (shipments.hasNext()) {
            var shipment = shipments.next();

            // Shipment containing ONLY no-shipping-charge items => no shipping charges and no DHL call.
            if (!shippingBopisShippingHelper.shipmentHasAnyShippingChargeItem(shipment)) {
                zeroOutBopisOnlyShipmentShipping(shipment, shippingBopisShippingHelper);
            } else {
                var shippingAddress = shipment.getShippingAddress();

                if (shippingAddress) {
                    // Get default dimensions from site preferences
                    var defaultWeight = preferenceHelper.getCustomPreference('dhlDefaultProductWeight') || 0.5;
                    var defaultLength = preferenceHelper.getCustomPreference('dhlDefaultProductLength') || 30.0;
                    var defaultWidth = preferenceHelper.getCustomPreference('dhlDefaultProductWidth') || 22.0;
                    var defaultHeight = preferenceHelper.getCustomPreference('dhlDefaultProductHeight') || 10.0;
                    var defaultBoxWeight = preferenceHelper.getCustomPreference('shippingBoxWeight') || 0.1;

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
                                } else {
                                    // Fallback to default weight if grossItemWeight is not a valid number
                                    productWeight += defaultWeight * lineItem.getQuantityValue();
                                }
                            } else {
                                // Use default weight if grossItemWeight is not available
                                productWeight += defaultWeight * lineItem.getQuantityValue();
                            }
                        }
                    }

                    // Total weight = product weight + box weight
                    var totalWeight = productWeight + defaultBoxWeight;

                    // Build packages array from line items - calculate dimensions
                    var maxLength = 0;
                    var maxWidth = 0;
                    var maxHeight = 0;
                    var packageCount = 0;

                    for (var j = 0; j < productLineItems.length; j += 1) {
                        var currentLineItem = productLineItems[j];
                        var currentProduct = currentLineItem.getProduct();

                        if (currentProduct) {
                            var length = currentProduct.custom.length || defaultLength;
                            var width = currentProduct.custom.width || defaultWidth;
                            var height = currentProduct.custom.height || defaultHeight;

                            maxLength = Math.max(maxLength, length);
                            maxWidth = Math.max(maxWidth, width);
                            maxHeight = Math.max(maxHeight, height);
                            packageCount++;
                        }
                    }

                    if (packageCount > 0 && totalWeight > 0) {
                        // Create single package in DHL format
                        var requestedPackage = {
                            '@number': '1',
                            Weight: {
                                Value: totalWeight
                            },
                            Dimensions: {
                                Length: maxLength,
                                Width: maxWidth,
                                Height: maxHeight
                            }
                        };

                        // Construct service call parameters
                        var serviceParams = {
                            clientDetails: 'CKC',
                            accountNumber: dhlAccountNumber,
                            serviceType: dhlServiceType,
                            dropOffType: dhlDropOffType,
                            shipper: {
                                streetLines: originAddress,
                                city: originCity,
                                stateCode: '',
                                postalCode: originPostalCode,
                                countryCode: originCountry
                            },
                            recipient: {
                                streetLines: shippingAddress.getAddress1() || '',
                                stateCode: shippingAddress.getStateCode() || '',
                                city: shippingAddress.getCity() || '',
                                postalCode: shippingAddress.getPostalCode() || '',
                                countryCode: shippingAddress.getCountryCode().getValue()
                            },
                            packages: requestedPackage
                        };

                        // Call DHL shipping service
                        log.debug('Calling DHL service for shipment {0}', shipment.getID());
                        var serviceResult = dhlShippingService.callDHLShippingService(serviceParams);

                        if (serviceResult.success) {
                            // Parse response and update shipping costs
                            let currentShipment = shipment;
                            let currentServiceResult = serviceResult;
                            let currentShippingAddress = shippingAddress;
                            Transaction.wrap(function () {
                                // Get shipping line items
                                var shippingLineItems = currentShipment.getShippingLineItems().iterator();
                                while (shippingLineItems.hasNext()) {
                                    var shippingLineItem = shippingLineItems.next();

                                    // Get the first rate from DHL response (TotalNet.Amount)
                                    if (currentServiceResult.rates && currentServiceResult.rates.length > 0) {
                                        var dhlRate = currentServiceResult.rates[0];
                                        var shippingCost = dhlRate.totalCharge || 0;

                                        // Apply country-specific multiplication factor if enabled
                                        var enableMultiplier = Site.current.getCustomPreferenceValue('enableGlobalShippingRateMultiplier');
                                        if (enableMultiplier) {
                                            var multiplicationFactorConfig = Site.current.getCustomPreferenceValue('GlobalShippingRateMultiplicationFactor');
                                            if (multiplicationFactorConfig) {
                                                try {
                                                    var factorMap = JSON.parse(multiplicationFactorConfig);
                                                    var countryCode = currentShippingAddress.getCountryCode().getValue();
                                                    if (factorMap[countryCode] !== undefined) {
                                                        var factor = parseFloat(factorMap[countryCode]);
                                                        if (!Number.isNaN(factor) && factor > 0) {
                                                            shippingCost *= factor;
                                                            log.info('Applied multiplication factor {0} for country {1}', factor, countryCode);
                                                        }
                                                    }
                                                } catch (e) {
                                                    log.error('Error parsing GlobalShippingRateMultiplicationFactor: {0}', e.message);
                                                }
                                            }
                                        }

                                        // Use DHL currency or fall back to basket currency
                                        var currency = basket.getCurrencyCode();

                                        // Create Money object
                                        var shippingPrice = require('*/cartridge/scripts/helpers/feedHelpers').priceByCurrency(shippingCost, currency + 'PriceBook');
                                        var shippingPriceMoney = shippingPrice ? new dw.value.Money(shippingPrice, currency) : new dw.value.Money(0, currency);

                                        // Set shipping cost from TotalNet.Amount
                                        shippingLineItem.setPriceValue(shippingPriceMoney.value);
                                        if (shippingLineItem.custom && 'itemType' in shippingLineItem.custom) {
                                            shippingLineItem.custom.itemType = 'SHIPPING_CHARGE';
                                        }
                                        if (shippingLineItem.custom && 'entity' in shippingLineItem.custom) {
                                            shippingLineItem.custom.entity = 'CKCJ';
                                        }

                                        // Store DHL rate details in custom attributes if available
                                        if (shippingLineItem.custom && 'dhlProviderCode' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlProviderCode = dhlRate.providerCode || '';
                                        }
                                        if (shippingLineItem.custom && 'dhlServiceType' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlServiceType = dhlRate.serviceType || '';
                                        }
                                        if (shippingLineItem.custom && 'dhlServiceName' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlServiceName = dhlRate.serviceName || '';
                                        }
                                        if (shippingLineItem.custom && 'dhlTotalCharge' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlTotalCharge = shippingCost;
                                        }
                                        if (shippingLineItem.custom && 'dhlDeliveryTime' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlDeliveryTime = dhlRate.deliveryTime || '';
                                        }
                                        if (shippingLineItem.custom && 'dhlTransitDays' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlTransitDays = dhlRate.totalTransitDays || 0;
                                        }
                                        if (shippingLineItem.custom && 'dhlCurrency' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlCurrency = currency;
                                        }
                                        if (shippingLineItem.custom && 'dhlQuotedWeight' in shippingLineItem.custom) {
                                            shippingLineItem.custom.dhlQuotedWeight = dhlRate.quotedWeight || 0;
                                        }

                                        log.info(
                                            'Updated DHL shipping cost for shipment {0}: {1} {2} (Service: {3})',
                                            currentShipment.getID(),
                                            shippingCost,
                                            currency,
                                            dhlRate.serviceName
                                        );
                                    }
                                }
                            });
                        } else {
                            log.error('DHL service call failed for shipment {0}: {1}', shipment.getID(), serviceResult.error);
                        }
                    } else {
                        log.warn('No packages found for shipment {0}', shipment.getID());
                    }
                } else {
                    log.warn('No shipping address found for shipment {0}', shipment.getID());
                }
            }
        }

        // Recalculate basket totals
        basket.updateTotals();

        return new Status(Status.OK);
    } catch (e) {
        log.error('Error in DHL shipping calculation: {0}', e.message);
        return new Status(Status.ERROR, 'DHL_SHIPPING_ERROR', e.message);
    }
}

module.exports = {
    calculateDHLShipping: calculateDHLShipping
};
