'use strict';

var Money = require('dw/value/Money');
var StringUtils = require('dw/util/StringUtils');

/**
 * Removes trailing zero decimals for currency formatted strings.
 * Example: "₹500.00" -> "₹500" (also handles ",00" depending on locale)
 *
 * Only removes the fractional part when it is exactly "00".
 *
 * @param {string} formatted - A formatted currency string.
 * @returns {string} The formatted string without trailing zero decimals.
 */
function stripTrailingZeroDecimals(formatted) {
    if (!formatted || typeof formatted !== 'string') {
        return formatted;
    }

    // Remove ".00" or ",00" only when it appears at the end of the numeric part.
    // Works for common formats like "₹500.00", "₹ 500.00", and "500.00 ₹".
    return formatted.replace(/([.,]00)(?=[^0-9]*$)/, '');
}

/**
 * Formats a Money value and removes trailing ".00" for INR.
 *
 * @param {dw.value.Money|number|string} value - Money or numeric value.
 * @returns {string} The formatted string (INR without trailing ".00").
 */
function formatMoney(value) {
    if (value === null || typeof value === 'undefined') {
        return '';
    }

    var money = value;

    // Allow callers to pass numeric values; assume current session currency.
    if (!(money instanceof Money) && (typeof money === 'number' || typeof money === 'string')) {
        var currencyCode = (session && session.currency && session.currency.currencyCode) ? session.currency.currencyCode : null;
        if (currencyCode) {
            money = new Money(Number(money), currencyCode);
        }
    }

    var formatted = StringUtils.formatMoney(money);

    var currency = (money && (money.currencyCode || (money.getCurrencyCode && money.getCurrencyCode()))) || null;
    if (currency && typeof currency === 'object' && currency.value) {
        currency = currency.value;
    }

    if (currency === 'INR') {
        return stripTrailingZeroDecimals(formatted);
    }

    return formatted;
}

module.exports = {
    formatMoney: formatMoney,
    stripTrailingZeroDecimals: stripTrailingZeroDecimals
};
