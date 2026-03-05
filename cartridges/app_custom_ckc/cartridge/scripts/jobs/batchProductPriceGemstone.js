/**
 * Job script will be scheduled to get Gemstone product prices from ERP service
 * and creates INR pricebook and price custom attributes for product catalog to SFCC import
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/batchProductPriceGemstone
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
 * Creates the price payload for gemstone products.
 * @param {Array} products - The array of product objects.
 * @returns {Object} - The constructed price payload.
 */
function createPricePayloadGemstone(products) {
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
 * Processes the response from the ERP service for gemstone product prices.
 * @param {Object} response - The response object from the ERP service.
 * @returns {Array} - An array of processed rows containing product price information.
 */
function processResponseGemstone(response) {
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
                sku: resp.charg,
                metCost: Number(resp.metCost),
                stnCost: Number(resp.stnCost),
                diaCost: Number(resp.diaCost),
                accCost: Number(resp.accCost),
                makCost: Number(resp.makCost),
                wasCost: Number(resp.wasCost),
                gst: Number(resp.gst),
                listPrice: Number(resp.selPrcWo) - Number(resp.gst),
                salePrice: productPriceHelpers.getNetPriceExcludingGST(resp.charg, Number(resp.selPrcW))
            };
            rows.push(row);
        }
    }
    return rows;
}

/**
 * Writes the header for the catalog price attributes section.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer object.
 * @param {string} catalogID - The ID of the catalog.
 */
function createCatalogPriceAttributesHeader(xmlWriter, catalogID) {
    xmlWriter.writeStartDocument('UTF-8', '1.0');
    xmlWriter.writeStartElement('catalog');
    xmlWriter.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
    xmlWriter.writeAttribute('catalog-id', catalogID);
}

/**
  * Writes the footer for the catalog price attributes section.
  * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer object.
  */
function createCatalogPriceAttributesFooter(xmlWriter) {
    xmlWriter.writeEndElement(); // catalog
    xmlWriter.writeEndDocument();
}

/**
  * Creates the catalog price attributes for a product.
  * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer object.
  * @param {*} responseRow - The data row for the product.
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
 * Writes the header entry for a price book in the XML.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer object.
 * @param {*} pricebookId - The ID of the price book.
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
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer object.
 * @param {*} row - The data row for the price book entry.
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
 * Writes the CSV footer to the file.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer object.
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

    listPriceBookFile = new File(File.IMPEX + outputPricebookPath + 'gemstone-' + listPriceBookName + '_' + timestamp + '.xml');
    listPriceFileWriter = new FileWriter(listPriceBookFile, 'UTF-8');
    listPriceFileWriter = new XMLStreamWriter(listPriceFileWriter);

    salePriceBookFile = new File(File.IMPEX + outputPricebookPath + 'gemstone-' + salePriceBookName + '_' + timestamp + '.xml');
    salePriceFileWriter = new FileWriter(salePriceBookFile, 'UTF-8');
    salePriceFileWriter = new XMLStreamWriter(salePriceFileWriter);
    log.error('XML file created: {0}', salePriceBookFile.getFullPath());

    catalogId = parameters.catalogId || 'ckc-product-catalog';
    var catalogPriceAttributeFilePath = parameters.catalogPriceAttributeFilePath || '/src/CatalogImport/Batch_Price/ProductXML';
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
    // var productSearch = getProductSearchModelProducts(false);
    // productsIter = productSearch.getProductSearchHits();
    return productsIter;
};

/**
 * Reads products and writes product stock info to CSV.
 * @returns {Object|null} - The next product object or null if done.
 */
exports.read = function () {
    if (productsIter.hasNext()) {
        var product = productsIter.next();
        return product;// && product.custom.articleType === 'ZROS' ? product : null; // Jewellery products only
    }
    return null;
};

/**
 * Writes the CSV output to the file.
 * @param {Object[]} lines - Array of product objects.
 */
exports.write = function (lines) {
    log.error('Writing {0} lines to CSV', lines.length);
    var entityGemCKCS = [];
    var entityGemCKCJ = [];
    var processedResponseRows = [];
    for (var i = 0; i < lines.length; i += 1) {
        var product = lines[i];
        if (product && product.custom && product.custom.articleType === 'ZROS') {
            var pid = product.ID;
            if (pid && pid.indexOf('CKCS') === 0) {
                entityGemCKCS.push(product);
            } else if (pid && pid.indexOf('CKCJ') === 0) {
                entityGemCKCJ.push(product);
            }
        }
    }

    log.error('entityGemCKCS count: {0}', entityGemCKCS.length);
    if (entityGemCKCS.length > 0) {
        var pricePayloadCKCSGem = createPricePayloadGemstone(entityGemCKCS);
        var responseCKCSGem = sapHelper.getGemPriceReportCkcpl(pricePayloadCKCSGem);
        processedResponseRows = processedResponseRows.concat(processResponseGemstone(responseCKCSGem));
    }
    log.error('entityGemCKCJ count: {0}', entityGemCKCJ.length);
    if (entityGemCKCJ.length > 0) {
        var pricePayloadCKCJGem = createPricePayloadGemstone(entityGemCKCJ);
        var responseCKCJGem = sapHelper.getGemPriceReportCkcj(pricePayloadCKCJGem);
        processedResponseRows = processedResponseRows.concat(processResponseGemstone(responseCKCJGem));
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
