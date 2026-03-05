'use strict';

var ProductMgr = require('dw/catalog/ProductMgr');
var File = require('dw/io/File');
var FileWriter = require('dw/io/FileWriter');
var XMLStreamWriter = require('dw/io/XMLStreamWriter');
var Calendar = require('dw/util/Calendar');
var StringUtils = require('dw/util/StringUtils');
var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var log = Logger.getLogger('prepaid-gv-price-update', 'prepaid-gv-price-update');

/**
 * Job to create two pricebook XML files for gift voucher products.
 *
 * Job parameters (all optional):
 *  - OutputFolder (default: /Pricebooks)
 *  - PricebookId1 (default: giftvoucher_default)
 *  - PricebookId2 (default: giftvoucher_alt)
 *  - Currency1 (default: USD)
 *  - Currency2 (default: USD)
 *
 * Behavior:
 *  - Iterates all site products
 *  - Filters products where product.custom.articleType looks like 'gift voucher' (case-insensitive / tolerant)
 *  - Reads product.custom.denomination (single value or comma-separated list)
 *  - For each matching product, writes a <product> entry to both pricebooks using the denomination as price
 */
/**
 * Execute the job.
 * @param {Object} args - Job arguments (OutputFolder, listPricebookId, salePricebookId, currency)
 * @returns {dw.system.Status} status object
 */
exports.execute = function (args) {
    var outputFolderParam = (args && (args.OutputFolder || args.outputFolder)) || '/Pricebooks';
    var listPricebookId = (args && (args.listPricebookId || args.listPricebookId)) || 'ckc-inr-list-prices';
    var salePricebookId = (args && (args.salePricebookId || args.salePricebookId)) || 'ckc-inr-sale-prices';
    var currency = (args && (args.currency || args.currency)) || 'USD';

    var now = new Calendar(new Date());
    var timestamp = StringUtils.formatCalendar(now, 'yyyyMMddHHmmss');

    var outPath = File.IMPEX + outputFolderParam;
    var outDir = new File(outPath);
    if (!outDir.exists()) {
        try { outDir.mkdirs(); } catch (eM) { /* ignore */ }
    }

    var file1 = new File(outDir.getFullPath() + File.SEPARATOR + 'Pricebook_' + listPricebookId + '_' + timestamp + '.xml');
    var file2 = new File(outDir.getFullPath() + File.SEPARATOR + 'Pricebook_' + salePricebookId + '_' + timestamp + '.xml');
    var fw1 = null;
    var fw2 = null;
    var xw1 = null;
    var xw2 = null;

    try {
        if (!file1.exists()) file1.createNewFile();
        if (!file2.exists()) file2.createNewFile();

        fw1 = new FileWriter(file1);
        fw2 = new FileWriter(file2);
        xw1 = new XMLStreamWriter(fw1);
        xw2 = new XMLStreamWriter(fw2);

        // Write headers using the same structure as PrepaidInstrumentsPriceUpdate
        xw1.writeStartDocument('UTF-8', '1.0');
        xw1.writeStartElement('pricebooks');
        xw1.writeDefaultNamespace('http://www.demandware.com/xml/impex/pricebook/2006-10-31');
        xw1.writeStartElement('pricebook');
        xw1.writeStartElement('header');
        xw1.writeAttribute('pricebook-id', listPricebookId);
        xw1.writeStartElement('currency');
        xw1.writeCharacters(currency);
        xw1.writeEndElement();
        xw1.writeStartElement('display-name');
        xw1.writeAttribute('xml:lang', 'x-default');
        xw1.writeCharacters(listPricebookId);
        xw1.writeEndElement();
        xw1.writeStartElement('online-flag');
        xw1.writeCharacters('true');
        xw1.writeEndElement();
        xw1.writeEndElement(); // header
        xw1.writeStartElement('price-tables');

        xw2.writeStartDocument('UTF-8', '1.0');
        xw2.writeStartElement('pricebooks');
        xw2.writeDefaultNamespace('http://www.demandware.com/xml/impex/pricebook/2006-10-31');
        xw2.writeStartElement('pricebook');
        xw2.writeStartElement('header');
        xw2.writeAttribute('pricebook-id', salePricebookId);
        xw2.writeStartElement('currency');
        xw2.writeCharacters(currency);
        xw2.writeEndElement();
        xw2.writeStartElement('display-name');
        xw2.writeAttribute('xml:lang', 'x-default');
        xw2.writeCharacters(salePricebookId);
        xw2.writeEndElement();
        xw2.writeStartElement('online-flag');
        xw2.writeCharacters('true');
        xw2.writeEndElement();
        xw2.writeEndElement(); // header
        xw2.writeStartElement('price-tables');

        // Iterate products
        var iter = ProductMgr.queryAllSiteProducts();
        var processed = 0;
        var skipped = 0;
        var missingDenom = 0;

        while (iter && iter.hasNext()) {
            var p = iter.next();
            if (!p) {
                skipped += 1;
            } else if (p.isMaster()) {
                skipped += 1;
            } else {
                var artType = null;
                try { artType = (p.custom && p.custom.articleType) ? String(p.custom.articleType) : null; } catch (eAT) { artType = null; }

                if (!artType) {
                    skipped += 1;
                } else {
                    var artNorm = artType.trim().toLowerCase();
                    var isGiftVoucher = (artNorm === 'gift voucher' || artNorm === 'giftvoucher' || artNorm === 'gift_voucher' || (artNorm.indexOf('gift') >= 0 && artNorm.indexOf('voucher') >= 0));
                    if (!isGiftVoucher) {
                        skipped += 1;
                    } else {
                        // read denomination
                        var denomRaw = null;
                        try { denomRaw = (p.custom && (p.custom.denomination || p.custom.denomination === 0)) ? p.custom.denomination : null; } catch (eD) { denomRaw = null; }
                        if (denomRaw === null || typeof denomRaw === 'undefined' || String(denomRaw).trim() === '') {
                            missingDenom += 1;
                            log.warn('Product {0} is gift voucher but has no denomination; skipping', p.ID);
                        } else {
                            // Support comma-separated denominations or single value
                            var denomList = [];
                            try {
                                var denomStr = String(denomRaw);
                                if (denomStr.indexOf(',') >= 0) {
                                    denomList = denomStr.split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
                                } else {
                                    denomList = [denomStr.trim()];
                                }
                            } catch (eP) { denomList = [String(denomRaw)]; }

                            for (var di = 0; di < denomList.length; di += 1) {
                                var priceVal = denomList[di];
                                if (priceVal && String(priceVal).trim() !== '') {
                                    // write entry to pricebook1
                                    try {
                                        var numPrice = Number(String(priceVal).replace(/[^0-9.-]/g, '')) || 0;
                                        xw1.writeStartElement('price-table');
                                        xw1.writeAttribute('product-id', p.ID);
                                        xw1.writeStartElement('amount');
                                        xw1.writeAttribute('quantity', 1);
                                        xw1.writeCharacters(numPrice.toFixed(2));
                                        xw1.writeEndElement(); // amount
                                        xw1.writeEndElement(); // price-table
                                    } catch (eW1) {
                                        log.error('Failed writing pricebook1 entry for {0}: {1}', p.ID, (eW1 && eW1.message) ? eW1.message : eW1);
                                    }

                                    // write entry to pricebook2
                                    try {
                                        var numPrice2 = Number(String(priceVal).replace(/[^0-9.-]/g, '')) || 0;
                                        xw2.writeStartElement('price-table');
                                        xw2.writeAttribute('product-id', p.ID);
                                        xw2.writeStartElement('amount');
                                        xw2.writeAttribute('quantity', 1);
                                        xw2.writeCharacters(numPrice2.toFixed(2));
                                        xw2.writeEndElement(); // amount
                                        xw2.writeEndElement(); // price-table
                                    } catch (eW2) {
                                        log.error('Failed writing pricebook2 entry for {0}: {1}', p.ID, (eW2 && eW2.message) ? eW2.message : eW2);
                                    }
                                }
                            }

                            processed += 1;
                        }
                    }
                }
            }
        }

        // close price lists and documents
        try {
            xw1.writeEndElement(); // prices
            xw1.writeEndElement(); // pricebook
            xw1.writeEndElement(); // pricebooks
            xw1.writeEndDocument();
        } catch (eC1) { log.warn('Error closing pricebook1 XML: {0}', (eC1 && eC1.message) ? eC1.message : eC1); }

        try {
            xw2.writeEndElement(); // prices
            xw2.writeEndElement(); // pricebook
            xw2.writeEndElement(); // pricebooks
            xw2.writeEndDocument();
        } catch (eC2) { log.warn('Error closing pricebook2 XML: {0}', (eC2 && eC2.message) ? eC2.message : eC2); }

        log.info('PrepaidGiftVoucherPriceUpdate: processed {0} gift voucher products, skipped {1}, missingDenom {2}', processed, skipped, missingDenom);
        log.info('PrepaidGiftVoucherPriceUpdate: pricebook files: {0}, {1}', file1.getFullPath(), file2.getFullPath());

        return new Status(Status.OK, 'OK', 'Pricebooks generated');
    } catch (e) {
        log.error('PrepaidGiftVoucherPriceUpdate failed: {0}', (e && e.message) ? e.message : e);
        return new Status(Status.ERROR, 'ERROR', String((e && e.message) ? e.message : e));
    } finally {
        try { if (xw1) xw1.close(); } catch (eClose1) { log.warn('Error closing xw1: {0}', (eClose1 && eClose1.message) ? eClose1.message : eClose1); }
        try { if (fw1) fw1.close(); } catch (eClose2) { log.warn('Error closing fw1: {0}', (eClose2 && eClose2.message) ? eClose2.message : eClose2); }
        try { if (xw2) xw2.close(); } catch (eClose3) { log.warn('Error closing xw2: {0}', (eClose3 && eClose3.message) ? eClose3.message : eClose3); }
        try { if (fw2) fw2.close(); } catch (eClose4) { log.warn('Error closing fw2: {0}', (eClose4 && eClose4.message) ? eClose4.message : eClose4); }
    }
};
