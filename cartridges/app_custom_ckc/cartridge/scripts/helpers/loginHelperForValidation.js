'use strict';

var CustomerMgr = require('dw/customer/CustomerMgr');
var Transaction = require('dw/system/Transaction');
var URLUtils = require('dw/web/URLUtils');
const sapHelper = require('*/cartridge/scripts/services/sapHelper');
var Logger = require('dw/system/Logger');
const renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Validates whether the provided email is eligible for OTP (One-Time Password) verification.
 * @param {string} email - The email to validate.
 * @returns {Object}Returns an object with validation result and redirect URL.
 */
function otpValidationForEmail(email) {
    var response;
    var customer = CustomerMgr.getCustomerByLogin(email);
    var customerProfile = customer ? customer.getProfile() : null;

    var authenticationCustomer = CustomerMgr.getExternallyAuthenticatedCustomerProfile('ckcOtpLogin', email);
    if (!authenticationCustomer && customerProfile) {
        Transaction.wrap(function () {
            customer.createExternalProfile('ckcOtpLogin', email);
            var externalProfile = customer.getExternalProfile('ckcOtpLogin', email);
            externalProfile.email = email;
        });
    }
    authenticationCustomer = CustomerMgr.getExternallyAuthenticatedCustomerProfile('ckcOtpLogin', email);
    if (authenticationCustomer) {
        Transaction.wrap(function () {
            CustomerMgr.loginExternallyAuthenticatedCustomer('ckcOtpLogin', email, false);
        });
    }

    var result = URLUtils.url('Account-Show', 'registration', false).relative().toString();
    response = {
        success: true,
        redirectUrl: result,
        customerdetails: authenticationCustomer
    };
    return response;
}

/**
 * Validates whether the provided phone number is eligible for OTP (One-Time Password) verification.
 * @param {string} phone - The phone number to validate.
 * @returns {Object}Returns `true` if the phone number is valid for OTP, otherwise `false`.
 */
function otpValidationForPhone(phone) {
    var response;
    var customerProfile = CustomerMgr.searchProfile('phoneHome = {0}', phone);
    var customer = CustomerMgr.getCustomerByLogin(customerProfile.email);

    var authenticationCustomer = CustomerMgr.getExternallyAuthenticatedCustomerProfile('ckcOtpLogin', customerProfile.email);
    if (!authenticationCustomer && customer) {
        Transaction.wrap(function () {
            customer.createExternalProfile('ckcOtpLogin', customerProfile.email);
            var externalProfile = customer.getExternalProfile('ckcOtpLogin', customerProfile.email);
            externalProfile.email = customerProfile.email;
        });
    }
    authenticationCustomer = CustomerMgr.getExternallyAuthenticatedCustomerProfile('ckcOtpLogin', customerProfile.email);

    if (customer) {
        if (authenticationCustomer) {
            Transaction.wrap(function () {
                CustomerMgr.loginExternallyAuthenticatedCustomer('ckcOtpLogin', customerProfile.email, false);
            });
        }

        var result = URLUtils.url('Account-Show', 'registration', false).relative().toString();
        response = {
            success: true,
            redirectUrl: result,
            customerdetails: authenticationCustomer
        };
    }
    return response;
}

/**
 * Validates SAP & SFCC profile existence and triggers OTP form rendering if phone/email changed.
 * @param {dw.customer.Customer} customer - SFCC customer object.
 * @param {string} phone - Updated phone number.
 * @param {string} email - Updated email address.
 * @param {string} phoneDialingCode - Country dialing code (e.g., "+91").
 * @returns {Object} OTP status response.
 */
function getOtpStatus(customer, phone, email, phoneDialingCode) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var Resource = require('dw/web/Resource');
    var response = { success: false };
    var customerProfile = CustomerMgr.searchProfile('phoneHome = {0}', phone);
    var customerProfileByEmail = CustomerMgr.searchProfile('email = {0}', email);
    var customerPayLoad;
    var isPhoneChanged = customer.profile.phoneHome !== phone;
    var isEmailChanged = customer.profile.email !== email;

    if ((email && isEmailChanged) || (phone && isPhoneChanged)) {
        customerPayLoad = { email: email, phone: phone };

        var serviceResponse = sapHelper.checkCustomer(customerPayLoad);
        if (!serviceResponse.object) {
            Logger.error('SAP checkCustomer failed: {0}', serviceResponse);
        }
        var phoneExist = !!(serviceResponse.object[0].mobileExist !== 'False' || customerProfile);
        var emailExist = !!(serviceResponse.object[0].emailExist !== 'False' || customerProfileByEmail);

        if (isPhoneChanged && isEmailChanged && phoneExist && emailExist) {
            response = {
                success: false,
                phone: phone,
                email: email,
                message: Resource.msg('error.message.profile.emailphone.exist', 'login', null)
            };
            return response;
        } if (isPhoneChanged && phoneExist) {
            response = {
                success: false,
                phone: phone,
                message: Resource.msg('error.message.profile.phone.exist', 'login', null)
            };
            return response;
        } if (isEmailChanged && emailExist) {
            response = {
                success: false,
                email: email,
                message: Resource.msg('error.message.profile.email.exist', 'login', null)
            };
            return response;
        }
    }
    var params;

    if (phone && email && !(customerProfile && customerProfileByEmail) && (isPhoneChanged && isEmailChanged)) {
        params = {
            email: email,
            phone: phone,
            phoneDialingCode: phoneDialingCode
        };
        response = OTPHelper.handleOTPRequestForProfile(params);
        response.otpForm = renderTemplateHelper.getRenderedHtml({ phone: phone, email: email, phoneDialingCode: phoneDialingCode }, 'account/ckcProfileCombinedOtp');
    } else if (phone && !isEmailChanged && !customerProfile && isPhoneChanged) {
        params = {
            phone: phone,
            phoneDialingCode: phoneDialingCode
        };
        response = OTPHelper.handleOTPRequestForProfile(params);
        response.otpForm = renderTemplateHelper.getRenderedHtml({
            otpType: 'phone', name: 'phoneOtp', value: phone, phoneDialingCode: phoneDialingCode
        }, 'account/ckcProfileSingleOtp');
    } else if (!isPhoneChanged && email && !customerProfileByEmail && isEmailChanged) {
        params = {
            email: email
        };
        response = OTPHelper.handleOTPRequestForProfile(params);
        response.otpForm = renderTemplateHelper.getRenderedHtml({ otpType: 'email', name: 'emailOtp', value: email }, 'account/ckcProfileSingleOtp');
    } else {
        response = {
            success: false,
            error: Resource.msg('error.message.profile.notfound', 'common', null)
        };
    }
    return response;
}

/**
 * Returns a value from a JSON custom preference by matching a key.
 * @param {string} prefName Name of the custom preference.
 * @param {*} matchValue Value to match against the preference object.
 * @param {string} matchKey Key used to find the matching object.
 * @param {string} returnKey Key whose value should be returned.
 * @returns {string} Matched value or empty string.
 */
function customerTitlePreference(prefName, matchValue, matchKey, returnKey) {
    if (!prefName || !matchValue) {
        return '';
    }

    var prefValue = preferenceHelper.getCustomPreference(prefName);
    if (!prefValue) {
        return '';
    }

    var parsedPref;
    try {
        parsedPref = JSON.parse(prefValue);
    } catch (e) {
        return '';
    }

    // Convert object-with-keys to array (no Array.isArray check)
    var prefArray = Object.keys(parsedPref).map(function (key) {
        return parsedPref[key];
    });

    var matchedItem = prefArray.find(function (item) {
        return item && item[matchKey] === matchValue;
    });

    return matchedItem && matchedItem[returnKey] ? matchedItem[returnKey] : '';
}

/**
 * Converts country name to ISO country code.
 * @param {string} countryName - The country name to convert.
 * @returns {string} - ISO country code (2 chars) or original value if not found
 */
function getCountryCodeFromName(countryName) {
    if (!countryName) return '';

    var countryUtils = require('~/cartridge/scripts/util/countryUtils');

    var countryOptions = countryUtils.getCountryCodesOptions();
    var countryNameLower = String(countryName).trim().toLowerCase();

    for (var i = 0; i < countryOptions.length; i += 1) {
        var option = countryOptions[i];
        if (option.countryName && option.countryName.toLowerCase() === countryNameLower) {
            return option.countryValue;
        }
    }

    // If not found, return first 2 characters as fallback
    return String(countryName).substring(0, 2).toUpperCase();
}

/**
 * Converts ISO country code to country name.
 * @param {string} countryCode - The ISO country code to convert.
 * @returns {string} - Country name or original value if not found
 */
function getCountryNameFromCode(countryCode) {
    if (!countryCode) return '';

    var countryUtils = require('~/cartridge/scripts/util/countryUtils');

    var countryOptions = countryUtils.getCountryCodesOptions();
    var inputUpper = String(countryCode).trim().toUpperCase();

    for (var i = 0; i < countryOptions.length; i += 1) {
        var option = countryOptions[i];
        // Check if input matches Code (e.g. "IN") OR Name (e.g. "INDIA")
        if ((option.countryValue && option.countryValue.toUpperCase() === inputUpper)
            || (option.countryName && option.countryName.toUpperCase() === inputUpper)) {
            return option.countryName;
        }
    }

    // If not found in list, assume it is already a valid name and return it
    return countryCode;
}

module.exports = {
    otpValidationForEmail: otpValidationForEmail,
    otpValidationForPhone: otpValidationForPhone,
    getOtpStatus: getOtpStatus,
    customerTitlePreference: customerTitlePreference,
    getCountryCodeFromName: getCountryCodeFromName,
    getCountryNameFromCode: getCountryNameFromCode
};
