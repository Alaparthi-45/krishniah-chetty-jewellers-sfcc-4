/**
 * Job script: exportProductsForCRM
 * Writes a CSV file with product data for CRM consumption.
 * Columns: Product ID, Product Name, Description, Active
 */

'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var Transaction = require('dw/system/Transaction');
var productHelper = require('*/cartridge/scripts/helpers/productHelpers');
var log = Logger.getLogger('export-products-crm', 'export-products-crm');

var productsIter = null;
var csvFile = null;
var csvWriter = null;
var chunks = 0;

/**
 * Simple CSV escape: wrap in double quotes and double-up internal quotes
 * @param {string} value - raw value to escape for CSV
 * @returns {string} Escaped CSV value
 */
function csvEscape(value) {
    if (value === null || value === undefined) {
        return '';
    }
    var s = String(value);
    s = s.replace(/"/g, '""');
    return '"' + s + '"';
}

/**
 * Get display name for a product
 * @param {dw.catalog.Product} product - product object
 * @returns {string} product display name
 */
function getProductName(product) {
    if (!product) return '';
    if (product.name) return product.name;
    if (typeof product.getName === 'function') return product.getName();
    return '';
}

/**
 * Get a description for a product
 * @param {dw.catalog.Product} product - product object
 * @returns {string} product description (short or long)
 */
function getProductDescription(product) {
    if (!product) return '';
    if (product.shortDescription) return product.shortDescription;
    if (product.longDescription) return product.longDescription;
    if (typeof product.getShortDescription === 'function') return product.getShortDescription();
    return '';
}

/**
 * Called before the job step starts. Initializes the CSV file and product iterator.
 * @param {Object} parameters - Job parameters
 * @returns {Object} iterator
 */
exports.beforeStep = function (parameters) {
    var isEnabled = parameters.isEnabled;
    if (!isEnabled) {
        log.error('exportProductsForCRM job is not enabled, aborting.');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }

    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');

    var outputPath = parameters.outputPath || '/Impex/src/export/CRM/Products/';
    // Allow job to override file name; fall back to timestamped default
    var fileName = parameters.fileName && parameters.fileName.trim() ? parameters.fileName.trim() : ('commerceProducts_' + timestamp + '.csv');

    try {
        csvFile = new File(File.IMPEX + outputPath + fileName);
        csvWriter = new FileWriter(csvFile, 'UTF-8');

        // Write header (single literal includes newline to avoid useless concatenation)
        csvWriter.write('Product ID,Product Name,Description,Image URL,Active\n');
        log.info('CSV file created: {0}', csvFile.getFullPath());
    } catch (e) {
        log.error('Failed to create CSV file: {0}', e.message);
        return new Status(Status.ERROR, 'ERROR', 'Failed to create CSV file');
    }

    // Initialize product iterator
    productsIter = ProductMgr.queryAllSiteProducts();
    log.debug('exportProductsForCRM: product iterator initialized');
    return productsIter;
};

/**
 * Read next product from iterator
 * @returns {dw.catalog.Product|null} next product or null if done
 */
exports.read = function () {
    if (productsIter && productsIter.hasNext()) {
        return productsIter.next();
    }
    return null;
};

/**
 * Process step - filter products not yet exported to CRM
 * @param {dw.catalog.Product} product - product object
 * @returns {dw.catalog.Product|null} processed product (or null to skip)
 */
exports.process = function (product) {
    if (product && product.custom.isCRMExported === true) {
        return null;
    }
    return product;
};

/**
 * Write CSV lines for the provided products (chunk)
 * @param {Array} lines - array of product objects
 */
exports.write = function (lines) {
    if (!csvWriter) {
        log.error('CSV writer not initialized');
        return;
    }

    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        if (!product) {
            // skip invalid entries without using `continue` (lint rule)
        } else {
            var pid = product.ID || '';
            var name = getProductName(product) || '';
            var desc = getProductDescription(product) || '';
            var active = (product.online === true) ? 'true' : 'false';
            var productImageUrl = productHelper.getProductImageURL(product);
            var row = [csvEscape(pid), csvEscape(name), csvEscape(desc), csvEscape(productImageUrl), csvEscape(active)].join(',') + '\n';
            try {
                csvWriter.write(row);
                // Mark product as exported to CRM
                (function (prod) {
                    Transaction.wrap(function () {
                        prod.custom.isCRMExported = true;
                    });
                }(product));
            } catch (e) {
                log.error('Failed to write CSV row for product {0}: {1}', pid, e.message);
            }
        }
    }
    log.debug('Wrote {0} lines to CSV', lines.length);
};

exports.afterChunk = function () {
    chunks += 1;
    log.debug('Chunk {0} processed', chunks);
};

exports.getTotalCount = function () {
    return productsIter || 0;
};

exports.afterStep = function () {
    if (csvWriter) {
        try {
            csvWriter.close();
        } catch (e) {
            log.error('Error closing CSV writer: {0}', e.message);
        }
    }
    if (productsIter) {
        try { productsIter.close(); } catch (e) { /* ignore */ }
    }
    return new Status(Status.OK, 'OK', 'Export completed');
};
