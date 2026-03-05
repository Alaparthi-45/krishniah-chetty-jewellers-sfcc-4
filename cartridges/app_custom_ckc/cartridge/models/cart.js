'use strict';

var base = module.superModule;

var Resource = require('dw/web/Resource');

var cartExtenstion = require('*/cartridge/models/cart/decorators/cartExtension');

/**
* @constructor
* @classdesc CartModel class that represents the current basket
*
* @param {dw.order.Basket} basketObj - Current users's basket
* @param {dw.campaign.DiscountPlan} discountPlan - set of applicable discounts
*/
function CartModel(basketObj) {
    var basket = basketObj;
    if (!basketObj) {
        basket = dw.order.BasketMgr.getCurrentOrNewBasket();
    }
    base.call(this, basket);
    cartExtenstion(this, basket);
    this.lineItemsCount = this.items ? this.items.length : 0;
    this.resources.lineItemsCount = Resource.msgf('label.number.items.in.cart', 'cart', null, this.lineItemsCount);
}

module.exports = CartModel;
