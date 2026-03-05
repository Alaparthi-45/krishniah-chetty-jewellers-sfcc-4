
'use strict';

/**
 * Abandoned Cart Helper
 * Tracks cart activity for logged-in users for abandoned cart email job
 */
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Transaction = require('dw/system/Transaction');
var Site = require('dw/system/Site');
var ProductMgr = require('dw/catalog/ProductMgr');

/**
 * Call this function after any cart modification for logged-in users.
 * @param {dw.order.Basket} basket - The current basket object
 * @param {dw.customer.Customer} customer - The current customer object
 */
function trackAbandonedCart(basket, customer) {
    if (!customer || !customer.authenticated || !basket) {
        return;
    }
    var customerNo = customer.profile.customerNo;
    var basketUUID = basket.UUID;
    var customerEmail = customer.profile.email;
    var siteId = Site.current.ID;

    // Serialize cart items as JSON with name, url, image
    var URLUtils = require('dw/web/URLUtils');
    var items = [];
    var plis = basket.productLineItems ? basket.productLineItems.toArray() : [];
    for (var i = 0; i < plis.length; i++) {
        var pli = plis[i];
        var product = ProductMgr.getProduct(pli.productID);

        if (product) {
            var image = product.getImage('large', 0) || product.getImage('medium', 0) || product.getImage('small', 0);
            var priceModel = product.getPriceModel();
            var price = priceModel.price;

            items.push({
                productId: pli.productID,
                productName: product.getName(),
                productUrl: URLUtils.https('Product-Show', 'pid', product.getID()).toString(),
                productImage: image ? image.getAbsURL().toString() : '',
                quantity: pli.quantity.value,
                listPrice: priceModel.priceInfo && priceModel.priceInfo.price ? priceModel.priceInfo.price.value : null,
                salesPrice: price ? price.value : null,
                currency: price ? price.currencyCode : null
            });
        }
    }
    var itemsJson = JSON.stringify(items);

    // Build customer full name
    var customerTitle = (customer.profile.custom && customer.profile.custom.customerTitle) ? customer.profile.custom.customerTitle : '';
    var firstName = customer.profile.firstName || '';
    var lastName = customer.profile.lastName || '';
    var customerFullName = (customerTitle ? customerTitle + ' ' : '') + firstName + (lastName ? ' ' + lastName : '');

    Transaction.wrap(function () {
        var co = CustomObjectMgr.getCustomObject('AbandonedCart', customerNo);
        if (!co) {
            co = CustomObjectMgr.createCustomObject('AbandonedCart', customerNo);
        }
        co.custom.basketUUID = basketUUID;
        co.custom.customerEmail = customerEmail;
        co.custom.lastTouched = new Date();
        co.custom.sentToCRM = false;
        co.custom.siteId = siteId;
        co.custom.sentToCRMAt = null;
        co.custom.cartItemsJson = itemsJson;
        co.custom.customerFullName = customerFullName;
    });
}

module.exports = {
    trackAbandonedCart: trackAbandonedCart
};
