/*
* productTaxClassUpdateCatalog.js
* SFCC Job Script to export all products with tax-class-id in catalog XML format.
*/

'use strict';

var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var ProductMgr = require('dw/catalog/ProductMgr');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var logger = Logger.getLogger('product-catalog-xml', 'product-catalog-xml');

/**
 * Returns the GST-based tax class ID for a given product using its HSN code.
 * Fetches GST percentage via productPriceHelpers and maps it to corresponding GST_X.X ID.
 * Defaults to 'GST_0.0' if no valid HSN or rate is found.
 * @param {dw.catalog.Product} product - The product object.
 * @returns {string} - The tax class ID based on GST percentage.
 */
function getTaxClassId(product) {
    var taxClassID = 'GST_0.0';
    if (product.custom.hsnCode) {
        var gstRate = require('*/cartridge/scripts/helpers/productPriceHelpers').getGSTPercentage(product.custom.hsnCode);
        if (gstRate === 3) {
            taxClassID = 'GST_3.0';
        } else if (gstRate === 5) {
            taxClassID = 'GST_5.0';
        } else if (gstRate === 1.5) {
            taxClassID = 'GST_1.5';
        } else if (gstRate === 18) {
            taxClassID = 'GST_18.0';
        } else if (gstRate === 0.25) {
            taxClassID = 'GST_0.25';
        } else {
            taxClassID = 'GST_0.0';
        }
    }
    return taxClassID;
}
/**
 * Writes all products into an XML catalog file.
 * @param {Object} params - Parameters object.
 * @param {string} params.catalogID - Catalog ID.
 * @param {string} params.outputFolderPath - Folder path (relative to /IMPEX).
 * @param {string} [params.fileName] - Optional base file name.
 * @returns {dw.system.Status} - Job Status.
 */
function execute(params) {
    var catalogId = params.catalogID || 'ckc-master-catalog';
    var outputFolderPath = params.outputFolderPath || '/src/CatalogImport/TaxClassSchema/';
    var baseFileName = params.fileName || 'CatalogTaxClassExport';
    var timestamp = new Date().getTime();
    var fileName = baseFileName + '_' + timestamp + '.xml';

    logger.info('Starting GenerateCatalogXML job for catalog: {0}', catalogId);

    // Ensure output folder exists
    var outputFolder = new File(File.IMPEX + '/' + outputFolderPath);
    if (!outputFolder.exists()) {
        outputFolder.mkdirs();
        logger.info('Created output folder: {0}', outputFolder.getFullPath());
    }

    // var fileName = 'CatalogTaxClassExport_' + new Date().getTime() + '.xml';
    var outputFile = new File(outputFolder, fileName);

    var writer = new FileWriter(outputFile, 'UTF-8');
    var xml = new XMLStreamWriter(writer);

    try {
        xml.writeStartDocument('UTF-8', '1.0');
        xml.writeStartElement('catalog');
        xml.writeDefaultNamespace('http://www.demandware.com/xml/impex/catalog/2006-10-31');
        xml.writeAttribute('catalog-id', catalogId);

        var iter = ProductMgr.queryAllSiteProducts();
        var count = 0;

        while (iter.hasNext()) {
            var product = iter.next();
            xml.writeStartElement('product');
            xml.writeAttribute('product-id', product.getID());
            xml.writeStartElement('tax-class-id');
            xml.writeCharacters(getTaxClassId(product));
            xml.writeEndElement();
            xml.writeEndElement();

            count++;
        }

        iter.close();

        xml.writeEndElement();
        xml.writeEndDocument();
        xml.close();
        writer.close();
        logger.info('Generated Catalog XML with {0} products at {1}', count, outputFile.getFullPath());
        return new Status(Status.OK, 'OK', 'Catalog XML generated successfully.');
    } catch (e) {
        logger.error('Error generating catalog XML: {0}', e.message);
        return new Status(Status.ERROR, 'ERROR', e.message);
    }
}

module.exports = {
    execute: execute
};
