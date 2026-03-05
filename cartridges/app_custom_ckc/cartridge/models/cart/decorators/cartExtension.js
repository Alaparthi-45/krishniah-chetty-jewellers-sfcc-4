'use strict';

module.exports = function (object, basket) {
    Object.defineProperty(object, 'isBuyNowOrder', {
        enumerable: true,
        value: basket.custom.isBuyNowOrder
    });
    Object.defineProperty(object, 'rppApplied', {
        enumerable: true,
        value: basket.custom.rppApplied ? basket.custom.rppApplied : false
    });
    Object.defineProperty(object, 'myDayDiscountApplied', {
        enumerable: true,
        value: basket.custom.myDayDiscountApplied ? basket.custom.myDayDiscountApplied : false
    });
    Object.defineProperty(object, 'myDayDiscountAvailablePoints', {
        enumerable: true,
        value: basket.custom.myDayDiscountAvailablePoints ? basket.custom.myDayDiscountAvailablePoints : 0
    });
    Object.defineProperty(object, 'discountVoucherApplied', {
        enumerable: true,
        value: basket.custom.discountVoucherApplied ? basket.custom.discountVoucherApplied : false
    });
    Object.defineProperty(object, 'erpDiscountApplied', {
        enumerable: true,
        value: basket.custom.erpDiscountApplied ? basket.custom.erpDiscountApplied : false
    });
    Object.defineProperty(object, 'ecomPromotionApplied', {
        enumerable: true,
        value: basket.custom.ecomPromotionApplied ? basket.custom.ecomPromotionApplied : false
    });
    Object.defineProperty(object, 'ecomCouponApplied', {
        enumerable: true,
        value: basket.custom.ecomCouponApplied ? basket.custom.ecomCouponApplied : false
    });
    Object.defineProperty(object, 'loyaltyApplied', {
        enumerable: true,
        value: basket.custom.loyaltyApplied ? basket.custom.loyaltyApplied : false
    });
    Object.defineProperty(object, 'prepaidVoucherApplied', {
        enumerable: true,
        value: basket.custom.prepaidVoucherApplied ? basket.custom.prepaidVoucherApplied : false
    });
    Object.defineProperty(object, 'loyalityPointsCkcs', {
        enumerable: true,
        value: basket.custom.loyalityPointsCkcs ? basket.custom.loyalityPointsCkcs : false
    });
    Object.defineProperty(object, 'loyalityPointsCkcj', {
        enumerable: true,
        value: basket.custom.loyalityPointsCkcj ? basket.custom.loyalityPointsCkcj : false
    });
};
