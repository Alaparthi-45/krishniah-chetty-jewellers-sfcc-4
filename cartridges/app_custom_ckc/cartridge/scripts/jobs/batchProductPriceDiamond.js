/**
 * Job script will be scheduled to get batchProductPriceDiamond.js product prices from ERP service
 * and creates INR pricebook and price custom attributes for product catalog to SFCC import
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchProductPriceDiamond
 */

'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('export-inventory', 'export-inventory');
var Status = require('dw/system/Status');

var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

var listPriceBookFile = null;
var salePriceBookFile = null;
var catalogPriceAttributeFile = null;
var listPriceFileWriter = null;
var salePriceFileWriter = null;
var catalogPriceAttributeFileWriter = null;
var productsIter = null;
var chunks = 0;
const INR = 'INR';
var listPriceBookName = 'inr-ckc-list-pricebook';
var salePriceBookName = 'inr-ckc-sale-pricebook';
var catalogId = 'ckc-product-catalog';

/**
 * Creates the price payload for the diamond products.
 * @param {*} products - The list of product objects.
 * @returns {*} - The constructed price payload.
 */
function createPricePayloadDiamond(products) {
    var payload = {
        Batch: {}
    };
    var item = [];
    for (var i = 0; i < products.length; i += 1) {
        var pid = products[i].ID;
        var numericProductID = pid;
        if (pid && (pid.indexOf('CKCJ_') === 0 || pid.indexOf('CKCS_') === 0)) {
            numericProductID = pid.substring(5); // remove first 5 characters (CKCJ_ or CKCS_)
        }
        var charg = { Charg: numericProductID };
        item.push(charg);
    }
    payload.Batch = item;
    return payload;
}

/**
 * Processes the response from the ERP service.
 * @param {*} response - The response object from the ERP service.
 * @returns {Array} - An array of processed product data.
 */
function processResponseDiamond(response) {
    var rows = [];
    if (response && response.ok && response.object) {
        var localResponse = response.object;
        // If the service explicitly says "No data found", skip processing
        if (localResponse.length === 1 && localResponse[0].type === 'E' && localResponse[0].message === 'No data found') {
            log.warn('ERP Service returned "No data found" — skipping current entry.');
            return rows; // empty array, skip processing
        }
        for (var i = 0; i < localResponse.length; i += 1) {
            var resp = localResponse[i];
            var row = {
                sku: resp.entity + '_' + resp.charg,
                metCost: Number(resp.metCost),
                stnCost: Number(resp.stnCost),
                diaCost: Number(resp.diaCost),
                accCost: Number(resp.accCost),
                makCost: Number(resp.makCost),
                wasCost: Number(resp.wasCost),
                gst: Number(resp.gst),
                listPrice: Number(resp.selPrcWo) - Number(resp.gst),
                salePrice: productPriceHelpers.getNetPriceExcludingGST(resp.entity + '_' + resp.charg, Number(resp.selPrcWo))
            };
            rows.push(row);
        }
    }
    return rows;
}

/**
 * Writes the header entries for the pricebook XML.
 * @param {*} xmlWriter - XMLStreamWriter instance.
 * @param {*} catalogID - Catalog ID.
 */
function createCatalogPriceAttributesHeader(xmlWriter, catalogID) {
    xmlWriter.writeStartDocument('UTF-8', '1.0');
    xmlWriter.writeStartElement('catalog');
    xmlWriter.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
    xmlWriter.writeAttribute('catalog-id', catalogID);
}

/**
 * Writes the footer entries for the pricebook XML.
 * @param {*} xmlWriter - XMLStreamWriter instance.
 */
function createCatalogPriceAttributesFooter(xmlWriter) {
    xmlWriter.writeEndElement(); // catalog
    xmlWriter.writeEndDocument();
}

/**
 * Writes the selling price attributes for a product to the XML.
 * @param {*} xmlWriter - XMLStreamWriter instance.
 * @param {*} responseRow - Product data object.
 */
function createCatalogPriceAttributes(xmlWriter, responseRow) {
    try {
        xmlWriter.writeStartElement('product');
        xmlWriter.writeAttribute('product-id', responseRow.sku);

        xmlWriter.writeStartElement('custom-attributes');

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'metalCost');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.metCost)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'diamondCost');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.diaCost)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'stoneCost');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.stnCost)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'gemstoneCost');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(0))); // ToDo: Check with SAP team
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'makingPrice');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.makCost)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'wastagePrice');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.wasCost)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'accessoriesCost');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.accCost)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'gst');
        xmlWriter.writeCharacters(responseRow.gst);
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'sellingPriceWithoutPromotion');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.listPrice)));
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', 'sellingPriceWithPromotion');
        xmlWriter.writeCharacters(JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(responseRow.salePrice)));
        xmlWriter.writeEndElement();

        xmlWriter.writeEndElement(); // custom-attributes
        xmlWriter.writeEndElement(); // product
    } catch (e) {
        log.error('Error in createCatalogPriceAttributes: {0}', e.message);
    }
}

/**
 * Writes the header entries for the pricebook XML.
 * @param {*} xmlWriter - XMLStreamWriter instance.
 * @param {*} pricebookId - Pricebook ID.
 */
function writePricebookXMLHeaderEntry(xmlWriter, pricebookId) {
    xmlWriter.writeStartElement('pricebooks');
    xmlWriter.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/pricebook/2006-10-31');
    xmlWriter.writeStartElement('pricebook');
    xmlWriter.writeStartElement('header');
    xmlWriter.writeAttribute('pricebook-id', pricebookId);
    xmlWriter.writeStartElement('currency');
    xmlWriter.writeCharacters(INR);
    xmlWriter.writeEndElement();
    xmlWriter.writeStartElement('display-name');
    xmlWriter.writeAttribute('xml:lang', 'x-default');
    xmlWriter.writeCharacters(pricebookId);
    xmlWriter.writeEndElement();
    xmlWriter.writeStartElement('online-flag');
    xmlWriter.writeCharacters('true');
    xmlWriter.writeEndElement();
    xmlWriter.writeEndElement();
    xmlWriter.writeStartElement('price-tables');
}

/**
 * Writes a price book record entry to the XML.
 * @param {*} xmlWriter - XMLStreamWriter instance.
 * @param {*} row - Product data object.
 */
function writePriceBookRecordsEntry(xmlWriter, row) {
    xmlWriter.writeStartElement('price-table');
    xmlWriter.writeAttribute('id', row.sku);
    xmlWriter.writeStartElement('price');
    xmlWriter.writeAttribute('currency', 'INR');
    xmlWriter.writeCharacters(row.price);
    xmlWriter.writeEndElement();
    xmlWriter.writeEndElement();
}

/**
 * Writes the footer entries for the pricebook XML.
 * @param {*} xmlWriter - XMLStreamWriter instance.
 */
function writePricebookXMLFooterEntry(xmlWriter) {
    xmlWriter.writeEndElement(); // price-tables
    xmlWriter.writeEndElement(); // pricebook
    xmlWriter.writeEndElement(); // pricebooks
    xmlWriter.writeEndDocument();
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

    var outputPricebookPath = parameters.outputPricebookPath || '/src/CatalogImport/Batch_Price/PricebookXML/';
    listPriceBookName = parameters.listPriceBookName || 'inr-ckc-list-pricebook';
    salePriceBookName = parameters.salePriceBookName || 'inr-ckc-sale-pricebook';

    var listPriceBookDir = new File(File.IMPEX + outputPricebookPath);
    if (!listPriceBookDir.exists()) {
        listPriceBookDir.mkdirs();
    }

    listPriceBookFile = new File(File.IMPEX + outputPricebookPath + 'daimond-' + listPriceBookName + '_' + timestamp + '.xml');
    listPriceFileWriter = new FileWriter(listPriceBookFile, 'UTF-8');
    listPriceFileWriter = new XMLStreamWriter(listPriceFileWriter);

    salePriceBookFile = new File(File.IMPEX + outputPricebookPath + 'daimond-' + salePriceBookName + '_' + timestamp + '.xml');
    salePriceFileWriter = new FileWriter(salePriceBookFile, 'UTF-8');
    salePriceFileWriter = new XMLStreamWriter(salePriceFileWriter);
    log.error('XML file created: {0}', salePriceBookFile.getFullPath());

    catalogId = parameters.catalogId || 'ckc-product-catalog';
    var catalogPriceAttributeFilePath = parameters.catalogPriceAttributeFilePath || '/src/CatalogImport/Batch_Price/ProductXML';
    var catalogPriceAttributeDir = new File(File.IMPEX + catalogPriceAttributeFilePath);
    if (!catalogPriceAttributeDir.exists()) {
        catalogPriceAttributeDir.mkdirs();
    }
    catalogPriceAttributeFile = new File(File.IMPEX + catalogPriceAttributeFilePath + '/catalog-price-attributes.xml');
    catalogPriceAttributeFileWriter = new FileWriter(catalogPriceAttributeFile, 'UTF-8');
    catalogPriceAttributeFileWriter = new XMLStreamWriter(catalogPriceAttributeFileWriter);

    // Write headers
    // Pricebook headers
    writePricebookXMLHeaderEntry(listPriceFileWriter, listPriceBookName);
    writePricebookXMLHeaderEntry(salePriceFileWriter, salePriceBookName);
    // Catalog Price Attributes header
    createCatalogPriceAttributesHeader(catalogPriceAttributeFileWriter, catalogId);

    productsIter = ProductMgr.queryAllSiteProducts();
    log.debug('batchProductPriceAccessory: Total site products counted = {0}', productsIter);
    return productsIter;
};

/**
 * Reads products and writes product stock info to CSV.
 * @returns {Object} - Product object or null when no more products.
 */
exports.read = function () {
    if (productsIter.hasNext()) {
        var product = productsIter.next();
        return product; // Diamond products only
    }
    return null;
};

/**
 * Writes the CSV output to the file.
 * @param {Object[]} lines - Array of product objects.
 * @returns {void}
 */
exports.write = function (lines) {
    log.error('Writing {0} lines to CSV', lines.length);
    var entityDiaCKCS = [];
    var entityDiaCKCJ = [];

    var pricePayloadCKCSDia = {};
    var pricePayloadCKCJDia = {};
    var processedResponseRows = [];
    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        if (!empty(product) && product.custom.articleType === 'ZRDS') {
            var pid = product.ID;
            if (pid.indexOf('CKCS') === 0) {
                entityDiaCKCS.push(product);
            } else if (pid.indexOf('CKCJ') === 0) {
                entityDiaCKCJ.push(product);
            }
        }
    }

    log.error('entityDiaCKCS count: {0}', entityDiaCKCS.length);
    if (entityDiaCKCS.length > 0) {
        pricePayloadCKCSDia = createPricePayloadDiamond(entityDiaCKCS);
        var responseCKCSDia = sapHelper.getDiamondPriceReportCkcpl(pricePayloadCKCSDia);
        processedResponseRows = processedResponseRows.concat(processResponseDiamond(responseCKCSDia));
    }
    log.error('entityDiaCKCJ count: {0}', entityDiaCKCJ.length);
    if (entityDiaCKCJ.length > 0) {
        pricePayloadCKCJDia = createPricePayloadDiamond(entityDiaCKCJ);
        var responseCKCDia = sapHelper.getDiamondPriceReportCkcj(pricePayloadCKCJDia);
        processedResponseRows = processedResponseRows.concat(processResponseDiamond(responseCKCDia));
    }

    log.error('Processed response rows count: {0}', processedResponseRows.length);
    // Write all processed response rows to CSV
    for (var j = 0; j < processedResponseRows.length; j += 1) {
        var row = processedResponseRows[j];
        writePriceBookRecordsEntry(listPriceFileWriter, {
            sku: row.sku,
            price: row.listPrice
        });
        writePriceBookRecordsEntry(salePriceFileWriter, {
            sku: row.sku,
            price: row.salePrice
        });
        createCatalogPriceAttributes(catalogPriceAttributeFileWriter, row);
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
 * Returns the total count of products to be processed.
 * @returns {number} The total count (currently always 0).
 */
exports.getTotalCount = function () {
    log.debug('batchProductPriceAccessory: getTotalCount -> {0}', productsIter);
    return productsIter;
};

/**
 * Called after the job step completes. Finalizes and closes the CSV file.
 * @returns {dw.system.Status} - Status object indicating success.
 */
exports.afterStep = function () {
    // Footers
    writePricebookXMLFooterEntry(listPriceFileWriter);
    writePricebookXMLFooterEntry(salePriceFileWriter);

    createCatalogPriceAttributesFooter(catalogPriceAttributeFileWriter);

    if (listPriceFileWriter) {
        listPriceFileWriter.close();
    }
    if (salePriceFileWriter) {
        salePriceFileWriter.close();
    }
    if (catalogPriceAttributeFileWriter) {
        catalogPriceAttributeFileWriter.close();
    }
    // Close iterator
    if (productsIter) {
        productsIter.close();
    }
    return new Status(Status.OK, 'OK', 'Process Successful');
};
