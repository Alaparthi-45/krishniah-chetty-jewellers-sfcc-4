'use strict';

var collections = require('*/cartridge/scripts/util/collections');
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');

/**
 * Validates if Gift Vouchers are allowed for the current currency (INR only).
 * If not allowed, moves them to the product list (saved for later).
 *
 * @param {dw.order.Basket} currentBasket - The current basket
 * @returns {boolean} - True if items were moved, false otherwise
 */
function validateAndMoveGiftVouchers(currentBasket) {
    if (!currentBasket) return false;

    var currencyCode = session.currency.currencyCode;

    if (currencyCode !== 'INR') {
        var productsToMove = [];
        collections.forEach(currentBasket.productLineItems, function (item) {
            if (item.product && item.product.custom.giftVoucher) {
                productsToMove.push({
                    pid: item.productID,
                    uuid: item.UUID
                });
            }
        });

        if (productsToMove.length > 0) {
            selectiveCheckoutHelper.movePLIsToProductlist(productsToMove, currentBasket);
            return true;
        }
    }

    return false;
}

/**
 * Checks if the basket contains only gift voucher products
 *
 * @param {dw.order.Basket} currentBasket - The current basket
 * @returns {boolean} - True if basket contains only gift vouchers, false otherwise
 */
function hasOnlyGiftVouchers(currentBasket) {
    if (!currentBasket || !currentBasket.productLineItems || currentBasket.productLineItems.length === 0) {
        return false;
    }

    var hasOnlyGiftVoucher = true;
    collections.forEach(currentBasket.productLineItems, function (item) {
        if (item.product && !item.product.custom.giftVoucher) {
            hasOnlyGiftVoucher = false;
        }
        return hasOnlyGiftVoucher;
    });
    return hasOnlyGiftVoucher;
}

module.exports = {
    validateAndMoveGiftVouchers: validateAndMoveGiftVouchers,
    hasOnlyGiftVouchers: hasOnlyGiftVouchers
};
