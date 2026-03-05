'use strict';

var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');

/**
 * Job to update exchange rates in PriceBookConvert global preference
 * @returns {dw.system.Status} Status of job execution
 * @param {Object} params - Job parameters
 */
module.exports.execute = function (params) {
    var preferenceId = params.preferenceID;
    var instance = params.instance;
    var token = cacheHelper.getOcapiAdminToken();
    if (!token) {
        Logger.error('OCAPI admin token is unavailable');
        return Status.ERROR;
    }

    try {
        var exchangeRates = JSON.parse(ocapiHelper.fetchExchangeRates());
        if (!exchangeRates) {
            Logger.error('Failed to fetch exchange rates from API');
            return Status.ERROR;
        }

        var existingExchangeRates = ocapiHelper.getExchangeRates(preferenceId, instance);
        if (!existingExchangeRates) {
            Logger.error('Failed to fetch existing exchange rates from OCAPI');
            return Status.ERROR;
        }
        var existingRatesObj = JSON.parse(existingExchangeRates.text);

        var payload = Object.keys(existingRatesObj)
            .filter(key => key.endsWith('PriceBook'))
            .reduce(function (acc, key) {
                var priceBookArray = typeof existingRatesObj[key] === 'string'
                    ? JSON.parse(existingRatesObj[key])
                    : existingRatesObj[key];

                if (!priceBookArray || !priceBookArray.length) return acc;

                var currency = priceBookArray[0]['target-price-book-currency'];
                var rate = exchangeRates.rates[currency];

                if (rate === undefined) return acc;

                acc[key] = JSON.stringify(priceBookArray.map(function (item) {
                    return Object.assign({}, item, { 'exchange-rate': rate });
                }));

                return acc;
            }, {});

        Logger.info('Updating PriceBookConvert with payload: {0}', JSON.stringify(payload));

        var updateResponse = ocapiHelper.updateExchangeRates(payload, preferenceId, instance, token);
        if (!updateResponse) {
            Logger.error('Failed to update PriceBookConvert via OCAPI');
            return Status.ERROR;
        }

        return Status.OK;
    } catch (e) {
        Logger.error('Error in exchange rate job: {0}', e.message);
        return Status.ERROR;
    }
};
