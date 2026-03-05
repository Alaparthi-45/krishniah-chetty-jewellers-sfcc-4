'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var Transaction = require('dw/system/Transaction');
var salesLeadService = require('*/cartridge/scripts/services/salesLeadService');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
var logger = require('dw/system/Logger');
var franchiseLogger = logger.getLogger('franchiseLogger', 'franchiseLogger');
var authTokenLogger = logger.getLogger('authTokenLogger', 'authTokenLogger');
var createLeadRequestResponseLogger = logger.getLogger('createLeadRequestResponse', 'createLeadRequestResponse');
var bulkOrderLogger = logger.getLogger('bulkOrderLogger', 'bulkOrderLogger');
var enquiryLogger = logger.getLogger('enquiryLogger', 'enquiryLogger');
var requestPriceLogger = logger.getLogger('requestPriceLogger', 'requestPriceLogger');
var createContactLeadLogger = logger.getLogger('createLeadLogger', 'createLeadLogger');
var createAstroLeadLogger = logger.getLogger('createAstroLeadLogger', 'createAstroLeadLogger');
var astrologerShowroomList = logger.getLogger('astrologerShowroomList', 'astrologerShowroomList');
var astroShowroomHolidaysList = logger.getLogger('astrogerHolidaysList', 'astrogerHolidaysList');
var jewelleryValuationLogger = logger.getLogger('jewelleryValuationLogger', 'jewelleryValuationLogger');
var jewelleryStylishLogger = logger.getLogger('jewelleryStylishLogger', 'jewelleryStylishLogger');
var jewelleryMaintananceLogger = logger.getLogger('jewelleryMaintananceLog', 'jewelleryMaintananceLog');
var createOfflineAstroLeadLogger = logger.getLogger('offlineAstroLeadLogger', 'offlineAstroLeadLogger');
var createOnlineAstroLeadLogger = logger.getLogger('onlineAstroLeadLogger', 'onlineAstroLeadLogger');
var pickUpDropLogger = logger.getLogger('pickUpDropLogger', 'pickUpDropLogger');
var earPiercingPriceLogger = logger.getLogger('earPiercingPriceLogger', 'earPiercingPriceLogger');
var earPiercingLogger = logger.getLogger('earPiercingLogger', 'earPiercingLogger');
var vintageCarLogger = logger.getLogger('vintageCarLogger', 'vintageCarLogger');
var liveVideoCallLogger = logger.getLogger('liveVideoCallLogger', 'liveVideoCallLogger');
var astrologerLogger = logger.getLogger('astrologerLogger', 'astrologerLogger');
var pickUPShowRoomTimeslot = logger.getLogger('pickUPShowRoomTimeslot', 'pickUPShowRoomTimeslot');
var currentDate = new Date();
var currentDay = ('0' + currentDate.getDate()).slice(-2);
var currentMonth = ('0' + (currentDate.getMonth() + 1)).slice(-2);
var currentYear = currentDate.getFullYear();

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
 * Generates a CRM access token using provided credentials.
 * @param {Object} CRMAuthCredentials - CRM authentication credentials.
 * @param {string} CRMAuthCredentials.crmAuthGrant_Type - OAuth grant type.
 * @param {string} CRMAuthCredentials.crmAuthclientID - Client ID for CRM.
 * @param {string} CRMAuthCredentials.crmAuthSecretKey - Client secret key for CRM.
 * @returns {string|undefined} CRM access token if successful, otherwise undefined.
 */
function generateCRMAuthToken(CRMAuthCredentials) {
    var response;
    try {
        if (!empty(CRMAuthCredentials)) {
            var generateToken = 'grant_type=' + CRMAuthCredentials.crmAuthGrant_Type + '&client_id=' + CRMAuthCredentials.crmAuthclientID + '&client_secret=' + CRMAuthCredentials.crmAuthSecretKey;
            var crmAuthToken = salesLeadService.generateAuthToken(generateToken);
            var result = crmAuthToken.call();

            if (result.status === 'OK') {
                if (result.object.statusCode === 200) {
                    response = JSON.parse(result.object.text);
                } else {
                    response = '';
                }
            } else {
                authTokenLogger.error('Error generating token: ' + result.errorMessage);
            }
            return response.access_token;
        }
    } catch (error) {
        authTokenLogger.error('Error setting cookie: ' + error.message);
    }
    return response;
}

/**
 * Creates a payload object for submitting leads to Sales Cloud.
 * Supports lead types: `RequestPrice`, `Enquiry`, and `BulkOrder`.
 * Builds customer and product details into the request payload.
 * @param {string} leadTypes - Type of lead (`RequestPrice`, `Enquiry`, `BulkOrder`).
 * @param {dw.catalog.Product} product - Product associated with the lead.
 * @param {Object} form - Raw request form data.
 * @param {boolean} isAuthenticated - Whether the customer is logged in.
 * @param {string} [customerNumber] - Customer number if authenticated.
 * @returns {Object} Payload object with:
 *  - {string} scenarioType - Lead type.
 *  - {Object} customer - Customer details (id, name, email, phone, etc.).
 *  - {Object[]} products - Array of product details (id, qty, price, currency).
 *  - {string} companyname - Company name (default `"ckc"`).
 *  - {string} sourceSystem - Source identifier (`"SFCC"`).
 */
function createPayloadLead(leadTypes, product, form, isAuthenticated, customerNumber) {
    var companyName = preferenceHelper.getCustomPreference('companyName') || 'ckc';
    var sourceSystem = preferenceHelper.getCustomPreference('sourceSystem') || 'SFCC';
    var payLoadRequest = {};
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var convertedPrice;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        convertedPrice = feedHelpers.priceByCurrency(product.priceModel.price.value, currencyCode + 'PriceBook');
    } else {
        convertedPrice = product.priceModel.price.value;
    }
    try {
        if ((leadTypes === 'RequestPrice' || leadTypes === 'Enquiry' || leadTypes === 'BulkOrder') && product) {
            payLoadRequest = {
                scenarioType: leadTypes,
                customer: {
                    customerId: form.customerId || customerNumber || '',
                    firstName: form.firstName,
                    lastName: form.lastName,
                    email: form.email,
                    phone: form.phone,
                    registered: isAuthenticated,
                    countryCode: form.countryCode || '',
                    title: form.title || form.customerTitle || ''
                },
                products: [{
                    productId: form.pid,
                    quantity: form.quantity || 1,
                    unitPrice: convertedPrice,
                    currencyCode: currencyCode
                }],
                sourceSystem: sourceSystem,
                companyname: form.company || companyName
            };
            if (leadTypes === 'BulkOrder') {
                payLoadRequest.description = form.otherDetails || '';
            }
            if (leadTypes === 'Enquiry') {
                payLoadRequest.description = form.message || '';
            }
            createLeadRequestResponseLogger.debug('Payload created for leadType: {0}, Payload: {1}', leadTypes, JSON.stringify(payLoadRequest));
            return payLoadRequest;
        }
        createLeadRequestResponseLogger.debug('Payload not created, missing product or invalid leadType: {0}', leadTypes);
        return payLoadRequest;
    } catch (error) {
        createLeadRequestResponseLogger.error('Error in createPayloadLead: {0}', error.message);
        return payLoadRequest;
    }
}

/**
 * Creates a Bulk Order lead and sends it to Salesforce.
 *
 * @param {Object} bulkOrderForm - Bulk Order form object.
 * @param {Object} form - Form data containing product/customer details.
 * @param {boolean} isAuthenticated - Whether the user is logged in.
 * @param {Object} req - SFCC request object containing current customer info.
 * @param {string} customerNumber - Customer number if available.
 * @param {string} tokenCreated - Salesforce auth token.
 * @returns {Object} Result object with status, success flag, product details, and customer info.
 */
function createBulkOrderLeadHelper(bulkOrderForm, form, isAuthenticated, req, customerNumber, tokenCreated) {
    var bulkOrderLead = preferenceHelper.getCustomPreference('bulkOrderLead');
    var customerData;
    var productDetails;
    var result;
    var successmsg;
    var product = ProductMgr.getProduct(form.pid);
    try {
        if (bulkOrderForm.valid) {
            var bulkOrderPayload = createPayloadLead(bulkOrderLead, product, form, isAuthenticated, customerNumber);
            bulkOrderLogger.debug('BulkOrder payload: {0}', JSON.stringify(bulkOrderPayload));
            if (product) {
                productDetails = {
                    netMetalWeight: product.custom.netMetalWeight || 0,
                    netMetalWeightUnits: product.custom.netMetalWeightUnits.value || 'Unknown',
                    metalPurity: product.custom.metalPurity.value ? product.custom.metalPurity.value : '',
                    name: product.name
                };
            }

            if (isAuthenticated) {
                customerData = {
                    firstName: req.currentCustomer.profile.firstName || '',
                    lastName: req.currentCustomer.profile.lastName || '',
                    email: req.currentCustomer.profile.email || '',
                    phone: req.currentCustomer.profile.phone || ''
                };
            }
            var SalesCloudServiceResult = salesLeadService.salesCloudLeadService(tokenCreated);
            result = SalesCloudServiceResult.call(bulkOrderPayload);
            bulkOrderLogger.debug('createBulkOrderLeadHelper Token Generated: {0}', JSON.stringify(tokenCreated));
            bulkOrderLogger.debug('SalesCloudServiceResult: {0}', JSON.stringify(result));
            if (result.status === 'OK') {
                successmsg = JSON.parse(result.object.text);
                if (successmsg.success) {
                    return {
                        status: result.object.statusMessage,
                        data: bulkOrderPayload.products[0],
                        isRegistered: isAuthenticated,
                        customer: customerData,
                        productDetails: productDetails,
                        successmsg: successmsg.success
                    };
                }
                return {
                    successmsg: successmsg.success
                };
            }
        }
        return {
            status: result
        };
    } catch (error) {
        bulkOrderLogger.error('Error in createPayloadLead: {0}', error.message);
        return result;
    }
}

/**
 * Creates an Enquiry lead and sends it to Salesforce.
 *
 * @param {Object} enquiryForm - Enquiry form object.
 * @param {Object} form - Form data containing product/customer details.
 * @param {boolean} isAuthenticated - Whether the user is logged in.
 * @param {string} customerNumber - Customer number if available.
 * @param {string} tokenCreated - Salesforce auth token.
 * @returns {Object} Result object with status and success flag.
 */
function createEnquiryLeadHelper(enquiryForm, form, isAuthenticated, customerNumber, tokenCreated) {
    var enquiryLead = preferenceHelper.getCustomPreference('enquiryLead');
    var result;
    var successmsg;
    var product = ProductMgr.getProduct(form.pid);
    try {
        if (enquiryForm.valid) {
            var enquirePayload = createPayloadLead(enquiryLead, product, form, isAuthenticated, customerNumber);
            enquiryLogger.debug('createEnquiryLeadHelper Token Generated: {0}', JSON.stringify(tokenCreated));
            enquiryLogger.debug('SalesCloudServiceResult: {0}', JSON.stringify(enquirePayload));
            var SalesCloudServiceResult = salesLeadService.salesCloudLeadService(tokenCreated);
            result = SalesCloudServiceResult.call(enquirePayload);
            enquiryLogger.debug('SalesCloudServiceResult: {0}', JSON.stringify(result));
            if (result.status === 'OK') {
                successmsg = JSON.parse(result.object.text);
                if (successmsg.success) {
                    return {
                        status: result.object.statusMessage,
                        success: successmsg.success
                    };
                }
                return {
                    success: successmsg.success
                };
            }
        }
        return {
            status: result
        };
    } catch (error) {
        enquiryLogger.error('Error in createPayloadLead: {0}', error.message);
        return result;
    }
}

/**
 * Creates a franchise lead by calling the franchise lead service.
 *
 * @param {Object} requestPayloadData - Franchise lead request payload.
 * @param {string} tokenCreated - Authorization token.
 * @returns {Object} Franchise lead service response.
 */
function createFranchiseRequest(requestPayloadData, tokenCreated) {
    var franchiseResponseData = {};
    var franchiseType = preferenceHelper.getCustomPreference('franchiseType') || '';
    var franchiseRequestentData = {
        requestType: franchiseType,
        title: requestPayloadData.customerTitle,
        firstName: requestPayloadData.firstName,
        lastName: requestPayloadData.lastName,
        city: requestPayloadData.city,
        email: requestPayloadData.email,
        countryCode: requestPayloadData.countryCode,
        phone: requestPayloadData.phone,
        landline: requestPayloadData.landline,
        fileName: requestPayloadData.file,
        fileURL: requestPayloadData.uploadedFileURL ? encodeURI(requestPayloadData.uploadedFileURL) : ''
    };

    franchiseLogger.debug('createFranchiseRequest Token Generated: {0}', JSON.stringify(tokenCreated));
    var appointmentLeadService = salesLeadService.franchiseCreateLeadService(tokenCreated);
    var response = appointmentLeadService.call(franchiseRequestentData);
    if (response && response.ok) {
        franchiseResponseData = response.object ? JSON.parse(response.object.text) : {};
        franchiseLogger.debug('Franchise Response-data: {0}', JSON.stringify(franchiseResponseData));
    }
    return franchiseResponseData;
}

/**
 * Creates a Request Price lead and sends it to Salesforce.
 *
 * @param {Object} priceRequestForm - Request Price form object.
 * @param {Object} form - Form data containing product/customer details.
 * @param {boolean} isAuthenticated - Whether the user is logged in.
 * @param {string} customerNumber - Customer number if available.
 * @param {string} tokenCreated - Salesforce auth token.
 * @returns {Object} Result object with status and success flag.
 */
function createRequestPriceLeadHelper(priceRequestForm, form, isAuthenticated, customerNumber, tokenCreated) {
    var requestPriceLead = preferenceHelper.getCustomPreference('requestPriceLead');
    var result;
    try {
        var product = ProductMgr.getProduct(form.pid);
        if (priceRequestForm.valid) {
            var priceRequestPayload = createPayloadLead(requestPriceLead, product, form, isAuthenticated, customerNumber);
            requestPriceLogger.debug('createRequestPriceLeadHelper Token Generated: {0}', JSON.stringify(tokenCreated));
            requestPriceLogger.debug('RequestPrice payload: {0}', JSON.stringify(priceRequestPayload));
            var SalesCloudServiceResult = salesLeadService.salesCloudLeadService(tokenCreated);
            requestPriceLogger.debug('SalesCloudServiceResultRequestPrice: {0}', JSON.stringify(result));
            result = SalesCloudServiceResult.call(priceRequestPayload);
            var successmsg;
            if (result.status === 'OK') {
                successmsg = JSON.parse(result.object.text);
                if (successmsg.success) {
                    return {
                        status: result.object.statusMessage,
                        success: successmsg.success
                    };
                }
                return {
                    success: successmsg.success
                };
            }
        }
        return {
            status: result
        };
    } catch (error) {
        requestPriceLogger.error('Error in createPayloadLead: {0}', error.message);
        return result;
    }
}

/**
 * Creates a Contact Us lead in Salesforce Sales Cloud.
 *
 * @param {Object} contactForm - Form data (firstName, lastName, email, mobile, message).
 * @param {string} tokenCreated - Auth token for Sales Cloud API.
 * @returns {{status: string, success: boolean}} - API response status and success flag.
 *
 * @example
 * createContactUSLeadHelper(formData, token);
 */
function createContactUSLeadHelper(contactForm, tokenCreated) {
    var result;
    try {
        if (!tokenCreated) {
            createContactLeadLogger.error('createContactUSLeadHelper: Missing auth token');
            return { status: 'ERROR', success: false };
        }
        var payload = {
            caseDetail: {
                title: contactForm.title || '',
                firstName: contactForm.firstName || '',
                lastName: contactForm.lastName || '',
                email: contactForm.email || '',
                countryCode: contactForm.countryCode || '',
                phone: contactForm.mobile || '',
                query: contactForm.message || ''
            }
        };
        createContactLeadLogger.debug('ContactUs Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        createContactLeadLogger.debug('ContactUs payload: {0}', JSON.stringify(payload));
        var SalesCloudServiceResult = salesLeadService.salesCloudContactUSLeadService(tokenCreated);
        result = SalesCloudServiceResult.call(payload);
        createContactLeadLogger.debug('SalesCloudServiceResult ContactUs: {0}', JSON.stringify(result));
        if (result.status === 'OK') {
            var successmsg = JSON.parse(result.object.text);
            if (successmsg.success) {
                return {
                    status: result.object.statusMessage,
                    success: successmsg.success
                };
            }
            return {
                success: successmsg.success
            };
        }
        return {
            status: result,
            success: false
        };
    } catch (e) {
        createContactLeadLogger.error('Error in createContactUSLeadHelper: {0}', String(e));
        return {
            status: 'ERROR',
            success: false
        };
    }
}

/**
 * Fetches astrologer lead details from Sales Cloud using a valid auth token.
 *
 * @param {string} tokenCreated - CRM authentication token.
 * @returns {Object} Service response with astrologer data and success status.
 */
function createAstrologerLeadHelper(tokenCreated) {
    var result;
    try {
        if (!tokenCreated) {
            createAstroLeadLogger.error('createAstologertoken: Missing auth token');
            return { status: 'ERROR', success: false };
        }
        var payload = {
            astroType: 'astrologer', // Site preference value can be used here if needed
            category: 'astrologerList' // Site preference value can be used here if needed
        };
        createAstroLeadLogger.debug('Astrologer Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        createAstroLeadLogger.debug('Astrologer payload: {0}', JSON.stringify(payload));
        var SalesCloudServiceResult = salesLeadService.salesCloudAstrologerLeadService(tokenCreated);
        result = SalesCloudServiceResult.call(payload);
        createAstroLeadLogger.debug('SalesCloudServiceResult Astrologer: {0}', JSON.stringify(result));
        if (result.status === 'OK') {
            var successmsg = JSON.parse(result.object.text);
            if (successmsg) {
                return {
                    astrologerData: successmsg,
                    success: true
                };
            }
        }
        return {
            status: result,
            success: false
        };
    } catch (e) {
        createAstroLeadLogger.error('Error in createAstrologerLeadHelper: {0}', String(e));
        return {
            status: 'ERROR',
            success: false
        };
    }
}

/**
 * Returns the state code for a given state name using site preference mapping.
 *
 * @param {string} stateName - Full state name (e.g., "Tamil Nadu").
 * @returns {string} State code if found, otherwise an empty string.
 */
function getStateCode(stateName) {
    var stateCodes = preferenceHelper.getCustomPreference('States') ? JSON.parse(preferenceHelper.getCustomPreference('States')) : '';
    // Logger.info('Raw states preference => {0}', rawPref);

    if (!stateCodes || !stateName) {
        return '';
    }
    var stateCodeMap = typeof stateCodes === 'string' ? JSON.parse(stateCodes) : stateCodes;
    var input = stateName.replace(/\s+/g, ' ').trim().toLowerCase();
    var keys = Object.keys(stateCodeMap);
    for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (key.replace(/\s+/g, ' ').trim().toLowerCase() === input) {
            return stateCodeMap[key];
        }
    }
    return '';
}

/**
 * Creates a Vintage Car appointment lead in Salesforce.
 *
 * Builds the request payload using customer and appointment details,
 * invokes the Salesforce Vintage Car lead service, and returns the response.
 *
 * @param {Object} requestPayloadData - Customer and appointment request data.
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @returns {Object} Salesforce service response object.
 */
function createVintageCarRequest(requestPayloadData, tokenCreated) {
    var vintageCarResponseData = {};

    try {
        if (!tokenCreated) {
            vintageCarLogger.error('createVintageCarRequest: Missing auth token');
            return vintageCarResponseData;
        }

        if (!requestPayloadData) {
            vintageCarLogger.error('createVintageCarRequest: Missing request payload data');
            return vintageCarResponseData;
        }
        var stateCode = getStateCode(requestPayloadData.state) || requestPayloadData.state || '';
        var vintageCarType = preferenceHelper.getCustomPreference('vintageCarType') || 'Vintage Car';
        var selectedSlot = requestPayloadData.slotInputTime || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var vintageCarRequestData = {
            serviceType: vintageCarType,
            firstName: requestPayloadData.firstName,
            lastName: requestPayloadData.lastName,
            title: requestPayloadData.salutation,
            email: requestPayloadData.email,
            streetaddress: requestPayloadData.address1 + ' ' + requestPayloadData.address2,
            city: requestPayloadData.city,
            state: stateCode,
            pinCode: requestPayloadData.pincode,
            countryCode: 'IN', // Assuming country code is always IN for India
            mobileNumber: requestPayloadData.phone,
            PhonecountryCode: requestPayloadData.countryCode,
            shareMoreDetails: requestPayloadData.optionalText,
            appointmentDate: requestPayloadData.appointmentDate,
            fromTime: fromTime,
            toTime: toTime,
            whatsapp: requestPayloadData.whatsappOption,
            Isemail: requestPayloadData.emailOption,
            SMS: requestPayloadData.textmessage
        };

        vintageCarLogger.debug('Vintage Car Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        vintageCarLogger.debug('Vintage Car Request Data: {0}', JSON.stringify(vintageCarRequestData));

        var appointmentLeadService = salesLeadService.vintageCarCreateLeadService(tokenCreated);
        var response = appointmentLeadService.call(vintageCarRequestData);

        vintageCarLogger.debug('Vintage Car Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            vintageCarResponseData = response.object ? JSON.parse(response.object.text) : {};
            vintageCarLogger.debug('Vintage Car Response-data: {0}', JSON.stringify(vintageCarResponseData));
        } else {
            vintageCarLogger.error('Vintage Car Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
    } catch (error) {
        vintageCarLogger.error('Error in createVintageCarRequest: {0}', String(error));
    }
    return vintageCarResponseData;
}

/**
 * Calls Sales Cloud service to fetch showroom list for a given astrologer.
 *
 * @param {string} tokenCreated - CRM authentication token
 * @param {string} astralStaffid - Astrologer staff ID
 * @returns {Object} Service response with astrologer data and success flag
 */
function getAstrologerShowroomList(tokenCreated, astralStaffid) {
    var result;
    try {
        if (!tokenCreated) {
            astrologerShowroomList.error('astrologerShowroomList: Missing auth token');
            return { status: 'ERROR', success: false };
        }
        var payload = {
            astroType: 'astrologer', // Site preference value can be used here if needed
            category: 'showroomlist', // Site preference value can be used here if needed
            astrologerId: astralStaffid
        };
        astrologerShowroomList.debug('AstrologerShowroomList Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        astrologerShowroomList.debug('AstrologerShowroomList payload: {0}', JSON.stringify(payload));
        var SalesCloudServiceResult = salesLeadService.salesCloudAstrologerLeadService(tokenCreated);
        result = SalesCloudServiceResult.call(payload);
        astrologerShowroomList.debug('SalesCloudServiceResult Astrologer: {0}', JSON.stringify(result));
        if (result.status === 'OK') {
            var astroShowRoomList = JSON.parse(result.object.text);
            if (astroShowRoomList) {
                return {
                    astrologerData: astroShowRoomList,
                    success: true
                };
            }
        }
        return {
            status: result,
            success: false
        };
    } catch (e) {
        astrologerShowroomList.error('Error in createAstrologerLeadHelper: {0}', String(e));
        return {
            status: 'ERROR',
            success: false
        };
    }
}

/**
 * Builds showroom details using Store data based on Sales Cloud response.
 *
 * @param {Object} SalesCloudAstroShowRoomListServiceResult - Astrologer showroom list service response
 * @returns {Array} List of mapped showroom details
 */
function getAstroShowRoomDetails(SalesCloudAstroShowRoomListServiceResult) {
    var StoreMgr = require('dw/catalog/StoreMgr');

    var showRoomDetails = [];
    var astroShowRoomDetails = [];

    try {
        if (SalesCloudAstroShowRoomListServiceResult && SalesCloudAstroShowRoomListServiceResult.astrologerData && SalesCloudAstroShowRoomListServiceResult.astrologerData.ShowroomList) {
            astroShowRoomDetails = SalesCloudAstroShowRoomListServiceResult.astrologerData.ShowroomList;

            for (var i = 0; i < astroShowRoomDetails.length; i++) {
                var showroomId = astroShowRoomDetails[i].showroomId;
                var store = StoreMgr.getStore(showroomId);

                if (store) {
                    var address = store.address1 || '';
                    if (store.address2) {
                        address += ', ' + store.address2;
                    }
                    if (store.city) {
                        address += ', ' + store.city;
                    }
                    if (store.stateCode) {
                        address += ', ' + store.stateCode;
                    }
                    if (store.postalCode) {
                        address += ', ' + store.postalCode;
                    }
                    showRoomDetails.push({
                        showroomId: showroomId,
                        showroomName: store.name,
                        showroomAddress: address,
                        showroomPhone: store.phone || '',
                        showroomImage: store.getImage().getHttpsURL(),
                        showroomEmail: store.email || ''
                    });
                }
            }
        }

        return showRoomDetails;
    } catch (e) {
        astrologerShowroomList.error('Error in getAstroShowRoomDetails: {0}', e.message);
        return showRoomDetails;
    }
}

/**
 * Calls Sales Cloud service to fetch showroom holidays for all showrooms of a given astrologer.
 *
 * @param {string} tokenCreated - CRM authentication token
 * @param {Array} getAllAstroShowroomList - Array of showroom objects with showroomId property
 * @param {string} astralStaffid - Astrologer staff ID
 * @returns {Object} Service response with combined astrologer holidays data and success flag
 */
function getAstrologerShowRoomHolidaysList(tokenCreated, getAllAstroShowroomList, astralStaffid) {
    var showroomHolidays = [];
    var combinedResults = {
        astrologerData: {},
        showroomHolidays: showroomHolidays,
        success: false
    };
    try {
        if (!tokenCreated) {
            astroShowroomHolidaysList.error('astrologerShowroomHolidaysList: Missing auth token');
            return { status: 'ERROR', success: false };
        }
        for (var i = 0; i < getAllAstroShowroomList.length; i++) {
            var showroom = getAllAstroShowroomList[i];
            var payload = {
                storeId: showroom.showroomId,
                staffId: astralStaffid
            };
            astroShowroomHolidaysList.debug('AstrologerShowroomHolidaysList Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
            astroShowroomHolidaysList.debug('AstrologerShowroomHolidaysList payload for showroom {0}: {1}', showroom.showroomId, JSON.stringify(payload));
            var SalesCloudServiceResult = salesLeadService.salesCloudAstrologerShowroomList(tokenCreated);
            var result = SalesCloudServiceResult.call(payload);
            astroShowroomHolidaysList.debug('SalesCloudServiceResult for showroom {0}: {1}', showroom.showroomId, JSON.stringify(result));
            if (result.status === 'OK') {
                var successmsg = JSON.parse(result.object.text);
                if (successmsg) {
                    // Add showroom-specific data to combined results
                    var holidayEntry = {
                        showroomId: showroom.showroomId,
                        showroomName: showroom.showroomName,
                        holidayData: successmsg
                    };
                    combinedResults.showroomHolidays.push(holidayEntry);
                    combinedResults.success = true;
                }
            } else {
                astroShowroomHolidaysList.error('Service call failed for showroom {0}: {1}', showroom.showroomId, result.errorMessage || result.status);
            }
        }
        if (combinedResults.success) {
            return combinedResults;
        }
        return {
            status: 'ERROR',
            success: false,
            message: 'No successful service calls for any showrooms'
        };
    } catch (e) {
        astroShowroomHolidaysList.error('Error in getAstrologerShowRoomHolidaysList: {0}', String(e));
        return combinedResults;
    }
}

/**
 * Creates a Jewelry Valuation appointment lead in Salesforce.
 *
 * Builds the request payload from customer and appointment details,
 * calls the Jewelry Appointment lead service, and returns the response.
 *
 * @param {Object} requestPayloadData - Jewelry appointment request data.
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @returns {Object} Salesforce service response object.
 */
function createJewelryAppointmentLead(requestPayloadData, tokenCreated) {
    var jewelleryValuationResponseData = {};

    try {
        if (!tokenCreated) {
            jewelleryValuationLogger.error('createJewelryAppointmentLead: Missing auth token');
            return jewelleryValuationResponseData;
        }

        if (!requestPayloadData) {
            jewelleryValuationLogger.error('createJewelryAppointmentLead: Missing request payload data');
            return jewelleryValuationResponseData;
        }
        var jewelleryValuationType = preferenceHelper.getCustomPreference('jewelleryValuationType') || 'Jewellery Valuation';
        var selectedSlot = requestPayloadData.slotInputTime || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var jewelleryRequestData = {
            serviceType: jewelleryValuationType,
            firstName: requestPayloadData.firstName,
            lastName: requestPayloadData.lastName,
            title: requestPayloadData.salutation,
            email: requestPayloadData.email,
            mobileNumber: requestPayloadData.phone,
            PhonecountryCode: requestPayloadData.countryCode,
            valuationPurpose: requestPayloadData.dropdownTitle, // Default purpose for vintage car service
            appointmentDate: requestPayloadData.datepickerInput,
            fromTime: fromTime,
            toTime: toTime,
            showroomId: requestPayloadData.storeID,
            whatsapp: requestPayloadData.whatsappOption,
            Isemail: requestPayloadData.emailOption,
            SMS: requestPayloadData.textmessage
        };

        jewelleryValuationLogger.debug('Jewelry Appointment Request Data: {0}', JSON.stringify(jewelleryRequestData));
        jewelleryValuationLogger.debug('Jewelry Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        var appointmentLeadService = salesLeadService.jewelryAppointmentCreateLeadService(tokenCreated);
        var response = appointmentLeadService.call(jewelleryRequestData);

        jewelleryValuationLogger.debug('Jewelry Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            jewelleryValuationResponseData = response.object ? JSON.parse(response.object.text) : {};
            jewelleryValuationLogger.debug('Jewelry Appointment Response-data: {0}', JSON.stringify(jewelleryValuationResponseData));
        } else {
            jewelleryValuationLogger.error('Jewelry Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
    } catch (error) {
        jewelleryValuationLogger.error('Error in createJewelryAppointmentLead: {0}', String(error));
    }
    return jewelleryValuationResponseData;
}

/**
 * Creates a Jewelry Stylist appointment lead in Salesforce.
 *
 * Builds the request payload from customer and appointment details,
 * calls the Jewelry Stylist appointment lead service, and returns the response.
 *
 * @param {Object} requestPayloadData - Jewelry stylist appointment request data.
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @returns {Object} Salesforce service response object.
 */
function createJewelryStylishAppointmentLead(requestPayloadData, tokenCreated) {
    var jewelleryStylishResponseData = {};

    try {
        if (!tokenCreated) {
            jewelleryStylishLogger.error('createJewelryAppointmentLead: Missing auth token');
            return jewelleryStylishResponseData;
        }

        if (!requestPayloadData) {
            jewelleryStylishLogger.error('createJewelryAppointmentLead: Missing request payload data');
            return jewelleryStylishResponseData;
        }
        var jewelleryStylishType = preferenceHelper.getCustomPreference('jewelleryStylishType') || 'Jewellery Stylist';
        var selectedSlot = requestPayloadData.slotInputTime || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var jewelleryRequestData = {
            serviceType: jewelleryStylishType,
            firstName: requestPayloadData.firstName,
            lastName: requestPayloadData.lastName,
            title: requestPayloadData.salutation,
            email: requestPayloadData.email,
            mobileNumber: requestPayloadData.phone,
            PhonecountryCode: requestPayloadData.countryCode,
            appointmentDate: requestPayloadData.datepickerInput,
            fromTime: fromTime,
            toTime: toTime,
            showroomId: requestPayloadData.storeID,
            whatsapp: requestPayloadData.whatsappOption,
            Isemail: requestPayloadData.emailOption,
            SMS: requestPayloadData.textmessage
        };

        jewelleryStylishLogger.debug('Jewelry Appointment request token: {0}', JSON.stringify(tokenCreated));
        jewelleryStylishLogger.debug('Jewelry Appointment Request Data: {0}', JSON.stringify(jewelleryRequestData));

        var appointmentLeadService = salesLeadService.jewelryStylishAppointmentCreateLeadService(tokenCreated);
        var response = appointmentLeadService.call(jewelleryRequestData);

        jewelleryStylishLogger.debug('Jewelry Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            jewelleryStylishResponseData = response.object ? JSON.parse(response.object.text) : {};
            jewelleryStylishLogger.debug('Jewelry Appointment Response-data: {0}', JSON.stringify(jewelleryStylishResponseData));
        } else {
            jewelleryStylishLogger.error('Jewelry Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
    } catch (error) {
        jewelleryStylishLogger.error('Error in createJewelryAppointmentLead: {0}', String(error));
    }
    return jewelleryStylishResponseData;
}

/**
 * Creates a Jewelry Maintenance appointment lead in Salesforce.
 *
 * Builds the request payload using customer and appointment details,
 * invokes the Jewelry Maintenance appointment service, and returns the response.
 *
 * @param {Object} requestPayloadData - Jewelry maintenance appointment request data.
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @returns {Object} Salesforce service response object.
 */
function createJewelryMaintananceAppointmentLead(requestPayloadData, tokenCreated) {
    var jewelleryMaintananceResponseData = {};

    try {
        if (!tokenCreated) {
            jewelleryMaintananceLogger.error('createJewelryAppointmentLead: Missing auth token');
            return jewelleryMaintananceResponseData;
        }

        if (!requestPayloadData) {
            jewelleryMaintananceLogger.error('createJewelryAppointmentLead: Missing request payload data');
            return jewelleryMaintananceResponseData;
        }
        var jewelleryStylishType = preferenceHelper.getCustomPreference('jewellerymaintainceType') || 'Jewellery Maintenance';
        var selectedSlot = requestPayloadData.slotInputTime || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var jewelleryRequestData = {
            serviceType: jewelleryStylishType,
            firstName: requestPayloadData.firstName,
            lastName: requestPayloadData.lastName,
            title: requestPayloadData.salutation,
            email: requestPayloadData.email,
            mobileNumber: requestPayloadData.phone,
            PhonecountryCode: requestPayloadData.countryCode,
            appointmentDate: requestPayloadData.datepickerInput,
            fromTime: fromTime,
            toTime: toTime,
            showroomId: requestPayloadData.storeID,
            whatsapp: requestPayloadData.whatsappOption,
            Isemail: requestPayloadData.emailOption,
            SMS: requestPayloadData.textmessage
        };
        jewelleryMaintananceLogger.debug('Jewelry Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        jewelleryMaintananceLogger.debug('Jewelry Appointment Request Data: {0}', JSON.stringify(jewelleryRequestData));

        var appointmentLeadService = salesLeadService.jewelryMaintananceAppointmentCreateLeadService(tokenCreated);
        var response = appointmentLeadService.call(jewelleryRequestData);

        jewelleryMaintananceLogger.debug('Jewelry Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            jewelleryMaintananceResponseData = response.object ? JSON.parse(response.object.text) : {};
            jewelleryMaintananceLogger.debug('Jewelry Appointment Response-data: {0}', JSON.stringify(jewelleryMaintananceResponseData));
        } else {
            jewelleryMaintananceLogger.error('Jewelry Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
    } catch (error) {
        jewelleryMaintananceLogger.error('Error in createJewelryAppointmentLead: {0}', String(error));
    }
    return jewelleryMaintananceResponseData;
}

/**
 * Creates an offline astrologer appointment lead in Salesforce.
 *
 * Builds the offline astrologer payload using appointment details,
 * invokes the Salesforce astrologer lead service, and returns the result.
 *
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @param {Object} offlinedetails - Offline astrologer appointment details.
 * @returns {Object} Result object containing astrologer data and success status.
 */
function createOfflineAstrologerLeadHelper(tokenCreated, offlinedetails) {
    var result;
    try {
        if (!tokenCreated) {
            createOfflineAstroLeadLogger.error('createAstologertoken: Missing auth token');
            return { status: 'ERROR', success: false };
        }
        var selectedSlot = offlinedetails.slot || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var payload = {
            astroType: 'offline', // Site preference value can be used here if needed
            showroomId: offlinedetails.store || '',
            appointmentDate: offlinedetails.date || '',
            fromTime: fromTime,
            toTime: toTime
        };
        createOfflineAstroLeadLogger.debug('Astro Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        createOfflineAstroLeadLogger.debug('Astrologer payload: {0}', JSON.stringify(payload));
        var SalesCloudServiceResult = salesLeadService.salesCloudAstrologerLeadService(tokenCreated);
        result = SalesCloudServiceResult.call(payload);
        createOfflineAstroLeadLogger.debug('SalesCloudServiceResult AstrologerOffline: {0}', JSON.stringify(result));
        if (result.status === 'OK') {
            var successmsg = JSON.parse(result.object.text);
            if (successmsg) {
                return {
                    astrologerData: successmsg,
                    success: true
                };
            }
        }
        return {
            status: result,
            success: false
        };
    } catch (e) {
        createOfflineAstroLeadLogger.error('Error in createOfflineAstrologerLeadHelper: {0}', String(e));
        return {
            status: 'ERROR',
            success: false
        };
    }
}

/** * Creates an online astrologer appointment lead in Salesforce.
 *
 * Builds the online astrologer payload using appointment details,
 * invokes the Salesforce astrologer lead service, and returns the result.
 *
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @param {Object} onlineDetails - Online astrologer appointment details.
 * @returns {Object} Result object containing astrologer data and success status.
 */
function createOnlineAstrologerLeadHelper(tokenCreated, onlineDetails) {
    var result;
    try {
        if (!tokenCreated) {
            createOnlineAstroLeadLogger.error('createAstologertoken: Missing auth token');
            return { status: 'ERROR', success: false };
        }
        var selectedSlot = onlineDetails.slot || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var payload = {
            astroType: 'availableastrologers', // Site preference value can be used here if needed
            appointmentDate: onlineDetails.date || '',
            fromTime: fromTime,
            toTime: toTime
        };
        createOnlineAstroLeadLogger.debug('Astro Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        createOnlineAstroLeadLogger.debug('Astrologer payload: {0}', JSON.stringify(payload));
        var SalesCloudServiceResult = salesLeadService.salesCloudOnlineAstrologerLeadService(tokenCreated);
        result = SalesCloudServiceResult.call(payload);
        createOnlineAstroLeadLogger.debug('SalesCloudServiceResult AstrologerOnline: {0}', JSON.stringify(result));
        if (result.status === 'OK') {
            var successmsg = JSON.parse(result.object.text);
            if (successmsg) {
                return {
                    astrologerData: successmsg,
                    success: true
                };
            }
        }
        return {
            status: result,
            success: false
        };
    } catch (e) {
        createOnlineAstroLeadLogger.error('Error in createOnlineAstrologerLeadHelper: {0}', String(e));
        return {
            status: 'ERROR',
            success: false
        };
    }
}

/** * Creates an online astrologer appointment lead in Salesforce.
 * Builds the pick-up and drop payload using appointment details,
 * invokes the Salesforce pick-up and drop lead service, and returns the result.
 * @param {Object} requestPayloadData - Pick-up and drop appointment details.
 * @returns {Object} Result object containing pick-up and drop data and success status.
 */
function pickUpDropPayload(requestPayloadData) {
    var pickUpAddress = requestPayloadData.address1 + ' ' + requestPayloadData.address2;
    var dropAddress = requestPayloadData.upadateaddress1 + ' ' + requestPayloadData.upadateaddress2 + ' ' + requestPayloadData.upadatecity + '-' + requestPayloadData.upadatepinCode;
    var pickUpDropType = preferenceHelper.getCustomPreference('pickUpDropType') || 'Pick and Drop';
    var selectedSlot = requestPayloadData.appointmentTime || '';
    var timeSlots = selectedSlot.split('-');
    var fromTime = timeSlots[0];
    var toTime = timeSlots[1];
    var pickUpDropRequestData = {
        serviceType: pickUpDropType,
        firstName: requestPayloadData.firstName,
        lastName: requestPayloadData.lastName,
        title: requestPayloadData.salutation,
        email: requestPayloadData.email,
        mobileNumber: requestPayloadData.phone,
        PhonecountryCode: requestPayloadData.countrycode,
        consentApproved: requestPayloadData.termsAccepted,
        pickupstreet: requestPayloadData.addedpickupaddress ? requestPayloadData.addedpickupaddress : pickUpAddress,
        pickupcity: requestPayloadData.city,
        pickuppinCode: requestPayloadData.pinCode,
        appointmentDate: requestPayloadData.appointmentDate || '',
        fromTime: fromTime,
        toTime: toTime,
        showroomId: requestPayloadData.storeID,
        whatsapp: requestPayloadData.whatsappOption,
        Isemail: requestPayloadData.emailOption,
        SMS: requestPayloadData.textmessage,

        dropstreet: requestPayloadData.pickupconfirmation ? pickUpAddress : requestPayloadData.addeddropaddress ? requestPayloadData.addeddropaddress : dropAddress, //eslint-disable-line
        dropcity: requestPayloadData.pickupconfirmation ? requestPayloadData.city : requestPayloadData.updatedcity,
        droppinCode: requestPayloadData.pickupconfirmation ? requestPayloadData.pinCode : requestPayloadData.updatedpinCode
    };
    return pickUpDropRequestData;
}

/** * Creates a pick-up and drop appointment lead in Salesforce.
 * Builds the pick-up and drop payload using appointment details,
 * invokes the Salesforce pick-up and drop lead service, and returns the result.
 * @param {Object} requestPayloadData - Pick-up and drop appointment details.
 * @returns {Object} Result object containing pick-up and drop data and success status.
 */
function pickUpPayload(requestPayloadData) {
    var address = requestPayloadData.address1 + requestPayloadData.address2;
    var pickUpDropType = preferenceHelper.getCustomPreference('pickUpDropType') || 'Pick and Drop';
    var selectedSlot = requestPayloadData.appointmentTime || '';
    var timeSlots = selectedSlot.split('-');
    var fromTime = timeSlots[0];
    var toTime = timeSlots[1];
    var pickUpRequestData = {
        serviceType: pickUpDropType,
        firstName: requestPayloadData.firstName,
        lastName: requestPayloadData.lastName,
        title: requestPayloadData.salutation,
        email: requestPayloadData.email,
        mobileNumber: requestPayloadData.phone,
        PhonecountryCode: requestPayloadData.countrycode,
        consentApproved: requestPayloadData.termsAccepted,
        pickupstreet: requestPayloadData.addedpickupaddress ? requestPayloadData.addedpickupaddress : address,
        pickupcity: requestPayloadData.city,
        pickuppinCode: requestPayloadData.pinCode,
        appointmentDate: requestPayloadData.appointmentDate || '',
        fromTime: fromTime,
        toTime: toTime,
        showroomId: requestPayloadData.storeID,
        whatsapp: requestPayloadData.whatsappOption,
        Isemail: requestPayloadData.emailOption,
        SMS: requestPayloadData.textmessage,
        dropstreet: '',
        dropcity: '',
        droppinCode: ''
    };
    return pickUpRequestData;
}

/** * Creates a drop-only appointment lead in Salesforce.
 * Builds the drop-only payload using appointment details,
 * invokes the Salesforce drop-only lead service, and returns the result.
 * @param {Object} requestPayloadData - Drop-only appointment details.
 * @returns {Object} Result object containing drop-only data and success status.
 */
function dropPayload(requestPayloadData) {
    var address = requestPayloadData.address1 + requestPayloadData.address2;
    var pickUpDropType = preferenceHelper.getCustomPreference('pickUpDropType') || 'Pick and Drop';
    var selectedSlot = requestPayloadData.appointmentTime || '';
    var timeSlots = selectedSlot.split('-');
    var fromTime = timeSlots[0];
    var toTime = timeSlots[1];
    var dropRequestData = {
        serviceType: pickUpDropType,
        firstName: requestPayloadData.firstName,
        lastName: requestPayloadData.lastName,
        title: requestPayloadData.salutation,
        email: requestPayloadData.email,
        mobileNumber: requestPayloadData.phone,
        PhonecountryCode: requestPayloadData.countrycode,
        consentApproved: requestPayloadData.termsAccepted,
        pickupstreet: '',
        pickupcity: '',
        pickuppinCode: '',
        appointmentDate: requestPayloadData.appointmentDate || '',
        fromTime: fromTime,
        toTime: toTime,
        showroomId: requestPayloadData.storeID,
        whatsapp: requestPayloadData.whatsappOption,
        Isemail: requestPayloadData.emailOption,
        SMS: requestPayloadData.textmessage,
        dropstreet: requestPayloadData.addeddropaddress ? requestPayloadData.addeddropaddress : address,
        dropcity: requestPayloadData.city,
        droppinCode: requestPayloadData.pinCode
    };
    return dropRequestData;
}
/**
 * Creates a Pick-Up and Drop appointment lead in Salesforce.
 * Builds the request payload from customer and appointment details,
 * calls the Pick-Up and Drop appointment lead service, and returns the response.
 * @param {Object} requestPayloadData - Pick-Up and Drop appointment request data.
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @returns {Object} Salesforce service response object.
 */
function createPickUPDropAppointmentLead(requestPayloadData, tokenCreated) {
    var pickUpDropResponseData = {};

    var appointmentLeadService;
    var response;
    try {
        if (!tokenCreated) {
            jewelleryMaintananceLogger.error('createJewelryAppointmentLead: Missing auth token');
            return pickUpDropResponseData;
        }

        if (!requestPayloadData) {
            pickUpDropLogger.error('createPickUPDropAppointmentLead: Missing request payload data');
            return pickUpDropResponseData;
        }
        var requestPayload;
        var rideoptionselected = requestPayloadData.rideoptionselected;
        if (rideoptionselected === 'drop') {
            requestPayload = dropPayload(requestPayloadData);
        } else if (rideoptionselected === 'pickup') {
            requestPayload = pickUpPayload(requestPayloadData);
        } else {
            requestPayload = pickUpDropPayload(requestPayloadData);
        }
        pickUpDropLogger.debug('Pickup and Drop Appointment Request Data: {0}', JSON.stringify(requestPayload));

        if (tokenCreated) {
            pickUpDropLogger.debug('Pickup and Drop Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
            appointmentLeadService = salesLeadService.pickUpDropAppointmentCreateLeadService(tokenCreated);
            response = appointmentLeadService.call(requestPayload);
        }

        pickUpDropLogger.debug('Pickup and Drop Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            pickUpDropResponseData = response.object ? JSON.parse(response.object.text) : {};
            pickUpDropLogger.debug('Pickup and Drop Appointment Response-data: {0}', JSON.stringify(pickUpDropResponseData));
        } else {
            pickUpDropLogger.error('Pickup and Drop Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
    } catch (error) {
        pickUpDropLogger.error('Error in createPickUPDropAppointmentLead: {0}', String(error));
    }
    return pickUpDropResponseData;
}

/** Fetches ear piercing price list from Sales Cloud using a valid auth token.
 *
 * @param {string} tokenCreated - CRM authentication token.
 * @returns {Object} Price list data.
 */
function getEarPiercingPriceList(tokenCreated) {
    var earPiercingPriceList;
    try {
        earPiercingPriceLogger.debug('getEarPiercingPriceList - Price token generation: {0}', JSON.stringify(tokenCreated));
        var earPiercingPrice = salesLeadService.earPiercingPriceLeadService(tokenCreated);
        earPiercingPriceLogger.debug('getEarPiercingPriceList - Request payload: {0}', JSON.stringify(earPiercingPrice));
        var response = earPiercingPrice.call();
        if (response && response.ok) {
            earPiercingPriceList = response.object ? JSON.parse(response.object.text) : {};
            earPiercingPriceLogger.debug('getEarPiercingPriceList - Price list data: {0}', JSON.stringify(earPiercingPriceList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        earPiercingPriceLogger.error('getEarPiercingPriceList - Unexpected error occurred: {0}', errorMsg);
    }
    earPiercingPriceLogger.debug('getEarPiercingPriceList - Returning price list with {0} items', earPiercingPriceList.length);
    return earPiercingPriceList;
}

/**
 * Creates an Ear Piercing appointment lead in Sales Cloud.
 *
 * This method prepares the appointment, customer, time slot, payment,
 * and order-related details, and invokes the Ear Piercing Appointment
 * Lead service to create a lead in CRM.
 *
 * @param {string} tokenCreated - Authorization token required to call the Sales Cloud service.
 * @param {Object} requestPayloadData - Request payload containing customer and appointment details.
 * @param {dw.order.PaymentInstrument} paymentInstrument - Payment instrument holding Razorpay transaction details.
 * @param {dw.order.Order} order - Order object used to extract net, tax, and gross amounts.
 *
 * @returns {Object} earPiercingResponseData - Response object returned from the Ear Piercing lead service.
 */
function createEarPiercingLead(tokenCreated, requestPayloadData, paymentInstrument, order) {
    var earPiercingResponseData = {};
    var customerID = customer && customer.authenticated && customer.profile ? customer.profile.custom.erpCustomerId : '';
    try {
        if (!tokenCreated) {
            earPiercingLogger.error('createEarPiercingLead: Missing auth token');
            return earPiercingResponseData;
        }

        if (!requestPayloadData) {
            earPiercingLogger.error('createEarPiercingLead: Missing request payload data');
            return earPiercingResponseData;
        }
        var earPiercingType = preferenceHelper.getCustomPreference('earPiercingType') || 'Ear Piercing & Nose Piercing';
        var selectedSlot = requestPayloadData.piercingTime.trim() || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var orderAmount = {
            totalNetAmount: order.totalNetPrice ? order.totalNetPrice.valueOrNull : 0,
            totalTaxAmount: order.totalTax ? order.totalTax.valueOrNull : 0,
            totalPaidAmount: order.totalGrossPrice ? order.totalGrossPrice.valueOrNull : 0

        };
        // Extract payment details from paymentInstrument
        var paymentDetails = {};
        if (paymentInstrument) {
            paymentDetails = {
                paymentStatus: paymentInstrument.custom.razorpayTransactionStatus === 'captured' ? 'Paid' : 'Failed',
                transactionId: paymentInstrument.custom.razorPayPaymentId || 'TXN-987654321',
                razorPayOrderNo: paymentInstrument.custom.razorPayOrderNo || '',
                paymentMethod: paymentInstrument.custom.razorpayMethod || 'RAZORPAY'
            };
        } else {
            // Fallback values if paymentInstrument is not provided
            paymentDetails = {
                paymentStatus: 'Paid',
                transactionId: 'TXN-987654321',
                razorPayOrderNo: '',
                paymentMethod: 'RAZORPAY'
            };
        }
        var earPiercingRequestData = {
            serviceType: earPiercingType,
            customerId: requestPayloadData.customerId,
            firstName: requestPayloadData.firstName,
            lastName: requestPayloadData.lastName,
            title: requestPayloadData.salutation,
            email: requestPayloadData.email,
            mobileNumber: requestPayloadData.phone,
            PhonecountryCode: requestPayloadData.countryCode ? requestPayloadData.countryCode : '+91',
            age: requestPayloadData.age,
            piercingType: requestPayloadData.piercingType,
            consentApproved: requestPayloadData.termandconditionAccepted,
            shareMoreDetails: requestPayloadData.experience || '',
            month: requestPayloadData.month || '',
            appointmentDate: requestPayloadData.piercingDate || '',
            fromTime: fromTime,
            toTime: toTime,
            orderId: order.currentOrderNo || '',
            showroomId: requestPayloadData.storeID,
            paymentStatus: paymentDetails.paymentStatus,
            transactionId: paymentDetails.transactionId,
            razorPayOrderNo: paymentDetails.razorPayOrderNo,
            paymentMethod: paymentDetails.paymentMethod,
            amountPaid: orderAmount.totalPaidAmount,
            netAmount: orderAmount.totalNetAmount,
            totalAmount: orderAmount.totalPaidAmount,
            GST: orderAmount.totalTaxAmount,
            whatsapp: requestPayloadData.whatsappOption,
            Isemail: requestPayloadData.emailOption,
            SMS: requestPayloadData.textmessage
        };
        earPiercingLogger.debug('Ear Piercing Appointment Request Data: {0}', JSON.stringify(earPiercingRequestData));
        earPiercingLogger.debug('Ear Piercing Token Generated: {0}', JSON.stringify(tokenCreated));

        var appointmentLeadService = salesLeadService.earPiercingAppointmentCreateLeadService(tokenCreated);
        var response = appointmentLeadService.call(earPiercingRequestData);

        earPiercingLogger.debug('Ear Piercing Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            earPiercingResponseData = response.object ? JSON.parse(response.object.text) : {};
            earPiercingLogger.debug('Ear Piercing Appointment Response-data: {0}', JSON.stringify(earPiercingResponseData));
        } else {
            earPiercingLogger.error('Ear Piercing Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
        // Update line items with payment and response details
        Transaction.wrap(function () {
            var productLineItems = order.getAllProductLineItems();
            var iter = productLineItems.iterator();
            while (iter.hasNext()) {
                var lineItem = iter.next();
                lineItem.custom.serviceRequestPayload = JSON.stringify(earPiercingRequestData) || {};
                lineItem.custom.serviceResponsePayload = JSON.stringify(earPiercingResponseData) || {};
                var serviceDetails = {
                    serviceType: earPiercingType,
                    customerID: customerID,
                    transactionStatus: paymentDetails.paymentStatus,
                    transactionID: paymentDetails.transactionId,
                    razorPayOrderNo: paymentDetails.razorPayOrderNo,
                    paymentMethod: paymentDetails.paymentMethod,
                    amountPaid: orderAmount.totalPaidAmount,
                    netAmount: orderAmount.totalNetAmount,
                    totalAmount: orderAmount.totalPaidAmount,
                    gst: orderAmount.totalTaxAmount,
                    billingDate: currentDay + '.' + currentMonth + '.' + currentYear
                };
                lineItem.custom.serviceDetails = JSON.stringify(serviceDetails) || {};
            }
        });
    } catch (error) {
        earPiercingLogger.error('Error in createEarPiercingLead: {0}', String(error));
    }
    return earPiercingResponseData;
}

/**
 * Creates an Astrologer (Astral) appointment lead in Sales Cloud.
 *
 * This method constructs the astrologer appointment payload using
 * customer details, birth information, selected time slot, payment,
 * and order details, and invokes the Astrologer Appointment Lead
 * service to create a lead in CRM.
 *
 * @param {string} tokenCreated - Authorization token required to invoke the Sales Cloud service.
 * @param {Object} requestPayloadData - Payload containing customer, birth, and appointment details.
 * @param {dw.order.PaymentInstrument} paymentInstrument - Payment instrument with Razorpay transaction details.
 * @param {dw.order.Order} order - Order object used to derive net, tax, and gross amounts.
 *
 * @returns {Object} astrologerResponseData - Response object returned from the Astrologer lead service.
 */
function createAstralAppointmentLead(tokenCreated, requestPayloadData, paymentInstrument, order) {
    var astrologerResponseData = {};
    var customerID = customer && customer.authenticated && customer.profile ? customer.profile.custom.erpCustomerId : '';
    try {
        if (!tokenCreated) {
            astrologerLogger.error('createEarPiercingLead: Missing auth token');
            return astrologerResponseData;
        }

        if (!requestPayloadData) {
            astrologerLogger.error('createEarPiercingLead: Missing request payload data');
            return astrologerResponseData;
        }
        var astrologerType = preferenceHelper.getCustomPreference('astrologerType') || 'Astro';
        var selectedSlot = requestPayloadData.selectedSlot || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var orderAmount = {
            totalNetAmount: order.totalNetPrice ? order.totalNetPrice.valueOrNull : 0,
            totalTaxAmount: order.totalTax ? order.totalTax.valueOrNull : 0,
            totalPaidAmount: order.totalGrossPrice ? order.totalGrossPrice.valueOrNull : 0

        };
        // Extract payment details from paymentInstrument
        var paymentDetails = {};
        if (paymentInstrument) {
            paymentDetails = {
                paymentStatus: paymentInstrument.custom.razorpayTransactionStatus === 'captured' ? 'Paid' : 'Failed',
                transactionId: paymentInstrument.custom.razorPayPaymentId || 'TXN-987654321',
                razorPayOrderNo: paymentInstrument.custom.razorPayOrderNo || '',
                paymentMethod: paymentInstrument.custom.razorpayMethod || 'RAZORPAY'
            };
        } else {
            // Fallback values if paymentInstrument is not provided
            paymentDetails = {
                paymentStatus: 'Paid',
                transactionId: 'TXN-987654321',
                razorPayOrderNo: '',
                paymentMethod: 'RAZORPAY'
            };
        }
        var fileUrlArray = [];
        if (requestPayloadData.fileURL) {
            if (Array.isArray(requestPayloadData.fileURL)) {
                for (var urlIndex = 0; urlIndex < requestPayloadData.fileURL.length; urlIndex++) {
                    var singleUrl = requestPayloadData.fileURL[urlIndex] ? String(requestPayloadData.fileURL[urlIndex]).trim() : '';
                    if (singleUrl) {
                        fileUrlArray.push(encodeURI(singleUrl));
                    }
                }
            } else {
                var rawFileURL = String(requestPayloadData.fileURL);
                var fileUrlParts = rawFileURL.split(',');
                for (var partIndex = 0; partIndex < fileUrlParts.length; partIndex++) {
                    var urlPart = fileUrlParts[partIndex] ? fileUrlParts[partIndex].trim() : '';
                    if (urlPart) {
                        fileUrlArray.push(encodeURI(urlPart));
                    }
                }
            }
        }
        var astrologerRequestData = {
            serviceType: astrologerType,
            customerId: requestPayloadData.customerId,
            firstName: requestPayloadData.firstName,
            lastName: requestPayloadData.lastName,
            title: requestPayloadData.salutation,
            email: requestPayloadData.email,
            mobileNumber: requestPayloadData.phone,
            PhonecountryCode: requestPayloadData.countryCode ? requestPayloadData.countryCode : '+91',
            dob: requestPayloadData.dateofbirth,
            birthTime: requestPayloadData.timeofbirth,
            birthPlace: requestPayloadData.placeofbirth,
            shareMoreDetails: requestPayloadData.optionattribute || '',
            fileName: requestPayloadData.fileName || '',
            fileUrl: fileUrlArray,
            appointmentDate: requestPayloadData.appointmentDate || '',
            fromTime: fromTime,
            toTime: toTime,
            orderId: order.currentOrderNo || '',
            slectedStaffid: requestPayloadData.slectedStaffid || '',
            selectedStaffName: requestPayloadData.selectedStaffName || '',
            astroType: requestPayloadData.appointmentMode || '',
            showroomId: requestPayloadData.showroomId,
            areaOfInterests: requestPayloadData.selectedTags || '',
            paymentStatus: paymentDetails.paymentStatus,
            transactionId: paymentDetails.transactionId,
            razorPayOrderNo: paymentDetails.razorPayOrderNo,
            paymentMethod: paymentDetails.paymentMethod,
            amountPaid: orderAmount.totalPaidAmount,
            netAmount: orderAmount.totalNetAmount,
            totalAmount: orderAmount.totalPaidAmount,
            GST: orderAmount.totalTaxAmount,
            whatsapp: requestPayloadData.whatsappOption,
            Isemail: requestPayloadData.emailOption,
            SMS: requestPayloadData.textmessage
        };

        astrologerLogger.debug('Astrologer Appointment Request Data: {0}', JSON.stringify(astrologerRequestData));
        astrologerLogger.debug('Astrologer Token Generated: {0}', JSON.stringify(tokenCreated));

        var appointmentLeadService = salesLeadService.astrologerAppointmentCreateLeadService(tokenCreated);
        var response = appointmentLeadService.call(astrologerRequestData);

        astrologerLogger.debug('Astrologer Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            astrologerResponseData = response.object ? JSON.parse(response.object.text) : {};
            astrologerLogger.debug('Astrologer Appointment Response-data: {0}', JSON.stringify(astrologerResponseData));
        } else {
            astrologerLogger.error('Astrologer Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
        Transaction.wrap(function () {
            var productLineItems = order.getAllProductLineItems();
            var iter = productLineItems.iterator();
            while (iter.hasNext()) {
                var lineItem = iter.next();
                lineItem.custom.serviceRequestPayload = JSON.stringify(astrologerRequestData) || {};
                lineItem.custom.serviceResponsePayload = JSON.stringify(astrologerResponseData) || {};
                var serviceDetails = {
                    serviceType: 'Astrologer',
                    customerId: customerID,
                    transactionStatus: paymentDetails.paymentStatus,
                    transactionID: paymentDetails.transactionId,
                    razorPayOrderNo: paymentDetails.razorPayOrderNo,
                    paymentMethod: paymentDetails.paymentMethod,
                    amountPaid: orderAmount.totalPaidAmount,
                    netAmount: orderAmount.totalNetAmount,
                    totalAmount: orderAmount.totalPaidAmount,
                    gst: orderAmount.totalTaxAmount,
                    billingDate: currentDay + '.' + currentMonth + '.' + currentYear
                };
                lineItem.custom.serviceDetails = JSON.stringify(serviceDetails) || {};
            }
        });
    } catch (error) {
        astrologerLogger.error('Error in createAstrologerLead: {0}', String(error));
    }
    return astrologerResponseData;
}

/**
 * Sends abandoned cart data to CRM.
 *
 * @param {Array} cartDataArray - Array of abandoned cart objects.
 * @param {string} tokenCreated - CRM authentication token.
 * @returns {Object} Service response with success status.
 */
function sendAbandonedCartToCRM(cartDataArray, tokenCreated) {
    var abandonedCartLogger = logger.getLogger('abandonedCartLogger', 'abandonedCartLogger');
    var result = {};

    try {
        if (!tokenCreated) {
            abandonedCartLogger.error('sendAbandonedCartToCRM: Missing auth token');
            return { status: 'ERROR', success: false };
        }

        if (!cartDataArray || cartDataArray.length === 0) {
            abandonedCartLogger.error('sendAbandonedCartToCRM: No cart data provided');
            return { status: 'ERROR', success: false };
        }
        abandonedCartLogger.debug('sendAbandonedCartToCRM Token Generated: {0}', JSON.stringify(tokenCreated));
        var abandonedCartService = salesLeadService.abandonedCartCRMService(tokenCreated);
        result = abandonedCartService.call({ abandonedCarts: cartDataArray });

        if (result.status === 'OK') {
            var successmsg = JSON.parse(result.object.text);
            if (successmsg.success) {
                return {
                    status: result.object.statusMessage,
                    success: successmsg.success
                };
            }
            return {
                success: successmsg.success
            };
        }

        return {
            status: result,
            success: false
        };
    } catch (e) {
        abandonedCartLogger.error('Error in sendAbandonedCartToCRM: {0}', String(e));
        return {
            status: 'ERROR',
            success: false
        };
    }
}
/** * Creates a Live Video Shopping appointment lead in Salesforce.
 *
 * Builds the request payload from customer and appointment details,
 * calls the Live Video Shopping appointment lead service, and returns the response.
 *
 * @param {Object} requestPayloadData - Live Video Shopping appointment request data.
 * @param {string} tokenCreated - Salesforce OAuth access token.
 * @returns {Object} Salesforce service response object.
 */
function createLiveVideoAppointmentRequest(requestPayloadData, tokenCreated) {
    var liveVideoCallResponseData = {};

    var appointmentLeadService;
    var response;
    try {
        if (!tokenCreated) {
            jewelleryMaintananceLogger.error('createJewelryAppointmentLead: Missing auth token');
            return liveVideoCallResponseData;
        }

        if (!requestPayloadData) {
            liveVideoCallLogger.error('createLiveVideoAppointmentRequest: Missing request payload data');
            return liveVideoCallResponseData;
        }
        var liveVideoServiceType = preferenceHelper.getCustomPreference('liveVideoServiceType') || 'Live Video Shopping';
        var selectedSlot = requestPayloadData.slotInputTime || '';
        var timeSlots = selectedSlot.split('-');
        var fromTime = timeSlots[0];
        var toTime = timeSlots[1];
        var requestPayload;
        if (requestPayloadData) {
            requestPayload = {
                serviceType: liveVideoServiceType,
                firstName: requestPayloadData.firstName,
                lastName: requestPayloadData.lastName,
                title: requestPayloadData.salutation,
                email: requestPayloadData.email,
                mobileNumber: requestPayloadData.phone,
                PhonecountryCode: requestPayloadData.countryCode,
                appointmentDate: requestPayloadData.datepickerInput,
                fromTime: fromTime,
                toTime: toTime,
                preferredPlatform: requestPayloadData.preferredPlatform,
                languagePreference: requestPayloadData.languagepreference,
                showroomId: requestPayloadData.storeID,
                specialNotes: requestPayloadData.specialNotes,
                whatsapp: requestPayloadData.whatsappOption,
                Isemail: requestPayloadData.emailOption,
                SMS: requestPayloadData.textmessage
            };
        }
        liveVideoCallLogger.debug('Live Video Appointment Token Generated: {0}', JSON.stringify(tokenCreated));
        liveVideoCallLogger.debug('Live Video Appointment Request Data: {0}', JSON.stringify(requestPayload));

        if (tokenCreated) {
            appointmentLeadService = salesLeadService.liveVideoAppointmentCreateLeadService(tokenCreated);
            response = appointmentLeadService.call(requestPayload);
        }

        liveVideoCallLogger.debug('Live Video Appointment Service Response Status: {0}', response ? response.status : 'No response');

        if (response && response.ok) {
            liveVideoCallResponseData = response.object ? JSON.parse(response.object.text) : {};
            liveVideoCallLogger.debug('Live Video Appointment Response-data: {0}', JSON.stringify(liveVideoCallResponseData));
        } else {
            liveVideoCallLogger.error('Live Video Appointment Service call failed. Response: {0}', response ? JSON.stringify(response) : 'No response');
        }
    } catch (error) {
        liveVideoCallLogger.error('Error in createLiveVideoAppointmentRequest: {0}', String(error));
    }
    return liveVideoCallResponseData;
}

/** * Fetches pick-up at showroom time slot list from Sales Cloud using a valid auth token.
 *
 * @param {string} tokenCreated - CRM authentication token.
 * @param {Object} homeTimeSlotsData - Object containing selected date and store ID.
 * @returns {Object} Time slot list data.
 */
function getPickUPAtShowRoomTimeSlotList(tokenCreated, homeTimeSlotsData) {
    var timeSlotList = [];
    var requestPayload = {};
    var pickUpFromTimeSlotType = preferenceHelper.getCustomPreference('pickUPTimeSLotType') || 'pick up from showroom';
    try {
        requestPayload = {
            type: pickUpFromTimeSlotType,
            appointmentdate: reverseDate(homeTimeSlotsData.selectedDate),
            showroomId: homeTimeSlotsData.storeID
        };
        pickUPShowRoomTimeslot.debug('getPickUPAtShowRoomTimeSlotList - Request payload: {0}', JSON.stringify(requestPayload));
        var pickUPShowRoomTimeSlotList = salesLeadService.pickUPTimeSlotsLeadService(tokenCreated);
        var response = pickUPShowRoomTimeSlotList.call(requestPayload);
        if (response && response.ok) {
            timeSlotList = response.object ? JSON.parse(response.object.text) : {};
            pickUPShowRoomTimeslot.debug('getPickUPAtShowRoomTimeSlotList - Holiday list data: {0}', JSON.stringify(timeSlotList));
        }
    } catch (error) {
        var errorMsg = error instanceof Error ? error.message : String(error);
        pickUPShowRoomTimeslot.error('getPickUPAtShowRoomTimeSlotList - Unexpected error occurred: {0}', errorMsg);
    }
    pickUPShowRoomTimeslot.debug('getPickUPAtShowRoomTimeSlotList - Returning holiday list with {0} items', timeSlotList.length);
    return timeSlotList;
}

/**
 * Stores astrologer Area of Interests in session (staff-wise).
 *
 * This function:
 *  - Iterates through the astrologer details array.
 *  - Extracts staff ID, staff name, base price, and area of interests.
 *  - Removes duplicate interests per staff.
 *  - Structures the data staff-wise.
 *  - Stores the formatted result in session as a JSON string.
 *
 * Expected astrologerDetails structure:
 * [
 *   {
 *     staffId: String,
 *     name: String,
 *     areaofintrests: Array<Object>,
 *     areaofintrestBasePrice: Number|String
 *   }
 * ]
 *
 * @function storeAreaOfInterests
 * @param {Array<Object>} astrologerDetails - List of astrologer/staff objects
 * containing area of interests and related details.
 *
 * @returns {void}
 *
 * @example
 * storeAreaOfInterests(astrologerResponse.data);
 */
function storeAreaOfInterests(astrologerDetails) {
    var overallCollected = [];
    var staffInterestsList = [];

    if (Array.isArray(astrologerDetails)) {
        astrologerDetails.forEach(function (staff) {
            var interests = staff && (staff.areaofintrests || staff.areaOfInterests || staff.areaOfInterest || []);
            var staffId = (staff && (staff.staffId || staff.staffID || staff.staffid || staff.staffId)) || '';
            var staffName = (staff && (staff.name || staff.staffName || staff.fullName || staff.showroomName)) || '';
            var basePrice = staff && staff.areaofintrestBasePrice ? staff.areaofintrestBasePrice : '';

            var seenForStaff = {};
            var uniqueForStaff = [];
            if (Array.isArray(interests)) {
                interests.forEach(function (interest) {
                    var key = interest && (interest.topic || interest.name || interest.label) ? String(interest.topic || interest.name || interest.label).trim() : null;
                    if (!key) return;
                    if (!seenForStaff[key]) {
                        seenForStaff[key] = true;
                        uniqueForStaff.push(interest);
                        overallCollected.push(interest);
                    }
                });
            }

            staffInterestsList.push({
                staffId: staffId,
                staffName: staffName,
                areaOfInterests: uniqueForStaff,
                basePrice: basePrice
            });
        });
    }

    try {
        session.custom.salesCloudAstroAreaOfInterestsByStaff = JSON.stringify(staffInterestsList);
    } catch (error) {
        astrologerLogger.error('error while fetching the Area Of interest' + error);
    }
}

module.exports = {
    createBulkOrderLeadHelper: createBulkOrderLeadHelper,
    createEnquiryLeadHelper: createEnquiryLeadHelper,
    createRequestPriceLeadHelper: createRequestPriceLeadHelper,
    generateCRMAuthToken: generateCRMAuthToken,
    createContactUSLeadHelper: createContactUSLeadHelper,
    createFranchiseRequest: createFranchiseRequest,
    createAstrologerLeadHelper: createAstrologerLeadHelper,
    getAstrologerShowroomList: getAstrologerShowroomList,
    getAstroShowRoomDetails: getAstroShowRoomDetails,
    getAstrologerShowRoomHolidaysList: getAstrologerShowRoomHolidaysList,
    createJewelryAppointmentLead: createJewelryAppointmentLead,
    createJewelryStylishAppointmentLead: createJewelryStylishAppointmentLead,
    createJewelryMaintananceAppointmentLead: createJewelryMaintananceAppointmentLead,
    createOfflineAstrologerLeadHelper: createOfflineAstrologerLeadHelper,
    createOnlineAstrologerLeadHelper: createOnlineAstrologerLeadHelper,
    createPickUPDropAppointmentLead: createPickUPDropAppointmentLead,
    getEarPiercingPriceList: getEarPiercingPriceList,
    createEarPiercingLead: createEarPiercingLead,
    createVintageCarRequest: createVintageCarRequest,
    getStateCode: getStateCode,
    sendAbandonedCartToCRM: sendAbandonedCartToCRM,
    createLiveVideoAppointmentRequest: createLiveVideoAppointmentRequest,
    createAstralAppointmentLead: createAstralAppointmentLead,
    getPickUPAtShowRoomTimeSlotList: getPickUPAtShowRoomTimeSlotList,
    storeAreaOfInterests: storeAreaOfInterests
};
