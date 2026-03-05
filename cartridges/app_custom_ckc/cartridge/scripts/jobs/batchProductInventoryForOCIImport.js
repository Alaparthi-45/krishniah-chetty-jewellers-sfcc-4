/**
 * Job script will be scheduled to get product inventory from ERP service and import to SFCC[inventory xml] and export for OCI [CSV file] imports.
 *
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchProductInventoryForOCIImport
 */

'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
// var FileReader = require('dw/io/FileReader'); // Removed unused import
var XMLIndentingStreamWriter = require('dw/io/XMLIndentingStreamWriter');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('export-inventory', 'export-inventory');
var Status = require('dw/system/Status');

// Removed unused global sapHelper require
var productsGlobal = null;
var outputOCIFile = null;
var fw = null;
var fileWriter = null;
var xmlWriter = null;
var chunks = 0;

/**
 * Creates payload for Jwl products for SAP call
 * @param {Array} products - Array of product objects
 * @returns {Object} - Payload object
 */
function createPayloadJwl(products) {
    /** @type {{item: Array<{Charg: string, Site: string}>}} */
    var payload = {
        item: []
    };
    var item = [];
    for (var idx = 0; idx < products.length; idx += 1) {
        var pid = products[idx].ID;
        var storeId = products[idx].custom.storeId ? products[idx].custom.storeId : 'S101'; // Default store ID if not set
        // Remove CKCJ_, ckcj, or any non-digit prefix from productID
        var numericProductID = pid ? pid.replace(/^(CKCJ_|ckcj|CKCS_|ckcs)?(\d+)$/, '$2') : null;
        var charge = {
            Charg: numericProductID,
            Site: storeId
        };
        item.push(charge);
    }
    payload.item = item;
    return payload;
}

/**
 * Creates payload for Acc products for SAP call
 * @param {Array} products - Array of product objects
 * @returns {Object} - Payload object
 */
function createPayloadAcc(products) {
    var payload = {
        MaterialNumber: {}
    };
    var item = [];
    for (var idx = 0; idx < products.length; idx += 1) {
        var pid = products[idx].ID;
        // var storeId = products[i].custom.storeId ? products[i].custom.storeId : 'S101'; // Default store ID if not set
        // Remove CKCJ_, ckcj, or any non-digit prefix from productID
        var numericProductID = pid ? pid.replace(/^CKC[JS][_ -]?/, '') : null;
        var matnr = {
            Matnr: numericProductID
        };
        item.push(matnr);
    }
    payload.MaterialNumber = item;
    return payload;
}

/**
 * Processes SAP response for Jwl products
 * @param {Array} response - SAP response array
 * @param {string} entity - Entity type
 * @returns {Array} - Array of processed rows
 */
function processResponseJwl(response, entity) {
    var rows = [];
    for (var idx = 0; idx < response.length; idx += 1) {
        var resp = response[idx];
        var status = resp.status;
        var statusMsg = resp.statusMsg;
        // var text = resp.text; // Unused variable removed
        var charg = resp.charg;
        var site = resp.site;
        var row = {
            sku: entity + '_' + charg,
            site: site,
            qty: 1,
            status: status,
            statusMsg: statusMsg
        };
        rows.push(row);
    }
    return rows;
}
/**
 * Processes SAP response for Acc products
 * @param {Array} response - SAP response array
 * @param {string} entity - Entity type
 * @returns {Array} - Array of processed rows
 */
function processResponseAcc(response, entity) {
    var rows = [];
    for (var idx = 0; idx < response.length; idx += 1) {
        var resp = response[idx];
        var skuID = resp.matnr ? resp.matnr : resp.charg;
        var row = {
            sku: entity + '_' + skuID,
            site: resp.werks,
            qty: resp.menge ? resp.menge : 1,
            status: resp.status,
            statusMsg: resp.statusMsg
        };
        rows.push(row);
    }
    return rows;
}

/**
 * Writes the header section of the SFCC inventory XML file.
 *
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriter - The XML writer instance used to generate the XML content.
 * @param {string} inventoryId - The ID of the inventory list to be set in the header.
 * @returns {void}
 */
function writeSFCCXMLHeaderEntry(localXmlWriter, inventoryId) {
    localXmlWriter.writeStartDocument('UTF-8', '1.0');
    localXmlWriter.writeStartElement('inventory');
    localXmlWriter.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/inventory/2007-05-31');
    localXmlWriter.writeStartElement('inventory-list');
    localXmlWriter.writeStartElement('header');
    localXmlWriter.writeAttribute('list-id', inventoryId);
    localXmlWriter.writeStartElement('default-instock');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('description');
    localXmlWriter.writeCharacters('CKC Inventory List');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('use-bundle-inventory-only');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('on-order');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeEndElement(); // header
}
/**
 * Writes a single product inventory record entry into the SFCC inventory XML file.
 *
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriter - The XML writer instance used to write XML elements.
 * @param {Object} csvRow - The data object representing a single product's inventory.
 * @param {string} csvRow.sku - The product SKU to be written as `product-id`.
 * @param {string} [csvRow.site] - The site/location ID (optional, not directly written here but part of the row context).
 * @param {number|string} csvRow.qty - The quantity on hand for the product.
 * @param {string} [csvRow.status] - The availability status code from SAP (if not present, it will be derived from qty).
 * @returns {void}
 *
 * @example
 * var csvRow = {
 *   sku: "CKCJ_12345",
 *   qty: 10,
 *   status: "1"
 * };
 * writeSFCCXMLSingleEntry(xmlWriter, csvRow);
 */
function writeSFCCXMLSingleEntry(localXmlWriter, csvRow) {
    localXmlWriter.writeStartElement('record');
    localXmlWriter.writeAttribute('product-id', csvRow.sku);
    localXmlWriter.writeStartElement('allocation');
    localXmlWriter.writeCharacters(csvRow.qty);
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('custom-attributes');
    localXmlWriter.writeStartElement('custom-attribute');
    localXmlWriter.writeAttribute('attribute-id', 'availabilityStatus');
    // var availStatus = csvRow.status ? csvRow.status : ((csvRow.qty && csvRow.qty !== '0') ? '1' : '2');
    var availStatus;
    if (csvRow.status) {
        availStatus = csvRow.status;
    } else if (csvRow.qty && csvRow.qty !== '0') {
        availStatus = '1';
    } else {
        availStatus = '2';
    }
    localXmlWriter.writeCharacters(availStatus);
    localXmlWriter.writeEndElement(); // custom-attribute
    localXmlWriter.writeEndElement(); // custom-attributes
    localXmlWriter.writeEndElement(); // record
}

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
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');

    var outputOCIFilePath = parameters.outputOCIFilePath || '/src/export/inventory-oci/batch-ckc-inventory.csv';
    var fileExtIdx = outputOCIFilePath.lastIndexOf('.csv');
    if (fileExtIdx !== -1) {
        outputOCIFilePath = outputOCIFilePath.substring(0, fileExtIdx) + '_' + timestamp + '.csv';
    } else {
        outputOCIFilePath = outputOCIFilePath + '_' + timestamp + '.csv';
    }
    // Ensure export directory exists
    var exportDirPath = File.IMPEX + '/src/export/inventory-oci/';
    var exportDir = new File(exportDirPath);
    if (!exportDir.exists()) {
        exportDir.mkdirs();
    }
    outputOCIFile = new File(File.IMPEX + outputOCIFilePath);
    fw = new FileWriter(outputOCIFile, 'UTF-8');
    fw.writeLine('Location ID,SKU,Quantity On Hand');
    log.error('CSV file created: {0}', outputOCIFile.getFullPath());
    var inventoryId = parameters.inventoryId || 'ckc-inventory';
    var outputSFCCXMLFilePath = parameters.outputSFCCXMLFilePath || '/src/CatalogImport/Inventory/xml/batch-ckc-inventory.xml';
    var xmlExtIdx = outputSFCCXMLFilePath.lastIndexOf('.xml');
    if (xmlExtIdx !== -1) {
        outputSFCCXMLFilePath = outputSFCCXMLFilePath.substring(0, xmlExtIdx) + '_' + timestamp + '.xml';
    } else {
        outputSFCCXMLFilePath = outputSFCCXMLFilePath + '_' + timestamp + '.xml';
    }
    // Ensure XML export directory exists
    var xmlDirPath = File.IMPEX + '/src/CatalogImport/Inventory/xml/';
    var xmlDir = new File(xmlDirPath);
    if (!xmlDir.exists()) {
        xmlDir.mkdirs();
    }
    var xmlFile = new File(File.IMPEX + outputSFCCXMLFilePath);
    if (!xmlFile.exists()) {
        xmlFile.createNewFile();
    }
    fileWriter = new FileWriter(xmlFile);
    xmlWriter = new XMLIndentingStreamWriter(fileWriter);
    writeSFCCXMLHeaderEntry(xmlWriter, inventoryId);
    xmlWriter.writeStartElement('records');
    productsGlobal = ProductMgr.queryAllSiteProducts();
    return productsGlobal;
};

/**
 * Returns the total count of products to be processed.
 * @returns {number} - Total product count.
 */
exports.getTotalCount = function () {
    var count = productsGlobal ? productsGlobal.count : 0;
    log.error('Total products: {0}', count);
    return count;
};

/**
 * Reads the next product from the global product iterator.
 *
 * @function
 * @returns {dw.catalog.Product|null} The next product object if available, or null if no more products exist.
 */
exports.read = function () {
    if (productsGlobal && productsGlobal.hasNext()) {
        var product = productsGlobal.next();
        return product;
    }
    return null;
};

/**
 * Writes the CSV output to the file.
 * @returns {void}
 */
/**
 * Writes the CSV output to the file.
 * @param {Array} lines - Array of product lines
 * @returns {void}
 */
exports.write = function (lines) {
    log.error('Writing {0} lines to CSV', lines.length);
    var entityJwlCKCS = [];
    var entityJwlCKCJ = [];
    var entityAccCKCS = [];
    var entityAccCKCJ = [];
    var sapHelper = require('*/cartridge/scripts/services/sapHelper');

    // ...existing code...
    var processedResponseRows = [];
    for (var idx = 0; idx < lines.length; idx += 1) {
        var product = lines[idx];
        if (!empty(product)) {
            var pid = product.ID;
            // Classification logic
            if (pid.indexOf('_ACC') !== -1) {
                if (pid.indexOf('CKCS') === 0) {
                    entityAccCKCS.push(product);
                } else if (pid.indexOf('CKCJ') === 0) {
                    entityAccCKCJ.push(product);
                }
            } else if (pid.indexOf('CKCS') === 0) {
                entityJwlCKCS.push(product);
            } else if (pid.indexOf('CKCJ') === 0) {
                entityJwlCKCJ.push(product);
            }
        }
    }

    // Print all values in logs
    log.error('entityJwlCKCS count: {0}', entityJwlCKCS.length);
    for (var j = 0; j < entityJwlCKCS.length; j += 1) {
        log.error(entityJwlCKCS[j].ID);
    }
    if (entityJwlCKCS.length > 0) {
        var payloadCKCSJwl = createPayloadJwl(entityJwlCKCS);
        log.error('Payload for CKCS Jwl: ' + JSON.stringify(payloadCKCSJwl));
        var responseCKCSJwl;
        try {
            responseCKCSJwl = sapHelper.getProductStatusBySiteCkcpl(payloadCKCSJwl);
            if (responseCKCSJwl && responseCKCSJwl.ok && responseCKCSJwl.object) {
                var processedResponse1 = processResponseJwl(responseCKCSJwl.object, 'CKCS');
                processedResponseRows = processedResponseRows.concat(processedResponse1);
            } else {
                log.error('SAP response error for CKCS Jwl: ' + JSON.stringify(responseCKCSJwl));
            }
        } catch (err) {
            /** @type {Error} */
            var errorObj = /** @type {Error} */ (err);
            log.error('Exception in SAP call for CKCS Jwl: ' + (errorObj.message ? errorObj.message : errorObj) + '\n' + (errorObj.stack ? errorObj.stack : ''));
        }
    }

    log.error('entityJwlCKCJ count: {0}', entityJwlCKCJ.length);
    for (var k = 0; k < entityJwlCKCJ.length; k += 1) {
        log.error(entityJwlCKCJ[k].ID);
    }
    if (entityJwlCKCJ.length > 0) {
        var payloadCKCJJwl = createPayloadJwl(entityJwlCKCJ);
        log.error('Payload for CKCJ Jwl: ' + JSON.stringify(payloadCKCJJwl));
        var responseCKCJJwl = sapHelper.getProductStatusBySiteCkcj(payloadCKCJJwl);
        if (responseCKCJJwl && responseCKCJJwl.ok && responseCKCJJwl.object) {
            var processedResponse2 = processResponseJwl(responseCKCJJwl.object, 'CKCJ');
            processedResponseRows = processedResponseRows.concat(processedResponse2);
        } else {
            log.error('SAP response error for CKCJ Jwl: ' + JSON.stringify(responseCKCJJwl));
        }
    }
    log.error('entityAccCKCS count: {0}', entityAccCKCS.length);
    for (var l = 0; l < entityAccCKCS.length; l += 1) {
        log.error(entityAccCKCS[l].ID);
    }
    if (entityAccCKCS.length > 0) {
        var payloadCKCSAcc = createPayloadAcc(entityAccCKCS);
        log.error('Payload for CKCS Acc: ' + JSON.stringify(payloadCKCSAcc));
        var responseCKCSAcc = sapHelper.updateProductBatches(payloadCKCSAcc);
        if (responseCKCSAcc && responseCKCSAcc.ok && responseCKCSAcc.object) {
            var processedResponse3 = processResponseAcc(responseCKCSAcc.object, 'CKCS');
            processedResponseRows = processedResponseRows.concat(processedResponse3);
        } else {
            log.error('SAP response error for CKCS Acc: ' + JSON.stringify(responseCKCSAcc));
        }
    }
    log.error('entityAccCKCJ count: {0}', entityAccCKCJ.length);
    for (var m = 0; m < entityAccCKCJ.length; m += 1) {
        log.error(entityAccCKCJ[m].ID);
    }
    if (entityAccCKCJ.length > 0) {
        var payloadCKCJAcc = createPayloadAcc(entityAccCKCJ);
        log.error('Payload for CKCJ Acc: ' + JSON.stringify(payloadCKCJAcc));
        var responseCKCJAcc = sapHelper.getProductStatusBySiteCkcj(payloadCKCJAcc);
        if (responseCKCJAcc && responseCKCJAcc.ok && responseCKCJAcc.object) {
            var processedResponse4 = processResponseAcc(responseCKCJAcc.object, 'CKCJ');
            processedResponseRows = processedResponseRows.concat(processedResponse4);
        } else {
            log.error('SAP response error for CKCJ Acc: ' + JSON.stringify(responseCKCJAcc));
        }
    }

    // Write all processed response rows to CSV
    for (var n = 0; n < processedResponseRows.length; n += 1) {
        var csvRow = processedResponseRows[n];
        var locationId = (csvRow.site && csvRow.site !== 'Null') ? csvRow.site : 'S101';
        fw.writeLine(locationId + ',' + csvRow.sku + ',' + csvRow.qty);
        writeSFCCXMLSingleEntry(xmlWriter, csvRow);
    }
};

/**
 * Processes a single product (pass-through in this implementation).
 * @param {Object} product - Product object.
 * @returns {Object} - The same product object.
 */
/**
 * Processes a single product (pass-through in this implementation).
 * @param {Object} product - Product object.
 * @returns {Object} - The same product object.
 */
exports.process = function (product) {
    return product;
};

/**
 * Called after each chunk is processed.
 */
exports.afterChunk = function () {
    chunks += 1;
    log.error('Chunk {0} processed successfully', chunks);
};

/**
 * Called after the job step completes. Finalizes and closes the CSV file.
 * @returns {dw.system.Status} - Status object indicating success.
 */
/**
 * Called after the job step completes. Finalizes and closes the CSV file.
 * @returns {dw.system.Status} - Status object indicating success.
 */
exports.afterStep = function () {
    if (fw) {
        fw.close();
    }
    xmlWriter.writeEndElement(); // records
    xmlWriter.writeEndElement(); // inventory-list
    xmlWriter.writeEndElement(); // inventory
    xmlWriter.writeEndDocument();
    if (xmlWriter) {
        xmlWriter.close();
    }
    if (fileWriter) {
        fileWriter.close();
    }
    return new Status(Status.OK, 'OK', 'Process Successful');
};
