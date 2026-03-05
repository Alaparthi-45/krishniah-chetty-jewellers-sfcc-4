
'use strict';

var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Transaction = require('dw/system/Transaction');
var customLogger = require('dw/system/Logger').getLogger('WeddingRegistry', 'WeddingRegistry');

/**
 * Creates or updates a customerRegistryInvite custom object for a registry invite.
 *
 * @param {dw.customer.Customer} customer - The customer object.
 * @param {string} registryId - The registry ID.
 * @param {string|Array} invitedList - The invited list (JSON string or array).
 * @param {string|Array} uploadedFileNamesParam - Uploaded file names (JSON string or array).
 * @returns {string|null} The custom object key if successful, otherwise null.
 */
function createRegistryInvite(customer, registryId, invitedList, uploadedFileNamesParam) {
    var customerId = customer.ID;
    var customerEmail = customer.profile ? customer.profile.email : '';
    if (!customerEmail) {
        customLogger.error('Cannot create RegistryInvite: Customer email missing');
        return null;
    }
    var key = customerId + '_' + customerEmail + '_' + registryId;
    try {
        Transaction.wrap(function () {
            var co = CustomObjectMgr.getCustomObject('customerRegistryInvite', key);
            if (!co) {
                co = CustomObjectMgr.createCustomObject('customerRegistryInvite', key);
            }
            co.custom.customerId = customerId;
            co.custom.RegistryId = registryId;
            co.custom.customerInvitedList = typeof invitedList === 'string' ? invitedList : JSON.stringify(invitedList);
            co.custom.registryUploadedFiles = typeof uploadedFileNamesParam === 'string' ? uploadedFileNamesParam : JSON.stringify(uploadedFileNamesParam);
            co.custom.isActive = true;
        });
    } catch (e) {
        customLogger.error('Error creating/updating customerRegistryInvite: {0}', e.message);
        return null;
    }
    return key;
}

/**
 * Helper functions for registry invite custom object management.
 * @module registryHelpers
 */
module.exports = {
    createRegistryInvite: createRegistryInvite
};
