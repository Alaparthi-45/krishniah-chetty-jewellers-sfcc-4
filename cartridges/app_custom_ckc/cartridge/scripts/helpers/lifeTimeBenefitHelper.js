'use strict';

var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Site = require('dw/system/Site');

/**
 * Normalizes bill data into a flat array of bill entries.
 * @param {Object|Array} data Raw bill data from service response.
 * @returns {Array} Normalized list of bill objects.
 */
function ensureBillEntries(data) {
    var bills = [];
    if (!data) {
        return bills;
    }

    if (Array.isArray(data)) {
        for (var i = 0; i < data.length; i++) {
            var entry = data[i];
            if (entry && Array.isArray(entry.ltBill)) {
                bills = bills.concat(entry.ltBill);
            } else if (entry && typeof entry === 'object') {
                bills.push(entry);
            }
        }
        return bills;
    }

    if (data && Array.isArray(data.ltBill)) {
        bills = bills.concat(data.ltBill);
    } else if (data && typeof data === 'object') {
        bills.push(data);
    }

    return bills;
}

/**
 * Checks whether a value is a valid positive number.
 * @param {number|string} value Amount to validate.
 * @returns {boolean} True if value is greater than zero.
 */
function hasPositiveAmount(value) {
    var normalizedValue = Number(value);
    return !Number.isNaN(normalizedValue) && normalizedValue > 0;
}

/**
 * Categorizes bills into benefit buckets based on amounts.
 * @param {Object|Array} data Bill data from SAP.
 * @param {boolean} isCKCS Flag to differentiate CKCS logic.
 * @returns {Object} Categorized bill collections.
 */
function categorizeBills(data, isCKCS) {
    var bills = ensureBillEntries(data);
    var myday = [];
    var rpp = [];
    var loyal = [];
    var erpPromotion = [];
    var discount = [];
    var star = [];

    for (var j = 0; j < bills.length; j++) {
        var item = bills[j];
        if (hasPositiveAmount(item.myDay)) {
            var mydayItem = Object.assign({}, item);
            mydayItem.benefitType = 'MYDAY';
            mydayItem.amountSaved = item.myDay;
            myday.push(mydayItem);
        }

        if (hasPositiveAmount(item.casBen) || hasPositiveAmount(item.avgBen)) {
            var rppItem = Object.assign({}, item);
            rppItem.benefitType = 'RPP';
            rppItem.amountSaved = (item.casBen || 0) + (item.avgBen || 0);
            rpp.push(rppItem);
        }

        if (hasPositiveAmount(item.loyal) && !isCKCS) {
            var loyalItem = Object.assign({}, item);
            loyalItem.benefitType = 'LOYAL';
            loyalItem.amountSaved = item.loyal;
            loyal.push(loyalItem);
        }

        if (hasPositiveAmount(item.loyal) && isCKCS) {
            var starItem = Object.assign({}, item);
            starItem.benefitType = 'LOYAL';
            starItem.amountSaved = item.loyal;
            star.push(starItem);
        }

        if (hasPositiveAmount(item.promotion) || hasPositiveAmount(item.flatDis)) {
            var promoItem = Object.assign({}, item);
            promoItem.benefitType = 'PROMOTION';
            promoItem.amountSaved = (item.promotion || 0) + (item.flatDis || 0);
            erpPromotion.push(promoItem);
        }

        if (hasPositiveAmount(item.zdvrDv)) {
            var discountItem = Object.assign({}, item);
            discountItem.benefitType = 'DISCOUNT';
            discountItem.amountSaved = item.zdvrDv;
            discount.push(discountItem);
        }
    }

    return {
        myday: myday, rpp: rpp, loyal: loyal, erpPromotion: erpPromotion, discount: discount, star: star
    };
}

/**
 * Merges two categorized bill objects into one.
 * @param {Object} categorizedBills1 First categorized bills.
 * @param {Object} categorizedBills2 Second categorized bills.
 * @returns {Object} Merged and date-sorted bills.
 */
function mergeBills(categorizedBills1, categorizedBills2) {
    var merged = {
        myday: [],
        rpp: [],
        loyal: [],
        erpPromotion: [],
        discount: [],
        star: [],
        total: []
    };
    merged.myday = categorizedBills1.myday.concat(categorizedBills2.myday);
    merged.rpp = categorizedBills1.rpp.concat(categorizedBills2.rpp);
    merged.loyal = categorizedBills1.loyal.concat(categorizedBills2.loyal);
    merged.erpPromotion = categorizedBills1.erpPromotion.concat(categorizedBills2.erpPromotion);
    merged.discount = categorizedBills1.discount.concat(categorizedBills2.discount);
    merged.star = categorizedBills1.star.concat(categorizedBills2.star);
    merged.total = [].concat(merged.myday)
        .concat(merged.rpp).concat(merged.loyal)
        .concat(merged.erpPromotion)
        .concat(merged.discount)
        .concat(merged.star);
    merged.total.sort(function (a, b) {
        return new Date(b.bFkdat) - new Date(a.bFkdat);
    });
    return merged;
}

/**
 * Fetches metal rates from custom objects.
 * @returns {Object} Metal rates mapped by material number.
 * @description Filters rates based on site preference.
 */
function getMetalRates() {
    var metalRateCustomObj = CustomObjectMgr.getAllCustomObjects('metalRates');

    var metalsToShow = Site.current.getCustomPreferenceValue('showMetalRatesInHeaderBanner') || [
        'RGLD750', 'RGLD916', 'RGLD999', 'RSLV925', 'RPLA950'
    ];

    var metalRates = {}; // final object you need

    while (metalRateCustomObj.hasNext()) {
        var currentObj = metalRateCustomObj.next();
        var matnr = currentObj.custom.matnr;

        if (metalsToShow.indexOf(matnr) !== -1) {
            metalRates[matnr] = currentObj.custom.rate; // store only rate by matnr
        }
    }

    metalRateCustomObj.close();
    return metalRates;
}
module.exports = {
    categorizeBills: categorizeBills,
    mergeBills: mergeBills,
    getMetalRates: getMetalRates
};
