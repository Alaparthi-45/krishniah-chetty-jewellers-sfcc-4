'use strict';

var File = require('dw/io/File');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');

/**
 * Moves an astral image from IMPEX to Shared Library.
 * 1. Scans IMPEX for files starting with 'astroImage_'
 * 2. Creates destination directory in Shared Library if needed.
 * 3. Deletes any existing astral images for the customer to keep folder clean.
 * 4. Moves the new file to the destination.
 *
 * @param {Object} params - Job parameters (unused, we scan)
 * @param {dw.job.StepExecution} stepExecution - Step execution context
 * @returns {dw.system.Status} Status object
 */
function execute() {
    var logger = Logger.getLogger('AstralImgUpload', 'astralimg');
    try {
        var impexDir = new File(File.IMPEX);
        var files = impexDir.listFiles(function (f) {
            return f.isFile() && f.getName().indexOf('astroImage_') === 0;
        });

        if (!files || files.length === 0) {
            logger.info('MoveAstralImage: No astral image files found in IMPEX');
            return new Status(Status.OK, 'OK', 'No astral image files found');
        }

        for (var i = 0; i < files.length; i++) {
            var sourceFile = files[i];
            var fileName = sourceFile.getName();

            // Expected format: astroImage_{customerNo}_{timestamp}.ext
            var parts = fileName.split('_');
            if (parts.length >= 3) {
                var customerNumber = parts[1];

                // Destination: Shared Library
                var directoryPath = File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/astral_images';
                var directory = new File(directoryPath);
                var dirCreatedOrExists = true;

                // Create directory if it doesn't exist
                if (!directory.exists()) {
                    if (!directory.mkdirs()) {
                        logger.error('MoveAstralImage: Failed to create directory {0}', directoryPath);
                        dirCreatedOrExists = false;
                    } else {
                        logger.info('MoveAstralImage: Created directory {0}', directoryPath);
                    }
                } else {
                    // Directory exists, clear old images to ensure only the latest one remains
                    var oldFiles = directory.listFiles();
                    if (oldFiles) {
                        for (var j = 0; j < oldFiles.length; j++) {
                            var oldFile = oldFiles[j];
                            if (oldFile.isFile()) {
                                oldFile.remove();
                                logger.info('MoveAstralImage: Removed old file {0}', oldFile.getName());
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
                        logger.info('MoveAstralImage: Successfully moved {0} to {1}', fileName, directoryPath);
                    } else {
                        logger.error('MoveAstralImage: Failed to move {0}', fileName);
                    }
                }
            } else {
                logger.error('MoveAstralImage: Invalid filename format {0}, skipping.', fileName);
            }
        }

        return new Status(Status.OK, 'OK', 'Astral image files processed');
    } catch (error) {
        logger.error('MoveAstralImage: Exception - {0}', error.message);
        return new Status(Status.ERROR, 'ERROR', error.message);
    }
}

module.exports = {
    execute: execute
};
