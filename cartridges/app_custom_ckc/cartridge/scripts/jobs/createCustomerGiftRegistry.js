'use strict';

var File = require('dw/io/File');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');

/**
 * Creates a customer-specific directory in IMPEX if it does not already exist.
 *
 * @param {string} params - Unique identifier of the customer
 * @returns {dw.system.Status} Status object indicating success or failure of the operation
 */
function execute(params) {
    try {
        var customerNumber = params.customerNumber;
        var registryId = params.registryId;
        if (!customerNumber) {
            return new Status(Status.ERROR, 'ERROR', 'Customer number is missing');
        }

        var directoryPath = File.IMPEX + '/customers/' + customerNumber + '/GiftRegistry/' + registryId;
        var directory = new File(directoryPath);

        // Create only if directory doesn't exist
        if (!directory.exists()) {
            directory.mkdirs();
        }

        return new Status(Status.OK, 'OK', 'Customer directory processed for customer {0} {1}', customerNumber, registryId);
    } catch (error) {
        Logger.error('Failed to process directory for customer {0}: {1}', params.customerNumber, error.message);
        return new Status(Status.ERROR, 'ERROR', 'Directory creation failed');
    }
}

module.exports = {
    execute: execute
};
