'use strict';

/**
 * Middleware to update the session currency based on a custom currency code.
 *
 * If a custom currency code exists in the session, this middleware sets the session currency accordingly.
 *
 * @param {Object} req - The request object.
 * @param {Object} res - The response object.
 * @param {Function} next - The next middleware function.
 * @returns {Function} The next middleware function.
 */
function currencyUpdate(req, res, next) {
    var Currency = require('dw/util/Currency');

    // Set currency and locale model from session if a custom currencyCode exists
    if (session.custom.currencyCode) {
        req.session.setCurrency(Currency.getCurrency(session.custom.currencyCode));
    }

    return next();
}

module.exports = {
    currencyUpdate: currencyUpdate
};
