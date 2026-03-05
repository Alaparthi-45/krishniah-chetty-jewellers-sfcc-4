'use strict';

var Transaction = require('dw/system/Transaction');

/**
 * Creates a new temporary basket after deleting any existing temporary baskets.
 * @returns {dw.order.Basket} The newly created temporary basket.
 */
function createNewTemporaryBasket() {
    var BasketMgr = require('dw/order/BasketMgr');
    var tempBaskets = BasketMgr.getTemporaryBaskets();

    Transaction.wrap(function () {
        if (tempBaskets.length > 0) {
            tempBaskets.toArray().forEach(basket => {
                BasketMgr.deleteTemporaryBasket(basket);
            });
        }
    });

    var temporaryBasket = BasketMgr.createTemporaryBasket();
    Transaction.wrap(function () {
        temporaryBasket.custom.isServiceBasedOrder = true;
    });
    return temporaryBasket;
}

module.exports = {
    createNewTemporaryBasket: createNewTemporaryBasket
};
