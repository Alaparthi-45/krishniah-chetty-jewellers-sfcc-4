'use strict';

/**
 * Invoice Download Entry Point
 * Initializes invoice download functionality for order management
 */

var invoiceDownload = require('../invoiceDownload');

module.exports = function () {
    // Initialize invoice download functionality
    invoiceDownload.initInvoiceDownload();
};
