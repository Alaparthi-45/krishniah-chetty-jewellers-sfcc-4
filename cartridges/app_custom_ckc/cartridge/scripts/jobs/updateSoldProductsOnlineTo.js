/**
 * Job: updateSoldProductsOnlineTo
 *
 * Iterates products and, when product.custom.availabilityStatus == '0',
 * writes product import XML with online-from and online-to.
 *
 * soldProductViewThresholdDays is read from site preference.
 * If soldDate is empty, uses current date instead.
 *
 * Job Parameters:
 *   - isEnabled: Boolean - If not true, job does not run.
 *   - outputFilePath: String - Output file path under IMPEX (e.g. /ProductImport/SoldProducts.xml)
 *   - catalogID: String - Catalog ID attribute for the <catalog> root
 *   - EmailTo: String - Comma-separated recipient(s) for completion email
 *   - EmailCc: String (optional) - Comma-separated CC recipient(s)
 *   - siteId: String (optional) - Site ID for email subject prefix
 *   - productId: String (optional) - When provided, processes only that product
 *     (Also supports legacy param name: EnableJob)
 */

'use strict';

var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var Site = require('dw/system/Site');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var ArrayList = require('dw/util/ArrayList');
var catalog = require('dw/catalog');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');

var log = Logger.getLogger('sold-products-status', 'sold-products-status');

/** @type {dw.util.Iterator|{hasNext:function():boolean,next:function():dw.catalog.Product}|null} */
var products = null;

/** @type {boolean} */
var isEnabled = false;

/** @type {number} */
var thresholdDays = 0;

/** @type {number} */
var updatedCount = 0;

/** @type {number} */
var skippedCount = 0;

/** @type {number} */
var totalCount = 0;

/** @type {dw.io.File|null} */
var outFile = null;

/** @type {dw.io.FileWriter|null} */
var fw = null;

/** @type {dw.io.XMLStreamWriter|null} */
var xw = null;

/** @type {string} */
var outputFilePath = '';

/** @type {string} */
var catalogID = '';

/** @type {number} */
var writtenCount = 0;

/** @type {Object|null} */
var jobArgs = null;

/** @type {number} */
var jobStartTimeMs = 0;

/** @type {string} */
var jobRunDateTimeIst = '';

/** @type {string[]} */
var jobErrors = [];

/** @type {string[]} */
var updatedProducts = [];

/** @type {string[]} */
var skippedProducts = [];

/**
 * @param {*} value - Value that may be a Date or dw.util.Calendar
 * @returns {Date|null} Normalized Date (or null when invalid)
 */
function toDate(value) {
    if (!value) {
        return null;
    }

    // dw.util.Calendar
    if (typeof value.getTime === 'function') {
        try {
            var calVal = value.getTime();
            if (calVal && typeof calVal.getMonth === 'function') {
                return calVal;
            }
        } catch (e) {
            return null;
        }
    }

    // Date
    if (typeof value.getMonth === 'function') {
        return value;
    }

    return null;
}

/**
 * @param {*} value - any
 * @returns {boolean} True when value is a finite integer.
 */
function isFiniteInteger(value) {
    return typeof value === 'number' && Number.isFinite(value) && Math.floor(value) === value;
}

/**
 * @param {*} value - any
 * @returns {number} Parsed integer, defaulting to 0.
 */
function toInt(value) {
    if (isFiniteInteger(value)) {
        return value;
    }
    var parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Called before the job step starts. Gets all site products.
 * @param {Object} parameters - Job parameters.
 * @returns {dw.util.Iterator} Iterator of all site products (or empty iterator when disabled).
 */
exports.beforeStep = function (parameters) {
    updatedCount = 0;
    skippedCount = 0;
    totalCount = 0;
    writtenCount = 0;
    outFile = null;
    fw = null;
    xw = null;
    outputFilePath = '';
    catalogID = '';
    jobArgs = parameters;
    jobErrors = [];
    updatedProducts = [];
    skippedProducts = [];
    jobStartTimeMs = new Date().getTime();
    var runCal = new Calendar(new Date());
    runCal.setTimeZone('Asia/Kolkata');
    jobRunDateTimeIst = StringUtils.formatCalendar(runCal, 'yyyy-MM-dd HH:mm:ss') + ' IST';

    var enableParam = null;
    if (parameters) {
        if (typeof parameters.isEnabled !== 'undefined') {
            enableParam = parameters.isEnabled;
        } else {
            enableParam = parameters.EnableJob;
        }
    }
    isEnabled = enableParam === true || String(enableParam).toLowerCase() === 'true';
    if (!isEnabled) {
        log.info('Job disabled (EnableJob is not true). No products will be processed.');
        products = new ArrayList().iterator();
        return products;
    }

    outputFilePath = parameters && parameters.outputFilePath ? String(parameters.outputFilePath).trim() : '';
    catalogID = parameters && parameters.catalogID ? String(parameters.catalogID).trim() : '';

    if (!outputFilePath) {
        throw new Error('Missing required job parameter: outputFilePath');
    }
    if (!catalogID) {
        throw new Error('Missing required job parameter: catalogID');
    }

    thresholdDays = toInt(Site.getCurrent().getCustomPreferenceValue('soldProductViewThresholdDays'));

    log.info('Starting updateSoldProductsOnlineTo XML generation. Threshold days: {0}', thresholdDays);

    // Resolve output file under IMPEX
    // Create output folder if needed (same pattern as archiveFolder.exists()/mkdirs())
    var relPath = String(outputFilePath);
    relPath = relPath.replace(/^\s+|\s+$/g, '');
    relPath = relPath.replace(/^[\\/]+/, '');

    // If outputFilePath is a directory path (common in BM), write a generated XML filename inside it.
    // Heuristics:
    //  - If it already exists and isDirectory() => treat as directory
    //  - If it has no dot (no extension) => treat as directory
    var directPath = new File(File.IMPEX + File.SEPARATOR + relPath);
    var treatAsDirectory = false;
    try {
        if (directPath.exists && directPath.exists() && directPath.isDirectory && directPath.isDirectory()) {
            treatAsDirectory = true;
        }
    } catch (e0) {
        // ignore and rely on heuristic below
    }
    if (!treatAsDirectory && relPath.indexOf('.') === -1) {
        treatAsDirectory = true;
    }

    /** @type {string} */
    var outputFolderPath = '';
    /** @type {string} */
    var fileName = '';

    if (treatAsDirectory) {
        outputFolderPath = File.IMPEX + File.SEPARATOR + relPath;
        var outputFolder = new File(outputFolderPath);
        if (!outputFolder.exists()) {
            outputFolder.mkdirs();
        }
        fileName = 'SoldProductUpdates_' + StringUtils.formatCalendar(new Calendar(new Date()), 'yyyyMMdd_HHmmss') + '.xml';
    } else {
        var pathParts = relPath.split(/[\\/]+/);
        fileName = pathParts.length ? pathParts.pop() : '';
        if (!fileName) {
            throw new Error('Invalid outputFilePath (missing filename): ' + outputFilePath);
        }
        if (fileName.indexOf('.') === -1) {
            fileName += '.xml';
        }
        var relDir = pathParts.join(File.SEPARATOR);
        outputFolderPath = File.IMPEX + (relDir ? (File.SEPARATOR + relDir) : '');
        var outputFolder2 = new File(outputFolderPath);
        if (!outputFolder2.exists()) {
            outputFolder2.mkdirs();
        }
    }

    outFile = new File(outputFolderPath + File.SEPARATOR + fileName);
    if (outFile.exists && outFile.exists() && outFile.isDirectory && outFile.isDirectory()) {
        throw new Error('outputFilePath points to a directory (cannot write file): ' + outFile.getFullPath());
    }

    fw = new FileWriter(outFile);
    xw = new XMLStreamWriter(fw);
    xw.writeStartDocument('UTF-8', '1.0');
    xw.writeStartElement('catalog');
    xw.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
    xw.writeAttribute('catalog-id', catalogID);

    var onlyProductId = parameters && parameters.productId ? String(parameters.productId).trim() : '';
    if (onlyProductId) {
        var single = catalog.ProductMgr.getProduct(onlyProductId);
        if (!single) {
            log.warn('Product not found for ID: {0}. No products will be processed.', onlyProductId);
            products = new ArrayList().iterator();
            totalCount = 0;
            return products;
        }
        var list = new ArrayList();
        list.add(single);
        products = list.iterator();
        totalCount = 1;
        return products;
    }

    products = catalog.ProductMgr.queryAllSiteProducts();
    totalCount = products && typeof products.count !== 'undefined' ? products.count : 0;
    return products;
};

/**
 * Reads products one by one.
 * @returns {dw.catalog.Product|null} Next product or null.
 */
exports.read = function () {
    if (products && products.hasNext()) {
        return (products.next());
    }
    return null;
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} Total product count.
 */
exports.getTotalCount = function () {
    return totalCount;
};

/**
 * Writes online-from and online-to for sold products.
 * @param {dw.catalog.Product} product - Product object.
 * @returns {dw.catalog.Product|null} Product or null.
 */
exports.process = function (product) {
    if (!product) {
        return null;
    }

    try {
        var availabilityStatus = product.custom && product.custom.availabilityStatus;
        var availabilityValue = availabilityStatus;

        // availabilityStatus may be an EnumValue; normalize to string value
        if (availabilityStatus && typeof availabilityStatus === 'object' && availabilityStatus.value) {
            availabilityValue = availabilityStatus.value;
        }

        if (String(availabilityValue) !== '0') {
            skippedCount += 1;
            skippedProducts.push(product.ID + ': availabilityStatus is not 0 (value: ' + availabilityValue + ')');
            return product;
        }
        if (!product.onlineFlag) {
            skippedCount += 1;
            skippedProducts.push(product.ID + ': product is offline (onlineFlag=false)');
            return product;
        }
        if (!empty(product.onlineTo)) {
            skippedCount += 1;
            skippedProducts.push(product.ID + ': already has onlineTo set');
            return product;
        }

        var soldDate = (product.custom && product.custom.soldDate) ? product.custom.soldDate : null;
        var baseDate = toDate(soldDate);
        if (!baseDate) {
            baseDate = new Date();
        }

        // newOnlineTo must be IST end-of-day (23:59:59)
        var cal = new Calendar(baseDate);
        cal.setTimeZone('Asia/Kolkata');
        cal.add(Calendar.DAY_OF_MONTH, thresholdDays);

        if (!xw) {
            throw new Error('XML writer not initialized');
        }
        // Format cal directly — formatCalendar requires a Calendar, not a Date
        var onlineToStr = StringUtils.formatCalendar(cal, 'yyyy-MM-dd') + 'T23:59:59.000Z';

        xw.writeStartElement('product');
        xw.writeAttribute('product-id', product.ID);

        if (onlineToStr) {
            xw.writeStartElement('online-to');
            xw.writeCharacters(onlineToStr);
            xw.writeEndElement();
        }

        xw.writeEndElement();
        writtenCount += 1;
        updatedCount += 1;
        updatedProducts.push(product.ID + ': online-to → ' + onlineToStr);
        return product;
    } catch (e) {
        var errMsg = 'Product ' + product.ID + ': ' + ((e && e.message) ? e.message : String(e));
        log.error('Error updating product {0}: {1}', product.ID, errMsg);
        jobErrors.push(errMsg);
        skippedCount += 1;
        return product;
    }
};

/**
 * Writes the product (no-op).
 */
exports.write = function () {
    // No output file needed
};

/**
 * Called after the job step completes.
 * @returns {dw.system.Status} Job status.
 */
exports.afterStep = function () {
    try {
        if (products) {
            products.close();
        }
    } catch (e) {
        // SeekableIterator supports close(); ArrayList iterator does not — ignore
    }
    try {
        if (xw) {
            xw.writeEndElement(); // catalog
            xw.writeEndDocument();
        }
    } catch (e2) {
        log.warn('Error finalizing XML: {0}', String(e2));
    } finally {
        try { if (xw) xw.close(); } catch (e3) { /* ignore */ }
        try { if (fw) fw.close(); } catch (e4) { /* ignore */ }
    }

    log.info('updateSoldProductsOnlineTo job completed. Matched: {0}, Written: {1}, Skipped: {2}', updatedCount, writtenCount, skippedCount);
    if (outFile) {
        log.info('Output XML file: {0}', outFile.getFullPath());
    }

    // Send completion email
    try {
        var JobEmailHelper = require('*/cartridge/scripts/helpers/JobEmailHelper');
        var emailSuccess = jobErrors.length === 0;
        var outFilePath = outFile ? outFile.getFullPath() : '';

        // Build rich detail block: updated list, skipped list, errors
        var detailLines = [];
        if (updatedProducts.length > 0) {
            detailLines.push('=== Updated Products (' + updatedProducts.length + ') ===');
            for (var ui = 0; ui < updatedProducts.length; ui++) {
                detailLines.push('  ' + updatedProducts[ui]);
            }
            detailLines.push('');
        }
        if (skippedProducts.length > 0) {
            detailLines.push('=== Skipped Products (' + skippedProducts.length + ') ===');
            for (var si = 0; si < skippedProducts.length; si++) {
                detailLines.push('  ' + skippedProducts[si]);
            }
            detailLines.push('');
        }
        if (jobErrors.length > 0) {
            detailLines.push('=== Errors (' + jobErrors.length + ') ===');
            for (var ei = 0; ei < jobErrors.length; ei++) {
                detailLines.push('  ' + jobErrors[ei]);
            }
        }
        var reportDetails = detailLines.join('\n');

        // Write full report to a txt file to avoid jsStringLength quota warnings
        // (reportDetails can exceed 600 KB when many products are processed)
        var reportFilePath = '';
        if (reportDetails) {
            try {
                var reportTimestamp = StringUtils.formatCalendar(new Calendar(new Date()), 'yyyyMMdd_HHmmss');
                var reportFileName = 'SoldProductsReport_' + reportTimestamp + '.txt';
                // Derive folder path from outputFilePath (strip filename portion if present)
                var folderPath = String(outputFilePath || '');
                var fpLastSep = Math.max(folderPath.lastIndexOf('/'), folderPath.lastIndexOf('\\'));
                if (folderPath.lastIndexOf('.') > fpLastSep) {
                    folderPath = fpLastSep >= 0 ? folderPath.substring(0, fpLastSep + 1) : '/';
                }
                var errorsFolderPath = folderPath + (folderPath.endsWith('/') ? 'errors/' : '/errors/');
                var errorsFolder = new File(File.IMPEX + errorsFolderPath);
                if (!errorsFolder.exists()) {
                    errorsFolder.mkdirs();
                }
                var reportFile = new File(errorsFolder.getFullPath() + File.SEPARATOR + reportFileName);
                var reportFw = new FileWriter(reportFile, 'UTF-8');
                try {
                    reportFw.write(reportDetails);
                } finally {
                    try { reportFw.close(); } catch (reportCloseErr) { /* no-op */ }
                }
                reportFilePath = reportFile.getFullPath();
                log.info('Report details written to: {0}', reportFilePath);
            } catch (repErr) {
                log.warn('Failed to write report details to file: {0}', String(repErr));
            }
        }

        // Build a short summary for the email body (avoids large string causing quota warnings)
        var maxEmailErrors = 5;
        var emailSummary = 'Updated: ' + updatedProducts.length + ' | Skipped: ' + skippedProducts.length + ' | Errors: ' + jobErrors.length;
        if (jobErrors.length > 0) {
            emailSummary += '\n\nFirst ' + Math.min(maxEmailErrors, jobErrors.length) + ' error(s):\n';
            for (var erri = 0; erri < Math.min(maxEmailErrors, jobErrors.length); erri++) {
                emailSummary += '  ' + jobErrors[erri] + '\n';
            }
            if (jobErrors.length > maxEmailErrors) {
                emailSummary += '  ... and ' + (jobErrors.length - maxEmailErrors) + ' more. See full report file.';
            }
        }

        JobEmailHelper.sendJobEmail(
            jobArgs || {},
            'Sold Products OnlineTo Update - ' + (emailSuccess ? 'Success' : 'Failed'),
            {
                success: emailSuccess,
                jobName: 'Sold Products OnlineTo Update',
                runDateTimeIst: jobRunDateTimeIst,
                durationMs: jobStartTimeMs ? (new Date().getTime() - jobStartTimeMs) : 0,
                sourceFilePath: '',
                outputFilePath: outFilePath,
                reportFilePath: reportFilePath,
                totalDataRows: totalCount,
                uploadedRows: writtenCount,
                skippedRows: skippedCount,
                errorMessage: emailSuccess ? '' : 'Job completed with errors. Please review the report file and SFCC logs.',
                errorDetails: emailSummary
            }
        );
    } catch (emailErr) {
        log.error('Failed to send completion email: {0}', emailErr && emailErr.message ? emailErr.message : String(emailErr));
    }

    return new Status(Status.OK, 'OK', 'Process Successful');
};
