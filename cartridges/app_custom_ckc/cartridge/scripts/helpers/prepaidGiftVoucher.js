'use strict';

var sap = require('int_sap/cartridge/scripts/services/sapHelper');
var Resource = require('dw/web/Resource');

/**
 * Common function to validate prepaid vouchers via SAP.
 *
 * @param {Object} voucherInfo - Voucher details (customerNo, voucherNumber, productId, Listprice)
 * @param {string} entityType - Entity identifier ('CKCS' or 'CKCJ')
 * @returns {Object} { denomination, success, message, errorCode }
 */
function validatePrepaidVoucher(voucherInfo, entityType) {
    var response = {
        denomination: '',
        success: false,
        errorCode: '',
        message: ''
    };

    try {
        var requestData = {
            ImKunnr: voucherInfo.customerNo || '',
            ItBatch: {
                item: {
                    Charg: voucherInfo.productId || '',
                    Listprice: voucherInfo.Listprice
                        ? voucherInfo.Listprice.toFixed(2)
                        : '0.00'
                }
            },
            ItGvIn: {
                item: {
                    GvNum: voucherInfo.voucherNumber || '',
                    Amount: ''
                }
            }
        };

        var results;

        // Call respective SAP service based on entity type
        if (entityType === 'CKCJ') {
            results = sap.validateGiftVoucherCkcj(requestData);
        } else {
            results = sap.validateGiftVoucher(requestData);
        }

        if (!results || !results.object || !results.object[0]) {
            response.errorCode = 'NO_RESPONSE';
            response.message = Resource.msgf(
                'error.no.response.sap',
                'voucher',
                null,
                entityType
            );
            return response;
        }

        var resultObj = results.object[0];
        response.denomination = resultObj.denomination || '';
        response.message = resultObj.message
            || Resource.msgf('success.voucher.validated', 'voucher', null, entityType);
        response.success = true;
    } catch (e) {
        response.errorCode = 'EXCEPTION';
        response.message = e.message
            || Resource.msgf('error.exception.sap.validation', 'voucher', null, entityType);
    }

    return response;
}

/**
 * Validate prepaid voucher for CKCS entity.
 *
 * @param {Object} voucherInfo - Voucher details
 * @returns {Object} Validation response
 */
function validatePrepaidVoucherCKCS(voucherInfo) {
    return validatePrepaidVoucher(voucherInfo, 'CKCS');
}

/**
 * Validate prepaid voucher for CKCJ entity.
 *
 * @param {Object} voucherInfo - Voucher details
 * @returns {Object} Validation response
 */
function validatePrepaidVoucherCKCJ(voucherInfo) {
    return validatePrepaidVoucher(voucherInfo, 'CKCJ');
}

module.exports = {
    validatePrepaidVoucherCKCS: validatePrepaidVoucherCKCS,
    validatePrepaidVoucherCKCJ: validatePrepaidVoucherCKCJ
};
