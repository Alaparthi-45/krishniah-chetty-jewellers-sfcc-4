/* CKC Custom Product Helpers */

'use strict';

var base = module.superModule;

var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var ociLocationGraphService = require('*/cartridge/scripts/helpers/ociHelper');
var ProductMgr = require('dw/catalog/ProductMgr');
var URLUtils = require('dw/web/URLUtils');
var urlHelper = require('*/cartridge/scripts/helpers/urlHelpers');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
var BasketMgr = require('dw/order/BasketMgr');
var Logger = require('dw/system/Logger');
const Calendar = require('dw/util/Calendar');
const StringUtils = require('dw/util/StringUtils');
var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
var getRequestCatalogLogs = require('dw/system/Logger').getLogger('getRequestCatalogLogs', 'getRequestCatalogLogs');
var tryAtShowRoom = require('dw/system/Logger').getLogger('tryAtShowRoom', 'tryAtShowRoom');
var tryAtHome = require('dw/system/Logger').getLogger('tryAtHome', 'tryAtHome');
var Resource = require('dw/web/Resource');
var Site = require('dw/system/Site');
var vintagecar = require('dw/system/Logger').getLogger('vintagecar', 'vintagecar');
var AstralOnline = require('dw/system/Logger').getLogger('AstralonlineSlot', 'AstralOnlineSlot');

/**
 * Finds a product line item in a basket by UUID.
 * Tries `currentBasket.getProductLineItem(uuid)` first if available, otherwise iterates `productLineItems`.
 * @param {dw.order.Basket} currentBasket - The basket object containing product line items.
 * @param {string} uuid - The UUID of the desired product line item.
 * @returns {dw.order.ProductLineItem|null} - The matching product line item if found, otherwise `null`.
 */
function getProductLineItemByUUID(currentBasket, uuid) {
    if (!currentBasket || !uuid) return null;
    var pli = null;
    try {
        if (typeof currentBasket.getProductLineItem === 'function') {
            pli = currentBasket.getProductLineItem(uuid);
        }
    } catch (e) { /* ignore and fallback */ }
    if (!pli && currentBasket.productLineItems) {
        var arr = currentBasket.productLineItems.toArray();
        for (var i = 0; i < arr.length; i += 1) { // eslint-disable-line
            if (arr[i] && arr[i].UUID && String(arr[i].UUID) === String(uuid)) {
                pli = arr[i];
                break;
            }
        }
    }
    return pli;
}

/**
 * Cleans a product ID by removing the CKCJS/CKCJ prefix with optional separators.
 * @param {string} productID - Raw product ID.
 * @returns {string|null} Cleaned product ID, or null if input is invalid.
 */
function getCleanProductID(productID) {
    if (!productID) return null;
    return productID.replace(/^CKC[JS][_ -]?/, '');
}

/**
 * Builds a payload object containing material numbers from a list of products.
 * @param {Array<Object>} products - Array of product objects with an `ID` property.
 * @returns {Object} Payload with `MaterialNumber` array.
 */
function createPayloadAvailabilityStatusAcc(products) {
    var payload = {
        item: []
    };
    var item = [];
    for (var i = 0; i < products.length; i++) { // eslint-disable-line
        var pid = products[i].ID;
        var storeId = products[i].custom.storeId ? products[i].custom.storeId : 'S101'; // Default store ID if not set
        // Remove CKCJ_, ckcj, or any non-digit prefix from productID
        var numericProductID = getCleanProductID(pid);
        var charge = {
            Charg: numericProductID,
            Site: storeId
        };
        item.push(charge);
    }
    payload.item = item;
    return payload;
}

/** Returns the default variant of a product if it exists and is available.
 * @param {*} product - The product object to get the default variant from.
 * @returns {*} - The default variant if available, otherwise null.
 */
function getDefaultVariant(product) {
    if (product && product.master) {
        var variationModel = product.master.variationModel;
        if (variationModel && variationModel.defaultVariant) {
            var defaultVariant = variationModel.defaultVariant;
            if (!empty(defaultVariant) && defaultVariant.custom.availabilityStatus === '1' && defaultVariant.availabilityModel.availability > 0) {
                return defaultVariant;
            }
            return variationModel.defaultVariant;
        }
        if (variationModel) {
            var variants = variationModel.getVariants();
            for (var k = 0; k < variants.length; k += 1) {
                var p = variants[k];
                if (p.custom.availabilityStatus === '1' && p.availabilityModel.availability > 0) {
                    return p;
                }
            }
        }
    }
    return null;
}

/**
 * Creates the breadcrumbs object
 * @param {string} cgid - category ID from navigation and search
 * @param {string} pid - product ID
 * @param {Array} breadcrumbs - array of breadcrumbs object
 * @returns {Array} an array of breadcrumb objects
 */
function getAllBreadcrumbs(cgid, pid, breadcrumbs) {
    var CatalogMgr = require('dw/catalog/CatalogMgr');

    var category;
    var product;
    if (pid) {
        product = ProductMgr.getProduct(pid);
        // Updating the category to primary category of default variant if exists instead of master product category
        if (product.master) {
            var defaultVariant = getDefaultVariant(product);
            category = defaultVariant ? defaultVariant.primaryCategory : null;
        } else {
            category = product.primaryCategory;
        }
    } else if (cgid) {
        category = CatalogMgr.getCategory(cgid);
    }

    if (category) {
        breadcrumbs.push({
            htmlValue: category.displayName,
            url: URLUtils.url('Search-Show', 'cgid', category.ID)
        });

        if (category.parent && category.parent.ID !== 'root') {
            return getAllBreadcrumbs(category.parent.ID, null, breadcrumbs);
        }
    }

    return breadcrumbs;
}

/**
 * Builds a payload object containing material numbers from a list of products.
 * @param {Array<Object>} products - Array of product objects with an `ID` property.
 * @returns {Object} Payload with `MaterialNumber` array.
 */
function createPayloadAccCKCJ(products) {
    var payload = {
        MaterialNumber: {
            item: []
        }
    };
    for (var i = 0; i < products.length; i++) { // eslint-disable-line
        var pid = products[i].ID;
        var storeId = products[i].custom.storeId ? products[i].custom.storeId : 'J101'; // Default store ID if not set
        var numericProductID = getCleanProductID(pid);
        var matnr = {
            Matnr: numericProductID, // Capitalized to match required payload
            Site: storeId
        };
        payload.MaterialNumber.item.push(matnr);
    }
    return payload;
}

/**
 * Splits a fact string into header and facts. Header is up to first '?', facts is remainder.
 * @param {string} factStr - The fact string to split.
 * @returns {{header: string, facts: string}} - The header and facts extracted from the input string.
 */
function splitHeaderAndFacts(factStr) {
    var header = '';
    var facts = factStr;
    var qIndex = factStr.indexOf('?');
    if (qIndex !== -1) {
        header = factStr.substring(0, qIndex + 1).trim();
        facts = factStr.substring(qIndex + 1).trim();
    }
    return { header: header, facts: facts };
}
/**
 * Build inventory status request payload for a product
 * @param {dw.catalog.Product} product - The product object
 * @returns {Object} Request payload for inventory status
 */
function getProductStatusByInventory(product) {
    var pid = product && product.ID ? product.ID : null;
    var serviceInputPayload = {};
    var serviceRespose = {};
    if (pid) {
        serviceInputPayload = createPayloadAvailabilityStatusAcc([product]);
        serviceRespose = sapHelper.getProductStatusBySiteCkcpl(serviceInputPayload);
    }

    return serviceRespose;
}

/**
 * Get enriched stone data for a product, including custom object details and fact arrays.
 * @param {dw.catalog.Product} product - The product to enrich.
 * @returns {Object} { stoneData, stoneFactDetails }
 */
function getEnrichedStoneData(product) {
    var stoneDataArr = product.custom.stoneData ? JSON.parse(product.custom.stoneData) : null;
    if (!stoneDataArr || !Array.isArray(stoneDataArr)) {
        return { stoneData: null, stoneFactDetails: [] };
    }
    stoneDataArr.forEach(function (obj) {
        if (obj.articleCode && typeof obj.articleCode === 'string') {
            obj.articleCodeFirst7 = obj.articleCode.substring(0, 7);
        } else {
            obj.articleCodeFirst7 = null;
        }
        if (obj.articleCodeFirst7) {
            var stoneFactObj = CustomObjectMgr.getCustomObject('StoneFactDetails', obj.articleCodeFirst7);
            if (stoneFactObj) {
                obj.stoneFactDetails = {};
                Object.keys(stoneFactObj.custom).forEach(function (attr) {
                    obj.stoneFactDetails[attr] = stoneFactObj.custom[attr];
                });
            } else {
                obj.stoneFactDetails = null;
            }
        } else {
            obj.stoneFactDetails = null;
        }
    });
    var astralCommentsArr = [];
    var fastFactsArr = [];
    var funFactsArr = [];
    var moreFastFactsArr = [];
    stoneDataArr.forEach(function (obj) {
        if (obj.stoneFactDetails) {
            if (obj.stoneFactDetails.astralAndCelebratoryComments) {
                var astralSplit = splitHeaderAndFacts(obj.stoneFactDetails.astralAndCelebratoryComments);
                astralCommentsArr.push({ header: astralSplit.header, facts: astralSplit.facts, image: '' });
            }
            if (obj.stoneFactDetails.fastFacts) {
                var fastSplit = splitHeaderAndFacts(obj.stoneFactDetails.fastFacts);
                fastFactsArr.push({ header: fastSplit.header, facts: fastSplit.facts, image: '' });
            }
            if (obj.stoneFactDetails.funFacts) {
                var funSplit = splitHeaderAndFacts(obj.stoneFactDetails.funFacts);
                funFactsArr.push({ header: funSplit.header, facts: funSplit.facts, image: '' });
            }
            if (obj.stoneFactDetails.moreFastFacts) {
                var moreFastSplit = splitHeaderAndFacts(obj.stoneFactDetails.moreFastFacts);
                moreFastFactsArr.push({ header: moreFastSplit.header, facts: moreFastSplit.facts, image: '' });
            }
        }
    });
    var stoneFactDetailsArr = astralCommentsArr.concat(fastFactsArr, funFactsArr, moreFastFactsArr);
    return {
        stoneData: stoneDataArr,
        stoneFactDetails: stoneFactDetailsArr
    };
}

/**
 * Syncs the inventory availability status of a product to product availability.
 * @param {*} statusResponse - The status response from the inventory service.
 * @param {*} product - The product to sync the inventory status for.
 * @returns {Promise} - A promise that resolves when the inventory status is synced.
 */
function syncSFCCProductStatus(statusResponse, product) {
    var payload = {};
    if (!empty(statusResponse && statusResponse[0])) {
        var responseOutput = statusResponse[0];
        var stockLevel = responseOutput && responseOutput.menge ? responseOutput.menge : responseOutput.status && responseOutput.status === '1' ? 1 : 0; // eslint-disable-line
        payload = {
            c_availabilityStatus: responseOutput.status ? responseOutput.status : (stockLevel >= 1 ? 1 : 2) // eslint-disable-line
        };
    }
    return ocapiHelper.updateProductDetails(product, payload);
}

/**
 * Syncs the inventory status of a product with the provided status response.
 * @param {*} statusResponse - The status response from the inventory service.
 * @param {*} product - The product to sync the inventory status for.
 * @returns {Promise} - A promise that resolves when the inventory status is synced.
 */
function syncSFCCInventoryStatus(statusResponse, product) {
    var payload = {};
    if (!empty(statusResponse)) {
        var stockLevel = 0;
        // For ZFAC article type, sum menge across all response items
        if (product && product.custom && product.custom.articleType === 'ZFAC') {
            for (var i = 0; i < statusResponse.length; i++) { // eslint-disable-line
                var resp = statusResponse[i];
                var mengeVal = resp && resp.quantity != null ? resp.quantity : 0;
                stockLevel += mengeVal;
            }
        } else if (!empty(statusResponse && statusResponse[0])) {
            var responseOutput = statusResponse[0];
            stockLevel = responseOutput && responseOutput.quantity ? responseOutput.quantity : (responseOutput.status && responseOutput.status === '1' ? 1 : 0); // eslint-disable-line
        }

        payload = {
            allocation: {
                amount: stockLevel
            }
        };
    }
    return ocapiHelper.updateProductInventory(product, payload);
}

/**
 * Syncs the inventory status of a product with the provided status response.
 * @param {Array} availabilityResponse - The status response from the inventory service.
 * @param {*} product - The product to sync the inventory status for.
 */
function syncOCIInventoryStatus(availabilityResponse, product) {
    var defaultCKCSStoreId = preferenceHelper.getCustomPreference('defaultCKCSStoreId');
    var defaultCKCJStoreId = preferenceHelper.getCustomPreference('defaultCKCJStoreId');
    var defaultSoldQuantity = preferenceHelper.getCustomPreference('defaultSoldQuantity');
    var ociBatchUpdated = {};
    var tokenCreated = cacheHelper.getOciAdminToken();
    // var atsModel = product.availabilityModel && product.availabilityModel.inventoryRecord;
    // var stockLevel = atsModel && atsModel.ATS ? atsModel.ATS.value : 0;
    var ociBatchUpdate = null;
    var defaultStore = product.custom.entity === 'CKCS' ? defaultCKCSStoreId : defaultCKCJStoreId;
    if (!empty(availabilityResponse)) {
        var ociLocationGraphUploadedID = ociLocationGraphService.getLocationGraph(tokenCreated);
        if (!empty(ociLocationGraphUploadedID)) {
            var inputPayload = [];
            for (var i = 0; i < availabilityResponse.length; i++) {
                var record = {};
                var availabilityRecord = availabilityResponse[i];
                if (product.custom.articleType && product.custom.articleType === 'ZFAC') {
                    record.locationIdentifier = availabilityRecord.site ? availabilityRecord.site : defaultStore;
                    record.onHand = availabilityRecord.quantity ? availabilityRecord.quantity : '0';
                } else {
                    record.onHand = availabilityRecord.status === '1' ? 1 : defaultSoldQuantity;
                    record.locationIdentifier = product.custom.storeId ? product.custom.storeId : defaultStore;
                }
                record.safetyStockCount = 0;
                record.stockKeepingUnit = product.ID;
                record.actionRequestId = ociLocationGraphUploadedID;
                record.effectiveDate = new Date().toISOString();
                inputPayload.push(record);
            }
            ociBatchUpdated = {
                records: inputPayload
            };
            ociBatchUpdate = ociLocationGraphService.getOCIBatchUpdate(ociBatchUpdated, tokenCreated);
        }
        Logger.info('syncOCIInventoryStatus called: {0}, {1}', JSON.stringify(ociBatchUpdate), availabilityResponse);
    }
}

/**
 * Gets total available stock (ATS) from all active batch products of a given product.
 * @param {dw.catalog.Product} product - The base product.
 * @returns {number} Total available stock.
 */
function getProductBatchAvailability(product) {
    var productBatchIds = product.custom.productBatchIds ? product.custom.productBatchIds : [];
    var totalAvailableStock = 0;

    for (var i = 0; i < productBatchIds.length; i++) { // eslint-disable-line
        var altProduct = ProductMgr.getProduct(productBatchIds[i]);
        if (altProduct && altProduct.custom.availabilityStatus && altProduct.custom.availabilityStatus.value === '1') { // Todo:: Implement remaining batch availability if item already in cart.
            var inventory = altProduct.availabilityModel.inventoryRecord;
            if (inventory) {
                totalAvailableStock += inventory.ATS.value || 0;
            }
        }
    }
    return totalAvailableStock;
}

/**
 * Fetches the Try@Showroom holiday list using the provided token.
 *
 * @param {string} tokenCreated - Access token for the CRM service.
 * @returns {Array|Object} Parsed holiday list returned from the service.
 */
function getTryAtShowRoomHolidaysList(tokenCreated) {
    var holidayList = [];
    try {
        var tryAtShowRoomHolidays = require('*/cartridge/scripts/services/salesLeadService');
        var showRoomHolidayList = tryAtShowRoomHolidays.trAtShowroomHolidaysLeadService(tokenCreated);
        tryAtShowRoom.debug('getTryAtShowRoomHolidaysList - Request payload: {0}', JSON.stringify(showRoomHolidayList));
        var response = showRoomHolidayList.call();
        if (response && response.ok) {
            holidayList = response.object ? JSON.parse(response.object.text) : {};
            tryAtShowRoom.debug('getTryAtShowRoomHolidaysList - Holiday list data: {0}', JSON.stringify(holidayList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        tryAtShowRoom.error('getTryAtShowRoomHolidaysList - Unexpected error occurred: {0}', errorMsg);
    }
    tryAtShowRoom.debug('getTryAtShowRoomHolidaysList - Returning holiday list with {0} items', holidayList.length);
    return holidayList;
}

/**
 * Fetches the Try@Showroom holiday list using the provided token.
 *
 * @param {string} tokenCreated - Access token for the CRM service.
 * @returns {Array|Object} Parsed holiday list returned from the service.
 */
function getTryAtHomeHolidaysList(tokenCreated) {
    var holidayList = [];
    try {
        var tryAtHomeHolidays = require('*/cartridge/scripts/services/salesLeadService');
        var tryAtHomeHolidayList = tryAtHomeHolidays.trAtHomeHolidaysLeadService(tokenCreated);
        tryAtHome.debug('getTryAtShowRoomHolidaysList - Request payload: {0}', JSON.stringify(tryAtHomeHolidayList));
        var response = tryAtHomeHolidayList.call();
        if (response && response.ok) {
            holidayList = response.object ? JSON.parse(response.object.text) : {};
            tryAtHome.debug('getTryAtShowRoomHolidaysList - Holiday list data: {0}', JSON.stringify(holidayList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        tryAtHome.error('getTryAtShowRoomHolidaysList - Unexpected error occurred: {0}', errorMsg);
    }
    tryAtHome.debug('getTryAtShowRoomHolidaysList - Returning holiday list with {0} items', holidayList.length);
    return holidayList;
}

/**
 * Converts a date from DD/MM/YYYY format to YYYY-MM-DD format.
 *
 * @param {string} dateStr - Date string in DD/MM/YYYY format.
 * @returns {string} Reformatted date in YYYY-MM-DD format.
 */
function reverseDate(dateStr) {
    const parts = dateStr.split('/');
    const day = parts[0];
    const month = parts[1];
    const year = parts[2];
    return `${year}-${month}-${day}`;
}

/**
 * Fetches Try-At-Showroom available time slots from CRM service.
 *
 * @param {string} tokenCreated - CRM authentication token.
 * @param {Object} showroomTimeSlotsData - Input data containing selected date, store ID, email, and phone.
 * @param {string} showroomTimeSlotsData.selectedDate - Selected appointment date (DD/MM/YYYY).
 * @param {string} showroomTimeSlotsData.storeID - Selected showroom ID.
 * @param {string} showroomTimeSlotsData.customerEmail - Customer email address.
 * @param {string} showroomTimeSlotsData.customerPhone - Customer phone number.
 * @returns {Array} List of available time slots.
 */
function getTryAtShowRoomTimeSlotList(tokenCreated, showroomTimeSlotsData) {
    var showRoomType = preferenceHelper.getCustomPreference('tryATShowRoomType') || 'try at showroom';
    var timeSlotList = [];
    var requestPayload = {};
    try {
        var tryAtShowRoomTimeSlots = require('*/cartridge/scripts/services/salesLeadService');
        var showRoomTimeSlotList = tryAtShowRoomTimeSlots.trAtShowroomTimeSlotsLeadService(tokenCreated);
        tryAtShowRoom.debug('getTryAtShowRoomTimeSlotList - Request payload: {0}', JSON.stringify(showRoomTimeSlotList));
        requestPayload = {
            type: showRoomType,
            appointmentdate: reverseDate(showroomTimeSlotsData.selectedDate),
            showroomId: showroomTimeSlotsData.storeID,
            email: showroomTimeSlotsData.customerEmail,
            phone: showroomTimeSlotsData.customerPhone
        };
        var response = showRoomTimeSlotList.call(requestPayload);
        if (response && response.ok) {
            timeSlotList = response.object ? JSON.parse(response.object.text) : {};
            tryAtShowRoom.debug('getTryAtShowRoomTimeSlotList - Holiday list data: {0}', JSON.stringify(timeSlotList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        tryAtShowRoom.error('getTryAtShowRoomTimeSlotList - Unexpected error occurred: {0}', errorMsg);
    }
    tryAtShowRoom.debug('getTryAtShowRoomTimeSlotList - Returning holiday list with {0} items', timeSlotList.length);
    return timeSlotList;
}

/**
 * Creates and submits a Request Catalog lead using Sales Cloud service.
 *
 * @param {string} tokenCreated - OAuth access token.
 * @param {Object} formobject - Request Catalog form data.
 * @returns {Object} Parsed service response object.
 */
function getRequestCatalog(tokenCreated, formobject) {
    var requestCatalogData = {};
    var requestCatalogDataResponse = {};
    var requestCatalogType = preferenceHelper.getCustomPreference('requestCatalogType') || 'Catalogue Request';
    var requestCatalogLeadService = require('*/cartridge/scripts/services/salesLeadService');
    try {
        requestCatalogData = {
            requestType: requestCatalogType,
            title: formobject.title,
            firstName: formobject.firstName,
            lastName: formobject.lastName,
            email: formobject.email,
            phone: formobject.phone,
            countryCode: formobject.countryCode,
            message: formobject.message
        };

        var requestCatalogService = requestCatalogLeadService.requestCatalogLeadService(tokenCreated);
        var requestCatalogServiceResult = requestCatalogService.call(requestCatalogData);
        if (requestCatalogServiceResult && requestCatalogServiceResult.ok) {
            requestCatalogDataResponse = requestCatalogServiceResult.object ? JSON.parse(requestCatalogServiceResult.object.text) : {};
            getRequestCatalogLogs.debug('getRequestCatalog - Request Catalog data: {0}', JSON.stringify(requestCatalogData));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        getRequestCatalogLogs.error('getRequestCatalog - Unexpected error occurred: {0}', errorMsg);
    }
    return requestCatalogDataResponse;
}

/**
 * Builds the request payload for creating a showroom appointment lead.
 *
 * @param {string} tokenCreated - CRM authentication token.
 * @param {Object} homeTimeSlotsData - Input data containing selected date, email, and phone.
 * @param {string} homeTimeSlotsData.selectedDate - Selected appointment date (DD/MM/YYYY).
 * @param {string} homeTimeSlotsData.customerEmail - Customer email address.
 * @param {string} homeTimeSlotsData.customerPhone - Customer phone number.
 * @returns {Array|Object} List of available time slots.
 */
function getTryAtHomeTimeSlotList(tokenCreated, homeTimeSlotsData) {
    var timeSlotList = [];
    var requestPayload = {};
    try {
        var tryAtHomeRoomTimeSlots = require('*/cartridge/scripts/services/salesLeadService');
        var homeTimeSlotList = tryAtHomeRoomTimeSlots.tryAtHomeTimeSlotsLeadService(tokenCreated);
        tryAtHome.debug('getTryAtHomeRoomTimeSlotList - Request payload: {0}', JSON.stringify(homeTimeSlotList));
        requestPayload = {
            type: homeTimeSlotsData.type,
            appointmentdate: reverseDate(homeTimeSlotsData.selectedDate),
            email: homeTimeSlotsData.customerEmail,
            phone: homeTimeSlotsData.customerPhone
        };
        var response = homeTimeSlotList.call(requestPayload);
        if (response && response.ok) {
            timeSlotList = response.object ? JSON.parse(response.object.text) : {};
            tryAtHome.debug('getTryAtHomeRoomTimeSlotList - Holiday list data: {0}', JSON.stringify(timeSlotList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        tryAtHome.error('getTryAtHomeRoomTimeSlotList - Unexpected error occurred: {0}', errorMsg);
    }
    tryAtHome.debug('getTryAtHomeRoomTimeSlotList - Returning holiday list with {0} items', timeSlotList.length);
    return timeSlotList;
}

/**
 * Builds the request payload object used to create a store appointment (try-at / pickup).
 *
 * @function createStoreAppointmentRequestPayload
 * @param {Object} createStoreAppointmentRequestPayloadObject - Input data required to build the appointment payload.
 * @param {string} createStoreAppointmentRequestPayloadObject.productId - Product ID for the appointment.
 * @param {string} createStoreAppointmentRequestPayloadObject.storeId - Store/showroom identifier.
 * @param {string} createStoreAppointmentRequestPayloadObject.date - Appointment date (as provided by the caller).
 * @param {string} createStoreAppointmentRequestPayloadObject.slot - Time slot string in the format "from-to" (e.g., "10:00-11:00").
 * @param {Object} createStoreAppointmentRequestPayloadObject.customerDetails - Customer information.
 * @param {string} [createStoreAppointmentRequestPayloadObject.customerDetails.customerNumber] - Customer number/ID (optional).
 * @param {string} createStoreAppointmentRequestPayloadObject.customerDetails.firstName - Customer first name.
 * @param {string} createStoreAppointmentRequestPayloadObject.customerDetails.lastName - Customer last name.
 * @param {string} createStoreAppointmentRequestPayloadObject.customerDetails.email - Customer email address.
 * @param {string} createStoreAppointmentRequestPayloadObject.customerDetails.phone - Customer phone number.
 * @param {string} createStoreAppointmentRequestPayloadObject.isPickUpFromShowroom - "true" for pickup, otherwise treated as try-at.
 * @returns {Object} The appointment request payload; returns an empty object if required inputs are missing.
 */
function createStoreAppointmentRequestPayload(createStoreAppointmentRequestPayloadObject) {
    var requestPayLoad = {};
    var productId = createStoreAppointmentRequestPayloadObject.productId;
    var storeId = createStoreAppointmentRequestPayloadObject.storeId;
    var selectedDate = createStoreAppointmentRequestPayloadObject.date;
    var selectedSlot = createStoreAppointmentRequestPayloadObject.slot;
    var customerDetails = createStoreAppointmentRequestPayloadObject.customerDetails;
    var isPickUpFromShowroom = createStoreAppointmentRequestPayloadObject.isPickUpFromShowroom;
    var timeSlots = selectedSlot.split('-');
    var fromTime = timeSlots[0];
    var toTime = timeSlots[1];
    var product = ProductMgr.getProduct(productId);
    var productPrice;
    if (product) {
        productPrice = product.priceModel.price.value;
    }
    if (customerDetails && product && storeId && selectedDate && selectedSlot) {
        requestPayLoad = {
            scenarioType: Resource.msg('label.appointment', 'product', null),
            Type: isPickUpFromShowroom === 'true' ? Resource.msg('label.pickUp.title', 'product', null) : Resource.msg('label.type.tryAt.title', 'product', null),
            customer: {
                customerId: customerDetails.customerNumber || '',
                firstName: customerDetails.firstName,
                lastName: customerDetails.lastName,
                email: customerDetails.email,
                phone: customerDetails.phone
            },
            products: [{
                productId: productId,
                quantity: 1,
                unitPrice: productPrice
            }],
            appointment: {
                appointmentDate: selectedDate,
                fromTime: fromTime,
                toTime: toTime
            },
            showroom: {
                showroomId: storeId
            },
            services: {
                serviceType: isPickUpFromShowroom === 'true' ? Resource.msg('label.pickUp.title', 'product', null) : Resource.msg('label.servicetype.tryAt.title', 'product', null)
            }
        };
    }
    return requestPayLoad;
}

/**
 * Creates the request payload object for a Home appointment service call.
 *
 * @function createHomeAppointmentRequestPayload
 * @param {Object} requestPayLoadObject
 *        Object containing product, form, and customer details.
 * @param {string} requestPayLoadObject.productId
 *        Product ID for which the appointment is being created.
 * @param {Object} requestPayLoadObject.formData
 *        Form data containing appointment date, time slot, and address.
 * @param {string} requestPayLoadObject.formData.date
 *        Selected appointment date.
 * @param {string} requestPayLoadObject.formData.slot
 *        Selected time slot in the format "from-to".
 * @param {string} requestPayLoadObject.formData.address
 *        Customer home address.
 * @param {Object} requestPayLoadObject.customerDetails
 *        Customer information required for the appointment.
 * @returns {Object}
 *        Request payload object to be sent to the Home appointment service.
 */
function createHomeAppointmentRequestPayload(requestPayLoadObject) {
    var productId = requestPayLoadObject.productID;
    var formData = requestPayLoadObject.formData;
    var customerDetails = requestPayLoadObject.customerDetails;
    var requestPayLoad = {};
    var timeSlots = formData.slot.split('-');
    var fromTime = timeSlots[0];
    var toTime = timeSlots[1];
    var product = ProductMgr.getProduct(productId);
    var countryCode = 'IN';
    var productPrice;
    if (product) {
        productPrice = product.priceModel.price.value;
    }
    var address = formData.address + ', ' + countryCode;
    if (customerDetails && product && formData) {
        requestPayLoad = {
            scenarioType: Resource.msg('label.appointment', 'product', null),
            Type: Resource.msg('label.type.tryAtHome.title', 'product', null),
            customer: {
                customerId: customerDetails.customerNumber || '',
                firstName: customerDetails.firstName,
                lastName: customerDetails.lastName,
                email: customerDetails.email,
                phone: customerDetails.phone
            },
            products: [{
                productId: productId,
                quantity: 1,
                unitPrice: productPrice
            }],
            appointment: {
                appointmentDate: formData.date,
                fromTime: fromTime,
                toTime: toTime
            },
            services: {
                serviceType: Resource.msg('label.servicetype.home.title', 'product', null),
                HomeAddress: address
            }
        };
    }
    return requestPayLoad;
}

/**
 * Creates a store appointment by calling the sales lead service
 * and returns the appointment response data.
 *
 * @function createStoreAppointmentDataObject
 * @param {Object} requestPayLoadObject
 *        Data required to build the store appointment request payload.
 * @returns {Object}
 *        Parsed appointment data returned from the service,
 *        or an empty object if the call fails.
 */
function createStoreAppointmentDataObject(requestPayLoadObject) {
    var appointmentPayload = createStoreAppointmentRequestPayload(requestPayLoadObject);
    var appointmentData = {};
    var appointmentLeadHelper = require('*/cartridge/scripts/services/salesLeadService');
    var appointmentLeadService = appointmentLeadHelper.trAtShowroomCreateLeadService(requestPayLoadObject.token);
    var response = appointmentLeadService.call(appointmentPayload);
    if (response && response.ok) {
        appointmentData = response.object ? JSON.parse(response.object.text) : {};
        tryAtShowRoom.debug('createStoreAppointmentDataObject - Appointment data: {0}', JSON.stringify(appointmentData));
    }
    return appointmentData;
}

/**
 * Creates the data object required for a "Try At Home" appointment lead by building the
 * request payload, invoking the sales lead service, and returning both the payload and
 * parsed response (when available).
 *
 * @function createHomeAppointmentDataObject
 * @param {Object} requestPayLoadObject - Input data used to build the appointment payload and authorize the service call.
 * @param {string} requestPayLoadObject.token - Authorization token used to initialize the sales lead service.
 * @returns {Object} tryATHomeAppointmentData - Container for service call artifacts.
 * @returns {Object} tryATHomeAppointmentData.appointmentPayload - Payload sent to the sales lead service.
 * @returns {Object} [tryATHomeAppointmentData.appointmentData] - Parsed JSON response from the service when the call succeeds.
 */
function createHomeAppointmentDataObject(requestPayLoadObject) {
    var appointmentPayload = createHomeAppointmentRequestPayload(requestPayLoadObject);
    var tryATHomeAppointmentData = {};
    var appointmentData;
    var appointmentLeadHelper = require('*/cartridge/scripts/services/salesLeadService');
    var appointmentLeadService = appointmentLeadHelper.trAtHomeCreateLeadService(requestPayLoadObject.token);
    var response = appointmentLeadService.call(appointmentPayload);
    if (response && response.ok) {
        appointmentData = response.object ? JSON.parse(response.object.text) : {};
        tryATHomeAppointmentData.appointmentData = appointmentData;
        tryATHomeAppointmentData.appointmentPayload = appointmentPayload;
        tryAtHome.debug('createHomeAppointmentDataObject - Appointment data: {0}', JSON.stringify(appointmentData));
    }
    return tryATHomeAppointmentData;
}

/**
 * Returns availability details for a given product.
 * @param {Object} productObj - Product object containing the ID.
 * @returns {Object} Availability details including stock, messages, basket info, and perpetual flag.
 */
function getProductAvailabilityDetails(productObj) {
    var currentBasket = BasketMgr.getCurrentBasket();
    var isProductPerpetual = false;
    var productID = productObj.id;
    var productAvailabilityDetails = {
        seeBagButton: false,
        goToCartUrl: dw.web.URLUtils.url('Cart-Show').toString(),
        UUID: '',
        pliProductATS: 0,
        productAvailabilityMessage: '',
        availableToSell: 0,
        isProductPerpetual: isProductPerpetual
    };
    var product = ProductMgr.getProduct(productID);
    var productAvailabilityMessage = product && product.custom && product.custom.availabilityStatus ? product.custom.availabilityStatus.displayValue : '';
    var atsModel = product.availabilityModel && product.availabilityModel.inventoryRecord && product.availabilityModel.inventoryRecord.ATS ? product.availabilityModel.inventoryRecord.ATS.value : 0;

    if (product) {
        isProductPerpetual = product && product.availabilityModel && product.availabilityModel.inventoryRecord && product.availabilityModel.inventoryRecord.perpetual ? product.availabilityModel.inventoryRecord.perpetual : isProductPerpetual;

        productAvailabilityDetails.isProductPerpetual = isProductPerpetual;
        productAvailabilityDetails.productPerpetualMaxPurchaseQty = product && product.custom && product.custom.maxPurchaseQty ? product.custom.maxPurchaseQty : 999;

        if (product.custom.coinOrBar && product.variant) {
            var availableCoinBatchCount = getProductBatchAvailability(product);
            productAvailabilityDetails.availableToSell = availableCoinBatchCount;
            productAvailabilityDetails.productAvailabilityMessage = availableCoinBatchCount > 0 ? 'Available' : 'Out of Stock';
        } else {
            productAvailabilityDetails.productAvailabilityMessage = productAvailabilityMessage;
            productAvailabilityDetails.availableToSell = atsModel && atsModel.ATS ? atsModel.ATS.value : 0;
        }
    }
    if (currentBasket && currentBasket.productLineItems) {
        for (var i = 0; i < currentBasket.productLineItems.length; i++) { // eslint-disable-line
            var pli = currentBasket.productLineItems[i]; // eslint-disable-line
            var productBatchIDs = product && product.custom && product.custom.productBatchIds ? product.custom.productBatchIds : [];
            var plitotalAvailableStock = 0;

            if (productBatchIDs.length > 0) {
                var allPLIs = currentBasket.productLineItems.toArray();
                allPLIs.forEach(function (pli) { // eslint-disable-line
                    if (productBatchIDs.includes(pli.productID)) {
                        productAvailabilityDetails.seeBagButton = true;
                        productAvailabilityDetails.UUID = pli.UUID;
                        plitotalAvailableStock += pli.quantityValue || 0;
                    }
                });
                productAvailabilityDetails.pliProductATS = plitotalAvailableStock;
            }
            if (productID === pli.productID) {
                productAvailabilityDetails.seeBagButton = true;
                productAvailabilityDetails.UUID = pli.UUID;
                productAvailabilityDetails.pliProductATS = pli.quantity.value;
                break;
            }
        }
    }
    return productAvailabilityDetails;
}

/**
 * Get the metal price by type for a product.
 * @param {*} productMetalPurirtyValue - The product MetalPurirtyValue to get the metal price for.
 * @returns {Object} - The metal price information.
 */
function getMetalPriceByType(productMetalPurirtyValue) {
    if (!empty(productMetalPurirtyValue)) {
        var metalRate = CustomObjectMgr.getCustomObject('metalRates', productMetalPurirtyValue);
        var rateINR = metalRate.custom.rate;
        var currencyCode = (typeof session !== 'undefined' && session.custom && session.custom.currencyCode) ? session.custom.currencyCode : 'INR';
        var currencyRates = feedHelpers.getAllCurrencyPriceByINR(rateINR);
        var rate;
        if (currencyCode.toLowerCase() !== 'inr') {
            rate = currencyRates && currencyRates[currencyCode.toLowerCase()] ? currencyRates[currencyCode.toLowerCase()] : rateINR;
        } else {
            rate = rateINR;
        }
        return { rate: rate, metal: productMetalPurirtyValue, currency: currencyCode };
    }
    return {};
}

/**
 * Generates available quantity options for a product based on its batch stock availability.
 *
 * For each quantity step (from `minOrderQuantity` to available stock), it generates
 * a corresponding URL that includes product options and variation attributes.
 * The quantity options are attached to the `product` object as `product.quantities`.
 *
 * @param {Object} product - The product object.
 * @param {string[]} [product.productBatchIds] - Array of related batch product IDs.
 * @param {number} [product.minOrderQuantity=1] - Minimum order quantity.
 * @param {number} [product.stepQuantity=1] - Step increment for quantity selection.
 * @param {Object[]} [product.options] - Product option selections.
 * @param {Object} [product.variationModel] - Variation model containing selected attributes.
 * @param {string} product.id - Product ID.
 * @returns {Object} The updated product object with `quantities`, `readyToOrder`, and `available` fields set.
 */
function getGoldCoinsQuantity(product) {
    var quantities = [];
    const productBatchIds = product.productBatchIds || [];
    if (productBatchIds && productBatchIds.length > 0) {
        var totalAvailableStock = 0;
        for (var i = 0; i < productBatchIds.length; i += 1) {
            var altProduct = ProductMgr.getProduct(productBatchIds[i]);
            if (altProduct && altProduct.custom.availabilityStatus && altProduct.custom.availabilityStatus.value === '1') {
                var inventory = altProduct.availabilityModel.inventoryRecord;
                if (inventory) {
                    totalAvailableStock += inventory.ATS.value || 0;
                }
            }
        }
        var minOrderQty = product.minOrderQuantity || 1;
        var stepQty = product.stepQuantity || 1;
        var baseUrl = URLUtils.url('Product-Variation', 'pid', product.id).relative().toString();
        var queryParams = {
            options: product.options || [],
            variables: product.variationModel ? product.variationModel.selectedAttributes : {}
        };

        for (let qty = minOrderQty; qty <= totalAvailableStock + 1; qty += stepQty) {
            var qtyStr = String(qty);
            queryParams.quantity = qtyStr;
            var quantityUrl = urlHelper.appendQueryParams(baseUrl, queryParams);
            quantities.push({
                value: qtyStr,
                selected: qty === minOrderQty,
                url: quantityUrl
            });
        }
    }
    return product;
}

/**
 * Returns the category names hierarchy from the given category up to root as a list.
 * @param {dw.catalog.Product} apiProduct - The starting product.
 * @param {Array} breadcrumbs - The current breadcrumbs array.
 * @returns {void}
 */
function removeL3CategoryInBreadcrumb(apiProduct, breadcrumbs) {
    var categoryNames = [];
    if (apiProduct) {
        var category = '';
        if (apiProduct.master) {
            var defaultVariant = getDefaultVariant(apiProduct);
            category = defaultVariant ? defaultVariant.primaryCategory : null;
        } else {
            category = apiProduct.primaryCategory;
        }
        while (category) {
            categoryNames.unshift(category.displayName);
            category = category.parent;
            if (category && category.ID === 'root') break;
        }
    }

    if (categoryNames.length >= 3) {
        var thirdLevelCat = categoryNames[2];
        for (var i = 0; i < breadcrumbs.length; i += 1) {
            if ((breadcrumbs[i].htmlValue && breadcrumbs[i].htmlValue === thirdLevelCat)
                || (breadcrumbs[i].displayName && breadcrumbs[i].displayName === thirdLevelCat)) {
                breadcrumbs.splice(i, 1);
                break;
            }
        }
    }
}

/**
 * Renders the Product Details Page
 * @param {Object} querystring - query string parameters
 * @param {Object} reqPageMetaData - request pageMetaData object
 * @returns {Object} contain information needed to render the product page
 */
function showProductPage(querystring, reqPageMetaData) {
    var ProductFactory = require('*/cartridge/scripts/factories/product');
    var pageMetaHelper = require('*/cartridge/scripts/helpers/pageMetaHelper');

    var params = querystring;
    var product = ProductFactory.get(params);
    var addToCartUrl = URLUtils.url('Cart-AddProduct');
    var canonicalUrl = URLUtils.abs('Product-Show', 'pid', product.id);
    var breadcrumbs = getAllBreadcrumbs(null, product.id, []).reverse();
    removeL3CategoryInBreadcrumb(product.raw, breadcrumbs);
    var template = 'product/productDetails';

    if (product.productType === 'bundle' && !product.template) {
        template = 'product/bundleDetails';
    } else if (product.productType === 'set' && !product.template) {
        template = 'product/setDetails';
    } else if (product.template) {
        template = product.template;
    }

    if (product.giftVoucher === true) {
        template = 'product/giftCardDetails';
    }

    pageMetaHelper.setPageMetaData(reqPageMetaData, product);
    pageMetaHelper.setPageMetaTags(reqPageMetaData, product);
    var schemaData = require('*/cartridge/scripts/helpers/structuredDataHelper').getProductSchema(product);

    return {
        template: template,
        product: product,
        addToCartUrl: addToCartUrl,
        resources: this.getResources(),
        breadcrumbs: breadcrumbs,
        canonicalUrl: canonicalUrl,
        schemaData: schemaData
    };
}

/**
 * Formats the request date for SAP.
 * @returns {string} formatted date in dd.MM.yyyy format
 */
function formatRequestDate() {
    var customDays = preferenceHelper.getCustomPreference('customizeOrderDeliveryDate') || 0;
    var calendar = new Calendar();
    var customDaysInt = Number(customDays) || 0;
    calendar.add(Calendar.DAY_OF_MONTH, customDaysInt);
    // Format as dd.MM.yyyy (e.g., 31.03.2025)
    let formattedDate = StringUtils.formatCalendar(calendar, 'dd.MM.yyyy');
    return formattedDate;
}

/**
 * Creates request data for SAP services based on product and form inputs.
 * @param {Object} product - apiProduct object with custom attributes
 * @param {Object} form - form data submitted by the user
 * @returns {Object} requestData - the constructed request data for SAP
 */
function createRequestData(product, form) {
    var requestData = {};
    requestData.ItemNum = '000150';
    requestData.HigherLevelItem = '000000';
    requestData.Charg = product.ID.split('_')[1] ? product.ID.split('_')[1] : product.ID; // Remove CKCJ_ or CKCPL_ prefix if exists
    requestData.Quantity = '1';
    requestData.Uom = product.custom.unitofDimension ? product.custom.unitofDimension : ''; // Unit of Measure.
    requestData.VendorNum = product.custom.vendor ? product.custom.vendor : ''; // Vendor Code.
    requestData.GrossWt = form.dwfrm_customizeOrderForm_productGrossWeight ? form.dwfrm_customizeOrderForm_productGrossWeight : product.custom.grossItemWeight ? product.custom.grossItemWeight : ''; // eslint-disable-line no-nested-ternary
    requestData.NetWt = form.dwfrm_customizeOrderForm_productNetWeight ? form.dwfrm_customizeOrderForm_productNetWeight : product.custom.netMetalWeight ? product.custom.netMetalWeight : ''; // eslint-disable-line no-nested-ternary
    requestData.DueDateType = 'Specific'; // Need to Update dynamically.
    requestData.DueDate = formatRequestDate();
    requestData.ZzpoMp = form.dwfrm_customizeOrderForm_polishType ? form.dwfrm_customizeOrderForm_polishType : '';
    requestData.ZzpoHook = form.dwfrm_customizeOrderForm_hook ? form.dwfrm_customizeOrderForm_hook : '';
    requestData.ZzpoScrew = form.dwfrm_customizeOrderForm_screw ? form.dwfrm_customizeOrderForm_screw : '';
    requestData.ZzpoClasp = form.dwfrm_customizeOrderForm_clasp ? form.dwfrm_customizeOrderForm_clasp : '';
    requestData.ZzpoFinish = form.dwfrm_customizeOrderForm_finish ? form.dwfrm_customizeOrderForm_finish : '';
    requestData.ZzpoSettp = form.dwfrm_customizeOrderForm_setting ? form.dwfrm_customizeOrderForm_setting : '';
    requestData.ZzpoLoop = form.dwfrm_customizeOrderForm_loop ? form.dwfrm_customizeOrderForm_loop : '';
    requestData.ZzpoShape = form.dwfrm_customizeOrderForm_shape ? form.dwfrm_customizeOrderForm_shape : '';
    requestData.ZzpoLenAdj = form.dwfrm_customizeOrderForm_lengthAdjustment ? form.dwfrm_customizeOrderForm_lengthAdjustment : '';
    requestData.Length = form.dwfrm_customizeOrderForm_length ? form.dwfrm_customizeOrderForm_length : '';
    requestData.ZringSize = form.dwfrm_customizeOrderForm_ringSize ? form.dwfrm_customizeOrderForm_ringSize : '';
    requestData.Zdaimeter = form.dwfrm_customizeOrderForm_diameter ? form.dwfrm_customizeOrderForm_diameter : '';
    requestData.Zheight = form.dwfrm_customizeOrderForm_height ? form.dwfrm_customizeOrderForm_height : '';
    requestData.ZbangleSize = form.dwfrm_customizeOrderForm_bangleSize ? form.dwfrm_customizeOrderForm_bangleSize : '';
    requestData.Zcommand = form.dwfrm_customizeOrderForm_requirement ? form.dwfrm_customizeOrderForm_requirement : '';
    return requestData;
}

/**
 * Updates the requestData array with stone details from the product's stoneData attribute.
 * @param {Array} requestData - The existing requestData array to update.
 * @param {Object} product - The product object containing stone data.
 * @returns {number} updated item number if there is stone data
 */
function updateStoneDetailstoRequestData(requestData, product) {
    var stoneDataArr = product.custom.stoneData ? JSON.parse(product.custom.stoneData) : null;
    const itemNum = '000150';
    var incItemNum = Number(itemNum) + 1;
    // write a loop to fetch details form stoneDataArr and push to requestData
    stoneDataArr.forEach(function (obj) {
        var stoneRequestData = {};
        stoneRequestData.ItemNum = '000' + incItemNum;
        stoneRequestData.HigherLevelItem = itemNum;
        stoneRequestData.Charg = obj.stoneBatchNumber;
        stoneRequestData.Pieces = obj.stoneNoOfPieces;
        stoneRequestData.Quantity = '1';
        stoneRequestData.Uom = obj.stoneUnits ? obj.stoneUnits : '';
        stoneRequestData.VendorNum = product.custom.vendor ? product.custom.vendor : ''; // Vendor Code.
        stoneRequestData.GrossWt = obj.stoneWeight ? obj.stoneWeight : '';
        stoneRequestData.NetWt = obj.stoneWeight ? obj.stoneWeight : '';
        stoneRequestData.DueDateType = 'Specific'; // Need to Update dynamically.
        stoneRequestData.DueDate = formatRequestDate();
        requestData.push(stoneRequestData);
        incItemNum++;
    });
    return incItemNum;
}

/**
 * Updates the requestData array with metal details from the product.
 * @param {Array} requestData - The existing requestData array to update.
 * @param {Object} product - The product object containing stone data.
 * @param {number} incItemNum - item number to update.
 * @param {Object} form - The form data submitted by the user.
 */
function updateMetalDetailstoRequestData(requestData, product, incItemNum, form) {
    const itemNum = '000150';
    var metalRequestData = {};
    var netWeight = form.dwfrm_customizeOrderForm_productNetWeight ? form.dwfrm_customizeOrderForm_productNetWeight : product.custom.netMetalWeight ? product.custom.netMetalWeight : ''; // eslint-disable-line no-nested-ternary
    metalRequestData.ItemNum = incItemNum ? '000' + incItemNum : '0000000151';
    metalRequestData.HigherLevelItem = itemNum;
    metalRequestData.Charg = product.custom.metalPurity.value;
    metalRequestData.Quantity = netWeight;
    metalRequestData.Uom = product.custom.unitofDimension ? product.custom.unitofDimension : '';
    metalRequestData.Pieces = product.custom.pieces;
    metalRequestData.VendorNum = product.custom.vendor ? product.custom.vendor : '';
    metalRequestData.GrossWt = form.dwfrm_customizeOrderForm_productGrossWeight ? form.dwfrm_customizeOrderForm_productGrossWeight : product.custom.grossItemWeight ? product.custom.grossItemWeight : ''; // eslint-disable-line no-nested-ternary
    metalRequestData.NetWt = netWeight;
    metalRequestData.DueDateType = 'Specific';
    metalRequestData.DueDate = formatRequestDate();
    requestData.push(metalRequestData);
}

/**
 * Gets the approximate price for a product based on its ID and form inputs.
 * @param {string} productId - The product ID to get the approximate price for.
 * @param {Object} form - The form data submitted by the user.
 * @returns {Object} results - The approximate price results.
 */
function getApproximatePrice(productId, form) {
    var results;
    const product = ProductMgr.getProduct(productId);
    if (product) {
        var productEntity = product && product.custom && product.custom.entity;
        var requestData = {};
        var tempCustomerId = Site.getCurrent().getCustomPreferenceValue('guestDefaultERPCustomerNo');
        requestData.items = [];
        requestData.items.push(createRequestData(product, form));
        requestData.ImKunnr = customer.authenticated && customer.profile && customer.profile.custom.erpCustomerId ? customer.profile.custom.erpCustomerId : tempCustomerId;

        var itemNr;
        if (product.custom && product.custom.stoneData && !empty(product.custom.stoneData)) {
            itemNr = updateStoneDetailstoRequestData(requestData.items, product);
        }
        updateMetalDetailstoRequestData(requestData.items, product, itemNr, form);

        // Call SAP service based on product entity type
        if (productEntity === 'CKCJ') {
            results = sapHelper.simulateMadeToOrderCkcj(requestData);
        } else {
            results = sapHelper.simulateMadeToOrderCkcpl(requestData);
        }
    } else {
        return {
            ok: false
        };
    }

    return results;
}

/**
 * Returns the appropriate suffix for a given day of the month.
 * @param {number} day - The day of the month.
 * @returns {string} The suffix for the day (e.g., "st", "nd", "rd", "th").
 */
function getDaySuffix(day) {
    if (day >= 11 && day <= 13) {
        return 'th';
    }
    switch (day % 10) {
        case 1: return 'st';
        case 2: return 'nd';
        case 3: return 'rd';
        default: return 'th';
    }
}

/**
 * Formats a delivery date by adding a specified number of days to the current date.
 * @param {number} days - Number of days to add to the current date.
 * @returns {string} Formatted delivery date in "5th August 2023" format.
 */
function formatDeliveryDate(days) {
    var deliveryCalendar = new Calendar();
    deliveryCalendar.add(Calendar.DAY_OF_MONTH, parseInt(days, 10));
    let monthYear = StringUtils.formatCalendar(deliveryCalendar, 'MMMM yyyy');
    let dayOfMonth = StringUtils.formatCalendar(deliveryCalendar, 'd');
    let daySuffix = getDaySuffix(dayOfMonth);
    let formattedDate = dayOfMonth + daySuffix + ' ' + monthYear;
    return formattedDate;
}

/**
 * Creates a price adjustment for gift wrapping for the given product line items.
 * @param {dw.order.Basket} currentBasket - The current basket.
 * @param {string} productLineItemUUID - UUID of the product line item.
 * @param {boolean} addGiftWrap - Whether to add gift wrapping.
 * @param {Object} gifterWrapDetails - Details of the gift wrap (from, to, message).
 * @returns {Object} result - Result object containing error status and message.
 */
function handleProductLineItemGiftWrap(currentBasket, productLineItemUUID, addGiftWrap, gifterWrapDetails) {
    var Transaction = require('dw/system/Transaction');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var result = { error: false, message: '' };
    // var GIFT_WRAP_ADJUSTMENT_ID = 'GIFT_WRAP_SURCHARGE';

    if (!currentBasket) {
        result.error = true;
        result.message = Resource.msg('error.no.basket', 'cart', null);
        return result;
    }

    var productLineItem = getProductLineItemByUUID(currentBasket, productLineItemUUID);
    if (!productLineItem) {
        result.error = true;
        result.message = Resource.msg('error.productlineitem.notfound', 'cart', null);
        return result;
    }
    // var priceAdjustments = productLineItem.getPriceAdjustments();
    // for (var i = 0; i < priceAdjustments.length; i += 1) {
    //     var pa = priceAdjustments[i];
    //     if (pa.promotionID === GIFT_WRAP_ADJUSTMENT_ID) {
    //         existingAdjustment = pa;
    //         break;
    //     }
    // }
    if (!productLineItem) {
        result.error = true;
        result.message = Resource.msg('error.productlineitem.notfound', 'cart', null);
        return result;
    }

    var pli = productLineItem; // local non-null alias for static-checker
    Transaction.wrap(function () {
        if (!addGiftWrap) {
            pli.custom.giftWraped = false;
            pli.custom.giftWrapFrom = '';
            pli.custom.giftWrapTo = '';
            pli.custom.giftWrapMessage = '';
            pli.setGift(false);
            result.message = Resource.msg('msg.giftwrap.removed.item', 'cart', null);
        } else if (addGiftWrap) {
            pli.custom.giftWraped = true;
            pli.custom.giftWrapFrom = gifterWrapDetails.giftWrapFrom ? gifterWrapDetails.giftWrapFrom : '';
            pli.custom.giftWrapTo = gifterWrapDetails.giftWrapTo ? gifterWrapDetails.giftWrapTo : '';
            pli.custom.giftWrapMessage = gifterWrapDetails.giftWrapMessage ? gifterWrapDetails.giftWrapMessage : '';
            pli.setGift(true);
            result.message = Resource.msg('msg.giftwrap.added.item', 'cart', null);
            result.giftwraped = true;
        }
        basketCalculationHelpers.calculateTotals(currentBasket);
    });
    return result;
}

/**
 * Creates a price adjustment for gift wrapping for the given product line items.
 * @param {dw.order.Basket} currentBasket - The current basket.
 * @param {string} productID - product ID of the product line item.
 * @param {boolean} addInscription - Whether to add inscription.
 * @param {Object} inscribedDetails - Details of the inscription (text, font, file path).
 * @returns {Object} result - Result object containing error status and message.
 */
function handleProductLineItemInscription(currentBasket, productID, addInscription, inscribedDetails) {
    var Transaction = require('dw/system/Transaction');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var result = { error: false, message: '' };
    var INSCRIPTION_ADJUSTMENT_ID = 'INSCRIPTION_SURCHARGE';
    var existingAdjustment = null;

    if (!currentBasket) {
        result.error = true;
        result.message = Resource.msg('error.no.basket', 'cart', null);
        return result;
    }

    var productLineItems = currentBasket.getProductLineItems(productID);
    var productLineItem = productLineItems && productLineItems.length > 0 ? productLineItems[0] : null;
    if (!productLineItem) {
        result.error = true;
        result.message = Resource.msg('error.productlineitem.notfound', 'cart', null);
        return result;
    }
    var priceAdjustments = productLineItem.getPriceAdjustments();
    for (var i = 0; i < priceAdjustments.length; i += 1) {
        var pa = priceAdjustments[i];
        if (pa.promotionID === INSCRIPTION_ADJUSTMENT_ID) {
            existingAdjustment = pa;
            break;
        }
    }
    Transaction.wrap(function () {
        var inscriptionCharge;
        if (!addInscription && existingAdjustment) {
            productLineItem.removePriceAdjustment(existingAdjustment);
            productLineItem.custom.inscribed = false;
            productLineItem.custom.inscribedText = '';
            productLineItem.custom.inscribedFont = '';
            productLineItem.custom.inscribedCharge = 0;
            productLineItem.custom.inscriptionINRPrice = 0;
            productLineItem.custom.inscribedImage = '';
            productLineItem.custom.inscribedImageName = '';
            productLineItem.custom.inscribedImageSize = 0;
            productLineItem.custom.totalInscribedCharge = 0;
            productLineItem.custom.inscribedGSTAmount = 0;
            result.message = Resource.msgf('msg.inscription.removed.item', 'inscription', null, productLineItem.productName);
        } else if (addInscription) {
            inscriptionCharge = inscribedDetails.inscribedCharge ? inscribedDetails.inscribedCharge : 0;
            if (existingAdjustment) {
                productLineItem.removePriceAdjustment(existingAdjustment);
            }
            let pAdj = productLineItem.createPriceAdjustment(INSCRIPTION_ADJUSTMENT_ID, new dw.campaign.AmountDiscount(-inscriptionCharge));
            pAdj.setLineItemText('Inscription Price Adjustment');
            pAdj.setTaxRate(0);
            pAdj.setTaxClassID('GST_0.0');
            pAdj.custom.adjustmentType = 'Inscription';
            pAdj.custom.externalAdjustmentId = 'Inscription_' + productLineItem.productID;

            productLineItem.custom.inscribed = true;
            productLineItem.custom.inscribedText = inscribedDetails.inscribedText ? inscribedDetails.inscribedText : '';
            productLineItem.custom.inscribedFont = inscribedDetails.inscribedFont ? inscribedDetails.inscribedFont : '';
            productLineItem.custom.inscribedCharge = inscriptionCharge;
            productLineItem.custom.inscriptionINRPrice = inscribedDetails.inscribedINRPrice ? inscribedDetails.inscribedINRPrice : 0;
            productLineItem.custom.totalInscribedCharge = inscribedDetails.totalInscribedCharge ? inscribedDetails.totalInscribedCharge : 0;
            productLineItem.custom.inscribedGSTAmount = inscribedDetails.inscribedGSTAmount ? inscribedDetails.inscribedGSTAmount : 0;
            productLineItem.custom.inscribedImage = inscribedDetails.inscribedImage ? inscribedDetails.inscribedImage : '';
            productLineItem.custom.inscribedImageName = inscribedDetails.inscribedImageName ? inscribedDetails.inscribedImageName : '';
            productLineItem.custom.inscribedImageSize = inscribedDetails.inscribedImageSize ? parseFloat(inscribedDetails.inscribedImageSize) : 0;
            result.message = Resource.msgf('msg.inscription.added.item', 'inscription', null, productLineItem.productName);
        }
        basketCalculationHelpers.calculateTotals(currentBasket);
    });
    return result;
}

/**
 * returns inscription details if already added to the product line item.
 * @param {dw.order.Basket} currentBasket - The current basket.
 * @param {string} productID - product ID of the product line item.
 * @returns {Object} result - Result object containing error status and message.
 */
function checkExistingLineItemInscription(currentBasket, productID) {
    var result = { error: false };

    if (!currentBasket) {
        result.error = true;
        result.message = Resource.msg('msg.error.no.basket', 'inscription', null);
        return result;
    }

    var productLineItems = currentBasket.getProductLineItems(productID);
    var productLineItem = productLineItems && productLineItems.length > 0 ? productLineItems[0] : null;
    if (!productLineItem) {
        result.error = true;
        result.message = Resource.msg('msg.error.productlineitem.notfound', 'inscription', null);
        return result;
    }

    result.inscribed = productLineItem.custom.inscribed;
    if (result.inscribed) {
        result.inscribedText = productLineItem.custom.inscribedText;
        result.inscribedFont = productLineItem.custom.inscribedFont;
        result.inscribedImage = productLineItem.custom.inscribedImage;
        result.inscribedImageName = productLineItem.custom.inscribedImageName;
        result.inscribedImageSize = productLineItem.custom.inscribedImageSize;
        result.inscribedCharge = productLineItem.custom.inscribedCharge;
    }

    return result;
}

/**
 * returns the product image URL for the given apiProduct.
 * @param {string} apiProduct - apiProduct object.
 * @returns {string} - productImageUrl URL of the product image.
 */
function getProductImageURL(apiProduct) {
    if (!apiProduct || typeof apiProduct.getImage !== 'function') {
        return null;
    }
    var productImageUrl = null;
    if (apiProduct && typeof apiProduct.getImage === 'function') {
        var imgObj = apiProduct.getImage && (apiProduct.getImage('hi-res') || apiProduct.getImage('large') || apiProduct.getImage('medium') || apiProduct.getImage('small'));
        if (imgObj) {
            if (imgObj.getHttpURL && typeof imgObj.getHttpURL === 'function') {
                try {
                    productImageUrl = imgObj.getHttpURL().toString();
                } catch (e) { /* continue to other fallbacks */ }
            }
            if (!productImageUrl && imgObj.getURL && typeof imgObj.getURL === 'function') {
                try {
                    productImageUrl = imgObj.getURL().toString();
                } catch (e) { /* continue to other fallbacks */ }
            }
            if (!productImageUrl && imgObj.URL && typeof imgObj.URL.toString === 'function') {
                productImageUrl = imgObj.URL.toString();
            }
            if (!productImageUrl && typeof imgObj.toString === 'function') {
                productImageUrl = imgObj.toString();
            }
        }
    }
    return productImageUrl;
}

/**
 * Populates bulk order form with customer profile data if customer is authenticated.
 * @param {dw.web.Form} bulkOrderForm - The bulk order form instance
 * @param {dw.customer.Customer} customer - The customer object
 * @returns {void}
 */
function populateBulkOrderForm(bulkOrderForm, customer) {
    if (!bulkOrderForm || !customer) {
        return;
    }

    bulkOrderForm.clear();

    if (customer.profile) {
        bulkOrderForm.firstName.value = customer.profile.firstName || '';
        bulkOrderForm.lastName.value = customer.profile.lastName || '';
        bulkOrderForm.phone.value = customer.profile.phoneHome || '';
        bulkOrderForm.email.value = customer.profile.email || '';
        bulkOrderForm.company.value = customer.profile.companyName || '';
    }
}

/**
 * Prepares breadcrumbs for product detail page.
 * @param {Array} breadcrumbs - Existing breadcrumbs array
 * @param {Object} product - Product object
 * @returns {Array} Updated breadcrumbs array
 */
function preparePDPBreadcrumbs(breadcrumbs, product) {
    breadcrumbs.unshift({
        htmlValue: Resource.msg('breadcrumbs.home', 'common', null),
        url: URLUtils.home().toString()
    });
    breadcrumbs.push({
        htmlValue: product.titleDescription || product.productName,
        url: URLUtils.url('Product-Show', 'pid', product.ID).toString()
    });

    return breadcrumbs;
}

/**
 * Checks if product is orderable based on type and currency.
 * @param {Object} product - Product object
 * @param {string} currencyCode - Current currency code
 * @returns {Object} Object with productOrderable flag and optional error message
 */
function checkProductOrderability(product, currencyCode) {
    var result = {
        productOrderable: true,
        giftVoucherCurrencyErrorMessage: null
    };

    if (product && product.giftVoucher === true && currencyCode !== 'INR') {
        result.productOrderable = false;
        result.giftVoucherCurrencyErrorMessage = Resource.msg('giftVoucher.details.subheading', 'product', null);
    }

    if (product && product.coinOrBar && product.productType === 'master') {
        result.productOrderable = false;
    }

    return result;
}

/**
 * Extracts size guide product ID from product category.
 * @param {Object} product - Product object
 * @returns {string|null} Size guide product ID or null
 */
function getSizeGuideProductId(product) {
    if (product && product.primaryCategory && product.primaryCategory.custom.sizeGuideReference) {
        var referenceData = product.primaryCategory.custom.sizeGuideReference.split(', ');
        return referenceData[0] || null;
    }
    return null;
}

/**
 * Gets wishlist status for a product.
 * @param {string} pid - Product ID
 * @param {dw.customer.Customer} customer - Customer object
 * @param {Object} req - Request object
 * @returns {boolean} True if product is in wishlist
 */
function getWishlistStatus(pid, customer, req) {
    if (!pid || !customer) {
        return false;
    }

    var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');
    var list = productListHelper.getCurrentOrNewList(customer, { type: 10 });
    var config = {
        qty: 1,
        req: req,
        type: 10
    };
    return productListHelper.itemExists(list, pid, config);
}

/**
 * Creates customer record object from customer profile.
 * @param {dw.customer.Customer} customer - Customer object
 * @returns {Object|null} Customer record with profile data or null
 */
function getCustomerRecord(customer) {
    if (!customer || !customer.profile) {
        return null;
    }

    return {
        firstName: customer.profile.firstName || null,
        lastName: customer.profile.lastName || null,
        phone: customer.profile.phoneHome || null,
        email: customer.profile.email || null
    };
}

/**
 * Parses custom product options from site preferences.
 * @param {string} preferenceValue - Comma-separated preference value
 * @returns {Array} Array of trimmed option values
 */
function parseCustomProductOptions(preferenceValue) {
    if (!preferenceValue) {
        return [];
    }

    return preferenceValue.split(',').map(function (val) {
        return val.trim();
    });
}

/**
 * Gets customization preference values for allowed attributes.
 * @param {Object} apiProduct - API Product object
 * @param {Object} product - Product view model
 * @returns {Object} Object with attribute preference values
 */
function getCustomizationPreferences(apiProduct, product) {
    var customPreferenceValue = {};

    if (!apiProduct || !product.isCustomizable) {
        return customPreferenceValue;
    }

    var allowedAttributes = preferenceHelper.getCustomPreference('customisableAttributes');
    allowedAttributes = allowedAttributes ? JSON.parse(allowedAttributes) : [];

    allowedAttributes.forEach(function (attribute) {
        var attributeValue = apiProduct.custom[attribute];
        if (!empty(attributeValue) && !empty(attributeValue.value)) {
            var preferenceExist = preferenceHelper.getCustomPreference('customProduct' + attribute + 'Options');
            if (preferenceExist) {
                customPreferenceValue[attribute] = JSON.parse(preferenceExist);
            }
        }
    });

    return customPreferenceValue;
}

/**
 * Process inventory response for a list of products
 * @param {Array} products - List of products
 * @param {Object} response - Service response
 * @returns {boolean} - True if any product is OOS
 */
function processInventoryResponse(products, response) {
    var hasOutOfStockItem = false;
    if (response && response.ok === true) {
        var allResponses = response.object ? response.object : [];

        for (var j = 0; j < products.length; j++) {
            var product = products[j];
            var cleanID = getCleanProductID(product.ID);
            var productAvailabilityMessage = product.custom.availabilityStatus ? product.custom.availabilityStatus.displayValue : '';

            var productResponses = [];
            for (var k = 0; k < allResponses.length; k++) {
                var respItem = allResponses[k];
                var respId = respItem.Charg || respItem.Matnr || respItem.charg || respItem.matnr;
                if (respId && String(respId) === String(cleanID)) {
                    productResponses.push(respItem);
                }
            }

            var totalQuantityValue = 0;
            var serviceAvailabilityMessages = '';
            if (productResponses.length > 0) {
                serviceAvailabilityMessages = productResponses[0].statusMsg ? productResponses[0].statusMsg : '';
            }

            for (var m = 0; m < productResponses.length; m++) {
                var quantityValue = (productResponses[m] && productResponses[m].quantity != null) ? productResponses[m].quantity : 0;
                totalQuantityValue += quantityValue;
            }

            if (totalQuantityValue === 0) {
                syncSFCCProductStatus(productResponses, product);
                syncOCIInventoryStatus(productResponses, product);
                return true;
            }

            var serviceAvailableCall = true;
            if (product.custom && product.custom.articleType === 'ZFAC') {
                if (serviceAvailableCall) {
                    syncSFCCInventoryStatus(productResponses, product);
                    syncOCIInventoryStatus(productResponses, product);
                }
            } else if (serviceAvailabilityMessages === productAvailabilityMessage) {
                serviceAvailableCall = false;
            } else {
                syncSFCCProductStatus(productResponses, product);
                syncOCIInventoryStatus(productResponses, product);
            }
        }
    }
    return hasOutOfStockItem;
}

/**
 * Checks inventory for all products in the basket against ERP and updates SFCC/OCI if needed.
 * @param {dw.order.Basket} currentBasket - The current basket.
 * @returns {boolean} - True if any product was found to be OOS/Sold and updated, false otherwise.
 */
function checkInventoryForCheckout(currentBasket) {
    var enableCheckoutInventoryCheck = preferenceHelper.getCustomPreference('enableLiveInventoryCheck');
    if (!enableCheckoutInventoryCheck) {
        return false;
    }

    if (!currentBasket) {
        return false;
    }

    var productLineItems = currentBasket.productLineItems;
    var ckcsProducts = [];
    var ckcjProducts = [];

    for (var i = 0; i < productLineItems.length; i++) {
        var pli = productLineItems[i];
        var product = pli.product;

        if (product && !(product.custom.paperSilver || product.custom.paperGold || product.custom.giftVoucher || pli.custom.customized || product.custom.isServiceBasedOrder)) {
            var pid = product.ID;
            if (pid.indexOf('CKCS') === 0) {
                ckcsProducts.push(product);
            } else if (pid.indexOf('CKCJ') === 0) {
                ckcjProducts.push(product);
            }
        }
    }

    var hasOOS = false;

    if (ckcsProducts.length > 0) {
        var payloadCKCS = createPayloadAvailabilityStatusAcc(ckcsProducts);
        var responseCKCS = sapHelper.getProductStatusBySiteCkcpl(payloadCKCS);
        if (responseCKCS && responseCKCS.ok === true && responseCKCS.object.empty) {
            return 'serviceResponseEmpty';
        }
        if (processInventoryResponse(ckcsProducts, responseCKCS)) {
            hasOOS = true;
        }
    }

    if (ckcjProducts.length > 0) {
        var payloadCKCJ = createPayloadAvailabilityStatusAcc(ckcjProducts);
        var responseCKCJ = sapHelper.getProductStatusBySiteCkcj(payloadCKCJ);
        if (responseCKCJ && responseCKCJ.ok === true && responseCKCJ.object.empty) {
            return 'serviceResponseEmpty';
        }
        if (processInventoryResponse(ckcjProducts, responseCKCJ)) {
            hasOOS = true;
        }
    }
    return hasOOS; //eslint-disable-line
}

/**
 * Fetches available time slots for the "Vintage Car" Try-At-Showroom flow
 * by calling the Sales Lead service.
 *
 * @param {string} tokenCreated - OAuth/access token used to initialize the service.
 * @param {Object} TimeSlotsData - Request data used to build the service payload.
 * @param {string} TimeSlotsData.selectedDate - Selected appointment date in DD/MM/YYYY format.
 * @param {string} [TimeSlotsData.customerEmail] - Customer email address (optional).
 * @param {string} [TimeSlotsData.customerPhone] - Customer phone number (optional).
 * @returns {Array|Object} An array of available time slots when successful; empty array/object on failure.
 */
function getVintagecarTimeSlotList(tokenCreated, TimeSlotsData) {
    var serviceType = preferenceHelper.getCustomPreference('vintageCarType') || 'Vintage Car';
    var timeSlotList = [];
    var requestPayload = {};
    try {
        var vintageCarTimeSlots = require('*/cartridge/scripts/services/salesLeadService');
        var AvailableTimeSlots = vintageCarTimeSlots.vintageCarTimeSlotsLeadService(tokenCreated);
        vintagecar.debug('getVintagecarTimeSlotList - Request payload: {0}', JSON.stringify(AvailableTimeSlots));
        requestPayload = {
            type: serviceType || 'Vintage Car',
            appointmentdate: reverseDate(TimeSlotsData.selectedDate) || '',
            email: TimeSlotsData.customerEmail || '',
            phone: TimeSlotsData.customerPhone || ''
        };
        var response = AvailableTimeSlots.call(requestPayload);
        if (response && response.ok) {
            timeSlotList = response.object ? JSON.parse(response.object.text) : {};
            vintagecar.debug('getVintagecarTimeSlotList - Holiday list data: {0}', JSON.stringify(timeSlotList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        vintagecar.error('getVintagecarTimeSlotList - Unexpected error occurred: {0}', errorMsg);
    }
    vintagecar.debug('getVintagecarTimeSlotList - Returning holiday list with {0} items', timeSlotList.length);
    return timeSlotList;
}

/**
 * Fetches available time slots for the "Vintage Car" Try-At-Showroom flow
 * by calling the Sales Lead service.
 *
 * @param {string} tokenCreated - OAuth/access token used to initialize the service.
 * @param {Object} TimeSlotsData - Request data used to build the service payload.
 * @param {string} TimeSlotsData.selectedDate - Selected appointment date in DD/MM/YYYY format.
 * @param {string} [TimeSlotsData.customerEmail] - Customer email address (optional).
 * @param {string} [TimeSlotsData.customerPhone] - Customer phone number (optional).
 * @returns {Array|Object} An array of available time slots when successful; empty array/object on failure.
 */
function getAstroOnlineTimeSlotList(tokenCreated, TimeSlotsData) {
    var serviceType = preferenceHelper.getCustomPreference('astroOnlineType') || 'astrologerSlot';
    var timeSlotList = [];
    var requestPayload = {};
    try {
        var AstroOnlineTimeSlots = require('*/cartridge/scripts/services/salesLeadService');
        var AvailableTimeSlots = AstroOnlineTimeSlots.astralOnlineTimeSlotsLeadService(tokenCreated);
        AstralOnline.debug('getAstroOnlineTimeSlotList - Request payload: {0}', JSON.stringify(AvailableTimeSlots));
        requestPayload = {
            astroType: serviceType || 'astrologerSlot',
            appointmentdate: reverseDate(TimeSlotsData.selectedDate) || '',
            email: TimeSlotsData.customerEmail || '',
            phone: TimeSlotsData.customerPhone || ''
        };
        var response = AvailableTimeSlots.call(requestPayload);
        if (response && response.ok) {
            timeSlotList = response.object ? JSON.parse(response.object.text) : {};
            AstralOnline.debug('getAstroOnlineTimeSlotList - Holiday list data: {0}', JSON.stringify(timeSlotList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        AstralOnline.error('getAstroOnlineTimeSlotList - Unexpected error occurred: {0}', errorMsg);
    }
    AstralOnline.debug('getAstroOnlineTimeSlotList - Returning holiday list with {0} items', timeSlotList.length);
    return timeSlotList;
}

base.checkInventoryForCheckout = checkInventoryForCheckout;
base.getCleanProductID = getCleanProductID;
base.getEnrichedStoneData = getEnrichedStoneData;
base.getMetalPriceByType = getMetalPriceByType;
base.getProductAvailabilityDetails = getProductAvailabilityDetails;
base.formatDeliveryDate = formatDeliveryDate;
base.showProductPage = showProductPage;
base.getGoldCoinsQuantity = getGoldCoinsQuantity;
base.getApproximatePrice = getApproximatePrice;
base.getDefaultVariant = getDefaultVariant;
base.getDaySuffix = getDaySuffix;
base.handleProductLineItemGiftWrap = handleProductLineItemGiftWrap;
base.handleProductLineItemInscription = handleProductLineItemInscription;
base.createPayloadAccCKCJ = createPayloadAccCKCJ;
base.getProductLineItemByUUID = getProductLineItemByUUID;
base.checkExistingLineItemInscription = checkExistingLineItemInscription;
base.syncOCIInventoryStatus = syncOCIInventoryStatus;
base.syncSFCCInventoryStatus = syncSFCCInventoryStatus;
base.syncSFCCProductStatus = syncSFCCProductStatus;
base.getProductStatusByInventory = getProductStatusByInventory;
base.formatRequestDate = formatRequestDate;
base.getProductImageURL = getProductImageURL;
base.populateBulkOrderForm = populateBulkOrderForm;
base.preparePDPBreadcrumbs = preparePDPBreadcrumbs;
base.checkProductOrderability = checkProductOrderability;
base.getSizeGuideProductId = getSizeGuideProductId;
base.getWishlistStatus = getWishlistStatus;
base.getCustomerRecord = getCustomerRecord;
base.parseCustomProductOptions = parseCustomProductOptions;
base.getCustomizationPreferences = getCustomizationPreferences;
base.getTryAtShowRoomHolidaysList = getTryAtShowRoomHolidaysList;
base.getTryAtHomeHolidaysList = getTryAtHomeHolidaysList;
base.getTryAtShowRoomTimeSlotList = getTryAtShowRoomTimeSlotList;
base.getTryAtHomeTimeSlotList = getTryAtHomeTimeSlotList;
base.createStoreAppointmentDataObject = createStoreAppointmentDataObject;
base.getRequestCatalog = getRequestCatalog;
base.createHomeAppointmentDataObject = createHomeAppointmentDataObject;
base.reverseDate = reverseDate;
base.getVintagecarTimeSlotList = getVintagecarTimeSlotList;
base.getAstroOnlineTimeSlotList = getAstroOnlineTimeSlotList;
module.exports = base;
