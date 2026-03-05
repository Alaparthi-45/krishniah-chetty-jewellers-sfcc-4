'use strict';

/**
 * @namespace Loyalty
 */

var server = require('server');

var loyaltyHelper = require('*/cartridge/scripts/helpers/loyaltyHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Loyalty-Redeem : The Loyalty-Redeem endpoint returns loyalty points for a product.
 * @name Loyalty/Redeem
 * @function
 * @memberof Loyalty
 */
server.get('Redeem', server.middleware.https, function (req, res, next) {
    var results = loyaltyHelper.getLoyaltyPoints(req) || {};
    var viewData = {
        success: true,
        currencySymbol: req.session && req.session.currency ? req.session.currency.symbol : '',
        loyaltyPointMesages: results.loyaltyPointMesages || {}
    };

    // Render an ISML partial so the frontend can inject HTML returned by this route (via AJAX .html)
    res.render('product/components/rewardPointsModal', viewData);

    return next();
});

/**
 * Loyalty-GetLoyaltyEnrolmentForm : Renders the loyalty enrolment form page.
 * Supplies dropdown/options data sourced from custom preferences.
 *
 * @name Loyalty/GetLoyaltyEnrolmentForm
 * @function
 * @memberof Loyalty
 */
server.get('GetLoyaltyEnrolmentForm', function (req, res, next) {
    var URLUtils = require('dw/web/URLUtils');

    var customer = req.currentCustomer.raw;
    var isLoyaltyProgramEnrolled = customer.profile && customer.profile.custom && customer.profile.custom.isLoyaltyProgramEnrolled;

    if (!customer.authenticated || isLoyaltyProgramEnrolled) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Page-Show', 'cid', 'loyaltyprogram').toString()
        });
        return next();
    }

    var customerDetails = {};

    if (customer.authenticated) {
        customerDetails = {
            customerTitle: customer.profile.custom && customer.profile.custom.customerTitle ? customer.profile.custom.customerTitle : '',
            firstName: customer.profile.firstName || '',
            lastName: customer.profile.lastName || '',
            email: customer.profile.email || '',
            phone: customer.profile.phoneHome || '',
            mobileDialCode: customer.profile.custom && customer.profile.custom.mobileDialingCode ? customer.profile.custom.mobileDialingCode : '',
            address: customer.profile.addressBook && customer.profile.addressBook.preferredAddress ? customer.profile.addressBook.preferredAddress : null
        };
    }

    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var parsedCountries = preferenceHelper.getCustomPreference('countrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('countrySelectorConfig')) : '';
    var loyaltyNewsPaperOptions = preferenceHelper.getCustomPreference('loyaltyNewsPaperOptions') ? JSON.parse(preferenceHelper.getCustomPreference('loyaltyNewsPaperOptions')) : '';
    var loyaltyLanguageSpokenAtHome = preferenceHelper.getCustomPreference('loyaltyLanguageSpokenAtHome') ? JSON.parse(preferenceHelper.getCustomPreference('loyaltyLanguageSpokenAtHome')) : '';
    var loyaltyMembersOfClub = preferenceHelper.getCustomPreference('loyaltyMembersOfClub') ? JSON.parse(preferenceHelper.getCustomPreference('loyaltyMembersOfClub')) : '';
    var loyaltyCommunity = preferenceHelper.getCustomPreference('loyaltyCommunity') ? JSON.parse(preferenceHelper.getCustomPreference('loyaltyCommunity')) : '';
    var maritalStatusOptions = preferenceHelper.getCustomPreference('maritalStatusOptions') ? JSON.parse(preferenceHelper.getCustomPreference('maritalStatusOptions')) : '';

    var newsPaperOptions = loyaltyNewsPaperOptions ? Object.values(loyaltyNewsPaperOptions) : [];
    var languageSpokenAtHomeOptions = loyaltyLanguageSpokenAtHome ? Object.values(loyaltyLanguageSpokenAtHome) : [];
    var membersOfClubOptions = loyaltyMembersOfClub ? Object.values(loyaltyMembersOfClub) : [];
    var communityOptions = loyaltyCommunity ? Object.values(loyaltyCommunity) : [];

    res.render('loyalty/loyaltyEnrolmentForm', {
        customerTitlesList: customerTitlesList,
        countriesList: parsedCountries,
        newsPaperOptions: newsPaperOptions,
        languageSpokenAtHomeOptions: languageSpokenAtHomeOptions,
        membersOfClubOptions: membersOfClubOptions,
        communityOptions: communityOptions,
        maritalStatusOptions: maritalStatusOptions,
        customerDetails: customerDetails
    });
    return next();
});

/**
 * Loyalty-LoyaltyChildGroup : Returns an HTML partial for a single child group block.
 * Intended to be requested via AJAX when dynamically adding child blocks.
 *
 * @name Loyalty/LoyaltyChildGroup
 * @function
 * @memberof Loyalty
 */
server.get('LoyaltyChildGroup', function (req, res, next) {
    var groupType = req.querystring.groupType;
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var parsedCountries = preferenceHelper.getCustomPreference('countrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('countrySelectorConfig')) : '';

    res.render('loyalty/loyaltyChildGroup', {
        customerTitlesList: customerTitlesList,
        countriesList: parsedCountries,
        groupType: groupType
    });
    return next();
});

/**
 * Loyalty-StarClubDiscontinuationRequestForm : Renders the Star Club discontinuation request form page.
 *
 * @name Loyalty/StarClubDiscontinuationRequestForm
 * @function
 * @memberof Loyalty
 */
server.get('StarClubDiscontinuationRequestForm', function (req, res, next) {
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';

    res.render('loyalty/starClubDiscontinuationRequestForm', {
        customerTitlesList: customerTitlesList
    });
    return next();
});

/**
 * Loyalty-SubmitLoyaltyEnrolment : Submits loyalty enrolment data and returns a JSON response.
 * The client posts `req.form` plus a `form` parameter containing a JSON stringified
 * nested representation of the enrolment form.
 *
 * @name Loyalty/SubmitLoyaltyEnrolment
 * @function
 * @memberof Loyalty
 */
server.post('SubmitLoyaltyEnrolment', function (req, res, next) {
    var enrolmentData2 = JSON.parse(req.form.form || '{}');

    var enrolmentResult = loyaltyHelper.submitLoyaltyEnrolment(enrolmentData2, req);

    res.json({
        success: enrolmentResult && enrolmentResult.ok,
        message: enrolmentResult && enrolmentResult.message
    });

    return next();
});

/**
 * Loyalty-LoyaltyEnrolmentStatus : Retrieves the current authenticated customer's loyalty program enrolment status.
 *
 * This endpoint checks whether a customer is enrolled in the loyalty program by calling
 * SAP and inspecting the returned "Loyalty Id" field. The customer's enrolment status is
 * stored in `customer.profile.custom.isLoyaltyProgramEnrolled`.
 *
 * @name Loyalty/LoyaltyEnrolmentStatus
 * @function
 * @memberof Loyalty
 * @param {dw.system.Request} req - The request object containing the authenticated customer
 * @param {dw.system.Response} res - The response object used to send JSON
 * @param {Function} next - Callback to pass control to the next middleware
 *
 * @returns {Object} JSON response with the following structure:
 *   - When customer is authenticated and enrolled:
 *     `{ success: true, isEnrolled: true, message, redirectUrl }`
 *   - When customer is authenticated but not enrolled:
 *     `{ success: true, isEnrolled: false, message, redirectUrl }`
 *   - When customer is not authenticated:
 *     `{ success: false, message, redirectUrl }`
 *
 * @requires Customer must be authenticated
 * @requires HTTPS middleware
 */
server.get('LoyaltyEnrolmentStatus', function (req, res, next) {
    var URLUtils = require('dw/web/URLUtils');
    var Resource = require('dw/web/Resource');

    var customer = req.currentCustomer.raw;

    if (!customer.authenticated) {
        res.json({
            success: false,
            message: 'Customer not authenticated',
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }

    var isLoyaltyProgramEnrolled = customer.profile.custom ? customer.profile.custom.isLoyaltyProgramEnrolled : null;

    if (isLoyaltyProgramEnrolled) {
        res.json({
            success: true,
            isEnrolled: true,
            message: Resource.msg('loyalty.already.enrolled', 'loyalty', null),
            redirectUrl: URLUtils.url('Account-Show').toString()
        });
    } else {
        res.json({
            success: true,
            isEnrolled: false,
            message: Resource.msg('loyalty.not.enrolled', 'loyalty', null),
            redirectUrl: URLUtils.url('Page-Show', 'cid', 'ckcstaticloyalityrewardenrolmentform').toString()
        });
    }
    return next();
});

module.exports = server.exports();
