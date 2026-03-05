'use strict';

var server = require('server');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

server.get('CountryList', function (req, res, next) {
    var parsedCountries = preferenceHelper.getCustomPreference('countrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('countrySelectorConfig')) : '';
    res.render('account/countryList', {
        parsedCountries: parsedCountries
    });
    next();
});

/**
 * Price Request Form Controller
 */
server.get('Form', function (req, res, next) {
    var countryValues = preferenceHelper.getCustomPreference('countrySelectorConfig');
    var priceRequestForm = server.forms.getForm('priceRequestForm');
    var parsedCountries = countryValues ? JSON.parse(countryValues) : '';
    res.render('forms/priceRequestForm', {
        priceRequestForm: priceRequestForm,
        parsedCountries: parsedCountries
    });
    next();
});

/**
 * Price Request Form Validation
 */
server.post('Validate', function (req, res, next) {
    var priceRequestForm = server.forms.getForm('priceRequestForm');
    if (priceRequestForm.valid) {
        res.json({ valid: true });
    } else {
        res.json({ valid: false });
    }
    next();
});

module.exports = server.exports();
