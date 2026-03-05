
'use strict';

/**
 * Custom product attributes decorator using Object.defineProperty (like quantity.js)
 * @param {Object} object - Product model to decorate
 * @param {dw.catalog.Product} product - API product object
 */
module.exports = function (object, product) {
    Object.defineProperty(object, 'stoneData', {
        enumerable: true,
        value: product && product.custom && product.custom.stoneData ? product.custom.stoneData : ''
    });
    Object.defineProperty(object, 'bangleSize', {
        enumerable: true,
        value: product && product.custom && product.custom.bangleSize ? product.custom.bangleSize : ''
    });
    Object.defineProperty(object, 'itemDiameter', {
        enumerable: true,
        value: product && product.custom && product.custom.itemDiameter ? product.custom.itemDiameter : ''
    });
    Object.defineProperty(object, 'itemDiameterUnits', {
        enumerable: true,
        value: product && product.custom && product.custom.itemDiameterUnits ? product.custom.itemDiameterUnits : ''
    });
    Object.defineProperty(object, 'length', {
        enumerable: true,
        value: product && product.custom && product.custom.length ? product.custom.length : ''
    });
    Object.defineProperty(object, 'lengthUnits', {
        enumerable: true,
        value: product && product.custom && product.custom.lengthUnits ? product.custom.lengthUnits : ''
    });
    Object.defineProperty(object, 'size', {
        enumerable: true,
        value: product && product.custom && product.custom.size ? product.custom.size : ''
    });
    Object.defineProperty(object, 'sizeUnits', {
        enumerable: true,
        value: product && product.custom && product.custom.sizeUnits ? product.custom.sizeUnits : ''
    });
    Object.defineProperty(object, 'netMetalWeight', {
        enumerable: true,
        value: product && product.custom && product.custom.netMetalWeight ? Number(product.custom.netMetalWeight).toFixed(3) : ''
    });
    Object.defineProperty(object, 'netMetalWeightUnit', {
        enumerable: true,
        value: product && product.custom && product.custom.netMetalWeightUnits ? product.custom.netMetalWeightUnits : ''
    });
    Object.defineProperty(object, 'paperGold', {
        enumerable: true,
        value: product && product.custom && product.custom.paperGold
    });
    Object.defineProperty(object, 'paperSilver', {
        enumerable: true,
        value: product && product.custom && product.custom.paperSilver
    });
    Object.defineProperty(object, 'coinOrBar', {
        enumerable: true,
        value: product && product.custom && product.custom.coinOrBar
    });
    Object.defineProperty(object, 'tryAtHome', {
        enumerable: true,
        value: product && product.custom && product.custom.tryAtHome
    });
    Object.defineProperty(object, 'tryAtStore', {
        enumerable: true,
        value: product && product.custom && product.custom.tryAtStore
    });
    Object.defineProperty(object, 'tryOn', {
        enumerable: true,
        value: product && product.custom && product.custom.tryOn
    });
    Object.defineProperty(object, 'childThemeDescription', {
        enumerable: true,
        value: product && product.custom && product.custom.childThemeDescription ? product.custom.childThemeDescription : ''
    });
    Object.defineProperty(object, 'titleDescription', {
        enumerable: true,
        value: product && product.custom && product.custom.titleDescription ? product.custom.titleDescription : ''
    });
    Object.defineProperty(object, 'productHighlights', {
        enumerable: true,
        value: product && product.custom && product.custom.productHighlights ? product.custom.productHighlights : ''
    });
    Object.defineProperty(object, 'shortTitleDescription', {
        enumerable: true,
        value: product && product.custom && product.custom.shortTitleDescription ? product.custom.shortTitleDescription : ''
    });
    Object.defineProperty(object, 'grossItemWeight', {
        enumerable: true,
        value: product && product.custom && product.custom.grossItemWeight ? Number(product.custom.grossItemWeight).toFixed(3) : ''
    });
    Object.defineProperty(object, 'grossItemWeightUnit', {
        enumerable: true,
        value: product && product.custom && product.custom.grossItemWeightUnits ? product.custom.grossItemWeightUnits : ''
    });
    Object.defineProperty(object, 'productVideoId', {
        value: product.custom.productVideoId
    });
    Object.defineProperty(object, 'storeID', {
        enumerable: true,
        value: product && product.custom && product.custom.storeId ? product.custom.storeId : ''
    });
    Object.defineProperty(object, 'isCustomizable', {
        enumerable: true,
        value: product && product.custom && product.custom.customizable ? product.custom.customizable : ''
    });
    Object.defineProperty(object, 'isBulkOrderEligible', {
        enumerable: true,
        value: product && product.custom && product.custom.bulkOrderEligible
    });
    Object.defineProperty(object, 'productBatchIds', {
        enumerable: true,
        value: 'productBatchIds' in product.custom && product.custom.productBatchIds
    });
    Object.defineProperty(object, 'primaryCategory', {
        enumerable: true,
        value: product && product.primaryCategory ? product.primaryCategory : ''

    });
    Object.defineProperty(object, 'metalPurity', {
        enumerable: true,
        value: product && product.custom && product.custom.metalPurity ? product.custom.metalPurity : ''
    });
    Object.defineProperty(object, 'availabilityStatusValue', {
        enumerable: true,
        value: product && product.custom && product.custom.availabilityStatus ? product.custom.availabilityStatus.value : ''
    });
    Object.defineProperty(object, 'availabilityMessage', {
        enumerable: true,
        value: product && product.custom && product.custom.availabilityStatus ? product.custom.availabilityStatus.displayValue : ''
    });
    Object.defineProperty(object, 'maxPurchaseQuantity', {
        enumerable: true,
        value: product && product.custom && product.custom.maxPurchaseQty ? product.custom.maxPurchaseQty : 1
    });
    Object.defineProperty(object, 'JewelType', {
        enumerable: true,
        value: product && product.custom && product.custom.jewelType ? product.custom.jewelType : ''
    });
    Object.defineProperty(object, 'Purity', {
        enumerable: true,
        value: product && product.custom && product.custom.purity ? product.custom.purity : ''
    });
    Object.defineProperty(object, 'polishType', {
        enumerable: true,
        value: product && product.custom && product.custom.polishType ? product.custom.polishType : ''
    });
    Object.defineProperty(object, 'screwType', {
        enumerable: true,
        value: product && product.custom && product.custom.screwType ? product.custom.screwType : ''
    });
    Object.defineProperty(object, 'hookType', {
        enumerable: true,
        value: product && product.custom && product.custom.hookType ? product.custom.hookType : ''
    });
    Object.defineProperty(object, 'loopType', {
        enumerable: true,
        value: product && product.custom && product.custom.loopType ? product.custom.loopType : ''
    });
    Object.defineProperty(object, 'settingType', {
        enumerable: true,
        value: product && product.custom && product.custom.settingType ? product.custom.settingType : ''
    });
    Object.defineProperty(object, 'giftVoucher', {
        enumerable: true,
        value: product && product.custom.giftVoucher
    });
    Object.defineProperty(object, 'articleType', {
        enumerable: true,
        value: product && product.custom && product.custom.articleType ? product.custom.articleType : ''
    });
    Object.defineProperty(object, 'minPurchaseQuantity', {
        enumerable: true,
        value: product && product.custom && product.custom.minPurchaseQty ? product.custom.minPurchaseQty : 1
    });
    Object.defineProperty(object, 'hsnCode', {
        enumerable: true,
        value: product && product.custom && product.custom.hsnCode ? product.custom.hsnCode : ''
    });
    Object.defineProperty(object, 'giftWrapAvailable', {
        enumerable: true,
        value: product && product.custom && product.custom.giftWrapAvailable ? product.custom.giftWrapAvailable : ''
    });
    Object.defineProperty(object, 'dyojMetalType', {
        enumerable: true,
        value: product && product.custom && product.custom.dyojMetalType ? product.custom.dyojMetalType : ''
    });
    Object.defineProperty(object, 'productTag', {
        enumerable: true,
        value: product && product.custom && product.custom.productTag ? product.custom.productTag : ''
    });
    Object.defineProperty(object, 'stoneShape', {
        enumerable: true,
        value: product && product.custom && product.custom.stoneShape ? product.custom.stoneShape : ''
    });
    Object.defineProperty(object, 'stoneWeight', {
        enumerable: true,
        value: product && product.custom && product.custom.stoneWeight ? product.custom.stoneWeight : ''
    });
    Object.defineProperty(object, 'stoneCut', {
        enumerable: true,
        value: product && product.custom && product.custom.stoneCut ? product.custom.stoneCut : ''
    });

    Object.defineProperty(object, 'clarity', {
        enumerable: true,
        value: product && product.custom && product.custom.clarity ? product.custom.clarity : ''
    });
    Object.defineProperty(object, 'colorScale1', {
        enumerable: true,
        value: product && product.custom && product.custom.colorScale1 ? product.custom.colorScale1 : ''
    });
    Object.defineProperty(object, 'cutGrade', {
        enumerable: true,
        value: product && product.custom && product.custom.cutGrade ? product.custom.cutGrade : ''
    });

    // Add more custom attributes as needed
};
