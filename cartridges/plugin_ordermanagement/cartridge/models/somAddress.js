'use strict';

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var loginValidationHelper = require('*/cartridge/scripts/helpers/loginHelperForValidation');

/**
 * SOM Address model built from order summary, address, and account data.
 *
 * @param {Object} somApiOrderSummary - Order summary with billing details.
 * @param {Object} Address - Address object (street, city, state, postalCode).
 * @param {Object|null} somAccount - Account object to populate customer info.
 */
function SomAddress(somApiOrderSummary, Address, somAccount) {
    this.firstName = '-';
    this.lastName = '-';
    this.phone = '-';
    this.email = '-';

    this.street = '-';
    this.city = '-';
    this.state = '-';
    this.postalCode = '-';
    var customerTitle = somApiOrderSummary ? somApiOrderSummary.customerTitle__c : null;
    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : {};
    var salutationKeys = Object.keys(salutationPreference);
    for (var keyIdx = 0; keyIdx < salutationKeys.length; keyIdx++) {
        var key = salutationKeys[keyIdx];
        if (salutationPreference[key].code === customerTitle) {
            customerTitle = salutationPreference[key].title;
            break;
        }
    }
    if (somAccount) {
        this.salutation = customerTitle;
        this.firstName = somApiOrderSummary.Billing_Name__c;
        this.mobileDialingCode = somApiOrderSummary.mobileDialingCode__c;
        this.phone = somApiOrderSummary.BillingPhoneNumber;
        this.email = somApiOrderSummary.BillingEmailAddress;
    }
    this.street = Address.street;
    this.city = Address.city;
    this.state = Address.state;
    this.postalCode = Address.postalCode;
    var countryCode = loginValidationHelper.getCountryNameFromCode(Address.country);
    this.countryCode = countryCode;
}

module.exports = SomAddress;
