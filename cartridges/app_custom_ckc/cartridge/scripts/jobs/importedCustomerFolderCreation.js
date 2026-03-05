'use strict';

var CustomerMgr = require('dw/customer/CustomerMgr');
var File = require('dw/io/File');
var Logger = require('dw/system/Logger');
var Transaction = require('dw/system/Transaction');
var Status = require('dw/system/Status');

var log = Logger.getLogger('ImportedCustomerFolder', 'job');

/**
 * Update profile flag
 * @param {dw.customer.Profile} profile - Customer profile
 * @returns {boolean} - true if update successful, false otherwise
 */
function updateProfile(profile) {
    if (!profile) {
        return false;
    }
    try {
        Transaction.wrap(function () {
            profile.custom.isFolderCreated = true;
        });
        return true;
    } catch (e) {
        log.error('Error updating profile for customer {0}: {1}', profile.customerNo, e.message);
        return false;
    }
}

/**
 * Execute job to create LIBRARIES folders for imported customers
 * @returns {dw.system.Status} Job execution status
 */
function execute() {
    var searchQuery = null;
    var processedCount = 0;
    var errorCount = 0;

    try {
        searchQuery = CustomerMgr.queryProfiles('custom.isImportedCustomer = {0} AND custom.isFolderCreated != {1}', null, true, true);

        if (!searchQuery) {
            log.error('Failed to execute customer query');
            return new Status(Status.ERROR, 'QUERY_ERROR', 'Failed to query customers');
        }

        while (searchQuery.hasNext()) {
            var profile = searchQuery.next();

            if (!profile || !profile.customerNo) {
                log.warn('Invalid profile found, skipping');
                errorCount++;
            } else {
                try {
                    var customerFolder = File.LIBRARIES + '/CKC/default/customer' + File.SEPARATOR + profile.customerNo;
                    var folder = new File(customerFolder);
                    var galleryFolder = new File(customerFolder + File.SEPARATOR + 'Gallery');
                    var inscriptionFolder = new File(customerFolder + File.SEPARATOR + 'Inscription');

                    if ((!folder.exists() && !folder.mkdirs()) || (!galleryFolder.exists() && !galleryFolder.mkdirs()) || (!inscriptionFolder.exists() && !inscriptionFolder.mkdirs())) {
                        log.error('Failed to create customer folder for customer {0}', profile.customerNo);
                        errorCount++;
                    } else if (updateProfile(profile)) {
                        processedCount++;
                    } else {
                        errorCount++;
                    }
                } catch (e) {
                    log.error('Error creating folder for customer {0}: {1}', profile.customerNo, e.message);
                    errorCount++;
                }
            }
        }
    } catch (e) {
        log.error('Job execution error: {0}', e.message);
        return new Status(Status.ERROR, 'EXECUTION_ERROR', e.message);
    } finally {
        if (searchQuery) {
            searchQuery.close();
        }
    }

    log.info('Job completed. Processed: {0}, Errors: {1}', processedCount, errorCount);

    if (errorCount > 0 && processedCount === 0) {
        return new Status(Status.ERROR, 'ALL_FAILED', 'All customer folder creations failed');
    }

    return processedCount > 0 ? new Status(Status.OK) : new Status(Status.OK, 'NO_DATA', 'No customers to process');
}

module.exports = {
    execute: execute
};
