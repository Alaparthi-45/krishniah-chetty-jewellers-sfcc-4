'use strict';

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Gets country options from site preferences.
 * @returns {Object[]} List of country options
 */
function getCountryCodesOptions() {
    var countriesOptions = [];
    try {
        const countryConfig = JSON.parse(preferenceHelper.getCustomPreference('countrySelectorConfig'));
        countryConfig.forEach(function (country) {
            var countryCode = country.countryIsoCode.toUpperCase();
            var checkFieldName = country.serviceabilityCheckFieldName ? country.serviceabilityCheckFieldName : 'pincode';
            checkFieldName = checkFieldName.toLowerCase();

            countriesOptions.push({
                countryIsoCode: countryCode,
                countryName: country.countryName,
                CheckFieldName: checkFieldName,
                minLength: country.minLength ? country.minLength : '',
                maxLength: country.maxLength ? country.maxLength : '',
                regex: country.regex ? country.regex : '',
                type: country.type ? country.type : '',
                pincodeDisplayName: country.pincodeDisplayName ? country.pincodeDisplayName : 'Pincode',
                countryValue: country.countryCode ? country.countryCode : ''
            });
        });
    } catch (error) {
        require('dw/system/Logger').error('countryUtils.js - delivery check ' + error.message);
    }

    return countriesOptions;
}

module.exports = {
    getCountryCodesOptions: getCountryCodesOptions
};
