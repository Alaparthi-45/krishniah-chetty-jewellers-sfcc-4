'use strict';

var CustomerMgr = require('dw/customer/CustomerMgr');
var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var File = require('dw/io/File');
var Site = require('dw/system/Site');

var logger = Logger.getLogger('createCustomerFolders', 'customerFolders');
var iterator = null;
var impexFolders = [];
var libraryFolders = [];
var totalCustomers = 0;
var processedCount = 0;

/**
 * Before step initialization
 * @param {dw.job.JobParameters} parameters - job parameters
 */
function beforeStep(parameters) {
    impexFolders = parameters.impexFolders ? parameters.impexFolders.split(',').map(function (f) { return f.trim(); }) : [];
    libraryFolders = parameters.libraryFolders ? parameters.libraryFolders.split(',').map(function (f) { return f.trim(); }) : [];

    logger.info('CreateCustomerFolders job started');
    logger.info('IMPEX Folders: {0}', impexFolders.join(', '));
    logger.info('Library Folders: {0}', libraryFolders.join(', '));

    iterator = CustomerMgr.queryProfiles(
        '(custom.isFolderCreated = {0} OR custom.isFolderCreated = NULL)',
        null,
        false
    );
    totalCustomers = iterator.count;
    logger.info('Total customers with isFolderCreated unchecked: {0}', totalCustomers);
}

/**
 * Get total count of customers
 * @returns {number} count
 */
function getTotalCount() {
    return totalCustomers;
}

/**
 * Read next profile
 * @returns {dw.customer.Profile} profile
 */
function read() {
    return iterator && iterator.hasNext() ? iterator.next() : null;
}

/**
 * Process profile
 * @param {dw.customer.Profile} profile - customer profile
 * @returns {dw.customer.Profile} profile
 */
function process(profile) {
    var customerNo = profile.customerNo;
    var siteID = Site.current.ID;
    var existingFolders = [];
    var missingFolders = [];
    var createdFolders = [];
    var failedFolders = [];

    logger.info('Processing Customer: {0}', customerNo);

    try {
        var impexBase = File.IMPEX + '/src/customers/' + customerNo;
        var libraryBase = File.LIBRARIES + '/' + siteID + '/default/customers/' + customerNo;

        // Check and create IMPEX folders
        for (var i = 0; i < impexFolders.length; i++) {
            var folderPath = impexBase + '/' + impexFolders[i];
            var folder = new File(folderPath);

            if (folder.exists()) {
                existingFolders.push('IMPEX/' + impexFolders[i]);
            } else {
                missingFolders.push('IMPEX/' + impexFolders[i]);
                if (folder.mkdirs()) {
                    createdFolders.push('IMPEX/' + impexFolders[i]);
                } else {
                    failedFolders.push('IMPEX/' + impexFolders[i]);
                }
            }
        }

        // Check and create Library folders
        for (var j = 0; j < libraryFolders.length; j++) {
            var libFolderPath = libraryBase + '/' + libraryFolders[j];
            var libFolder = new File(libFolderPath);

            if (libFolder.exists()) {
                existingFolders.push('LIBRARY/' + libraryFolders[j]);
            } else {
                missingFolders.push('LIBRARY/' + libraryFolders[j]);
                if (libFolder.mkdirs()) {
                    createdFolders.push('LIBRARY/' + libraryFolders[j]);
                } else {
                    failedFolders.push('LIBRARY/' + libraryFolders[j]);
                }
            }
        }

        logger.info('Customer {0} - Existing folders: {1}', customerNo, existingFolders.length > 0 ? existingFolders.join(', ') : 'None');
        logger.info('Customer {0} - Missing folders: {1}', customerNo, missingFolders.length > 0 ? missingFolders.join(', ') : 'None');

        if (failedFolders.length > 0) {
            logger.error('Customer {0} - Failed to create: {1}', customerNo, failedFolders.join(', '));
            return null;
        }

        if (createdFolders.length > 0) {
            logger.info('Customer {0} - Successfully created: {1}', customerNo, createdFolders.join(', '));
            Transaction.wrap(function () {
                profile.custom.isFolderCreated = true;
            });
            logger.info('Customer {0} - Attribute isFolderCreated updated to true', customerNo);
        } else {
            logger.info('Customer {0} - All folders exist, skipping attribute update', customerNo);
        }

        processedCount++;
        return profile;
    } catch (e) {
        logger.error('Customer {0} - Processing failed: {1}', customerNo, e.message);
        return null;
    }
}

/**
 * Write items
 * @param {dw.util.Collection} items - items
 */
function write(items) {
    logger.info('Batch write completed for {0} profiles', items.size());
}

/**
 * After step cleanup
 * @param {boolean} success - success flag
 * @returns {dw.system.Status} status
 */
function afterStep(success) {
    if (iterator) {
        iterator.close();
    }
    logger.info('Job Summary');
    logger.info('Total customers processed: {0}/{1}', processedCount, totalCustomers);
    logger.info(success ? 'CreateCustomerFolders job completed successfully' : 'CreateCustomerFolders job failed');
    return new Status(success ? Status.OK : Status.ERROR);
}

module.exports = {
    beforeStep: beforeStep,
    getTotalCount: getTotalCount,
    read: read,
    process: process,
    write: write,
    afterStep: afterStep
};
