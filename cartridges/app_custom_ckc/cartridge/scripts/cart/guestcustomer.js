'use strict';

var productListHelper = require('*/cartridge/scripts/productList/productListHelpers');

/**
 * Adds a product to the customer's wishlist after a successful login.
 *
 * This function retrieves (or creates if necessary) the customer's current wishlist
 * and adds the specified product to it, if it does not already exist. Optionally,
 * configuration options can control email notifications, message display, and
 * custom wishlist item attributes.
 *
 * @function addGuestWishlistAfterLogin
 * @param {dw.customer.Customer} customer - The currently logged-in customer object.
 * @param {string} pid - The product ID (PID) of the item to add to the wishlist.
 * @param {Object} [config] - Optional configuration parameters.
 * @param {boolean} [config.sendEmail=false] - Whether to send a notification email after the item is added.
 * @param {string} [config.source='login'] - Context or source of the addition (e.g., `'login'`, `'pdp'`, `'quickview'`).
 * @param {boolean} [config.silent=false] - If `true`, suppresses toast or success messages in the UI.
 * @param {Object} [config.customAttributes] - Optional custom attributes to associate with the wishlist item.
* */
function addGuestWishlistAfterLogin(customer, pid, config) {
    if (!customer || !pid) {
        return;
    }

    var list = productListHelper.getCurrentOrNewList(customer, { type: 10 });
    var itemExists = productListHelper.itemExists(list, pid);

    if (!itemExists) {
        productListHelper.addItem(list, pid, config);
    }
}

module.exports = {
    addGuestWishlistAfterLogin: addGuestWishlistAfterLogin
};
