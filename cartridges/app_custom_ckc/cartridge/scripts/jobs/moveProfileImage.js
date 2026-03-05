'use strict';

var File = require('dw/io/File');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var CustomerMgr = require('dw/customer/CustomerMgr');
var Transaction = require('dw/system/Transaction');

/**
 * Updates the customer profile image URL
 * @param {string} customerNumber - Customer Number
 * @param {string} fileName - File Name
 */
function updateCustomerProfile(customerNumber, fileName) {
    var profile = CustomerMgr.getProfile(customerNumber);
    if (profile) {
        // Store only the relative path for use with URLUtils.staticURL
        var imagePath = 'customers/' + customerNumber + '/profile_images/' + fileName;

        Transaction.wrap(function () {
            profile.custom.profileImage = imagePath;
        });
    }
}

/**
 * Moves a profile image from IMPEX to Shared Library.
 * 1. Scans IMPEX for files starting with 'ProfileImg_'
 * 2. Creates destination directory in Shared Library if needed.
 * 3. Deletes any existing profile images for the customer to keep folder clean.
 * 4. Moves the new file to the destination.
 * 5. Updates the Customer Profile with the public static URL.
 *
 * @param {Object} params - Job parameters (unused, we scan)
 * @param {dw.job.StepExecution} stepExecution - Step execution context
 * @returns {dw.system.Status} Status object
 */
function execute() {
    var logger = Logger.getLogger('ProfileImgUpload', 'profileimg');
    try {
        var impexDir = new File(File.IMPEX);
        var files = impexDir.listFiles(function (f) {
            return f.isFile() && f.getName().indexOf('ProfileImg_') === 0;
        });

        if (!files || files.length === 0) {
            return new Status(Status.OK, 'OK', 'No files found');
        }

        for (var i = 0; i < files.length; i++) {
            var sourceFile = files[i];
            var fileName = sourceFile.getName();

            // Expected format: ProfileImg_{customerNo}_{timestamp}.ext
            var parts = fileName.split('_');
            if (parts.length >= 3) {
                var customerNumber = parts[1];

                // Destination: Shared Library
                var directoryPath = File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/profile_images';
                var directory = new File(directoryPath);
                var dirCreatedOrExists = true;

                // Create directory if it doesn't exist
                if (!directory.exists()) {
                    if (!directory.mkdirs()) {
                        logger.error('MoveProfileImage: Failed to create directory {0}', directoryPath);
                        dirCreatedOrExists = false;
                    }
                } else {
                    // Directory exists, clear old images to ensure only the latest one remains
                    var oldFiles = directory.listFiles();
                    if (oldFiles) {
                        for (var j = 0; j < oldFiles.length; j++) {
                            var oldFile = oldFiles[j];
                            if (oldFile.isFile()) {
                                oldFile.remove();
                            }
                        }
                    }
                }

                if (dirCreatedOrExists) {
                    var targetFile = new File(directory, fileName);

                    // Remove existing target if it exists (overwrite)
                    if (targetFile.exists()) {
                        targetFile.remove();
                    }

                    if (sourceFile.renameTo(targetFile)) {
                        updateCustomerProfile(customerNumber, fileName);
                    } else {
                        logger.error('MoveProfileImage: Failed to move {0}', fileName);
                    }
                }
            } else {
                logger.error('MoveProfileImage: Invalid filename format {0}, skipping.', fileName);
            }
        }

        return new Status(Status.OK, 'OK', 'Files processed');
    } catch (error) {
        logger.error('MoveProfileImage: Exception - {0}', error.message);
        return new Status(Status.ERROR, 'ERROR', error.message);
    }
}

module.exports = {
    execute: execute
};
