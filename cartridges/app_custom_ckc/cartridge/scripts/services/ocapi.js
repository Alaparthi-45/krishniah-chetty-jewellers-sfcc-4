
'use strict';

var Logger = require('dw/system/Logger');

/**
 * Get OCAPI data service
 * @returns {Object} - OCAPI data service
 */
function getDataService() {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('ocapi.internal.data', {
        createRequest: function (service, args) {
            var locale = request.locale.replace('_', '-');
            if (args.token) {
                service.addHeader('Authorization', 'Bearer ' + args.token);
            }
            if (args.overrideHeader) {
                service.addHeader('x-dw-http-method-override', args.overrideHeader);
            }
            var url;
            if (args.requestPath.indexOf('?') === -1) {
                url = service.getURL() + args.requestPath + '?locale=' + locale;
            } else {
                url = service.getURL() + args.requestPath + '&locale=' + locale;
            }
            service.setURL(url);
            service.setRequestMethod(args.requestMethod);
            return args.body;
        },
        parseResponse: function (service, response) {
            var retunrObj = {};
            retunrObj.statusCode = response.statusCode;
            try {
                retunrObj.text = !empty(response.text) ? response.text : '';
            } catch (e) {
                retunrObj.text = e.message;
                Logger.error('OCAPI parse response error: {0}', e.stack);
            }
            return retunrObj;
        }
    });
}

/**
 * Get Shop service
 * @returns {Object} - Shop service
 */
function getShopService() { // Used to call Shop API
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('ocapi.internal.shop', {
        createRequest: function (service, args) {
            var clientId = dw.system.Site.getCurrent().getCustomPreferenceValue('ocapiClientId');
            if (args.token) {
                if (args.token.indexOf('Bearer ') === -1) {
                    service.addHeader('Authorization', 'Bearer ' + args.token);
                } else {
                    service.addHeader('Authorization', args.token);
                }
            }
            var url;
            if (args.requestPath.indexOf('?') === -1) {
                url = service.getURL() + args.requestPath + '?client_id=' + clientId;
            } else {
                url = service.getURL() + args.requestPath + '&client_id=' + clientId;
            }
            service.setURL(url);
            service.setRequestMethod(args.requestMethod);
            return args.body;
        },
        parseResponse: function (service, response) {
            var retunrObj = {};
            retunrObj.statusCode = response.statusCode;
            retunrObj.responseHeaders = response.responseHeaders;
            try {
                retunrObj.text = !empty(response.text) ? JSON.parse(response.text) : {};
            } catch (e) {
                retunrObj.text = e.message;
                Logger.error('OCAPI parse response error: {0}', e.stack);
            }
            return retunrObj;
        }
    });
}

/**
 * Get Auth token service
 * @returns {Object} - Auth token service
 */
function getAuthToken() {
    var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
    return LocalServiceRegistry.createService('ocapi.internal.auth', {
        createRequest: function (service) {
            var cred = service.getConfiguration().getCredential();
            var StringUtils = require('dw/util/StringUtils');
            var baseURL = service.getURL() + '?client_id=' + cred.user;
            var basicAuth = cred.user + ':' + cred.password;
            service.setURL(baseURL);
            service.addHeader('Content-Type', 'application/x-www-form-urlencoded');
            service.addHeader('Authorization', 'BASIC ' + StringUtils.encodeBase64(basicAuth));
            service.setRequestMethod('POST');
            var data = 'grant_type=client_credentials';
            return data;
        },
        parseResponse: function (service, result) {
            return result;
        }
    });
}

module.exports = {
    getAuthToken: getAuthToken,
    getShopService: getShopService,
    getDataService: getDataService
};
