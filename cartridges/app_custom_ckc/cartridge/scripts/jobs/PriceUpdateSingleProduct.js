/**
 * Job script to update price for single or multiple products by product IDs.
 * Accepts comma-separated product IDs in parameters, fetches products, determines article type,
 * calls the appropriate SP service, parses the response, and generates pricebook XMLs and catalog custom attributes.
 * @module cartridges/app_custom_ckc/cartridge/scripts/jobs/PriceUpdateSingleProduct
 */

'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('single-price-update', 'single-price-update');
var Status = require('dw/system/Status');

var sapHelper = require('*/cartridge/scripts/services/sapHelper');
var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');

const INR = 'INR';
/**
 * Split a comma-separated product ID string into an array of trimmed IDs.
 * @param {string} param - Comma-separated product IDs.
 * @returns {string[]} Array of product IDs.
 */
function getProductIds(param) {
    if (!param) return [];
    return param.split(',').map(function (id) { return id.trim(); }).filter(Boolean);
}

/**
 * Write pricebook header (start pricebooks/pricebook/header) to given XML writer.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer instance
 * @param {string} pricebookId - Pricebook ID
 */
function createPricebookHeader(xmlWriter, pricebookId) {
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
 * Close pricebook xml elements and end document.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer instance
 */
function createPricebookFooter(xmlWriter) {
    xmlWriter.writeEndElement(); // price-tables
    xmlWriter.writeEndElement(); // pricebook
    xmlWriter.writeEndElement(); // pricebooks
    xmlWriter.writeEndDocument();
}

/**
 * Start catalog document with catalog-id attribute.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer instance
 * @param {string} catalogID - Catalog ID
 */
function createCatalogHeader(xmlWriter, catalogID) {
    xmlWriter.writeStartDocument('UTF-8', '1.0');
    xmlWriter.writeStartElement('catalog');
    xmlWriter.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
    xmlWriter.writeAttribute('catalog-id', catalogID);
}

/**
 * Close catalog document.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer instance
 */
function createCatalogFooter(xmlWriter) {
    xmlWriter.writeEndElement(); // catalog
    xmlWriter.writeEndDocument();
}

/**
 * Write a single price-table entry for given sku and price.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer instance
 * @param {string} sku - Product SKU
 * @param {number|string} price - Price value
 */
function writePriceTable(xmlWriter, sku, price) {
    xmlWriter.writeStartElement('price-table');
    xmlWriter.writeAttribute('id', sku);
    xmlWriter.writeStartElement('price');
    xmlWriter.writeAttribute('currency', INR);
    xmlWriter.writeCharacters(price);
    xmlWriter.writeEndElement();
    xmlWriter.writeEndElement();
}

/**
 * Write product custom-attributes block to catalog xml.
 * @param {dw.io.XMLStreamWriter} xmlWriter - XML writer instance
 * @param {string} sku - Product SKU
 * @param {Object} attributes - map of attribute-id -> value
 */
function writeCatalogAttributes(xmlWriter, sku, attributes) {
    xmlWriter.writeStartElement('product');
    xmlWriter.writeAttribute('product-id', sku);
    xmlWriter.writeStartElement('custom-attributes');
    Object.keys(attributes).forEach(function (attrId) {
        xmlWriter.writeStartElement('custom-attribute');
        xmlWriter.writeAttribute('attribute-id', attrId);
        xmlWriter.writeCharacters(attributes[attrId]);
        xmlWriter.writeEndElement();
    });
    xmlWriter.writeEndElement(); // custom-attributes
    xmlWriter.writeEndElement(); // product
}
// var products = [];
exports.execute = function (parameters) {
    var productIdsParam = parameters.productIds;
    var stepData;
    var productIds = getProductIds(productIdsParam);
    if (!productIds.length) {
        log.error('No product IDs provided.');
        return new Status(Status.ERROR, 'ERROR', 'No product IDs provided');
    }
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');

    var outputPricebookPath = parameters.outputPricebookPath || '/src/CatalogImport/Batch_Price/PricebookXML/';
    var catalogPriceAttributeFilePath = parameters.catalogPriceAttributeFilePath || '/src/CatalogImport/Batch_Price/ProductXML/';
    var listPriceBookName = parameters.listPriceBookName || 'inr-ckc-list-pricebook';
    var salePriceBookName = parameters.salePriceBookName || 'inr-ckc-sale-pricebook';
    var catalogId = parameters.catalogId || 'ckc-product-catalog';

    var listPriceBookFile = new File(File.IMPEX + outputPricebookPath + 'single-' + listPriceBookName + '_' + timestamp + '.xml');
    var salePriceBookFile = new File(File.IMPEX + outputPricebookPath + 'single-' + salePriceBookName + '_' + timestamp + '.xml');
    var catalogPriceAttributeFile = new File(File.IMPEX + catalogPriceAttributeFilePath + '/catalog-price-attributes-single.xml');

    var listPriceFileWriter = new FileWriter(listPriceBookFile, 'UTF-8');
    var salePriceFileWriter = new FileWriter(salePriceBookFile, 'UTF-8');
    var catalogPriceAttributeFileWriter = new FileWriter(catalogPriceAttributeFile, 'UTF-8');

    stepData = {
        listPriceXMLWriter: new XMLStreamWriter(listPriceFileWriter),
        salePriceXMLWriter: new XMLStreamWriter(salePriceFileWriter),
        catalogXMLWriter: new XMLStreamWriter(catalogPriceAttributeFileWriter)
    };

    createPricebookHeader(stepData.listPriceXMLWriter, listPriceBookName);
    createPricebookHeader(stepData.salePriceXMLWriter, salePriceBookName);
    createCatalogHeader(stepData.catalogXMLWriter, catalogId);

    productIds.forEach(function (pid) {
        var product = ProductMgr.getProduct(pid);
        var row = {};
        var response;
        if (product) {
            var articleType = product.custom.articleType;
            if (articleType === 'ZFAC') {
                // Accessory
                var payload = { MaterialNumber: [{ Matnr: product.ID }] };
                response = sapHelper.getAccessoryReportCkcj(payload);
                if (response && response.ok && response.object && response.object.length > 0) {
                    var resp = response.object[0];
                    row.sku = resp.matnr;
                    row.gst = Number(resp.gst);
                    row.listPrice = Number(resp.selPrcWo) - Number(resp.gst);
                    row.salePrice = Number(resp.selPrcW) - Number(resp.gst);
                }
            } else if (articleType === 'DIAMOND') {
                // Diamond
                var payloadDia = { Batch: [{ Charg: product.ID }] };
                response = sapHelper.getZfngProductReportCkcj(payloadDia);
                if (response && response.ok && response.object && response.object.length > 0) {
                    var respDia = response.object[0];
                    row.sku = respDia.charg;
                    row.listPrice = Number(respDia.selPrcWo);
                    row.salePrice = Number(respDia.selPrcW);
                    row.gst = respDia.gst ? Number(respDia.gst) : 0;
                    row.metCost = respDia.metCost;
                    row.diaCost = respDia.diaCost;
                    row.stnCost = respDia.stnCost;
                    row.makCost = respDia.makCost;
                    row.wasCost = respDia.wasCost;
                    row.accCost = respDia.accCost;
                }
            } else if (articleType === 'GEMSTONE') {
                // Gemstone
                var payloadGem = { Batch: [{ Charg: product.ID }] };
                response = sapHelper.getZfngProductReportCkcj(payloadGem);
                if (response && response.ok && response.object && response.object.length > 0) {
                    var respGem = response.object[0];
                    row.sku = respGem.charg;
                    row.listPrice = Number(respGem.selPrcWo);
                    row.salePrice = Number(respGem.selPrcW);
                    row.gst = respGem.gst ? Number(respGem.gst) : 0;
                    row.metCost = respGem.metCost;
                    row.diaCost = respGem.diaCost;
                    row.stnCost = respGem.stnCost;
                    row.makCost = respGem.makCost;
                    row.wasCost = respGem.wasCost;
                    row.accCost = respGem.accCost;
                }
            } else if (articleType === 'JEWELLERY') {
                // Jewellery
                var payloadJwl = { Batch: [{ Charg: product.ID }] };
                response = sapHelper.getZfngProductReportCkcj(payloadJwl);
                if (response && response.ok && response.object && response.object.length > 0) {
                    var respJwl = response.object[0];
                    row.sku = respJwl.charg;
                    row.listPrice = Number(respJwl.selPrcWo);
                    row.salePrice = Number(respJwl.selPrcW);
                    row.gst = respJwl.gst ? Number(respJwl.gst) : 0;
                    row.metCost = respJwl.metCost;
                    row.diaCost = respJwl.diaCost;
                    row.stnCost = respJwl.stnCost;
                    row.makCost = respJwl.makCost;
                    row.wasCost = respJwl.wasCost;
                    row.accCost = respJwl.accCost;
                }
            } else {
                log.error('Unknown article type for product {0}: {1}', product.ID, articleType);
                return;
            }
            if (row && row.sku) {
                // Write pricebook entries
                writePriceTable(stepData.listPriceXMLWriter, row.sku, row.listPrice);
                writePriceTable(stepData.salePriceXMLWriter, row.sku, row.salePrice);
                // Write catalog custom attributes
                var attributes = {};
                if (row.gst !== undefined) attributes.gst = row.gst;
                if (row.listPrice !== undefined) attributes.sellingPriceWithoutPromotion = JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(row.listPrice));
                if (row.salePrice !== undefined) attributes.sellingPriceWithPromotion = JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(row.salePrice));
                if (row.metCost !== undefined) attributes.metalCost = JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(row.metCost));
                if (row.diaCost !== undefined) attributes.diamondCost = JSON.stringify(feedHelpers.getAllCurrencyPriceByINR(row.diaCost));
                writeCatalogAttributes(stepData.catalogXMLWriter, row.sku, attributes);
            }
        } else {
            log.error('Product not found: {0}', pid);
        }
    });

    createPricebookFooter(stepData.listPriceXMLWriter);
    createPricebookFooter(stepData.salePriceXMLWriter);
    createCatalogFooter(stepData.catalogXMLWriter);
    stepData.listPriceXMLWriter.close();
    stepData.salePriceXMLWriter.close();
    stepData.catalogXMLWriter.close();
    return new Status(Status.OK, 'OK', 'Process Successful');
};

