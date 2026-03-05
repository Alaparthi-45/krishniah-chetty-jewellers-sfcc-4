/*
 * Job script to update pricebooks for Paper Gold and Paper Silver products using metal rates.
 * Iterates products, filters by articleType, calls metalRateUpdate service, matches MetalPurity, multiplies by netMetalWeight, generates pricebook XMLs.
 */

'use strict';

var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');

// Custom attribute IDs
var ARTICLE_TYPE_ATTR = 'articleType';
var METAL_PURITY_ATTR = 'metalPurity';
var NET_METAL_WEIGHT_ATTR = 'netMetalWeight';

// CustomObject ID for metal rates
var METAL_RATE_OBJ_ID = 'metalRates';

/**
 * Fetches the metal rate for a given purity from custom objects.
 * @param {string} purity - The metal purity (e.g., '22K', '24K').
 * @returns {number|null} - The metal rate or null if not found.
 */
function getMetalRateForPurity(purity) {
    var CustomObjectMgr = require('dw/object/CustomObjectMgr');
    var obj = CustomObjectMgr.getCustomObject(METAL_RATE_OBJ_ID, purity);
    return obj && obj.custom && obj.custom.rate ? Number(obj.custom.rate) : null;
}

/**
 * Creates a pricebook XML file for the given products.
 * @param {*} products - The products to include in the pricebook.
 * @param {*} pricebookId - The ID of the pricebook.
 * @param {*} outputFilePath - The output file path for the XML.
 */
function createPricebookXML(products, pricebookId, outputFilePath) {
    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');
    var xmlFolder = new File(outputFilePath);
    if (!xmlFolder.exists()) {
        xmlFolder.mkdirs();
    }
    var xmlFileName = 'PriceBook_' + pricebookId + '_' + timestamp;
    var outputFile = new File(xmlFolder.getFullPath() + File.SEPARATOR + xmlFileName + '.xml');
    var fw = new FileWriter(outputFile, 'UTF-8');
    var xsw = new XMLStreamWriter(fw);
    xsw.writeStartElement('pricebooks');
    xsw.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/pricebook/2006-10-31');
    xsw.writeStartElement('pricebook');
    xsw.writeStartElement('header');
    xsw.writeAttribute('pricebook-id', pricebookId);
    xsw.writeStartElement('currency');
    xsw.writeCharacters('INR');
    xsw.writeEndElement();
    xsw.writeStartElement('display-name');
    xsw.writeAttribute('xml:lang', 'x-default');
    xsw.writeCharacters(pricebookId);
    xsw.writeEndElement();
    xsw.writeStartElement('online-flag');
    xsw.writeCharacters('true');
    xsw.writeEndElement();
    xsw.writeEndElement();
    xsw.writeStartElement('price-tables');
    products.forEach(function (product) {
        var productId = product.ID;
        var netMetalWeight = product.custom[NET_METAL_WEIGHT_ATTR];
        var purity = product.custom[METAL_PURITY_ATTR];
        var rate = getMetalRateForPurity(purity);
        if (rate && netMetalWeight) {
            var price = Number(netMetalWeight) * Number(rate);
            xsw.writeStartElement('price-table');
            xsw.writeAttribute('product-id', productId);
            xsw.writeStartElement('amount');
            xsw.writeAttribute('quantity', 1);
            xsw.writeCharacters(price.toFixed(2));
            xsw.writeEndElement();
            xsw.writeEndElement();
        }
    });
    xsw.writeEndElement(); // price-tables
    xsw.writeEndElement(); // pricebook
    xsw.writeEndElement(); // pricebooks
    xsw.writeEndDocument();
    xsw.close();
    fw.close();
}

exports.execute = function (args) {
    try {
        var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
        var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
        var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType') || 'Paper Gold';
        var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType') || 'Paper Silver';
        var outputFilePath = args.OutputFilePath || ('/PrepaidInstrumentsPriceBookXML');
        var listPricebookId = args.ListPricebookId || ('inr-ckc-list-price-book');
        var salePricebookId = args.SalePricebookId || ('inr-ckc-sale-price-book');
        outputFilePath = File.IMPEX + outputFilePath;
        // var allProducts = dw.catalog.ProductMgr.queryAllSiteProducts();
        var paperGoldSilverCategoryId = preferenceHelper.getCustomPreference('paperGoldSilverCategoryId') || 'vouchers';
        var paperProductsSearchModel = feedHelpers.getProductSearchModelProducts(false, paperGoldSilverCategoryId);
        var allProducts = paperProductsSearchModel.getProductSearchHits();
        var prepaidProducts = [];
        while (allProducts.hasNext()) {
            var product = allProducts.next().getProduct();
            if (product && !product.isMaster()) {
                var articleType = product.custom[ARTICLE_TYPE_ATTR];
                if (articleType === paperGoldArticleType || articleType === paperSilverArticleType) {
                    prepaidProducts.push(product);
                }
            }
        }

        createPricebookXML(prepaidProducts, listPricebookId, outputFilePath);
        createPricebookXML(prepaidProducts, salePricebookId, outputFilePath);
        Logger.info('Prepaid Instruments PriceBook XMLs generated successfully');
        return new Status(Status.OK, 'OK', 'Prepaid Instruments PriceBook XMLs generated successfully');
    } catch (e) {
        Logger.error('Error in PrepaidInstrumentsPriceUpdate job: ' + e.message);
        return new Status(Status.ERROR, 'ERROR', 'Error in PrepaidInstrumentsPriceUpdate job');
    }
};
