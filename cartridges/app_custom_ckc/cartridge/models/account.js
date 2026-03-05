'use strict';

var base = module.superModule;

/**
 * Account class that represents the current customer's profile dashboard
 * @param {Object} currentCustomer - Current customer
 * @param {Object} addressModel - The current customer's preferred address
 * @param {Object} orderModel - The current customer's order history
 * @constructor
 */
function AccountModel(currentCustomer, addressModel, orderModel) {
    base.call(this, currentCustomer, addressModel, orderModel);

    if (this.profile) {
        if (!this.profile.custom) {
            this.profile.custom = {};
        }
        if (currentCustomer.raw && currentCustomer.raw.profile && currentCustomer.raw.profile.custom.profileImage) {
            this.profile.custom.profileImage = currentCustomer.raw.profile.custom.profileImage;
        }
    }
}

module.exports = AccountModel;
