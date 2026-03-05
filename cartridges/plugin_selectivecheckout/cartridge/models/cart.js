'use strict';

var base = module.superModule;

var Resource = require('dw/web/Resource');
var URLUtils = require('dw/web/URLUtils');

/**
 * Generates an object of URLs
 * @returns {Object} an object of URLs in string format
 */
function getCartActionUrls() {
    return {
        removeProductLineItemUrl: URLUtils.url('Cart-RemoveProductLineItem').toString(),
        updateQuantityUrl: URLUtils.url('Cart-UpdateQuantity').toString(),
        selectShippingUrl: URLUtils.url('Cart-SelectShippingMethod').toString(),
        submitCouponCodeUrl: URLUtils.url('Cart-AddCoupon').toString(),
        removeCouponLineItem: URLUtils.url('Cart-RemoveCouponLineItem').toString(),
        updatePLQuantityUrl: URLUtils.url('Cart-UpdateProductlistQty').toString(),
        removePLUrl: URLUtils.url('Cart-RemoveProductlist').toString()
    };
}

/**
 * @constructor
 * @classdesc CartModel class that represents the current basket
 *
 * @param {dw.order.Basket} basket - Current users's basket
 * @param {dw.campaign.DiscountPlan} discountPlan - set of applicable discounts
 */
function CartModel(basket) {
    base.call(this, basket);
    this.actionUrls = getCartActionUrls();
    this.lineItemsCount = this.items ? this.items.length : 0;
    this.resources.lineItemsCount = Resource.msgf('label.number.items.in.cart', 'cart', null, this.lineItemsCount);
}

module.exports = CartModel;
