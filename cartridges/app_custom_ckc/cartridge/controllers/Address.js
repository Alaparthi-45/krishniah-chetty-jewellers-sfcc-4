'use strict';

/**
 * @namespace Address
 */

var server = require('server');
server.extend(module.superModule);

var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Address-List : Used to show a list of address created by a registered shopper
 * @name Base/Address-List
 * @function
 * @memberof Address
 * @param {middleware} - userLoggedIn.validateLoggedIn
 * @param {middleware} - consentTracking.consent
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.append('List', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var erpCustomerId = customer.profile.custom.erpCustomerId;
    var preferredAddress = customer.profile.addressBook && customer.profile.addressBook.preferredAddress
        ? customer.profile.addressBook.preferredAddress.ID
        : null;

    var viewData = res.getViewData();
    viewData.erpCustomerId = erpCustomerId;
    viewData.preferredAddress = preferredAddress;

    res.setViewData(viewData);

    next();
});

/**
 * Address-AddAddress : A link to a page to create a new address
 * @name Base/Address-AddAddress
 * @function
 * @memberof Address
 * @param {middleware} - csrfProtection.generateToken
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - userLoggedIn.validateLoggedIn
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.append('AddAddress', function (req, res, next) {
    var parsedCountries = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('shippingCountrySelectorConfig')) : '';
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';

    var viewData = res.getViewData();
    viewData.parsedCountries = parsedCountries;
    viewData.customerTitlesList = customerTitlesList;
    res.setViewData(viewData);

    return next();
});

/**
 * Address-EditAddress : A link to edit and existing address
 * @name Base/Address-EditAddress
 * @function
 * @memberof Address
 * @param {middleware} - csrfProtection.generateToken
 * @param {middleware} - userLoggedIn.validateLoggedIn
 * @param {middleware} - consentTracking.consent
 * @param {querystringparameter} - addressId - a string used to identify the address record
 * @param {category} - sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.replace(
    'EditAddress',
    csrfProtection.generateToken,
    userLoggedIn.validateLoggedIn,
    consentTracking.consent,
    function (req, res, next) {
        var CustomerMgr = require('dw/customer/CustomerMgr');
        var AddressModel = require('*/cartridge/models/address');

        var addressId = req.querystring.addressId;
        var customer = CustomerMgr.getCustomerByCustomerNumber(
            req.currentCustomer.profile.customerNo
        );

        var parsedCountries = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('shippingCountrySelectorConfig')) : '';
        var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';

        var noPostalCountries = [];
        var noStateCountries = [];

        parsedCountries.forEach(function (country) {
            if (country.postal === false) {
                noPostalCountries.push(country.countryCode);
            }

            if (country.state === false) {
                noStateCountries.push(country.countryCode);
            }
        });

        var hideState = false;
        var hidePostal = false;

        var addressBook = customer.getProfile().getAddressBook();
        var rawAddress = addressBook.getAddress(addressId);
        var addressModel = new AddressModel(rawAddress);

        var selectedCountryCode = null;
        if (addressModel && addressModel.address && addressModel.address.countryCode) {
            selectedCountryCode = addressModel.address.countryCode.value
                ? addressModel.address.countryCode.value
                : addressModel.address.countryCode;
        }

        hideState = !!(selectedCountryCode && noStateCountries.indexOf(selectedCountryCode) > -1);
        hidePostal = !!(selectedCountryCode && noPostalCountries.indexOf(selectedCountryCode) > -1);

        var addressForm = server.forms.getForm('address');
        addressForm.clear();

        res.render('account/editAddAddress', {
            addressFields: addressModel.address,
            addressId: addressId,
            addressForm: addressForm,
            parsedCountries: parsedCountries,
            customerTitlesList: customerTitlesList,
            hideState: hideState,
            hidePostal: hidePostal,
            isEditMode: true
        });

        next();
    }
);

/**
 * Address-SaveAddress : Save a new or existing address
 * @name Base/Address-SaveAddress
 * @function
 * @memberof Address
 * @param {middleware} - csrfProtection.validateAjaxRequest
 * @param {querystringparameter} - addressId - a string used to identify the address record
 * @param {httpparameter} - dwfrm_address_addressId - An existing address id (unless new record)
 * @param {httpparameter} - dwfrm_address_firstName - A person’s first name
 * @param {httpparameter} - dwfrm_address_lastName - A person’s last name
 * @param {httpparameter} - dwfrm_address_address1 - A person’s street name
 * @param {httpparameter} - dwfrm_address_address2 -  A person’s apartment number
 * @param {httpparameter} - dwfrm_address_country - A person’s country
 * @param {httpparameter} - dwfrm_address_states_stateCode - A person’s state
 * @param {httpparameter} - dwfrm_address_city - A person’s city
 * @param {httpparameter} - dwfrm_address_postalCode - A person’s united states postel code
 * @param {httpparameter} - dwfrm_address_phone - A person’s phone number
 * @param {httpparameter} - csrf_token - hidden input field CSRF token
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.replace('SaveAddress', csrfProtection.validateAjaxRequest, function (req, res, next) {
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var Transaction = require('dw/system/Transaction');
    var formErrors = require('*/cartridge/scripts/formErrors');
    var addressHelpers = require('*/cartridge/scripts/helpers/addressHelpers');

    var addressForm = server.forms.getForm('address');
    var addressFormObj = addressForm.toObject();
    addressFormObj.addressForm = addressForm;

    var customer = CustomerMgr.getCustomerByCustomerNumber(
        req.currentCustomer.profile.customerNo
    );

    var addressBook = customer.getProfile().getAddressBook();
    if (addressForm.valid) {
        res.setViewData(addressFormObj);
        this.on('route:BeforeComplete', function () { // eslint-disable-line no-shadow
            var formInfo = res.getViewData();
            Transaction.wrap(function () {
                var address = null;
                // If creating a new address and addressId is empty, generate one.
                if (!req.querystring.addressId && !formInfo.addressId) {
                    formInfo.addressId = addressHelpers.generateAddressID(formInfo);
                }

                var formAddressId = formInfo.addressId;
                var requestedAddressId = req.querystring.addressId;

                if (String(formAddressId) === String(requestedAddressId) || !addressBook.getAddress(formAddressId)) {
                    address = req.querystring.addressId
                        ? addressBook.getAddress(req.querystring.addressId)
                        : addressBook.createAddress(formAddressId);
                }

                if (address) {
                    if (req.querystring.addressId) {
                        address.setID(formInfo.addressId);
                    }

                    // Save form's address
                    addressHelpers.updateAddressFields(address, formInfo);

                    // Send account edited email
                    // accountHelpers.sendAccountEditedEmail(customer.profile);

                    res.json({
                        success: true,
                        redirectUrl: URLUtils.url('Address-List').toString()
                    });
                } else {
                    formInfo.addressForm.valid = false;
                    formInfo.addressForm.addressId.valid = false;
                    formInfo.addressForm.addressId.error = Resource.msg('error.message.idalreadyexists', 'forms', null);
                    res.json({
                        success: false,
                        fields: formErrors.getFormErrors(addressForm)
                    });
                }
            });
        });
    } else {
        res.json({
            success: false,
            fields: formErrors.getFormErrors(addressForm)
        });
    }
    return next();
});

module.exports = server.exports();
