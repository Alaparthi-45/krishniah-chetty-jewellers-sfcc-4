/**
 * OCAPI Helper Methods
 */

'use strict';

var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var Logger = require('dw/system/Logger');
var ocapi = require('*/cartridge/scripts/services/ocapi');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Updates product price via OCAPI PATCH call.
 * @param {string} campaignId - Campaign ID
 * @param {string} promotionId - Promotion ID
 * @param {Object} payload - Request body
 * @returns {Object} OCAPI response
 */
function updateProductPrice(campaignId, promotionId, payload) {
    var token = cacheHelper.getOcapiAdminToken();
    try {
        var promotionScheduleUpdate = ocapi.getDataService().call({
            requestPath: '/sites/' + dw.system.Site.getCurrent().ID + '/campaigns/' + campaignId + '/promotions/' + promotionId,
            requestMethod: 'PATCH',
            token: token,
            body: JSON.stringify(payload)
        });
        return promotionScheduleUpdate;
    } catch (e) {
        Logger.error('updatePromotionSchedule error {0}', e.stack);
    }
    return {};
}

/**
 * Updates product details via OCAPI PATCH call.
 *
 * @param {dw.catalog.Product} product - The product to update.
 * @param {Object} payload - Request body data for the PATCH call.
 * @returns {Object} The OCAPI response object.
 */
function updateProductDetails(product, payload) {
    var token = cacheHelper.getOcapiAdminToken();
    try {
        var updateProductRecord = ocapi.getDataService().call({
            requestPath: '/products/' + product.ID,
            requestMethod: 'PATCH',
            token: token,
            body: JSON.stringify(payload)
        });
        return updateProductRecord;
    } catch (e) {
        Logger.error('updateProductRecord error {0}', e.message + e.stack);
    }
    return {};
}

/**
 * Updates product inventory via OCAPI PATCH call.
 * @param {dw.catalog.Product} product - Product object
 * @param {Object} payload - Request body
 * @returns {Object} OCAPI response
 */
function updateProductInventory(product, payload) {
    var inventoryId = preferenceHelper.getCustomPreference('ckcInventoryID') || 'ckc-inventory';
    var token = cacheHelper.getOcapiAdminToken();
    try {
        var updateProductInventoryRecord = ocapi.getDataService().call({
            requestPath: '/inventory_lists/' + inventoryId + '/product_inventory_records/' + product.ID,
            requestMethod: 'PUT',
            token: token,
            body: JSON.stringify(payload)
        });
        return updateProductInventoryRecord;
    } catch (e) {
        Logger.error('updateProductInventory error {0}', e.message + e.stack);
    }
    return {};
}

/**
 * Fetch Exchange Rates from external API
 * @returns {Object|null} Parsed JSON response or null if failed
 */
function fetchExchangeRates() {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');

    try {
        var service = LocalServiceRegistry.createService('ckc.http.exchangerates.get', {
            createRequest: function (svc) {
                svc.setRequestMethod('GET');
                var apiKey = svc.configuration.credential.password;
                svc.addHeader('apikey', apiKey);
                return '';
            },
            parseResponse: function (svc, response) {
                return response.text;
            }
        });

        var result = service.call();

        if (!result || !result.object) {
            Logger.error('Exchange rates service call failed: {0}', result.errorMessage || 'No response object');
            return null;
        }

        return result.object;
    } catch (e) {
        Logger.error('fetchExchangeRates error: {0}', e.message);
        return null;
    }
}

/**
 * Fetch exchange rates from OCAPI
 * @param {string} preferenceId - Preference group ID
 * @param {string} instance - Preference instance
 * @returns {Object|null} Parsed JSON object of exchange rates or null if failed
 */
function getExchangeRates(preferenceId, instance) {
    try {
        var token = cacheHelper.getOcapiAdminToken();
        if (!token) {
            Logger.error('OCAPI admin token is null or undefined');
            return null;
        }

        var service = ocapi.getDataService();
        var result = service.call({
            token: token,
            requestPath: '/global_preferences/preference_groups/' + preferenceId + '/' + instance,
            requestMethod: 'GET'
        });

        if (!result) {
            Logger.error('Exchange Rates fetch failed');
            return null;
        }

        return result.object;
    } catch (e) {
        Logger.error('getExchangeRates error: {0}', e.message);
        return null;
    }
}

/**
 * Update exchange rates in PriceBookConvert global preferences via OCAPI PATCH
 * @param {Object} payload - Payload object (JS object, not string)
 * @param {string} preferenceId - Preference group ID
 * @param {string} instance - Preference instance
 * @param {string} token - OCAPI admin token
 * @returns {Object|null} OCAPI response parsed as JSON or text, or null if failed
 */
function updateExchangeRates(payload, preferenceId, instance, token) {
    try {
        if (!payload || !preferenceId || !instance || !token) {
            Logger.error('updateExchangeRates called with invalid parameters');
            return null;
        }

        var service = ocapi.getDataService();
        var result = service.call({
            token: token,
            requestPath: '/global_preferences/preference_groups/' + preferenceId + '/' + instance,
            requestMethod: 'PATCH',
            body: JSON.stringify(payload)
        });

        if (!result || !result.object) {
            Logger.error('OCAPI PATCH failed to updateExchangeRates');
            return null;
        }
        var resultobject = result.object;
        var text = resultobject.text;
        Logger.info('OCAPI PATCH successful for updateExchangeRates: {0}', result.object);
        return text;
    } catch (e) {
        Logger.error('updateExchangeRates error: {0}', e.message);
        return null;
    }
}
/**
 * Common function to execute OCAPI Data API job executions with dynamic parameters
 *
 * @param {Object} config - Configuration object
 * @param {string} config.jobId - Job ID to execute
 * @param {string} [config.clientId] - OCAPI client ID (optional, uses default if not provided)
 * @param {Object} config.parameters - Job parameters as key-value pairs
 * @param {string} [config.logContext] - Optional context for logging
 *
 * @returns {string|null} Empty string on success, null on failure
 *
 * @example
 * // Customer inscription with multiple parameters
 * executeOcapiJob({
 *     jobId: 'CreateCustomerDirectory',
 *     parameters: {
 *         customerNumber: '00012345',
 *         productId: 'PROD-123'
 *     }
 * });
 */
function executeOcapiJob(config) {
    try {
        if (!config || !config.jobId || !config.parameters) {
            Logger.error('executeOcapiJob: Missing required parameters (jobId or parameters)');
            return null;
        }

        var jobId = config.jobId;
        var clientId = preferenceHelper.getCustomPreference('SFCCAccountClientID');
        var parameters = config.parameters;
        var logContext = config.logContext || jobId;

        var token = cacheHelper.getOcapiAdminToken();
        if (!token) {
            Logger.error('{0}: OCAPI admin token is missing');
            return null;
        }

        var parametersArray = [];
        Object.keys(parameters).forEach(function (key) {
            parametersArray.push({
                name: key,
                value: parameters[key]
            });
        });

        var payload = {
            parameters: parametersArray
        };

        var service = ocapi.getDataService();
        var result = service.call({
            token: token,
            requestPath: '/jobs/' + jobId + '/executions?client_id=' + clientId,
            requestMethod: 'POST',
            body: JSON.stringify(payload)
        });

        if (!result || !result.ok) {
            Logger.error(
                'OCAPI POST failed for job {0}. Parameters: {1}',
                jobId,
                JSON.stringify(parameters)
            );
            return null;
        }

        Logger.info(
            'OCAPI POST successful for job {0}. Response: {1}',
            logContext,
            jobId,
            result.object
        );
        return '';
    } catch (e) {
        Logger.error(
            'Error executing job {0} - {1}',
            config.logContext || config.jobId,
            config.jobId,
            e.message
        );
        return null;
    }
}

/**
 * Creates a new product via OCAPI PUT call.
 * @param {string} productId - Product ID to create
 * @param {Object} payload - Request body with product data
 * @returns {Object} OCAPI response
 */
function createProduct(productId, payload) {
    var token = cacheHelper.getOcapiAdminToken();
    try {
        var createProductResult = ocapi.getDataService().call({
            requestPath: '/products/' + productId,
            requestMethod: 'PUT',
            token: token,
            body: JSON.stringify(payload)
        });
        return createProductResult;
    } catch (e) {
        Logger.error('createProduct error for {0}: {1}', productId, e.message + e.stack);
    }
    return {};
}

/**
 * Creates product inventory record via OCAPI PUT call.
 * @param {string} productId - Product ID
 * @param {Object} payload - Request body with inventory data
 * @returns {Object} OCAPI response
 */
function createProductInventory(productId, payload) {
    var inventoryId = preferenceHelper.getCustomPreference('ckcInventoryID') || 'ckc-inventory';
    var token = cacheHelper.getOcapiAdminToken();
    try {
        var createInventoryResult = ocapi.getDataService().call({
            requestPath: '/inventory_lists/' + inventoryId + '/product_inventory_records/' + productId,
            requestMethod: 'PUT',
            token: token,
            body: JSON.stringify(payload)
        });
        return createInventoryResult;
    } catch (e) {
        Logger.error('createProductInventory error for {0}: {1}', productId, e.message + e.stack);
    }
    return {};
}

/**
 * Assigns a product to a category via OCAPI PUT call.
 * @param {string} catalogId - Catalog ID
 * @param {string} categoryId - Category ID
 * @param {string} productId - Product ID to assign
 * @returns {Object} OCAPI response
 */
function assignProductToCategory(catalogId, categoryId, productId) {
    var token = cacheHelper.getOcapiAdminToken();
    try {
        var assignResult = ocapi.getDataService().call({
            requestPath: '/catalogs/' + catalogId + '/categories/' + categoryId + '/products/' + productId,
            requestMethod: 'PUT',
            token: token,
            body: '{}'
        });
        return assignResult;
    } catch (e) {
        Logger.error('assignProductToCategory error for {0}: {1}', productId, e.message + e.stack);
    }
    return {};
}

module.exports = {
    updateProductPrice: updateProductPrice,
    updateProductDetails: updateProductDetails,
    updateProductInventory: updateProductInventory,
    fetchExchangeRates: fetchExchangeRates,
    getExchangeRates: getExchangeRates,
    updateExchangeRates: updateExchangeRates,
    executeOcapiJob: executeOcapiJob,
    createProduct: createProduct,
    createProductInventory: createProductInventory,
    assignProductToCategory: assignProductToCategory
};
