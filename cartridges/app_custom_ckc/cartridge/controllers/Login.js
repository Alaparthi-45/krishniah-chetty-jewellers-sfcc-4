'use strict';

/**
 * @namespace Login
 */

var server = require('server');
var URLUtils = require('dw/web/URLUtils');
var CustomerMgr = require('dw/customer/CustomerMgr');
var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');

var logger = Logger.getLogger('BotLoginProcess');

server.extend(module.superModule);

/**
 * Prepend Logout - remove applied benefits from current basket before logout executes
 */
server.prepend('Logout', server.middleware.https, function (req, res, next) {
    var currentBasket = dw.order.BasketMgr.getCurrentBasket();
    if (currentBasket) {
        var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
    }

    return next();
});

/**
 * Login-BotLoginByExternalId
 * Authenticates a shopper using an externally authenticated profile (by external user ID).
 * Expects query parameter 'token' which is a Base64 string containing the encrypted external user ID.
 * Redirects: Home-Show on success; Account-StartRegister if profile is missing; Login-Show on invalid token.
 * @name Login-BotLoginByExternalId
 * @function
 * @memberof Login
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.get('BotLoginByExternalId', server.middleware.https, function (req, res, next) {
    var botExternalLoginHelper = require('*/cartridge/scripts/account/botExternalLoginHelper');

    var encryptedTokenString = req.httpParameterMap.token && req.httpParameterMap.token.stringValue;
    if (!encryptedTokenString) {
        logger.error('BotLoginByExternalId: No encrypted token provided in request');
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var externalUserIdResult = botExternalLoginHelper.extractExternalUserIdFromEncryptedToken(encryptedTokenString);
    if (!externalUserIdResult.ok) {
        logger.error('BotLoginByExternalId: Failed to extract external user ID from encrypted token');
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var externalUserIdString = (externalUserIdResult.externalUserId || '').trim();
    if (!externalUserIdString) {
        logger.error('BotLoginByExternalId: External user ID is empty after extraction');
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var externalAuthenticationProviderId = preferenceHelper.getCustomPreference('botExternalLoginProviderId') || 'ckcOtpLogin';

    var externallyAuthenticatedProfile = CustomerMgr.getExternallyAuthenticatedCustomerProfile(externalAuthenticationProviderId, externalUserIdString);

    if (!externallyAuthenticatedProfile) {
        logger.error('BotLoginByExternalId: No externally authenticated profile found for user ID: ' + externalUserIdString);
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var customerCredentials = externallyAuthenticatedProfile.getCredentials();

    if (customerCredentials && customerCredentials.isEnabled()) {
        logger.info('BotLoginByExternalId: Customer credentials are valid and enabled, proceeding with login');
        Transaction.wrap(function () {
            CustomerMgr.loginExternallyAuthenticatedCustomer(externalAuthenticationProviderId, externalUserIdString, false);
        });
        var currentBasket = dw.order.BasketMgr.getCurrentBasket();
        if (currentBasket) {
            var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
            productPriceHelpers.removeAllAppliedBenefits(currentBasket);
        }
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    logger.warn('BotLoginByExternalId: Customer credentials are not enabled or not found for user ID: ' + externalUserIdString);
    res.redirect(URLUtils.url('Home-Show'));
    return next();
});

/**
 * Login-OAuthLogin : This endpoint invokes the External OAuth Providers Login
 * @name Base/Login-OAuthLogin
 * @function
 * @memberof Login
 * @param {middleware} - server.middleware.https
 * @param {middleware} - consentTracking.consent
 * @param {querystringparameter} - oauthProvider - ID of the OAuth Provider. e.g. Facebook, Google
 * @param {querystringparameter} - oauthLoginTargetEndPoint - Valid values for this parameter are 1 or 2. These values are mapped in oAuthRenentryRedirectEndpoints.js
 * @param {category} - sensitive
 * @param {renders} - isml if there is an error
 * @param {serverfunction} - get
 */
server.replace('OAuthLogin', server.middleware.https, consentTracking.consent, function (req, res, next) {
    var oauthLoginFlowMgr = require('dw/customer/oauth/OAuthLoginFlowMgr');
    var Resource = require('dw/web/Resource');
    var endpoints = require('*/cartridge/config/oAuthRenentryRedirectEndpoints');

    var targetEndPoint = req.querystring.oauthLoginTargetEndPoint
        ? parseInt(req.querystring.oauthLoginTargetEndPoint, 10)
        : null;

    if (targetEndPoint && endpoints[targetEndPoint]) {
        req.session.privacyCache.set(
            'oauthLoginTargetEndPoint',
            endpoints[targetEndPoint]
        );
    } else {
        res.render('/error', {
            message: Resource.msg('error.oauth.login.failure', 'login', null)
        });

        return next();
    }

    if (req.querystring.oauthProvider) {
        var oauthProvider = req.querystring.oauthProvider;
        var result = oauthLoginFlowMgr.initiateOAuthLogin(oauthProvider);

        if (result) {
            res.redirect(result.location);
        } else {
            res.render('/error', {
                message: Resource.msg('error.oauth.login.failure', 'login', null)
            });

            return next();
        }
    } else {
        res.render('/error', {
            message: Resource.msg('error.oauth.login.failure', 'login', null)
        });

        return next();
    }

    return next();
});

/**
 * Login-OAuthReentry : This endpoint is called by the External OAuth Login Provider (Facebook, Google etc. to re-enter storefront after shopper logs in using their service
 * @name Base/Login-OAuthReentry
 * @function
 * @memberof Login
 * @param {middleware} - server.middleware.https
 * @param {middleware} - consentTracking.consent
 * @param {querystringparameter} - code - given by facebook
 * @param {querystringparameter} - state - given by facebook
 * @param {category} - sensitive
 *
 * @param {renders} - isml only if there is a error
 * @param {serverfunction} - get
 */
server.replace('OAuthReentry', server.middleware.https, consentTracking.consent, function (req, res, next) {
    var oauthLoginFlowMgr = require('dw/customer/oauth/OAuthLoginFlowMgr');
    var Resource = require('dw/web/Resource');

    var destination = req.session.privacyCache.store.oauthLoginTargetEndPoint;

    var finalizeOAuthLoginResult = oauthLoginFlowMgr.finalizeOAuthLogin();
    if (!finalizeOAuthLoginResult) {
        res.redirect(URLUtils.url('Home-Show'));
        return next();
    }

    var response = finalizeOAuthLoginResult.userInfoResponse.userInfo;
    var oauthProviderID = finalizeOAuthLoginResult.accessTokenResponse.oauthProviderId;

    if (!oauthProviderID) {
        res.render('/error', {
            message: Resource.msg('error.oauth.login.failure', 'login', null)
        });

        return next();
    }

    if (!response) {
        res.render('/error', {
            message: Resource.msg('error.oauth.login.failure', 'login', null)
        });

        return next();
    }

    var externalProfile = JSON.parse(response);
    if (!externalProfile) {
        res.render('/error', {
            message: Resource.msg('error.oauth.login.failure', 'login', null)
        });

        return next();
    }

    var userID = externalProfile.email || externalProfile.uid || externalProfile.user_id || externalProfile.id;
    if (!userID) {
        res.render('/error', {
            message: Resource.msg('error.oauth.login.failure', 'login', null)
        });

        return next();
    }

    var authenticatedCustomerProfile = CustomerMgr.getExternallyAuthenticatedCustomerProfile(
        oauthProviderID,
        userID
    );
    var authenticationCustomer = CustomerMgr.getExternallyAuthenticatedCustomerProfile(oauthProviderID, userID);
    if (!authenticatedCustomerProfile) {
        var customer = CustomerMgr.getCustomerByLogin(userID);
        var customerProfile = customer ? customer.getProfile() : null;
        if (!authenticationCustomer && customerProfile) {
            Transaction.wrap(function () {
                customer.createExternalProfile(oauthProviderID, userID);
                var externalProfileDetails = customer.getExternalProfile(oauthProviderID, userID);
                externalProfileDetails.email = userID;
                if (authenticationCustomer) {
                    Transaction.wrap(function () {
                        CustomerMgr.loginExternallyAuthenticatedCustomer(oauthProviderID, userID, false);
                    });
                }
            });
        } else {
            res.redirect(URLUtils.url('Home-Show', 'isRegister', true, 'isNotAutheticated', true));
            return next();
        }
    } else if (authenticationCustomer) {
        Transaction.wrap(function () {
            CustomerMgr.loginExternallyAuthenticatedCustomer(oauthProviderID, userID, false);
        });
    }

    // var credentials = authenticatedCustomerProfile.getCredentials();
    // if (credentials.isEnabled()) {
    //     Transaction.wrap(function () {
    //         CustomerMgr.loginExternallyAuthenticatedCustomer(oauthProviderID, userID, false);
    //     });
    // } else {
    //     res.render('/error', {
    //         message: Resource.msg('error.oauth.login.failure', 'login', null)
    //     });

    //     return next();
    // }

    req.session.privacyCache.clear();
    res.redirect(URLUtils.url(destination));

    return next();
});

module.exports = server.exports();
