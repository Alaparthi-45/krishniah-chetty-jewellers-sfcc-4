'use strict';

/**
 * Invoice Helpers for Order Management
 */

var invoiceLog = require('dw/system/Logger').getLogger('invoice', 'invoice');
var Resource = require('dw/web/Resource');

/**
 * Gets the Bill ID for invoice generation based on order type
 * @param {Object} order - Order object containing order details
 * @returns {string|null} Bill ID for invoice generation or null if not found
 */
function getBillId(order) {
    var billId = null;

    try {
        // Check if order has custom fields for different order types
        if (order.custom && order.custom.prepaidGiftVoucherOrderID) {
            // For Advance Orders, use the Bill ID from prepaidGiftVoucherOrderID
            billId = order.custom.prepaidGiftVoucherOrderID;
            invoiceLog.debug('Found Bill ID from prepaidGiftVoucherOrderID: {0}', billId);
        } else if (order.custom && order.custom.erpOrderID) {
            // For PS/PG/Customized Orders, use ERP Order ID
            billId = order.custom.erpOrderID;
            invoiceLog.debug('Found Bill ID from erpOrderID: {0}', billId);
        } else if (order.custom && order.custom.inspectionBillNo) {
            // Check inspection bill number which stores ERP order ID and BillID
            billId = order.custom.inspectionBillNo;
            invoiceLog.debug('Found Bill ID from inspectionBillNo: {0}', billId);
        }

        // Fallback to order number if no custom fields found
        if (!billId) {
            billId = order.orderNo || order.orderNumber;
            invoiceLog.warn('No custom Bill ID found, using order number: {0}', billId);
        }
    } catch (e) {
        invoiceLog.error('Error getting Bill ID: {0}', e.message);
    }

    return billId;
}

/**
 * Converts Base64 encoded PDF response to downloadable format
 * @param {string} base64Response - Base64 encoded PDF content
 * @returns {Object} Object containing PDF data and metadata
 */
function processPdfResponse(base64Response) {
    try {
        // The response appears to be a Base64 encoded PDF
        // Remove any JSON wrapper if present and extract the Base64 content
        var pdfBase64 = base64Response;

        // If response is wrapped in JSON, extract the PDF content
        if (base64Response.indexOf('[') === 0) {
            try {
                var responseArray = JSON.parse(base64Response);
                if (responseArray && responseArray.length > 0) {
                    pdfBase64 = responseArray[0];
                }
            } catch (jsonError) {
                invoiceLog.warn('Response is not valid JSON, treating as plain Base64: {0}', jsonError.message);
            }
        }

        return {
            success: true,
            pdfContent: pdfBase64,
            mimeType: 'application/pdf',
            fileName: 'invoice_' + Date.now() + '.pdf'
        };
    } catch (e) {
        invoiceLog.error('Error processing PDF response: {0}', e.message);
        return {
            success: false,
            error: Resource.msg('error.invoice.pdf.processing', 'som', null),
            errorCode: 'PDF_PROCESSING_ERROR',
            exception: e.message
        };
    }
}

/**
 * Validates if the given string is a valid Bill ID format
 * @param {string} billId - Bill ID to validate
 * @returns {boolean} true if valid, false otherwise
 */
function isValidBillId(billId) {
    // Add validation logic based on your Bill ID format requirements
    return billId && billId.length > 0 && typeof billId === 'string';
}

/**
 * Calls the external invoice service to generate the invoice PDF
 * @param {string} billId - Bill ID for which to generate the invoice
 * @param {string} productID - Product ID to determine the service endpoint
 * @param {boolean} [skipPid] - If true, skips productID validation/routing and uses CKCJ invoice service
 * @param {string} [entity] - Optional entity code used for service routing (e.g. `CKCJ` or `CKCS`)
 * @returns {Object} Result object containing success status and PDF data or error information
 */
function callInvoiceService(billId, productID, skipPid, entity) {
    try {
        if (!isValidBillId(billId)) {
            return {
                success: false,
                error: Resource.msg('error.invalid.bill.id', 'som', null),
                errorCode: 'INVALID_BILL_ID'
            };
        }

        if (!skipPid && !entity) {
            if (!productID || typeof productID !== 'string') {
                return {
                    success: false,
                    error: Resource.msg('error.invoice.invalid.product', 'som', null),
                    errorCode: 'INVALID_PRODUCT_ID'
                };
            }
        }

        var sapHelper = require('*/cartridge/scripts/services/sapHelper');
        var result;
        var params = {
            billNo: billId
        };

        if (skipPid) {
            result = sapHelper.generateInvoiceCKCJ(params);
        } else if ((productID && productID.indexOf('CKCJ') === 0) || (entity && entity === 'CKCJ')) {
            result = sapHelper.generateInvoiceCKCJ(params);
        } else if ((productID && productID.indexOf('CKCS') === 0) || (entity && entity === 'CKCS')) {
            result = sapHelper.generateInvoiceCKCPL(params);
        } else {
            return {
                success: false,
                error: Resource.msg('error.invoice.invalid.product', 'som', null),
                errorCode: 'INVALID_PRODUCT_ID'
            };
        }

        if (result && result.ok) {
            var responseData = result.object;
            if (!responseData) {
                return {
                    success: false,
                    error: Resource.msg('error.invoice.empty.response', 'som', null),
                    errorCode: 'EMPTY_RESPONSE'
                };
            }

            var pdfResult = processPdfResponse(responseData);
            if (pdfResult && pdfResult.success) {
                invoiceLog.info('Invoice generated successfully for Bill ID: {0}', billId);
                return {
                    success: true,
                    pdfContent: pdfResult.pdfContent,
                    fileName: pdfResult.fileName,
                    mimeType: pdfResult.mimeType
                };
            }

            return {
                success: false,
                error: (pdfResult && pdfResult.error) || Resource.msg('error.invoice.pdf.processing', 'som', null),
                errorCode: (pdfResult && pdfResult.errorCode) || 'PDF_PROCESSING_ERROR',
                exception: pdfResult && pdfResult.exception
            };
        }

        var errorMessage = (result && result.errorMessage) || 'Unknown service error';
        invoiceLog.error('Invoice service failed: {0}', errorMessage);
        return {
            success: false,
            error: Resource.msg('error.invoice.service.failed', 'som', null),
            errorCode: 'SERVICE_FAILED',
            serviceError: errorMessage
        };
    } catch (e) {
        invoiceLog.error('Exception in callInvoiceService: {0}', e.message);
        return {
            success: false,
            error: Resource.msg('error.invoice.general', 'som', null),
            errorCode: 'EXCEPTION',
            exception: e.message
        };
    }
}

module.exports = {
    getBillId: getBillId,
    processPdfResponse: processPdfResponse,
    isValidBillId: isValidBillId,
    callInvoiceService: callInvoiceService
};
