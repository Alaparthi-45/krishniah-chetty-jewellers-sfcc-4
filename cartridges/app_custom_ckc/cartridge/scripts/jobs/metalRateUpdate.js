'use strict';

const Calendar = require('dw/util/Calendar');
const StringUtils = require('dw/util/StringUtils');
const Status = require('dw/system/Status');
const Logger = require('dw/system/Logger');
const CustomObjectMgr = require('dw/object/CustomObjectMgr');
const Transaction = require('dw/system/Transaction');

const serviceId = 'metalRate';
const customObjId = 'metalRates';

/**
 * function to create the service request for metal rate and to update the rate if we updated
 * @returns {JSON} stringified service request Object
 */
function createServiceRequest() {
    var requestObj = {};

    var cal = new Calendar();
    var formattedDate = StringUtils.formatCalendar(cal, 'dd.MM.yyyy');
    requestObj.IvDate = formattedDate;

    return JSON.stringify(requestObj);
}

/**
 * function to execute while executing the job to update the metal rate,
 * @returns {*} Returns status of the job.
 */
function execute() {
    const serviceHelper = require('*/cartridge/scripts/helpers/serviceHelper');
    const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

    try {
        var serviceRequest = createServiceRequest();
        var username = preferenceHelper.getCustomPreference('serviceAuthUserName') ? preferenceHelper.getCustomPreference('serviceAuthUserName') : 'ESPLECOMM';
        var password = preferenceHelper.getCustomPreference('serviceAuthUserPassword') ? preferenceHelper.getCustomPreference('serviceAuthUserPassword') : 'Ckcs@2022';
        var serviceResponse = serviceHelper.callService(serviceId, serviceRequest, username, password, 'POST');

        if (serviceResponse.ok) {
            var responseObj = JSON.parse(serviceResponse.object.object);
            responseObj.forEach(function (responseObjItem) {
                let customObj = CustomObjectMgr.getCustomObject(customObjId, responseObjItem.matnr);
                if (customObj) {
                    Transaction.wrap(function () {
                        customObj.custom.rate = responseObjItem.rate;
                    });
                } else {
                    Transaction.wrap(function () {
                        customObj = CustomObjectMgr.createCustomObject(customObjId, responseObjItem.matnr);
                        customObj.custom.rate = responseObjItem.rate;
                    });
                }
            });
        }
        return new Status(Status.OK, 'OK', 'Successfully Updated Custom Object with the response.');
    } catch (e) {
        Logger.error('Error while updating the custom Object: ' + e.message);
        return new Status(Status.ERROR, 'ERROR', 'While Updating the custom Object');
    }
}

module.exports = {
    execute: execute
};
