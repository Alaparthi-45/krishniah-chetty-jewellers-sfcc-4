'use strict';

var base = module.superModule;
var countries = require('*/cartridge/config/countries');
var ApiLocale = require('dw/util/Locale');
var Currency = require('dw/util/Currency');

/**
 * returns object needed to render links to change the locale of the site
 * @param {string} allowedLocales - list of allowed locales for the site
 * @returns {Array} - array of Objects representing available locales
 */
function getLocaleLinks(allowedLocales) {
    var localeOption;
    var apiLocale;
    var localeOptions = [];

    countries.forEach(function (locale) {
        if (allowedLocales.indexOf(locale.id) > -1) {
            apiLocale = ApiLocale.getLocale(locale.id);
            var currencySymbols = [];
            var currencyCodes = locale.currencyCode; // fetching the currency symbols from currencycodes
            currencySymbols.push(currencyCodes);
            localeOption = {
                localID: locale.id,
                country: apiLocale.country,
                displayCountry: apiLocale.displayCountry,
                currencyCode: currencyCodes,
                displayName: apiLocale.displayName,
                language: apiLocale.language,
                displayLanguage: apiLocale.displayLanguage
            };
            localeOptions.push(localeOption);
        }
    });
    return localeOptions;
}

/**
 * Represents current locale information in plain object
 * @param {dw.util.Locale} currentLocale - current locale of the request
 * @param {string} allowedLocales - list of allowed locales for the site
 * @param {string} siteId - id of the current site
 * @constructor
 */
function Locale(currentLocale, allowedLocales, siteId) {
    base.call(this, currentLocale, allowedLocales, siteId);

    // storing reference to the returned Object so the backward compatibility key below: 'localLinks' can use a reference and prevent duplicate function calls.
    var localeLinks = getLocaleLinks(allowedLocales, siteId, currentLocale.ID);
    var currencySymbols = []; // to store currency symbols

    // Loop through locale links to extract currency codes and symbols, and assign them to the current locale
    for (let i = 0; i < localeLinks.length; i++) {  // eslint-disable-line
        var currencyCode = localeLinks[i].currencyCode;

        var currency = Currency.getCurrency(currencyCode);
        if (currency) {
            var symbol = currency.getSymbol();
            currencySymbols.push(symbol);
        }
    }
    var currentLocaleObj = this.locale;
    currentLocaleObj.symbols = currencySymbols;
    currentLocaleObj.localeLinks = localeLinks;
    this.locale = currentLocaleObj;
}

module.exports = Locale;
