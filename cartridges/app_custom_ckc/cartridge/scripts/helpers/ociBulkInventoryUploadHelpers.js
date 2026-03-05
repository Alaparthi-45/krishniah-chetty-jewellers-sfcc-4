'use strict';

/**
 * OCI bulk inventory upload helpers.
 * Uses dw.net.HTTPClient.sendMultiPart() to send multipart/form-data with a CSV file.
 */

/**
 * Returns true if a value is non-empty after trimming.
 * @param {*} value - any
 * @returns {boolean} True when value has text
 */
function hasText(value) {
    return value !== null && value !== undefined && String(value).replace(/^\s+|\s+$/g, '') !== '';
}

/**
 * Upload a CSV file to OCI using multipart/form-data.
 *
 * Notes:
 * - When using HTTPClient.sendMultiPart(parts), SFCC automatically generates the multipart boundary
 *   and sets the correct Content-Type header including the boundary.
 * - Do NOT manually set a Content-Type header unless the target API explicitly requires it.
 *
 * @param {dw.io.File} csvFile - the CSV file to upload
 * @returns {{ok: boolean, statusCode: number, statusMessage: string, text: string, errorText: string}} Result object
 */
function uploadInventoryCsv(csvFile) {
    var result = {
        ok: false,
        statusCode: 0,
        statusMessage: '',
        text: '',
        errorText: ''
    };

    if (!csvFile || !csvFile.exists() || !csvFile.isFile()) {
        result.errorText = 'CSV file not found or not a file';
        return result;
    }

    var uploadService = require('*/cartridge/scripts/services/ociBulkInventoryUploadService');

    return uploadService.uploadCsv(csvFile);
}

module.exports = {
    uploadInventoryCsv: uploadInventoryCsv,
    hasText: hasText
};
