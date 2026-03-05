'use strict';

/**
 * Job step for generating an inventory XML file from a CSV file.
 *
 * @param {Object} args - Arguments passed by the job framework.
 * @param {string} args.incomingFolderPath - Path to the input CSV file (without .csv extension).
 * @param {string} args.outputFolderPath - Path to the output folder for the XML file.
 * @param {string} args.outputFileNamePrefix - Prefix for the output XML file name.
 */
function execute(args) {
    var File = require('dw/io/File');
    var Logger = require('dw/system/Logger');
    var CSVStreamReader = require('dw/io/CSVStreamReader');
    var FileReader = require('dw/io/FileReader');
    var FileWriter = require('dw/io/FileWriter');
    var XMLIndentingStreamWriter = require('dw/io/XMLIndentingStreamWriter');

    var inputCsvPath = File.IMPEX + args.incomingFolderPath + '.csv';
    var outputFolderPath = File.IMPEX + args.outputFolderPath;
    var outputXmlPath = outputFolderPath + args.outputFileNamePrefix + '.xml';

    var file = new File(inputCsvPath);
    var fileReader = new FileReader(file);
    var csvStreamReader = new CSVStreamReader(fileReader);
    var readCSVFile = csvStreamReader.readAll();

    // Ensure output folder exists
    var uploadFolder = new File(outputFolderPath);
    if (!uploadFolder.exists()) {
        uploadFolder.mkdirs();
    }

    var xmlFile = new File(outputXmlPath);
    if (!xmlFile.exists()) {
        xmlFile.createNewFile();
    }

    var fileWriter = new FileWriter(xmlFile);
    var xmlWriter = new XMLIndentingStreamWriter(fileWriter);

    // Constants for repeated values
    var ALLOCATION = '1';
    var ALLOCATION_TIMESTAMP = '2025-08-07T05:47:33.930Z';
    var PERPETUAL = 'false';
    var PREORDER_BACKORDER_HANDLING = 'none';
    var ATS = '1';
    var ON_ORDER = '0';
    var TURNOVER = '0';

    try {
        xmlWriter.writeStartDocument('UTF-8', '1.0');
        xmlWriter.writeStartElement('inventory');
        xmlWriter.writeAttribute('xmlns', 'http://www.demandware.com/xml/impex/inventory/2007-05-31');
        xmlWriter.writeStartElement('inventory-list');
        xmlWriter.writeStartElement('header');
        xmlWriter.writeAttribute('list-id', 'ckc-inventory');

        xmlWriter.writeStartElement('default-instock');
        xmlWriter.writeCharacters('false');
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('description');
        xmlWriter.writeCharacters('CKC Inventory List');
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('use-bundle-inventory-only');
        xmlWriter.writeCharacters('false');
        xmlWriter.writeEndElement();

        xmlWriter.writeStartElement('on-order');
        xmlWriter.writeCharacters('false');
        xmlWriter.writeEndElement();
        xmlWriter.writeEndElement(); // header

        xmlWriter.writeStartElement('records');
        // eslint-disable-next-line no-plusplus
        for (var i = 1; i < readCSVFile.length; i++) {
            var readCurrentvalue = readCSVFile[i];
            var productID = readCurrentvalue[0] || '';
            if (!productID) {
                Logger.warn('Empty productID at row ' + i);
            }
            xmlWriter.writeStartElement('record');
            xmlWriter.writeAttribute('product-id', productID);

            xmlWriter.writeStartElement('allocation');
            xmlWriter.writeCharacters(ALLOCATION);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('allocation-timestamp');
            xmlWriter.writeCharacters(ALLOCATION_TIMESTAMP);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('perpetual');
            xmlWriter.writeCharacters(PERPETUAL);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('preorder-backorder-handling');
            xmlWriter.writeCharacters(PREORDER_BACKORDER_HANDLING);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('ats');
            xmlWriter.writeCharacters(ATS);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('on-order');
            xmlWriter.writeCharacters(ON_ORDER);
            xmlWriter.writeEndElement();

            xmlWriter.writeStartElement('turnover');
            xmlWriter.writeCharacters(TURNOVER);
            xmlWriter.writeEndElement();

            xmlWriter.writeEndElement(); // record
        }

        xmlWriter.writeEndElement(); // records
        xmlWriter.writeEndElement(); // inventory-list
        xmlWriter.writeEndElement(); // inventory
        xmlWriter.writeEndDocument();
        xmlWriter.close();
        fileWriter.close();
    } catch (error) {
        Logger.error('Not able to create Xml.file: ' + error.message);
    }
}

module.exports = {
    execute: execute
};
