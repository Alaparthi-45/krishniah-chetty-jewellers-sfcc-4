'use strict';

var catalog = require('dw/catalog');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var logger = Logger.getLogger('product-images', 'product-images');
var products = null;
var catalogImagePath = null;
var outputFile = null;
var fw = null;
var xw = null;

/**
 * Get all files matching PID_index pattern in a given folder.
 * @param {any} folderPath - Absolute path in IMPEX or other server dir.
 * @param {string} pid - product id.
 * @returns {Array} - Array of full file paths.
 */
function getFilesByPID(folderPath, pid) {
    var folder = folderPath instanceof File ? folderPath : new File(folderPath + pid);
    if (!folder.exists() || !folder.isDirectory()) {
        return [];
    }
    var files = folder.listFiles(function (file) {
        return !file.isDirectory();
    });

    // Sort by the numeric index after underscore, if present
    files.sort(function (a, b) {
        var aParts = a.getName().split('_');
        var bParts = b.getName().split('_');
        var aIndex = aParts.length > 1 ? parseInt(aParts[1], 10) : 0;
        var bIndex = bParts.length > 1 ? parseInt(bParts[1], 10) : 0;
        return aIndex - bIndex;
    });

    var absolutePaths = [];
    for (var i = 0; i < files.length; i += 1) {
        // Skip Windows thumbnail cache files without using continue
        var fname = files[i].getName && files[i].getName();
        if (fname && String(fname).toLowerCase() === 'thumbs.db') {
            logger.info('Skipping ignored file: {0}', files[i].getFullPath());
        } else {
            absolutePaths.push(files[i].getFullPath());
        }
    }
    return absolutePaths;
}

/**
 * Called before the job step starts. Initializes XML output and product query.
 * @param {Object} parameters - Job parameters.
 * @returns {any} -products objects.
 */
exports.beforeStep = function (parameters) {
    var isEnabled = parameters.isEnabled;
    if (!isEnabled) {
        Logger.error('Job is not enabled, hence not executed!');
        return new Status(Status.OK, 'OK', 'Job is not enabled');
    }

    // Get catalogImagePath, catalogID, and outputFile from parameters
    var catalogID = parameters.catalogID || 'ckc-master-catalog';
    catalogImagePath = File.CATALOGS + parameters.catalogImagePath || (File.CATALOGS + File.SEPARATOR + catalogID + File.SEPARATOR + 'default' + File.SEPARATOR + 'ckc' + File.SEPARATOR + 'images' + File.SEPARATOR);
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
    var outputFilePath;
    if (parameters.outputFilePath && parameters.outputFilePath.toLowerCase().endsWith('.xml')) {
        var dotIdx = parameters.outputFilePath.lastIndexOf('.xml');
        outputFilePath = parameters.outputFilePath.substring(0, dotIdx) + '_' + timestamp + '.xml';
    } else if (parameters.outputFilePath) {
        outputFilePath = parameters.outputFilePath;
    } else {
        outputFilePath = '/CatalogImport/ProductImages/' + catalogID + '-images_' + timestamp + '.xml';
    }
    outputFile = new File(File.IMPEX + outputFilePath);
    fw = new FileWriter(outputFile, 'UTF-8');
    xw = new XMLStreamWriter(fw);

    // Write XML
    xw.writeStartDocument();
    xw.writeStartElement('catalog');
    xw.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/catalog/2006-10-31');
    xw.writeAttribute('catalog-id', catalogID);

    logger.info('Catalog created: {0}', outputFile.getFullPath());
    products = catalog.ProductMgr.queryAllSiteProducts();
    return products;
};

/**
 * Read and write product image entries to the open XML stream.
 * Iterates products and writes <product> entries when image files are found.
 */
exports.read = function () {
    while (products.hasNext()) {
        var product = products.next();
        if (!empty(product)) {
            var pid = product.ID;
            var matchingFiles = getFilesByPID(catalogImagePath, pid);

            if (matchingFiles && matchingFiles.length > 0) {
                // Write product element
                xw.writeStartElement('product');
                xw.writeAttribute('product-id', pid);

                xw.writeStartElement('images');
                xw.writeStartElement('image-group');
                xw.writeAttribute('view-type', 'hi-res');

                for (var i = 0; i < matchingFiles.length; i += 1) {
                    var path = matchingFiles[i];
                    xw.writeStartElement('image');
                    xw.writeAttribute('path', pid + File.SEPARATOR + path.substring(path.lastIndexOf('/') + 1));
                    xw.writeEndElement(); // image
                    logger.info('Found file: {0}', path);
                }

                xw.writeEndElement(); // image-group
                xw.writeEndElement(); // images
                xw.writeEndElement(); // product
            }
        }
    }
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} - Total product count.
 */
exports.getTotalCount = function () {
    var count = products ? products.count : 0;
    logger.error('Total products: {0}', count);
    return count;
};

/**
 * Writes the XML output to the file.
 * @returns {void}
 */
exports.write = function () {};

/**
 * Processes a single product (pass-through in this implementation).
 * @param {Object} product - Product object.
 * @returns {Object} - The same product object.
 */
exports.process = function (product) {
    return product;
};

/**
 * Called after the job step completes. Finalizes and closes the XML file.
 * @returns {dw.system.Status} - Status object indicating success.
 */
exports.afterStep = function () {
    xw.writeEndElement(); // catalog
    xw.writeEndDocument();

    xw.close();
    fw.close();
    return new Status(Status.OK, 'OK', 'Process Successful');
};

