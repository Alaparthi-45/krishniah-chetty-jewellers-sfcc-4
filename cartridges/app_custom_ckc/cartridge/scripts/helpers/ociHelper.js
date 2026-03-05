'use strict';

var ociInventoryServeces = require('*/cartridge/scripts/services/ociservice');
var Logger = require('dw/system/Logger');

/**
 * Retrieves OCI location graph upload ID.
 * @param {string} tokenCreated - OCI access token.
 * @returns {string|Object|null} Upload ID, error JSON, or null.
 */
function getLocationGraph(tokenCreated) {
    var createUploadId = ociInventoryServeces.getUploadID(tokenCreated);
    var result = createUploadId.call();
    if (result && result.object && result.object.text) {
        try {
            var authResponseObj = JSON.parse(result.object.text);
            if (authResponseObj && authResponseObj.uploadId) {
                return authResponseObj.uploadId;
            }
        } catch (e) {
            Logger.error('Exception in location ID creation - {0}', e.message);
            return JSON.stringify({ error: 'Request creation failed' });
        }
    }
    return null;
}

/**
 * Calls OCI batch inventory update service.
 * @param {Object} ociBatchUpdated - Batch update payload.
 * @param {string} accesstoken - OCI access token.
 * @returns {Object|string|null} Parsed response, error JSON, or null.
 */
function getOCIBatchUpdate(ociBatchUpdated, accesstoken) {
    var createUploadId = ociInventoryServeces.getOCIBatchInventoryUpdated(ociBatchUpdated, accesstoken);
    var result = createUploadId.call();
    if (result && result.object && result.object.text) {
        try {
            var authResponseObj = JSON.parse(result.object.text);
            if (authResponseObj && authResponseObj.success) {
                return authResponseObj;
            }
        } catch (e) {
            Logger.error('Exception in Batch Update - {0}', e.message);
            return JSON.stringify({ error: 'Request creation failed' });
        }
    }
    return null;
}

module.exports = {
    getLocationGraph: getLocationGraph,
    getOCIBatchUpdate: getOCIBatchUpdate
};
