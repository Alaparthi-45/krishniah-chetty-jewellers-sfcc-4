/**
 * Job script will be scheduled to get product inventory from SFCC productcatalog and import to SFCC[inventory xml] and export for OCI [CSV file] imports.
 * This should be sheduled to run after catalog import job.
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/exportProductInventoryForOCIImport
 */

'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('export-inventory', 'export-inventory');
var Status = require('dw/system/Status');
var CSVStreamWriter = require('dw/io/CSVStreamWriter');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var defaultStoreId = preferenceHelper.getCustomPreference('defaultStoreId');
var defaultPrepaidQuantity = preferenceHelper.getCustomPreference('defaultPrepaidQuantity');
var defaultQuantity = preferenceHelper.getCustomPreference('defaultQuantity');
var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
var products = null;
var outputFile = null;
var fw = null;
var chunks;
/**
 * Called before the job step starts. Initializes CSV output and product query.
 * @param {Object} parameters - Job parameters.
 * @returns {any} - products objects.
 */
exports.beforeStep = function (parameters) {
    var isEnabled = parameters.isEnabled;
    if (!isEnabled) {
        log.error('Job is not enabled, hence not executed!');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }

    // Get outputFilePath from parameters
    var outputFilePath = parameters.outputFilePath || '/CatalogImport/ProductStock.csv';
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
    var fileExtIdx = outputFilePath.lastIndexOf('.csv');
    if (fileExtIdx !== -1) {
        outputFilePath = outputFilePath.substring(0, fileExtIdx) + '_' + timestamp + '.csv';
    } else {
        outputFilePath = outputFilePath + '_' + timestamp + '.csv';
    }
    outputFile = new File(File.IMPEX + outputFilePath);
    if (!outputFile.exists()) {
        Logger.error('file does not exist at path: ' + outputFile);
        // create the file with parent directories if not exists
        outputFile.createNewFile();
    }
    var writeCSVFile = new FileWriter(outputFile);
    fw = new CSVStreamWriter(writeCSVFile);
    fw.writeNext(['Location ID', 'SKU', 'Quantity On Hand', 'Safety Stock']);
    products = ProductMgr.queryAllSiteProducts();
    log.error('CSV file created: {0}', outputFile.getFullPath());
    return products;
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} - Total product count.
 */
exports.getTotalCount = function () {
    var count = products ? products.count : 0;
    log.error('Total products: {0}', count);
    return count;
};

/**
 * Reads products and writes product stock info to CSV.
 * @returns {dw.catalog.Product|null} - Product object or null if no more products.
 */
exports.read = function () {
    if (products.hasNext()) {
        var product = products.next();
        return product;
    }
    return null;
};

/**
 * Writes the CSV output to the file.
 * @param {dw.catalog.Product[]} lines - List of products for this chunk.
 * @param {Object} parameters - Job parameters.
 * @param {dw.system.StepExecution} stepExecution - Job step execution details.
 * @returns {void}
 */
// eslint-disable-next-line no-unused-vars
exports.write = function (lines, parameters, stepExecution) {
    log.error('Writing {0} lines to CSV', lines.length);
    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        // log.error(lines[i]);
        if (!empty(product)) {
            var pid = product.ID;
            var storeId = product.custom.storeId || defaultStoreId; // Default store ID from site preference

            var articleType = product.custom.articleType;
            var availableQty;
            if (articleType === giftVoucherArticleType || articleType === paperGoldArticleType || articleType === paperSilverArticleType || product.custom.availabilityStatus.displayValue === 'Sold') {
                availableQty = defaultPrepaidQuantity;
            } else {
                availableQty = product.custom.quantity || defaultQuantity; // Default quantity from site preference
            }
            if (availableQty === defaultPrepaidQuantity) {
                product.custom.availabilityStatus = '2';
            } else {
                product.custom.availabilityStatus = '1';
            }

            var futureVal = 0;
            fw.writeNext([storeId, pid, availableQty, futureVal]);
        }
    }
};

/**
 * Processes a single product (pass-through in this implementation).
 * @param {Object} product - Product object.
 * @returns {Object} - The same product object.
 */
exports.process = function (product) {
    return product;
};

exports.afterChunk = function () {
    chunks += 1;
    log.error('Chunk {0} processed successfully', chunks);
};

/**
 * Called after the job step completes. Finalizes and closes the CSV file.
 * @returns {dw.system.Status} - Status object indicating success.
 */
exports.afterStep = function () {
    if (fw) {
        fw.close();
    }
    return new Status(Status.OK, 'OK', 'Process Successful');
};
