'use strict';

module.exports = function (object, product, options) {
    Object.defineProperty(object, 'entity', {
        enumerable: true,
        value: product.custom.entity
    });
    Object.defineProperty(object, 'giftVoucher', {
        enumerable: true,
        value: product.custom.giftVoucher
    });
    Object.defineProperty(object, 'paperSilver', {
        enumerable: true,
        value: product.custom.paperSilver
    });
    Object.defineProperty(object, 'paperGold', {
        enumerable: true,
        value: product.custom.paperGold
    });
    Object.defineProperty(object, 'coinOrBar', {
        enumerable: true,
        value: product.custom.coinOrBar
    });
    Object.defineProperty(object, 'rppApplied', {
        enumerable: true,
        value: options.lineItem.custom.rppApplied
    });
    Object.defineProperty(object, 'myDayDiscountApplied', {
        enumerable: true,
        value: options.lineItem.custom.myDayDiscountApplied
    });
    Object.defineProperty(object, 'myDayDiscountAvailablePercentage', {
        enumerable: true,
        value: options.lineItem.custom.myDayDiscountAvailablePercentage
    });
    Object.defineProperty(object, 'loyaltyAvailablePoints', {
        enumerable: true,
        value: options.lineItem.custom.loyaltyAvailablePoints
    });
    Object.defineProperty(object, 'loyaltyApplied', {
        enumerable: true,
        value: options.lineItem.custom.loyaltyApplied
    });
    Object.defineProperty(object, 'loyaltyAppliedPoints', {
        enumerable: true,
        value: options.lineItem.custom.loyaltyAppliedPoints
    });
    Object.defineProperty(object, 'customized', {
        enumerable: true,
        value: options.lineItem.custom.customized
    });
    Object.defineProperty(object, 'customizedLength', {
        enumerable: true,
        value: options.lineItem.custom.customizedLength
    });
    Object.defineProperty(object, 'customizedNetWeight', {
        enumerable: true,
        value: options.lineItem.custom.customizedNetWeight
    });
    Object.defineProperty(object, 'customizedHookType', {
        enumerable: true,
        value: options.lineItem.custom.customizedHookType
    });
    Object.defineProperty(object, 'customizedLoopType', {
        enumerable: true,
        value: options.lineItem.custom.customizedLoopType
    });
    Object.defineProperty(object, 'customizedPolishType', {
        enumerable: true,
        value: options.lineItem.custom.customizedPolishType
    });
    Object.defineProperty(object, 'customizedScrewType', {
        enumerable: true,
        value: options.lineItem.custom.customizedScrewType
    });
    Object.defineProperty(object, 'customizedSettingType', {
        enumerable: true,
        value: options.lineItem.custom.customizedSettingType
    });
    Object.defineProperty(object, 'customizedMetalPurity', {
        enumerable: true,
        value: options.lineItem.custom.customizedMetalPurity
    });
    Object.defineProperty(object, 'customizedOrderDeliveryDate', {
        enumerable: true,
        value: options.lineItem.custom.customizedOrderDeliveryDate
    });
    Object.defineProperty(object, 'coinDesign', {
        enumerable: true,
        value: options.lineItem.custom.coinDesign
    });
    Object.defineProperty(object, 'coinWeight', {
        enumerable: true,
        value: options.lineItem.custom.coinWeight
    });
    Object.defineProperty(object, 'coinMetalPurity', {
        enumerable: true,
        value: options.lineItem.custom.coinMetalPurity
    });
    Object.defineProperty(object, 'coinOrBar', {
        enumerable: true,
        value: product.custom.coinOrBar
    });
    Object.defineProperty(object, 'paperGold', {
        enumerable: true,
        value: product.custom.paperGold
    });
    Object.defineProperty(object, 'paperSilver', {
        enumerable: true,
        value: product.custom.paperSilver
    });
    Object.defineProperty(object, 'inscribed', {
        enumerable: true,
        value: options.lineItem.custom.inscribed
    });
    Object.defineProperty(object, 'inscribedText', {
        enumerable: true,
        value: options.lineItem.custom.inscribedText
    });
    Object.defineProperty(object, 'inscribedFont', {
        enumerable: true,
        value: options.lineItem.custom.inscribedFont
    });
    Object.defineProperty(object, 'inscribedFilePath', {
        enumerable: true,
        value: options.lineItem.custom.inscribedFilePath
    });
    Object.defineProperty(object, 'inscribedCharge', {
        enumerable: true,
        value: options.lineItem.custom.inscribedCharge
    });
    Object.defineProperty(object, 'giftWraped', {
        enumerable: true,
        value: options.lineItem.custom.giftWraped
    });
    Object.defineProperty(object, 'giftWrapFrom', {
        enumerable: true,
        value: options.lineItem.custom.giftWrapFrom
    });
    Object.defineProperty(object, 'giftWrapTo', {
        enumerable: true,
        value: options.lineItem.custom.giftWrapTo
    });
    Object.defineProperty(object, 'giftWrapMessage', {
        enumerable: true,
        value: options.lineItem.custom.giftWrapMessage
    });
    Object.defineProperty(object, 'bopis', {
        enumerable: true,
        value: options.lineItem.custom.bopis
    });
    Object.defineProperty(object, 'bopisStoreId', {
        enumerable: true,
        value: options.lineItem.custom.bopisStoreId
    });
    Object.defineProperty(object, 'bopisStoreName', {
        enumerable: true,
        value: options.lineItem.custom.bopisStoreName
    });
    Object.defineProperty(object, 'bopisDate', {
        enumerable: true,
        value: options.lineItem.custom.bopisDate
    });
    Object.defineProperty(object, 'bopisTimeSlot', {
        enumerable: true,
        value: options.lineItem.custom.bopisTimeSlot
    });
    Object.defineProperty(object, 'giftMessageForSender', {
        enumerable: true,
        value: ''
    });
    Object.defineProperty(object, 'giftMessageForReceiver', {
        enumerable: true,
        value: options.lineItem.custom.giftMessageForReceiver
    });
    Object.defineProperty(object, 'giftReceiverDate', {
        enumerable: true,
        value: options.lineItem.custom.giftReceiverDate
    });
    Object.defineProperty(object, 'giftReceiverEmail', {
        enumerable: true,
        value: options.lineItem.custom.giftReceiverEmail
    });
    Object.defineProperty(object, 'giftReceiverMobileNumber', {
        enumerable: true,
        value: options.lineItem.custom.giftReceiverMobileNumber
    });
    Object.defineProperty(object, 'giftReceiverName', {
        enumerable: true,
        value: options.lineItem.custom.giftReceiverName
    });
    Object.defineProperty(object, 'giftShareviaEmail', {
        enumerable: true,
        value: options.lineItem.custom.giftShareviaEmail
    });
    Object.defineProperty(object, 'giftShareviaMessage', {
        enumerable: true,
        value: options.lineItem.custom.giftShareviaMessage
    });
    Object.defineProperty(object, 'giftShareviaWhatsapp', {
        enumerable: true,
        value: options.lineItem.custom.giftShareviaWhatsapp
    });
    Object.defineProperty(object, 'isGiftCard', {
        enumerable: true,
        value: options.lineItem.custom.isGiftCard
    });
    Object.defineProperty(object, 'articleType', {
        enumerable: true,
        value: product.custom.articleType
    });
    Object.defineProperty(object, 'availableForInStorePickup', {
        enumerable: true,
        value: product.custom.availableForInStorePickup
    });
    Object.defineProperty(object, 'minPurchaseQty', {
        enumerable: true,
        value: product.custom.minPurchaseQty
    });
    Object.defineProperty(object, 'maxPurchaseQty', {
        enumerable: true,
        value: product.custom.maxPurchaseQty
    });
    Object.defineProperty(object, 'bangleSize', {
        enumerable: true,
        value: product.custom.bangleSize
    });
    Object.defineProperty(object, 'itemDiameter', {
        enumerable: true,
        value: product.custom.itemDiameter
    });
    Object.defineProperty(object, 'itemDiameterUnits', {
        enumerable: true,
        value: product.custom.itemDiameterUnits
    });
    Object.defineProperty(object, 'length', {
        enumerable: true,
        value: product.custom.length
    });
    Object.defineProperty(object, 'lengthUnits', {
        enumerable: true,
        value: product.custom.lengthUnits
    });
    Object.defineProperty(object, 'size', {
        enumerable: true,
        value: product.custom.size
    });
    Object.defineProperty(object, 'sizeUnits', {
        enumerable: true,
        value: product.custom.sizeUnits
    });
    Object.defineProperty(object, 'netMetalWeight', {
        enumerable: true,
        value: product.custom.netMetalWeight ? Number(product.custom.netMetalWeight).toFixed(3) : ''
    });
    Object.defineProperty(object, 'netMetalWeightUnit', {
        enumerable: true,
        value: product.custom.netMetalWeightUnits
    });
    Object.defineProperty(object, 'grossItemWeight', {
        enumerable: true,
        value: product.custom.grossItemWeight ? Number(product.custom.grossItemWeight).toFixed(3) : ''
    });
    Object.defineProperty(object, 'grossItemWeightUnit', {
        enumerable: true,
        value: product.custom.grossItemWeightUnits
    });
    Object.defineProperty(object, 'metalPurity', {
        enumerable: true,
        value: product.custom.metalPurity
    });
    Object.defineProperty(object, 'jewelType', {
        enumerable: true,
        value: product.custom.jewelType
    });
    Object.defineProperty(object, 'purity', {
        enumerable: true,
        value: product.custom.purity
    });
    Object.defineProperty(object, 'inscription', {
        enumerable: true,
        value: 'inscription' in product.custom ? product.custom.inscription : false
    });
    Object.defineProperty(object, 'availabilityStatusValue', {
        enumerable: true,
        value: product && product.custom && product.custom.availabilityStatus ? product.custom.availabilityStatus.value : ''
    });
    Object.defineProperty(object, 'availabilityMessage', {
        enumerable: true,
        value: product && product.custom && product.custom.availabilityStatus ? product.custom.availabilityStatus.displayValue : ''
    });
    Object.defineProperty(object, 'hsnCode', {
        enumerable: true,
        value: product && product.custom && product.custom.hsnCode ? product.custom.hsnCode : ''
    });
    Object.defineProperty(object, 'giftWrapAvailable', {
        enumerable: true,
        value: product.custom.giftWrapAvailable
    });
    Object.defineProperty(object, 'productImageUrl', {
        enumerable: true,
        value: options.lineItem.custom.productImageUrl
    });
};
