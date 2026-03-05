'use strict';

var File = require('dw/io/File');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');

/**
 * Moves an customized image from IMPEX to Shared Library.
 * 1. Scans IMPEX for files starting with 'customizedImage_'
 * 2. Creates destination directory in Shared Library if needed.
 * 3. Deletes any existing customized images for the customer to keep folder clean.
 * 4. Moves the new file to the destination.
 *
 * @param {Object} params - Job parameters (unused, we scan)
 * @param {dw.job.StepExecution} stepExecution - Step execution context
 * @returns {dw.system.Status} Status object
 */
function execute() {
    var logger = Logger.getLogger('customozeProductImageJob', 'customozeProduct');
    try {
        var impexDir = new File(File.IMPEX);

        // List files starting with 'DYOJAPP__'
        var files = impexDir.listFiles(function (file) {
            return !file.directory && file.name.indexOf('DYOJAPP__') === 0;
        });

        if (!files || files.length === 0) {
            logger.info('No DYOJAPP files found in IMPEX to process.');
            return new Status(Status.OK);
        }

        logger.info('Found {0} files to process.', files.length);

        var filesList = files.toArray ? files.toArray() : files; // Ensure it is an iterable array

        filesList.forEach(function (file) {
            var fileName = file.name;

            // Filename format expected: DYOJAPP__{CustomerNo}__{Timestamp}__{Count}__{ProductName}.ext
            var parts = fileName.split('__');

            // Validation: DYOJAPP (0), CustomerNo (1), Timestamp (2), Count (3), ProductName (4+)
            if (parts.length < 5) {
                logger.warn('Invalid filename format: {0}. Skipping.', fileName);
                return;
            }

            var customerNumber = parts[1];
            var cnt = parseInt(parts[3], 10);

            // Reconstruct Product Name + Extension (in case name contains __)
            var productNameWithExt = parts.slice(4).join('__');

            // Extract extension
            var lastDotIndex = productNameWithExt.lastIndexOf('.');
            if (lastDotIndex === -1) {
                logger.warn('File has no extension: {0}. Skipping.', fileName);
                return;
            }

            var prodNameOnly = productNameWithExt.substring(0, lastDotIndex);
            var ext = productNameWithExt.substring(lastDotIndex);

            // Construct Destination Filename: {ProductName}_{Count}.ext (omit count if 0)
            var destFileName = prodNameOnly + (cnt > 0 ? '_' + cnt : '') + ext;

            if (!customerNumber) {
                logger.warn('Could not extract customer number from file: {0}. Skipping.', fileName);
                return;
            }

            // Destination: /CKC/default/customers/' + customerNumber + '/dyoj_customized_product_images'
            // We use File.LIBRARIES which maps to /Libraries
            // User path starts with /CKC, assuming it's a library ID.
            var targetDirPath = File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/dyoj_customized_product_images';
            var targetDir = new File(targetDirPath);

            if (!targetDir.exists()) {
                targetDir.mkdirs();
            }

            // Move the file (Renaming it to the clean destFileName)
            var targetFile = new File(targetDir, destFileName);
            if (targetFile.exists()) {
                // If collision, we might overwrite or skip. Overwriting is safer for updates.
                targetFile.remove();
            }

            var moved = file.renameTo(targetFile);
            if (moved) {
                logger.debug('Successfully moved {0} to {1}', fileName, targetFile.fullPath);
            } else {
                logger.error('Failed to move {0} to {1}', fileName, targetFile.fullPath);
            }
        });
    } catch (error) {
        logger.error('Error in customozeProductImageJob: {0}', error.message);
        return new Status(Status.ERROR, 'ERROR', error.message);
    }
    return new Status(Status.OK);
}

module.exports = {
    execute: execute
};
