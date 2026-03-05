'use strict';

var server = require('server');
var serviceabilityHelper = require('*/cartridge/scripts/helpers/serviceabilityHelpers');
var ProductMgr = require('dw/catalog/ProductMgr');

server.get('Check', function (req, res, next) {
    var countryCode = req.querystring.countryCode;
    var product = ProductMgr.getProduct(req.querystring.productId);
    var locationObj = {
        countryCode: countryCode,
        pincode: req.querystring.pincode,
        productId: req.querystring.productId,
        product: product,
        isDomestic: countryCode === 'IN'
    };
    var result = serviceabilityHelper.checkServiceability(locationObj);
    session.custom.pincode = req.querystring.pincode;
    session.custom.deliveryCheckISOCode = req.querystring.deliveryCheckISOCode;

    res.json(result);
    next();
});

/**
 * Renders the 'deliveryCheck' template with country code options
 * and a location object containing the user's pincode and product ID.
 *
 * @param {Object} req - The request object, including querystring and locale.
 * @param {Object} res - The response object used to render the template.
 * @param {Function} next - The callback function to pass control to the next middleware.
 */
server.get('Show', function (req, res, next) {
    var countryUtils = require('*/cartridge/scripts/util/countryUtils');
    var countryOptions = countryUtils.getCountryCodesOptions();

    var preferredAddress = customer.authenticated && customer.profile && customer.profile.addressBook.preferredAddress;
    var preferredCountryCode = preferredAddress && preferredAddress.countryCode.value.toUpperCase();

    var locationObj = {
        pincode: session.custom.pincode || (preferredAddress && preferredAddress.postalCode) || '',
        productId: req.querystring.productId,
        deliveryCheckISOCode: session.custom.deliveryCheckISOCode,
        autoCheck: !!session.custom.pincode || !!preferredAddress
    };

    if (preferredAddress) {
        var matchedCountry = (countryOptions || []).find(function (country) {
            return country.countryIsoCode === preferredCountryCode || country.countryValue === preferredCountryCode;
        });

        if (matchedCountry) {
            locationObj.deliveryCheckISOCode = matchedCountry.countryIsoCode;
        } else if (preferredCountryCode) {
            locationObj.deliveryCheckISOCode = preferredCountryCode;
        }

        session.custom.pincode = locationObj.pincode;
        session.custom.deliveryCheckISOCode = locationObj.deliveryCheckISOCode;
    }

    if (!locationObj.deliveryCheckISOCode && countryOptions.length) {
        locationObj.deliveryCheckISOCode = countryOptions[0].countryIsoCode;
    }

    res.render('product/components/deliveryCheck', {
        countryObj: countryOptions,
        locationObj
    });

    next();
});

module.exports = server.exports();
