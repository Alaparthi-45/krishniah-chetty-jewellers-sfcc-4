'use strict';

var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');
/**
 * Clears all payment instruments from the current basket.
 *
 * @returns {void}
 */
function clearAllBasketPaymentInstrument() {
    var currentBasket = BasketMgr.getCurrentBasket();

    if (empty(currentBasket)) return;

    try {
        Transaction.wrap(function () {
            currentBasket.removeAllPaymentInstruments();
        });
    } catch (error) { /* empty */ }
}

module.exports = {
    clearAllBasketPaymentInstrument: clearAllBasketPaymentInstrument
};
