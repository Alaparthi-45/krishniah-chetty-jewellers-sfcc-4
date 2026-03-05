'use strict';

var File = require('dw/io/File');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');

/**
 * Creates inscription product folder for a customer
 * @param {dw.job.JobParameters} parameters - Job parameters
 * @returns {dw.system.Status} Job execution status
 */
function execute(parameters) {
    var logger = Logger.getLogger('CreateProductFolder', 'CreateProductFolder');
    var customerNumber = parameters.customerNumber;
    var productId = parameters.productId;

    if (!customerNumber || !productId) {
        logger.error('Customer number and product ID are required');
        return new Status(Status.ERROR, 'MISSING_PARAMETER', 'Customer number and product ID are required');
    }

    logger.info('Creating inscription product folder for customer: {0}, product: {1}', customerNumber, productId);

    try {
        var inscriptionDir = new File(File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/Inscription/' + productId);

        if (!inscriptionDir.exists()) {
            if (!inscriptionDir.mkdirs()) {
                logger.error('Failed to create inscription product directory: {0}', inscriptionDir.fullPath);
                return new Status(Status.ERROR, 'DIRECTORY_CREATION_FAILED', 'Failed to create inscription product directory');
            }
            logger.info('Created inscription product directory: {0}', inscriptionDir.fullPath);
        } else {
            logger.info('Inscription product directory already exists: {0}', inscriptionDir.fullPath);
        }

        return new Status(Status.OK);
    } catch (e) {
        logger.error('Error creating inscription product folder: {0}', e.message);
        return new Status(Status.ERROR, 'EXECUTION_ERROR', e.message);
    }
}

module.exports.execute = execute;
