'use strict';

var Transaction = require('dw/system/Transaction');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var logisticsSevices = require('*/cartridge/scripts/services/logisticsSevices');
var Calendar = require('dw/util/Calendar');

/**
 * Retrieves a JWT (JSON Web Token) from the Blue Dart service.
 *
 * This function makes a call to the `logisticsSevices.JWTTokenGenerate` method, providing the client ID and client secret
 * to obtain an authentication token. It then parses the response and returns the JWT if successful.
 *
 * @param {string} blueDartClientID The client ID for authenticating with the Blue Dart service.
 * @param {string} blueDartClientSecret The client secret for authenticating with the Blue Dart service.
 * @returns {string|null} The JWT token if the request is successful and the token is found in the response, otherwise `null`.
 */
function getJWTToken(blueDartClientID, blueDartClientSecret) {
    var requestPayload = {
        client_id: blueDartClientID,
        client_secret: blueDartClientSecret
    };

    var response = logisticsSevices.JWTTokenGenerate.call(requestPayload);
    if (response.status === 'OK') {
        var responseObject = response.object.text ? JSON.parse(response.object.text) : '';
        return responseObject.JWTToken || null;
    }
    return response;
}

/**
 * Returns the date with the given number of days added to today,
 * formatted as "YYYY-MM-DD".
 *
 * @param {number} plannedShippingPref - Number of days to add to the current date.
 * @returns {string} Date string in "YYYY-MM-DD" format.
 */
function getDatePlusDays(plannedShippingPref) {
    var cal = new Calendar();
    cal.add(Calendar.DAY_OF_MONTH, plannedShippingPref);

    var year = cal.get(Calendar.YEAR);
    var month = cal.get(Calendar.MONTH) + 1; // Calendar.MONTH is 0-based
    var day = cal.get(Calendar.DAY_OF_MONTH);

    if (month < 10) month = '0' + month;
    if (day < 10) day = '0' + day;

    return year + '-' + month + '-' + day;
}

/**
 * Retrieves the BlueDart JWT token, either from a custom object if it's still valid,
 * or by generating a new one if it's expired or not found.
 *
 * @returns {string|null} The BlueDart JWT token if successfully retrieved or generated, otherwise null.
 */
function getBlueDartJWTToken() {
    var CustomObjectMgr = require('dw/object/CustomObjectMgr');
    var tokenObj = CustomObjectMgr.getCustomObject('BlueDartJWTToken', 'JWT_Token');
    var tokenExpired = 12 * 60 * 60 * 1000; // Access token expires for every twelve hours
    var authTokenValue = null;
    if (tokenObj && tokenObj.custom.JWTTokenValue && tokenObj.custom.tokenGenerationDate) {
        if ((new Date() - tokenObj.custom.tokenGenerationDate) <= tokenExpired) {
            authTokenValue = tokenObj.custom.JWTTokenValue;
        }
    }

    if (!authTokenValue) {
        var blueDartClientID = preferenceHelper.getCustomPreference('blueDartClientID');
        var blueDartClientSecret = preferenceHelper.getCustomPreference('blueDartClientSecret');
        authTokenValue = getJWTToken(blueDartClientID, blueDartClientSecret);
        if (authTokenValue) {
            Transaction.wrap(function () {
                tokenObj = tokenObj || CustomObjectMgr.createCustomObject('BlueDartJWTToken', 'JWT_Token');
                tokenObj.custom.JWTTokenValue = authTokenValue;
                tokenObj.custom.tokenGenerationDate = new Date();
            });
        }
    }
    return authTokenValue;
}

/**
 * Retrieves delivery services available for a given pincode from Blue Dart.
 *
 * @param {string} blueDartJWTToken - The JWT token for Blue Dart API authentication.
 * @param {string} pincode - The pincode for which to retrieve delivery services.
 * @returns {Object|null} An object containing the services available for the pincode if the call is successful, otherwise `null`.
 * The structure of the returned object typically matches `responseObject.GetServicesforPincodeResult` from the Blue Dart API.
 */
function getServicesFromPincode(blueDartJWTToken, pincode) {
    var blueDartLicenceKey = preferenceHelper.getCustomPreference('blueDartLicenceKey');
    var blueDartLoginID = preferenceHelper.getCustomPreference('blueDartLoginID');
    var requestPayload = {
        requestObj: {
            pinCode: pincode,
            profile: {
                Api_type: 'S',
                LicenceKey: blueDartLicenceKey,
                LoginID: blueDartLoginID
            }
        },
        blueDartJWTToken: blueDartJWTToken
    };

    var response = logisticsSevices.deliveryAvailability.call(requestPayload);
    if (response.status === 'OK') {
        var responseObject = response.object.text ? JSON.parse(response.object.text) : '';
        return responseObject.GetServicesforPincodeResult;
    }
    return null;
}

/**
 * Retrieves international delivery services available for a given location.
 *
 * @param {Object} locationObj - The destination location details.
 * @param {string} locationObj.countryCode - ISO country code of the destination.
 * @param {string|number} locationObj.pincode - Postal code of the destination.
 * @returns {Object|null} An object containing available services if the call is successful, otherwise `null`.
 * The structure of the returned object typically matches the response from the logistics service API.
 */
function getInternationalServices(locationObj) {
    var accountNumber = preferenceHelper.getCustomPreference('dhlAccountNumber');
    var originCountryCode = preferenceHelper.getCustomPreference('originCountryCode');
    var destinationCountryCode = locationObj.countryCode;
    var weight = locationObj.product && locationObj.product.custom.weight ? locationObj.product.custom.weight : preferenceHelper.getCustomPreference('dhlDefaultProductWeight');
    var length = locationObj.product && locationObj.product.custom.width ? locationObj.product.custom.width : preferenceHelper.getCustomPreference('dhlDefaultProductWidth');
    var width = locationObj.product && locationObj.product.custom.length ? locationObj.product.custom.length : preferenceHelper.getCustomPreference('dhlDefaultProductLength');
    var height = locationObj.product && locationObj.product.custom.height ? locationObj.product.custom.height : preferenceHelper.getCustomPreference('dhlDefaultProductHeight');
    var plannedShippingPref = preferenceHelper.getCustomPreference('plannedShippingDate');
    var plannedShippingDate = getDatePlusDays(plannedShippingPref);
    var isCustomsDeclarable = preferenceHelper.getCustomPreference('isCustomsDeclarable');
    var unitOfMeasurement = preferenceHelper.getCustomPreference('dhlunitOfMeasurement');
    var originPostalCode = preferenceHelper.getCustomPreference('originPostalCode');
    var destinationPostalCode = locationObj.pincode;

    /* eslint-disable-next-line no-useless-concat */
    var endPoint = 'accountNumber=' + accountNumber + '&originCountryCode=' + originCountryCode + '&originCityName=' + '&destinationCountryCode=' + destinationCountryCode + '&destinationCityName=' + '&weight=' + weight + '&length=' + length + '&width=' + width + '&height=' + height + '&plannedShippingDate=' + plannedShippingDate + '&isCustomsDeclarable=' + isCustomsDeclarable + '&unitOfMeasurement=' + unitOfMeasurement + '&originPostalCode=' + originPostalCode + '&destinationPostalCode=' + destinationPostalCode;
    var response = logisticsSevices.internatinalDeliveryAvailability.call(endPoint);

    if (response.status === 'OK' && response.object && response.object.text) {
        return JSON.parse(response.object.text);
    }
    return null;
}

module.exports = {
    getBlueDartJWTToken: getBlueDartJWTToken,
    getServicesFromPincode: getServicesFromPincode,
    getInternationalServices: getInternationalServices
};
