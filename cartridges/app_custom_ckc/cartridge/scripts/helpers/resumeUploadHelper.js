'use strict';

var StringUtils = require('dw/util/StringUtils');
var Calendar = require('dw/util/Calendar');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Logger = require('dw/system/Logger');
var Transaction = require('dw/system/Transaction');
var emailHelper = require('*/cartridge/scripts/helpers/emailHelpers.js');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

/**
 * Saves job application form data into a Custom Object.
 *
 * @function saveResumeData
 * @param {Object} userFormData - The form data submitted by the user.
 * @param {string} userFormData.firstName - Applicant's first name.
 * @param {string} userFormData.lastName - Applicant's last name.
 * @param {string} userFormData.email - Applicant's email address.
 * @param {string|number} userFormData.phone - Applicant's phone number (used as custom object key).
 * @param {Object} uploadedFile - The uploaded resume file object.
 *
 * @returns {boolean|null} Returns true if saved successfully, otherwise null on error.
 *
 * @description
 * Creates a Custom Object of type `JobApplicationData` using the phone number as the key.
 * Saves applicant information into the custom object inside a Transaction wrapper.
 */
function saveResumeData(userFormData) {
    try {
        var mobileWithTimeStamp = userFormData.phone + '_' + StringUtils.formatCalendar(new Calendar(), 'ddMMMyyyy_HH:mm:ss.SSS');
        Transaction.wrap(function () {
            var createdCustomObject = CustomObjectMgr.createCustomObject('JobApplicationData', mobileWithTimeStamp);

            createdCustomObject.custom.firstName = userFormData.firstName;
            createdCustomObject.custom.lastName = userFormData.lastName;
            createdCustomObject.custom.email = userFormData.email;

            Logger.info('Custom Object Created Successfully');
        });
    } catch (error) {
        Logger.error('Error creating ResumeUploads custom object: ' + error);
        return null;
    }

    return true;
}

/**
 * Sends an email notification when a resume is uploaded.
 *
 * @param {Object} userFormData - User submitted information.
 * @returns {boolean} - True if email sent successfully.
 */
function sendResumeEmail(userFormData) {
    try {
        var emailObj = {
            to: preferenceHelper.getCustomPreference('sendResumeEmailTo'),
            from: userFormData.email,
            subject: preferenceHelper.getCustomPreference('sendResumeEmailSubject')
        };

        var template = 'components/emailTemplate/emailTemplateJob';

        var today = new Date();
        var day = String(today.getDate()).padStart(2, '0');
        var month = String(today.getMonth() + 1).padStart(2, '0');
        var year = today.getFullYear();
        var formattedDate = day + '-' + month + '-' + year;

        userFormData.submittedDate = formattedDate;

        var context = { userFormData };

        emailHelper.sendEmail(emailObj, template, context);
        Logger.info('successfully sending resume upload notification email');
        return true;
    } catch (error) {
        Logger.error('Error sending resume upload notification email: ' + error);
        return false;
    }
}

/**
 * Handles resume form submission by sending email and saving data.
 *
 * @param {Object} userFormData - Applicant form data.
 * @param {Object} uploadedFile - Uploaded resume file.
 * @returns {{success: boolean}} Result of the process.
 */
function processResumeForm(userFormData) {
    var emailSent = sendResumeEmail(userFormData);
    var customObject = saveResumeData(userFormData);

    return {
        success: customObject && emailSent
    };
}

module.exports = {
    processResumeForm: processResumeForm
};
