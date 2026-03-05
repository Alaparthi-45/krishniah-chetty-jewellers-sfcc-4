'use strict';

var server = require('server');

server.get('Show', function (req, res, next) {
    var Currency = require('dw/util/Currency');
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var CustomObjectMgr = require('dw/object/CustomObjectMgr');
    var metalRateCustomObj = CustomObjectMgr.getAllCustomObjects('metalRates');
    var Site = require('dw/system/Site');
    var metalRateObj = [];
    var metalsToShow = Site.current.getCustomPreferenceValue('showMetalRatesInHeaderBanner') || ['RGLD750', 'RGLD916', 'RGLD999', 'RSLV925', 'RPLA950'];
    var materialNames = Site.current.getCustomPreferenceValue('materialNames') || '';
    var materialNamesObj = JSON.parse(materialNames);

    while (metalRateCustomObj.hasNext()) {
        var currentObj = metalRateCustomObj.next();
        var materialName = materialNamesObj[currentObj.custom.matnr];
        if (metalsToShow.includes(currentObj.custom.matnr)) {
            metalRateObj.push({
                materialQuality: materialName.materialQuality,
                materialName: materialName.materialName,
                rate: currentObj.custom.rate,
                order: materialName.order
            });
        }
    }

    metalRateCustomObj.close();
    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    var currencySymbol = Currency.getCurrency(currencyCode).symbol;
    if (session.custom.currencyCode && session.custom.currencyCode !== 'INR') {
        for (let i = 0; i < metalRateObj.length; i++) {
            let sourcePrice = metalRateObj[i].rate;
            metalRateObj[i].rate = feedHelpers.priceByCurrency(sourcePrice, session.custom.currencyCode + 'PriceBook');
        }
    }
    metalRateObj.sort((a, b) => a.order - b.order);

    res.render('components/header/metalRatesBanner', {
        metalRateObj: metalRateObj,
        currencySymbol: currencySymbol
    });

    next();
});

module.exports = server.exports();
