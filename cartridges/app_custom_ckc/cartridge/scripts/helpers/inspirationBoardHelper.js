'use strict';

var File = require('dw/io/File');

/**
 * Handles inspiration board operations including validation, loading images, and deletion
 * @param {string} action - The action to perform ('validate', 'loadImages', 'delete')
 * @param {Object} params - Parameters for the action
 * @returns {Object} Result object with success/error information
 */
function handle(action, params) {
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
    var validExts = ['.jpg', '.jpeg', '.png'];
    var extPref = preferenceHelper.getCustomPreference('inspirationBoardValidExtensions');

    if (extPref) {
        try {
            validExts = JSON.parse(extPref);
        } catch (e) {
            // Use defaults
        }
    }

    if (action === 'validate') {
        if (!params.fileName) return { valid: false, error: 'No file selected' };

        var fileName = params.fileName.toLowerCase();
        var validExt = validExts.some(function (ext) { return fileName.endsWith(ext); });
        if (!validExt) return { valid: false, error: 'Invalid file type' };

        if (params.contentType) {
            var validPrefix = preferenceHelper.getCustomPreference('inspirationBoardValidContentTypePrefix') || 'image/';
            if (!params.contentType.startsWith(validPrefix)) {
                return { valid: false, error: 'Invalid content type' };
            }
        }

        return { valid: true };
    }

    if (action === 'loadImages') {
        try {
            var guestId = preferenceHelper.getCustomPreference('inspirationBoardGuestUserIdentifier') || 'GuestUsers';
            var customerNumber = (params.customer && params.customer.isAuthenticated() && params.customer.profile && params.customer.profile.customerNo) ? params.customer.profile.customerNo : guestId;

            var dir = new File(File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/Gallery');
            if (!dir.exists() || !dir.isDirectory()) return [];

            var files = dir.listFiles();
            if (!files) return [];

            var images = [];
            var checkExtension = function (fileNameToCheck, extensions) {
                return extensions.some(function (ext) { return fileNameToCheck.endsWith(ext); });
            };

            for (var i = 0; i < files.length; i++) {
                var file = files[i];
                if (file && file.isFile()) {
                    var currentFileName = file.name.toLowerCase();
                    var isValid = checkExtension(currentFileName, validExts);

                    if (isValid) {
                        images.push({
                            id: file.name,
                            url: '/on/demandware.static/-/Sites-CKC-Library/default/customers/' + customerNumber + '/Gallery/' + file.name,
                            title: file.name
                        });
                    }
                }
            }
            return images;
        } catch (e) {
            return [];
        }
    }

    if (action === 'delete') {
        try {
            if (!params.fileName) return { success: false, error: 'No filename provided' };

            var deleteGuestId = preferenceHelper.getCustomPreference('inspirationBoardGuestUserIdentifier') || 'GuestUsers';
            var deleteCustomerNumber = (params.customer && params.customer.isAuthenticated() && params.customer.profile && params.customer.profile.customerNo) ? params.customer.profile.customerNo : deleteGuestId;

            var deleteDir = new File(File.LIBRARIES + '/CKC/default/customers/' + deleteCustomerNumber + '/Gallery');
            if (!deleteDir.exists() || !deleteDir.isDirectory()) {
                return { success: false, error: 'Gallery directory not found' };
            }

            var fileToDelete = new File(deleteDir, params.fileName);
            if (!fileToDelete.exists()) {
                return { success: false, error: 'File not found' };
            }

            return fileToDelete.remove() ? { success: true } : { success: false, error: 'Failed to delete file' };
        } catch (e) {
            return { success: false, error: e.message };
        }
    }

    return { valid: false, error: 'Unknown action' };
}

module.exports = { handle: handle };
