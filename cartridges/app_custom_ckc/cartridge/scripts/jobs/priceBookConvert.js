'use strict';

var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var Status = require('dw/system/Status');
var ProductMgr = require('dw/catalog/ProductMgr');
var Logger = require('dw/system/Logger');
var XMLIndentingStreamWriter = require('dw/io/XMLIndentingStreamWriter');
var System = require('dw/system/System');

/**
 * Generates a price book XML file for the given custom preference key.
 *
 * @param {string} customKey - The custom preference key for the price book (e.g., 'USDPriceBook', 'EURPriceBook', 'GBPPriceBook').
 * @returns {dw.system.Status} Status.OK if successful, Status.ERROR otherwise.
 */
function generatePriceBook(customKey) {
    var organizationValue = System.getPreferences();
    var priceBookValue = organizationValue.getCustom()[customKey];
    if (!priceBookValue) {
        Logger.error('No price book value found for key: ' + customKey);
        return new Status(Status.ERROR);
    }
    var pricebookInfo;
    try {
        pricebookInfo = JSON.parse(priceBookValue);
    } catch (e) {
        Logger.error('Invalid JSON for key: ' + customKey + ' - ' + e.message);
        return new Status(Status.ERROR);
    }
    if (!Array.isArray(pricebookInfo) || pricebookInfo.length === 0) {
        Logger.error('No price book info array for key: ' + customKey);
        return new Status(Status.ERROR);
    }
    try {
        // eslint-disable-next-line no-plusplus
        for (var i = 0; i < pricebookInfo.length; i++) {
            var priceBook = pricebookInfo[i];
            var soursePricebook = priceBook['src-price-book-id'];
            var targetPricebook = priceBook['target-price-book-id'];
            var currency = priceBook['target-price-book-currency'];
            var exchanerate = priceBook['exchange-rate'];

            var folder = new File(File.IMPEX + '/src/pricebook');
            if (!folder.exists()) {
                folder.mkdirs();
            }
            var file = new File(File.IMPEX + '/src/pricebook/' + targetPricebook + '.xml');
            if (!file.exists()) {
                file.createNewFile();
            }
            var fileWriter = new FileWriter(file);
            var xmlWriter = new XMLIndentingStreamWriter(fileWriter);

            xmlWriter.writeStartDocument('UTF-8', '1.0');
            xmlWriter.writeStartElement('pricebooks');
            xmlWriter.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/pricebook/2006-10-31');

            xmlWriter.writeStartElement('pricebook');

            xmlWriter.writeStartElement('header');
            xmlWriter.writeAttribute('pricebook-id', targetPricebook);

            xmlWriter.writeStartElement('currency');
            xmlWriter.writeCharacters(currency);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('display-name');
            xmlWriter.writeAttribute('xml:lang', 'x-default');
            xmlWriter.writeCharacters('List Prices');
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('online-flag');
            xmlWriter.writeCharacters('true');
            xmlWriter.writeEndElement();

            xmlWriter.writeEndElement(); // header

            var productID;
            var bookUSD;
            var bookINR;
            var productLineItem = ProductMgr.queryAllSiteProducts();
            xmlWriter.writeStartElement('price-tables');
            while (productLineItem.hasNext()) {
                var productDetails = productLineItem.next();
                if (!productDetails.isMaster() && !productDetails.isProductSet() && !productDetails.isVariationGroup()) {
                    productID = productDetails.getID().toString();
                    bookUSD = productDetails.getPriceModel().getPriceBookPrice(soursePricebook);
                    bookINR = bookUSD * exchanerate;

                    xmlWriter.writeStartElement('price-table');
                    xmlWriter.writeAttribute('product-id', productID);
                    xmlWriter.writeStartElement('amount');
                    xmlWriter.writeAttribute('quantity', '1');
                    xmlWriter.writeCharacters(bookINR);
                    xmlWriter.writeEndElement(); // amount
                    xmlWriter.writeEndElement(); // price-table
                }
            }
            xmlWriter.writeEndElement(); // price-tables

            xmlWriter.writeEndElement(); // pricebook
            xmlWriter.writeEndElement(); // pricebooks
            xmlWriter.writeEndDocument();
            xmlWriter.close();
            fileWriter.close();
        }
    } catch (error) {
        Logger.error('The order details did not found: ' + error.message);
        return new Status(Status.ERROR);
    }
    return new Status(Status.OK);
}

/**
 * Job step for generating the USD price book.
 * @returns {dw.system.Status} Status.OK if successful, Status.ERROR otherwise.
 */
function priceBookUSD() {
    return generatePriceBook('USDPriceBook');
}

/**
 * Job step for generating the EUR price book.
 * @returns {dw.system.Status} Status.OK if successful, Status.ERROR otherwise.
 */
function priceBookEUR() {
    return generatePriceBook('EURPriceBook');
}

/**
 * Job step for generating the GBP price book.
 * @returns {dw.system.Status} Status.OK if successful, Status.ERROR otherwise.
 */
function priceBookGBP() {
    return generatePriceBook('GBPPriceBook');
}

module.exports = {
    priceBookUSD: priceBookUSD,
    priceBookEUR: priceBookEUR,
    priceBookGBP: priceBookGBP
};
