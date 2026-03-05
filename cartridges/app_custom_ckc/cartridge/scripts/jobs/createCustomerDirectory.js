'use strict';

var File = require('dw/io/File');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var logger = Logger.getLogger('createCustomerDirectory', 'customerDirectory');

/**
 * Creates customer-specific directories in IMPEX and LIBRARY.
 *
 * @param {Object} params - Job parameters
 * @param {string} params.customerNumber - Customer number
 * @param {string} params.impexFolders - Comma-separated folder names for IMPEX (e.g., "pan,form60,Gallery")
 * @param {string} params.libraryFolders - Comma-separated folder names for LIBRARY (e.g., "Gallery,profile_images,astral_images,dyoj_customized_product_images")
 * @returns {dw.system.Status} Status object
 * @example
 * {
 *     customerNumber: "12345",
 *     impexFolders: "pan,form60,Gallery",
 *     libraryFolders: "Gallery,profile_images,astral_images,dyoj_customized_product_images"
 * }
 */
function execute(params) {
    try {
        var customerNumber = params.customerNumber;
        if (!customerNumber) {
            logger.error('Customer number is missing');
            return new Status(Status.ERROR, 'ERROR', 'Customer number is missing');
        }

        logger.info('Starting directory creation for customer: {0}', customerNumber);

        var impexBase = File.IMPEX + '/src/customers/' + customerNumber;
        var libraryBase = File.LIBRARIES + '/CKC/default/customers/' + customerNumber;

        new File(impexBase).mkdirs();
        new File(libraryBase).mkdirs();
        logger.info('Created base directories - IMPEX: {0}, LIBRARY: {1}', impexBase, libraryBase);

        if (params.impexFolders) {
            var impexFolders = params.impexFolders.split(',');
            for (var i = 0; i < impexFolders.length; i++) {
                var folder = impexFolders[i].trim();
                var folderPath = impexBase + '/' + folder;
                new File(folderPath).mkdirs();
                logger.debug('Created IMPEX folder: {0}', folderPath);
            }
            logger.info('Created {0} IMPEX folders', impexFolders.length);
        }

        if (params.libraryFolders) {
            var libraryFolders = params.libraryFolders.split(',');
            for (var j = 0; j < libraryFolders.length; j++) {
                var libFolder = libraryFolders[j].trim();
                var libFolderPath = libraryBase + '/' + libFolder;
                new File(libFolderPath).mkdirs();
                logger.debug('Created LIBRARY folder: {0}', libFolderPath);
            }
            logger.info('Created {0} LIBRARY folders', libraryFolders.length);
        }

        logger.info('Successfully created all directories for customer: {0}', customerNumber);
        return new Status(Status.OK, 'OK', 'All directories created for customer {0}', customerNumber);
    } catch (error) {
        logger.error('Failed to create directories for customer {0}: {1}', params.customerNumber, error.message);
        return new Status(Status.ERROR, 'ERROR', 'Directory creation failed');
    }
}

module.exports = {
    execute: execute
};
