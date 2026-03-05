'use strict';

/**
 * DHL Shipping Service
 * Service integration for DHL rate calculation
 */

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');

var log = Logger.getLogger('DHLShipping', 'DHLShippingService');

/**
 * DHL Shipping Service
 */
var dhlShippingService = LocalServiceRegistry.createService('int.dhl.shipping.service', {
    /**
     * Create request for DHL shipping service
     * @param {dw.svc.Service} svc - Service instance
     * @param {Object} params - Request parameters
     * @returns {string} - Request body
     */
    createRequest: function (svc, params) {
        svc.setRequestMethod('POST');
        svc.addHeader('Content-Type', 'application/json');

        // Get current timestamp in DHL format
        var now = new Date();
        var timestamp = now.getFullYear()
            + '-' + ('0' + (now.getMonth() + 1)).slice(-2)
            + '-' + ('0' + now.getDate()).slice(-2)
            + 'T' + ('0' + now.getHours()).slice(-2)
            + ':' + ('0' + now.getMinutes()).slice(-2)
            + ':' + ('0' + now.getSeconds()).slice(-2)
            + 'GMT+05:30';

        // Construct DHL RateRequest payload
        var requestPayload = {
            RateRequest: {
                ClientDetails: params.clientDetails || 'CKC',
                RequestedShipment: {
                    GetDetailedRateBreakdown: 'Y',
                    DropOffType: params.dropOffType || 'REGULAR_PICKUP',
                    NextBusinessDay: 'N',
                    ShipTimestamp: timestamp,
                    UnitOfMeasurement: 'SI',
                    Content: 'NON_DOCUMENTS',
                    PaymentInfo: 'DAP',
                    ServiceType: params.serviceType || 'P',
                    NetworkTypeCode: 'AL',
                    CustomerAgreementInd: 'Y',
                    ValidateReadyTime: 'Y',
                    Ship: {
                        Shipper: {
                            StreetLines: params.shipper.streetLines || '',
                            City: params.shipper.city || '',
                            StateOrProvinceCode: params.shipper.stateCode || '',
                            PostalCode: params.shipper.postalCode || '',
                            CountryCode: params.shipper.countryCode || 'IN'
                        },
                        Recipient: {
                            StreetLines: params.recipient.streetLines || '',
                            StateOrProvinceCode: params.recipient.stateCode || '',
                            City: params.recipient.city || '',
                            PostalCode: params.recipient.postalCode || '',
                            CountryCode: params.recipient.countryCode || 'US'
                        }
                    },
                    Packages: {
                        RequestedPackages: params.packages || {
                            '@number': '1',
                            Weight: {
                                Value: 0.5
                            },
                            Dimensions: {
                                Length: 30,
                                Width: 22,
                                Height: 10
                            }
                        }
                    },
                    Billing: {
                        ShipperAccountNumber: params.accountNumber || '532858931',
                        ShippingPaymentType: 'S',
                        BillingAccountNumber: params.accountNumber || '532858931'
                    }
                }
            }
        };

        var requestBody = JSON.stringify(requestPayload);
        log.debug('DHL Request: {0}', requestBody);

        return requestBody;
    },

    /**
     * Parse response from DHL shipping service
     * @param {dw.svc.Service} svc - Service instance
     * @param {dw.net.HTTPClient} httpClient - HTTP client
     * @returns {Object} - Parsed response
     */
    parseResponse: function (svc, httpClient) {
        var responseText = httpClient.text;
        log.debug('DHL Response Status: {0}', httpClient.statusCode);
        log.debug('DHL Response: {0}', responseText);

        if (!responseText) {
            throw new Error('Empty response from DHL service');
        }

        var response = JSON.parse(responseText);
        var rates = [];

        // Parse RateResponse structure
        if (response.RateResponse && response.RateResponse.Provider) {
            var providers = Array.isArray(response.RateResponse.Provider)
                ? response.RateResponse.Provider
                : [response.RateResponse.Provider];

            // Extract rates from each provider
            for (var i = 0; i < providers.length; i++) {
                var provider = providers[i];
                if (provider.Service) {
                    var services = Array.isArray(provider.Service)
                        ? provider.Service
                        : [provider.Service];

                    for (var j = 0; j < services.length; j++) {
                        var service = services[j];

                        // Extract TotalNet.Amount as the shipping cost
                        if (service.TotalNet && service.TotalNet.Amount !== undefined) {
                            var rate = {
                                providerCode: provider['@code'] || '',
                                serviceType: service['@type'] || '',
                                serviceName: service.ServiceName || '',
                                totalCharge: parseFloat(service.TotalNet.Amount) || 0,
                                currency: service.TotalNet.Currency || 'USD',
                                deliveryTime: service.DeliveryTime || '',
                                totalTransitDays: parseInt(service.TotalTransitDays, 10) || 0,
                                quotedWeight: service.QuotedWeight
                                    ? parseFloat(service.QuotedWeight.Value) || 0
                                    : 0
                            };
                            rates.push(rate);
                        }
                    }
                }
            }
        }

        if (rates.length === 0) {
            log.warn('No rates found in DHL response');
        }

        return {
            rates: rates,
            rawResponse: response
        };
    }
});

/**
 * Call DHL shipping service with parameters
 * @param {Object} params - Service parameters
 * @returns {Object} - Service result
 */
function callDHLShippingService(params) {
    try {
        var result = dhlShippingService.call(params);

        if (result.ok) {
            log.debug('DHL service call successful');
            return {
                success: true,
                rates: result.object.rates || [],
                rawResponse: result.object.rawResponse
            };
        }
        log.error('DHL service call failed: {0}', result.errorMessage);
        return {
            success: false,
            error: result.errorMessage || 'Unknown error'
        };
    } catch (e) {
        log.error('DHL service exception: {0}', e.message);
        return {
            success: false,
            error: e.message
        };
    }
}

module.exports = {
    callDHLShippingService: callDHLShippingService
};
