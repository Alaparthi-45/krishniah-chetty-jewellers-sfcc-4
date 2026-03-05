/*
 * Job: CreateDefaultInventory
 * Iterates all site products and generates an inventory XML file for import.
 * Rules:
 *  - if product.custom.articleType === 'ZFAC' -> quantity = 100
 *  - if product.custom.articleType === 'Paper Gold' || 'Paper Silver' || 'Gift Voucher' -> quantity = 1000
 *  - otherwise quantity = 1
 * The inventory-id is taken from the job parameter `inventoryId`.
 * The output folder is taken from `outputFilePath` and written under File.IMPEX.
 */

'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLIndentingStreamWriter = require('dw/io/XMLIndentingStreamWriter');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('CreateDefaultInventory', 'CreateDefaultInventory');
var Transaction = require('dw/system/Transaction');

var productsGlobal = null;
var fileWriter = null;
var xmlWriter = null;
var fileWriterCatalog = null;
var xmlWriterCatalog = null;
var outputFile = null;
var catalogFile = null;
var chunks = 0;

/**
 * Write the SFCC inventory XML header.
 * @param {Object} localXmlWriter - writer
 * @param {string} inventoryId  - of string
 */
function writeSFCCXMLHeader(localXmlWriter, inventoryId) {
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
    localXmlWriter.writeCharacters('CKC default inventory');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('use-bundle-inventory-only');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('on-order');
    localXmlWriter.writeCharacters('false');
    localXmlWriter.writeEndElement();
    localXmlWriter.writeEndElement(); // header
    localXmlWriter.writeStartElement('records');
}

/**
 * Write a single inventory record into the SFCC inventory XML.
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriter - writer instance
 * @param {Object} row - row object with sku, qty, status
 * @returns {void}
 */
function writeSFCCXMLSingleEntry(localXmlWriter, row) {
    localXmlWriter.writeStartElement('record');
    localXmlWriter.writeAttribute('product-id', row.sku);
    localXmlWriter.writeStartElement('allocation');
    localXmlWriter.writeCharacters(String(row.qty));
    localXmlWriter.writeEndElement();
    localXmlWriter.writeStartElement('custom-attributes');
    localXmlWriter.writeStartElement('custom-attribute');
    localXmlWriter.writeAttribute('attribute-id', 'availabilityStatus');
    var availStatus;
    if (row && row.status) {
        availStatus = row.status;
    } else if (row && row.qty && row.qty !== '0') {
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
 * Initialize the catalog XML file with the required root element and attributes.
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriterCatalog - writer instance
 * @param {string} catalogID - catalog identifier to set on root
 * @returns {void}
 */
function writeCatalogHeader(localXmlWriterCatalog, catalogID) {
    // Catalog root requires a catalog-id attribute and a header before product entries
    localXmlWriterCatalog.writeStartDocument('UTF-8', '1.0');
    localXmlWriterCatalog.writeStartElement('catalog');
    localXmlWriterCatalog.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/catalog/2006-10-31');
    localXmlWriterCatalog.writeAttribute('catalog-id', catalogID);
}

/**
 * Write a single product entry into the catalog XML including availabilityStatus custom attribute.
 * @param {dw.io.XMLIndentingStreamWriter} localXmlWriterCatalog - writer instance
 * @param {Object} row - row object with sku, qty, status
 * @returns {void}
 */
function writeCatalogSingleEntry(localXmlWriterCatalog, row) {
    // minimal importable product entries focusing on product-id and custom attribute availabilityStatus
    localXmlWriterCatalog.writeStartElement('product');
    localXmlWriterCatalog.writeAttribute('product-id', row.sku);
    localXmlWriterCatalog.writeStartElement('custom-attributes');
    localXmlWriterCatalog.writeStartElement('custom-attribute');
    localXmlWriterCatalog.writeAttribute('attribute-id', 'availabilityStatus');
    var availStatus;
    if (row && row.status) {
        availStatus = row.status;
    } else if (row && row.qty && row.qty !== '0') {
        availStatus = '1';
    } else {
        availStatus = '2';
    }
    localXmlWriterCatalog.writeCharacters(availStatus);
    localXmlWriterCatalog.writeEndElement(); // custom-attribute
    localXmlWriterCatalog.writeEndElement(); // custom-attributes
    localXmlWriterCatalog.writeEndElement(); // product
}

/**
 * Called before the chunked step starts. Initializes file writers and product iterator.
 * @param {Object} parameters - job step parameters
 * @returns {dw.util.SeekableIterator|Status} product iterator or Status when disabled
 */
exports.beforeStep = function (parameters) {
    var isEnabled = (parameters && parameters.isEnabled) !== false;
    if (!isEnabled) {
        log.error('CreateDefaultInventory: step not enabled via parameter');
        return new Status(Status.OK, 'OK', 'Step not enabled');
    }

    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
    var catalogID = (parameters && (parameters.catalogID || parameters.CatalogID)) || 'ckc-master-catalog'; // default catalog ID
    var outputFilePath = (parameters && (parameters.outputFilePath || parameters.OutputFilePath)) || '/InventoryXML';
    outputFilePath = File.IMPEX + outputFilePath;

    var xmlFolder = new File(outputFilePath);
    if (!xmlFolder.exists()) xmlFolder.mkdirs();

    var inventoryId = (parameters && (parameters.inventoryId || parameters.InventoryId)) || 'default-inventory';
    var xmlFileName = 'Inventory_' + inventoryId + '_' + timestamp + '.xml';
    outputFile = new File(xmlFolder.getFullPath() + File.SEPARATOR + xmlFileName);
    if (!outputFile.exists()) outputFile.createNewFile();

    fileWriter = new FileWriter(outputFile);
    xmlWriter = new XMLIndentingStreamWriter(fileWriter);
    writeSFCCXMLHeader(xmlWriter, inventoryId);

    // create product catalog file for import (contains availabilityStatus custom attribute)
    var catalogFileName = 'Products_' + inventoryId + '_' + timestamp + '.xml';
    catalogFile = new File(xmlFolder.getFullPath() + File.SEPARATOR + catalogFileName);
    if (!catalogFile.exists()) catalogFile.createNewFile();
    fileWriterCatalog = new FileWriter(catalogFile);
    xmlWriterCatalog = new XMLIndentingStreamWriter(fileWriterCatalog);
    writeCatalogHeader(xmlWriterCatalog, catalogID);

    // start product iterator
    productsGlobal = ProductMgr.queryAllSiteProducts();
    return productsGlobal;
};

/**
 * Get the total count for the chunk step (used by the job framework).
 * @returns {number} number of products available
 */
exports.getTotalCount = function () {
    var count = productsGlobal ? productsGlobal.count : 0;
    log.info('CreateDefaultInventory: total products {0}', count);
    return count;
};

/**
 * Read the next product from the global iterator.
 * @returns {dw.catalog.Product|null} next product or null
 */
exports.read = function () {
    if (productsGlobal && productsGlobal.hasNext()) {
        return productsGlobal.next();
    }
    return null;
};

/**
 * Process a single product into an inventory row object.
 * @param {dw.catalog.Product} product - product to process
 * @returns {Object|null} row object with sku, qty, status or null when product skipped
 */
exports.process = function (product) {
    if (!product || product.isMaster()) return null;

    var ARTICLE_TYPE_ATTR = 'articleType';
    var articleType = product.custom ? product.custom[ARTICLE_TYPE_ATTR] : null;
    var customQtyRaw = (product.custom && (product.custom.quantity || product.custom.quantity === 0)) ? product.custom.quantity : null;
    var customQty = null;
    if (customQtyRaw !== null && customQtyRaw !== undefined) {
        try {
            customQty = Number(customQtyRaw);
            if (Number.isNaN(customQty) || customQty < 0) customQty = null;
        } catch (e) { log.warn('Error parsing custom quantity for product {0}: {1}', product && product.ID, e && e.message); customQty = null; }
    }

    var qty;
    if (articleType === 'ZFAC') {
        qty = 100;
    } else if (articleType === 'Paper Gold' || articleType === 'Paper Silver' || articleType === 'Gift Voucher') {
        qty = 1000;
    } else if (customQty && customQty > 0) {
        qty = Math.floor(customQty);
    } else {
        qty = 1;
    }

    var status = (customQty && customQty > 0) ? '1' : '2';

    return {
        sku: product.ID,
        qty: qty,
        status: status,
        product: product
    };
};

/**
 * Writes processed rows (one chunk) into the XML file and updates product custom attribute availabilityStatus.
 * @param {Array} rows - rows to write
 */
exports.write = function (rows) {
    if (!rows || rows.length === 0) return;
    log.info('CreateDefaultInventory: writing {0} rows', rows.length);

    for (var i = 0; i < rows.length; i += 1) {
        var row = rows[i];
        if (row) {
            try {
                writeSFCCXMLSingleEntry(xmlWriter, row);
                // also write to catalog file
                try {
                    writeCatalogSingleEntry(xmlWriterCatalog, row);
                } catch (eC) {
                    log.warn('Failed to write catalog entry for {0}: {1}', row && row.sku, (eC && eC.message) ? eC.message : eC);
                }
            } catch (e) {
                log.warn('Failed to write XML entry for {0}: {1}', row && row.sku, (e && e.message) ? e.message : e);
            }
        }
    }

    // update availabilityStatus inside a short transaction to avoid long-running transactions
    try {
        Transaction.wrap(function () {
            for (var j = 0; j < rows.length; j += 1) {
                var r = rows[j];
                if (r && r.product) {
                    try {
                        var prod = r.product;
                        var newVal = r.status;
                        if (!prod.custom || String(prod.custom.availabilityStatus) !== String(newVal)) {
                            prod.custom.availabilityStatus = newVal;
                        }
                    } catch (eUpd) {
                        log.error('Failed to update availabilityStatus for product {0}: {1}', r && r.sku, (eUpd && eUpd.message) ? eUpd.message : eUpd);
                    }
                }
            }
        });
    } catch (eT) {
        log.error('Transaction failed while updating availabilityStatus: {0}', (eT && eT.message) ? eT.message : eT);
    }
};

exports.afterChunk = function () {
    chunks += 1;
    log.info('CreateDefaultInventory: chunk {0} complete', chunks);
};

exports.afterStep = function () {
    // close out XML
    if (xmlWriter) {
        try {
            xmlWriter.writeEndElement(); // records
            xmlWriter.writeEndElement(); // inventory-list
            xmlWriter.writeEndElement(); // inventory
            xmlWriter.writeEndDocument();
        } catch (e) {
            log.warn('Error while writing XML footer: {0}', (e && e.message) ? e.message : e);
        }
    }

    // close catalog XML
    if (xmlWriterCatalog) {
        try {
            xmlWriterCatalog.writeEndElement(); // products
            xmlWriterCatalog.writeEndElement(); // catalog
            xmlWriterCatalog.writeEndDocument();
        } catch (eCat) {
            log.warn('Error while writing catalog XML footer: {0}', (eCat && eCat.message) ? eCat.message : eCat);
        }
    }

    if (xmlWriter) try { xmlWriter.close(); } catch (eCloseA) { log.warn('Error closing xmlWriter: {0}', (eCloseA && eCloseA.message) ? eCloseA.message : eCloseA); }
    if (fileWriter) try { fileWriter.close(); } catch (eCloseB) { log.warn('Error closing fileWriter: {0}', (eCloseB && eCloseB.message) ? eCloseB.message : eCloseB); }
    if (xmlWriterCatalog) try { xmlWriterCatalog.close(); } catch (eCloseC) { log.warn('Error closing xmlWriterCatalog: {0}', (eCloseC && eCloseC.message) ? eCloseC.message : eCloseC); }
    if (fileWriterCatalog) try { fileWriterCatalog.close(); } catch (eCloseD) { log.warn('Error closing fileWriterCatalog: {0}', (eCloseD && eCloseD.message) ? eCloseD.message : eCloseD); }

    log.info('CreateDefaultInventory: finished, inventory file: {0}', outputFile ? outputFile.getFullPath() : '');
    log.info('CreateDefaultInventory: finished, catalog file: {0}', catalogFile ? catalogFile.getFullPath() : '');
    return new Status(Status.OK, 'OK', 'Inventory generated');
};
