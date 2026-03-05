'use strict';

var File = require('dw/io/File');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');

/**
 * Creates inspiration board gallery directory for a customer
 * @param {dw.job.JobParameters} parameters - Job parameters
 * @returns {dw.system.Status} Job execution status
 */
function execute(parameters) {
    var logger = Logger.getLogger('CreateGalleryJob', 'CreateGalleryJob');
    var customerNumber = parameters.customerNumber;

    if (!customerNumber) {
        logger.error('Customer number parameter is required');
        return new Status(Status.ERROR, 'MISSING_PARAMETER', 'Customer number is required');
    }

    logger.info('Creating inspiration board gallery for customer: {0}', customerNumber);

    try {
        // Create customer base directory
        var customerBaseDir = new File(File.LIBRARIES + '/CKC/default/customers/' + customerNumber);
        if (!customerBaseDir.exists()) {
            if (!customerBaseDir.mkdirs()) {
                logger.error('Failed to create customer base directory: {0}', customerBaseDir.fullPath);
                return new Status(Status.ERROR, 'DIRECTORY_CREATION_FAILED', 'Failed to create customer base directory');
            }
            logger.info('Created customer base directory: {0}', customerBaseDir.fullPath);
        }

        // Create Gallery subdirectory
        var galleryDir = new File(customerBaseDir, 'Gallery');
        if (!galleryDir.exists()) {
            if (!galleryDir.mkdir()) {
                logger.error('Failed to create Gallery directory: {0}', galleryDir.fullPath);
                return new Status(Status.ERROR, 'DIRECTORY_CREATION_FAILED', 'Failed to create Gallery directory');
            }
            logger.info('Created Gallery directory: {0}', galleryDir.fullPath);
        } else {
            logger.info('Gallery directory already exists: {0}', galleryDir.fullPath);
        }

        logger.info('Successfully created inspiration board gallery structure for customer: {0}', customerNumber);
        return new Status(Status.OK);
    } catch (e) {
        logger.error('Error creating inspiration board gallery: {0}', e.message);
        return new Status(Status.ERROR, 'EXECUTION_ERROR', e.message);
    }
}

module.exports.execute = execute;
