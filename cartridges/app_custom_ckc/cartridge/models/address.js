'use strict';

var base = module.superModule;

/**
 * creates a plain object that contains address information
 * @param {dw.order.OrderAddress} addressObject - User's address
 * @returns {Object} an object that contains information about the users address
 */
function createAddressObject(addressObject) {
    var result;
    if (addressObject) {
        result = {
            address1: addressObject.address1,
            address2: addressObject.address2,
            city: addressObject.city,
            firstName: addressObject.firstName,
            lastName: addressObject.lastName,
            ID: Object.hasOwnProperty.call(addressObject, 'ID')
                ? addressObject.ID : null,
            addressId: Object.hasOwnProperty.call(addressObject, 'ID')
                ? addressObject.ID : null,
            phone: addressObject.phone,
            postalCode: addressObject.postalCode,
            stateCode: addressObject.stateCode,
            jobTitle: addressObject.jobTitle,
            postBox: addressObject.postBox,
            salutation: addressObject.salutation,
            secondName: addressObject.secondName,
            companyName: addressObject.companyName,
            suffix: addressObject.suffix,
            suite: addressObject.suite,
            title: addressObject.title,
            email: addressObject.custom ? addressObject.custom.email : addressObject.email,
            mobileDialingCode: addressObject.custom ? addressObject.custom.mobileDialingCode : addressObject.mobileDialingCode,
            selectedAddressID: addressObject.custom && addressObject.custom.selectedAddressID ? addressObject.custom.selectedAddressID : null
        };

        if (result.stateCode === 'undefined') {
            result.stateCode = '';
        }

        if (Object.hasOwnProperty.call(addressObject, 'countryCode')) {
            result.countryCode = {
                displayValue: addressObject.countryCode.displayValue,
                value: addressObject.countryCode.value.toUpperCase()
            };
        }

        result.customerTitle = {
            displayValue: addressObject.custom && addressObject.custom.customerTitle ? addressObject.custom.customerTitle.displayValue : '',
            value: addressObject.custom && addressObject.custom.customerTitle ? addressObject.custom.customerTitle.value : ''
        };
    } else {
        result = null;
    }
    return result;
}

/**
 * Address class that represents an orderAddress
 * @param {dw.order.OrderAddress} addressObject - User's address
 * @constructor
 */
function address(addressObject) {
    base.call(this, addressObject);
    this.address = createAddressObject(addressObject);
}

module.exports = address;
