'use strict';

var base = module.superModule;

/**
 * Copy information from address object and save it in the system
 * @param {dw.customer.CustomerAddress} newAddress - newAddress to save information into
 * @param {*} address - Address to copy from
 */
function updateAddressFields(newAddress, address) {
    newAddress.setAddress1(address.address1 || '');
    newAddress.setAddress2(address.address2 || '');
    newAddress.setCity(address.city || '');
    newAddress.setFirstName(address.firstName || '');
    newAddress.setLastName(address.lastName || '');
    newAddress.setPhone(address.phone || '');
    newAddress.setPostalCode(address.postalCode || '');
    var stateCode = address.stateCode !== 'null' ? address.stateCode : '';
    newAddress.setStateCode(stateCode);

    if (address.country) {
        newAddress.setCountryCode(address.country);
    }

    newAddress.setJobTitle(address.jobTitle || '');
    newAddress.setPostBox(address.postBox || '');
    newAddress.setSalutation(address.salutation || '');
    newAddress.setSecondName(address.secondName || '');
    newAddress.setCompanyName(address.companyName || '');
    newAddress.setSuffix(address.suffix || '');
    newAddress.setSuite(address.suite || '');
    newAddress.setTitle(address.title || '');
    newAddress.custom.email = address.email || '';
    newAddress.custom.mobileDialingCode = address.mobileDialingCode || '';
    newAddress.custom.customerTitle = address.customerTitle || '';
}

/**
 * Stores a new address for a given customer
 * @param {Object} address - New address to be saved
 * @param {Object} customer - Current customer
 * @param {string} addressId - Id of a new address to be created
 * @returns {void}
 */
function saveAddress(address, customer, addressId) {
    var Transaction = require('dw/system/Transaction');

    var addressBook = customer.raw.getProfile().getAddressBook();
    Transaction.wrap(function () {
        var newAddress = addressBook.createAddress(addressId);
        updateAddressFields(newAddress, address);
    });
}

/**
 * Updates an address in the customer's address book
 * @param {string} addressId - The ID of the address to update
 * @param {Object} addressData - The address data object
 * @param {dw.customer.Customer} customer - The customer object
 */
function updateAddressBookEntry(addressId, addressData, customer) {
    var Transaction = require('dw/system/Transaction');
    var addressBook = customer.getProfile().getAddressBook();
    var address = addressBook.getAddress(addressId);

    if (address) {
        Transaction.wrap(function () {
            updateAddressFields(address, addressData);
        });
    }
}

/**
 * Generates a unique address ID for a user-entered address.
 *
 * Note: This implementation intentionally returns a NEW ID on every call, even
 * when the same address object is passed in.
 *
 * @param {Object} address - The address object (kept for backward-compatible signature)
 * @returns {string} Unique address ID (e.g., "addr_k3j9m2p4q8v1")
 */
function generateAddressID(address) { // eslint-disable-line no-unused-vars
    var UUIDUtils = require('dw/util/UUIDUtils');

    var uuid = UUIDUtils.createUUID().replace(/-/g, '');
    return 'addr_' + uuid.substr(0, 12);
}

/**
 * Copy dwscript address object into JavaScript object
 * @param {dw.order.OrderAddress} address - Address to be copied
 * @returns {Object} - Plain object that represents an address
 */
function copyShippingAddress(address) {
    return {
        address1: address.address1,
        address2: address.address2,
        city: address.city,
        firstName: address.firstName,
        lastName: address.lastName,
        phone: address.phone,
        postalCode: address.postalCode,
        stateCode: address.stateCode,
        country: address.countryCode,
        jobTitle: address.jobTitle,
        postBox: address.postBox,
        salutation: address.salutation,
        secondName: address.secondName,
        companyName: address.companyName,
        suffix: address.suffix,
        suite: address.suite,
        title: address.title,
        email: address.custom.email,
        mobileDialingCode: address.custom.mobileDialingCode,
        customerTitle: address.custom.customerTitle
    };
}

Object.assign(base, {
    updateAddressFields: updateAddressFields,
    updateAddressBookEntry: updateAddressBookEntry,
    generateAddressID: generateAddressID,
    copyShippingAddress: copyShippingAddress,
    saveAddress: saveAddress
});

module.exports = base;
