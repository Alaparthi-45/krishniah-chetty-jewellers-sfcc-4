'use strict';

var server = require('server');

server.extend(module.superModule);

var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
var Resource = require('dw/web/Resource');

/**
 * Creates a list of address model for the logged in user
 * @param {string} customerNo - customer number of the current customer
 * @returns {List} a plain list of objects of the current customer's addresses
 */
function getList(customerNo) {
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var AddressModel = require('*/cartridge/models/address');
    var collections = require('*/cartridge/scripts/util/collections');

    var customer = CustomerMgr.getCustomerByCustomerNumber(customerNo);
    var rawAddressBook = customer && customer.addressBook ? customer.addressBook.getAddresses() : null;

    if (!rawAddressBook || rawAddressBook.length === 0) {
        return [];
    }

    var addressBook = collections.map(rawAddressBook, function (rawAddress) {
        var addressModel = new AddressModel(rawAddress);
        addressModel.address.UUID = rawAddress.UUID;
        return addressModel;
    });
    return addressBook;
}

/**
 * CheckoutAddressServices-GetShippingAddress : Renders the shipping address form with geo data
 * @name Base/CheckoutAddressServices-GetShippingAddress
 * @function
 * @memberof CheckoutAddressServices
 * @param {httpparameter} - None. Relies on storefront session state for geolocation and multi-ship flags
 * @param {returns} - html
 * @param {serverfunction} - get
 */
server.get('GetShippingAddress', function (req, res, next) {
    var form = server.forms.getForm('shipping');
    form.clear();
    var reqObj = request;
    var authCustomerDetails;

    var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');
    var customer = req.currentCustomer.raw.profile;

    if (customer) {
        authCustomerDetails = {
            customerTitle: {
                value: customer.custom && customer.custom.customerTitle.value,
                displayValue: customer.custom && customer.custom.customerTitle.displayValue
            },
            firstName: customer.firstName,
            lastName: customer.lastName
        };
    }

    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentBasket();
    if (!usingMultiShipping && currentBasket && currentBasket.defaultShipment) {
        var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');
        var defaultShipment = currentBasket.defaultShipment;
        var isBopisOnlySingleShipping = !shippingBopisShippingHelper.shipmentHasNonBopisItem(defaultShipment)
            && defaultShipment
            && defaultShipment.productLineItems
            && defaultShipment.productLineItems.length > 0;

        if (isBopisOnlySingleShipping) {
            res.render('checkout/shipping/shippingAddressForm', {
                addressLocked: true,
                lockMessage: Resource.msg('label.checkout.shipping.address.locked', 'checkout', 'Shipping address is set to the selected store for pickup and cannot be changed.'),
                isEdit: false
            });
            return next();
        }
    }

    var parsedCountries = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('shippingCountrySelectorConfig')) : '';
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';

    res.render('checkout/shipping/shippingAddressForm', {
        shippingForm: form,
        parsedCountries: parsedCountries,
        customerTitlesList: customerTitlesList,
        geolocation: reqObj.geolocation,
        usingMultiShipping: usingMultiShipping,
        isAddressBookAddress: false,
        isEdit: false,
        authCustomerDetails: authCustomerDetails
    });
    return next();
});

/**
 * CheckoutAddressServices-EditShippingAddress : Renders the shipping address form, optionally pre-filled with an address from the address book or an existing shipment
 * @name Base/CheckoutAddressServices-EditShippingAddress
 * @function
 * @memberof CheckoutAddressServices
 * @param {httpparameter} - shipmentUUID - The UUID of the shipment to edit
 * @param {httpparameter} - isAddressBookAddress - Flag to indicate if the address is from the address book
 * @param {httpparameter} - addressId - Identifier of the address book entry to edit (if isAddressBookAddress is true)
 * @param {returns} - html
 * @param {serverfunction} - get
 */
server.get('EditShippingAddress', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentBasket();
    var ShippingHelper = require('*/cartridge/scripts/checkout/shippingHelpers');
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var AddressModel = require('*/cartridge/models/address');

    var shipmentUUID = req.querystring.shipmentUUID;
    var currentCustomer = req.currentCustomer.raw;
    var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');
    var erpCustomerId;

    if (currentCustomer.authenticated) {
        erpCustomerId = currentCustomer.profile.custom && currentCustomer.profile.custom.erpCustomerId ? currentCustomer.profile.custom.erpCustomerId : null;
    }

    if (!usingMultiShipping && currentBasket && currentBasket.defaultShipment) {
        var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');
        var defaultShipment = currentBasket.defaultShipment;
        var isBopisOnlySingleShipping = !shippingBopisShippingHelper.shipmentHasNonBopisItem(defaultShipment)
            && defaultShipment
            && defaultShipment.productLineItems
            && defaultShipment.productLineItems.length > 0;

        if (isBopisOnlySingleShipping) {
            res.render('checkout/shipping/shippingAddressForm', {
                addressLocked: true,
                lockMessage: Resource.msg('label.checkout.shipping.address.locked', 'checkout', 'Shipping address is set to the selected store for pickup and cannot be changed.'),
                isEdit: true
            });
            return next();
        }
    }

    var reqObj = request;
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

    var isAddressBookAddress = req.querystring.isAddressBookAddress === 'true';

    var form = server.forms.getForm('shipping');
    form.clear();

    var shippingAddress;
    var customer;
    var addressBook;
    var addressModel;
    var selectedCountryCode;

    var hideState = false;
    var hidePostal = false;

    if (isAddressBookAddress) {
        var addressId = req.querystring.addressId;
        if (!currentCustomer.authenticated || !addressId) {
            res.setStatusCode(400);
            res.json({
                error: true,
                message: Resource.msg('error.addressbook.load', 'checkout', 'Unable to load address')
            });
            return next();
        }

        customer = CustomerMgr.getCustomerByCustomerNumber(currentCustomer.profile.customerNo);
        addressBook = customer && customer.getProfile() ? customer.getProfile().getAddressBook() : null;
        var rawAddress = addressBook ? addressBook.getAddress(addressId) : null;

        if (!rawAddress) {
            res.setStatusCode(404);
            res.json({
                error: true,
                message: Resource.msg('error.addressbook.notfound', 'checkout', 'Address not found')
            });
            return next();
        }

        addressModel = new AddressModel(rawAddress);
        shippingAddress = addressModel.address;

        selectedCountryCode = null;
        if (shippingAddress && shippingAddress.countryCode) {
            if (shippingAddress.countryCode.value) {
                selectedCountryCode = shippingAddress.countryCode.value;
            } else {
                selectedCountryCode = shippingAddress.countryCode;
            }
        }

        hideState = !!(selectedCountryCode && noStateCountries.indexOf(selectedCountryCode) > -1);
        hidePostal = !!(selectedCountryCode && noPostalCountries.indexOf(selectedCountryCode) > -1);

        res.render('checkout/shipping/shippingAddressForm', {
            shippingForm: form,
            parsedCountries: parsedCountries,
            customerTitlesList: customerTitlesList,
            usingMultiShipping: usingMultiShipping,
            geolocation: reqObj.geolocation,
            addressId: addressId,
            shippingAddress: shippingAddress,
            isAddressBookAddress: true,
            isEdit: true,
            hideState: hideState,
            hidePostal: hidePostal
        });
    } else {
        addressBook = currentCustomer.authenticated ? getList(currentCustomer.profile.customerNo) : [];
        var defaultAddress = currentCustomer.authenticated && currentCustomer.addressBook.preferredAddress ? currentCustomer.addressBook.preferredAddress.ID : null;
        var shipment = ShippingHelper.getShipmentByUUID(currentBasket, shipmentUUID);

        if (shipment && shipment.shippingAddress) {
            addressModel = new AddressModel(shipment.shippingAddress);
            shippingAddress = addressModel.address;
        }

        selectedCountryCode = null;
        if (shippingAddress && shippingAddress.countryCode) {
            if (shippingAddress.countryCode.value) {
                selectedCountryCode = shippingAddress.countryCode.value;
            } else {
                selectedCountryCode = shippingAddress.countryCode;
            }
        } else if (parsedCountries && parsedCountries.length) {
            selectedCountryCode = parsedCountries[0].countryCode;
        }

        hideState = !!(selectedCountryCode && noStateCountries.indexOf(selectedCountryCode) > -1);
        hidePostal = !!(selectedCountryCode && noPostalCountries.indexOf(selectedCountryCode) > -1);

        if (addressBook.length !== 0) {
            res.render('checkout/addressBookList', {
                addressBook: addressBook,
                shipmentUUID: shipmentUUID,
                defaultAddress: defaultAddress,
                selectedAddressID: shippingAddress ? shippingAddress.selectedAddressID : null,
                usingMultiShipping: usingMultiShipping,
                isShipping: true,
                hideState: hideState,
                hidePostal: hidePostal,
                erpCustomerId: erpCustomerId
            });
        } else {
            res.render('checkout/shipping/shippingAddressForm', {
                shippingForm: form,
                geolocation: reqObj.geolocation,
                parsedCountries: parsedCountries,
                customerTitlesList: customerTitlesList,
                usingMultiShipping: usingMultiShipping,
                shippingAddress: shippingAddress,
                isEdit: true,
                hideState: hideState,
                hidePostal: hidePostal
            });
        }
    }

    return next();
});

/**
 * CheckoutAddressServices-GetBillingAddress : Renders billing address form with optional prefill
 * @name Base/CheckoutAddressServices-GetBillingAddress
 * @function
 * @memberof CheckoutAddressServices
 * @param {httpparameter} - addressType - Controls whether existing billing address is edited
 * @param {returns} - html
 * @param {serverfunction} - get
 */
server.get('GetBillingAddress', function (req, res, next) {
    var form = server.forms.getForm('billing');
    var reqObj = request;
    var authCustomerDetails;

    var parsedCountries = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('shippingCountrySelectorConfig')) : '';
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var customer = req.currentCustomer.raw.profile;

    if (customer) {
        authCustomerDetails = {
            customerTitle: {
                value: customer.custom && customer.custom.customerTitle.value,
                displayValue: customer.custom && customer.custom.customerTitle.displayValue
            },
            firstName: customer.firstName,
            lastName: customer.lastName
        };
    }

    res.render('checkout/billing/billingAddressForm', {
        billingForm: form,
        parsedCountries: parsedCountries,
        customerTitlesList: customerTitlesList,
        geolocation: reqObj.geolocation,
        authCustomerDetails: authCustomerDetails,
        isAddressBookAddress: false,
        isEdit: false
    });

    next();
});

/**
 * CheckoutAddressServices-EditBillingAddress : Renders the billing address form, optionally pre-filled with an address from the address book
 * @name Base/CheckoutAddressServices-EditBillingAddress
 * @function
 * @memberof CheckoutAddressServices
 * @param {httpparameter} - addressId - Identifier of the address book entry to edit (if isAddressBookAddress is true)
 * @param {httpparameter} - isAddressBookAddress - Flag to indicate if the address is from the address book
 * @param {returns} - html
 * @param {serverfunction} - get
 */
server.get('EditBillingAddress', function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var AddressModel = require('*/cartridge/models/address');

    var currentBasket = BasketMgr.getCurrentBasket();
    var reqObj = request;
    var parsedCountries = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('shippingCountrySelectorConfig')) : '';
    var customerTitlesList = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';

    var noPostalCountries = [];
    var noStateCountries = [];
    var selectedCountryCode;

    if (parsedCountries && parsedCountries.forEach) {
        parsedCountries.forEach(function (country) {
            if (country.postal === false) {
                noPostalCountries.push(country.countryCode);
            }

            if (country.state === false) {
                noStateCountries.push(country.countryCode);
            }
        });
    }

    var form = server.forms.getForm('billing');
    form.clear();

    var billingAddress;

    var hideState = false;
    var hidePostal = false;

    var currentCustomer = req.currentCustomer.raw;
    var erpCustomerId;

    if (currentCustomer.authenticated) {
        erpCustomerId = currentCustomer.profile.custom && currentCustomer.profile.custom.erpCustomerId ? currentCustomer.profile.custom.erpCustomerId : null;
    }

    var isAddressBookAddress = req.querystring.isAddressBookAddress === 'true';
    var customer;
    var addressBook;

    if (isAddressBookAddress) {
        var addressId = req.querystring.addressId;
        if (!currentCustomer.authenticated || !addressId) {
            res.setStatusCode(400);
            res.json({
                error: true,
                message: Resource.msg('error.addressbook.load', 'checkout', 'Unable to load address')
            });
            return next();
        }

        customer = CustomerMgr.getCustomerByCustomerNumber(currentCustomer.profile.customerNo);
        addressBook = customer && customer.getProfile() ? customer.getProfile().getAddressBook() : null;
        var rawAddress = addressBook ? addressBook.getAddress(addressId) : null;

        if (!rawAddress) {
            res.setStatusCode(404);
            res.json({
                error: true,
                message: Resource.msg('error.addressbook.notfound', 'checkout', 'Address not found')
            });
            return next();
        }

        var addressModel = new AddressModel(rawAddress);
        billingAddress = addressModel.address;

        selectedCountryCode = null;
        if (billingAddress && billingAddress.countryCode) {
            if (billingAddress.countryCode.value) {
                selectedCountryCode = billingAddress.countryCode.value;
            } else {
                selectedCountryCode = billingAddress.countryCode;
            }
        }

        hideState = !!(selectedCountryCode && noStateCountries.indexOf(selectedCountryCode) > -1);
        hidePostal = !!(selectedCountryCode && noPostalCountries.indexOf(selectedCountryCode) > -1);

        res.render('checkout/billing/billingAddressForm', {
            billingForm: form,
            parsedCountries: parsedCountries,
            customerTitlesList: customerTitlesList,
            geolocation: reqObj.geolocation,
            addressId: addressId,
            billingAddress: billingAddress,
            isAddressBookAddress: true,
            isEdit: true,
            hideState: hideState,
            hidePostal: hidePostal
        });
    } else {
        addressBook = currentCustomer.authenticated ? getList(currentCustomer.profile.customerNo) : [];
        var defaultAddress = currentCustomer.authenticated && currentCustomer.addressBook.preferredAddress ? currentCustomer.addressBook.preferredAddress.ID : null;
        billingAddress = currentBasket.billingAddress;

        selectedCountryCode = null;
        if (billingAddress && billingAddress.countryCode) {
            if (billingAddress.countryCode.value) {
                selectedCountryCode = billingAddress.countryCode.value;
            } else {
                selectedCountryCode = billingAddress.countryCode;
            }
        } else if (parsedCountries && parsedCountries.length) {
            selectedCountryCode = parsedCountries[0].countryCode;
        }

        hideState = !!(selectedCountryCode && noStateCountries.indexOf(selectedCountryCode) > -1);
        hidePostal = !!(selectedCountryCode && noPostalCountries.indexOf(selectedCountryCode) > -1);

        if (addressBook.length !== 0) {
            res.render('checkout/addressBookList', {
                addressBook: addressBook,
                defaultAddress: defaultAddress,
                selectedAddressID: billingAddress ? billingAddress.custom.selectedAddressID : null,
                isShipping: false,
                hideState: hideState,
                hidePostal: hidePostal,
                erpCustomerId: erpCustomerId
            });
        } else {
            res.render('checkout/billing/billingAddressForm', {
                billingForm: form,
                geolocation: reqObj.geolocation,
                parsedCountries: parsedCountries,
                customerTitlesList: customerTitlesList,
                billingAddress: billingAddress,
                isEdit: true,
                hideState: hideState,
                hidePostal: hidePostal
            });
        }
    }

    return next();
});

/**
 * CheckoutAddressServices-SaveBillingAddress : Validates and persists billing form data to current basket. Can also update an existing address book entry or load from address book.
 * @name Base/CheckoutAddressServices-SaveBillingAddress
 * @function
 * @memberof CheckoutAddressServices
 * @param {middleware} - server.middleware.https
 * @param {middleware} - csrfProtection.validateAjaxRequest
 * @param {httpparameter} - updateAddress - (Optional) "true" to update the address book entry with the submitted form data
 * @param {httpparameter} - fromAddressBook - (Optional) "true" to use an address from the address book instead of form fields
 * @param {httpparameter} - addressId - (Optional) ID of the address to update or load (required if updateAddress or fromAddressBook is true)
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.post('SaveBillingAddress', server.middleware.https, csrfProtection.validateAjaxRequest, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var AddressModel = require('*/cartridge/models/address');
    var addressHelpers = require('*/cartridge/scripts/helpers/addressHelpers');
    var Logger = require('dw/system/Logger');

    var currentBasket = BasketMgr.getCurrentBasket();

    if (!currentBasket) {
        res.json({
            error: true,
            cartError: true
        });
        return next();
    }
    var form = server.forms.getForm('billing');
    var formObj = form.toObject();
    var billingAddress = form.billingAddress;

    var result = {};

    // verify billing form data
    var billingFormErrors = COHelpers.validateBillingForm(billingAddress.addressFields);

    var fromAddressBook = req.querystring.fromAddressBook === 'true';
    var updateAddress = req.querystring.updateAddress === 'true';

    if (Object.keys(billingFormErrors).length > 0) {
        res.json({
            form: form,
            fieldErrors: [billingFormErrors],
            serverErrors: [],
            error: true
        });
    } else {
        var addressId = req.form.addressId;
        var customer;

        if (updateAddress) {
            customer = CustomerMgr.getCustomerByCustomerNumber(
                req.currentCustomer.profile.customerNo
            );
            addressHelpers.updateAddressBookEntry(addressId, formObj.billingAddress.addressFields, customer);
        }

        if (fromAddressBook) {
            customer = CustomerMgr.getCustomerByCustomerNumber(
                req.currentCustomer.profile.customerNo
            );
            var addressBook = customer.getProfile().getAddressBook();
            var rawAddress = addressBook.getAddress(addressId);
            var addressModel = new AddressModel(rawAddress);

            result.billingAddress = {
                firstName: addressModel.address.firstName,
                lastName: addressModel.address.lastName,
                address1: addressModel.address.address1,
                address2: addressModel.address.address2,
                city: addressModel.address.city,
                postalCode: addressModel.address.postalCode,
                countryCode: addressModel.address.countryCode.value,
                stateCode: addressModel.address.stateCode,
                phone: addressModel.address.phone,
                email: addressModel.address.email,
                mobileDialingCode: addressModel.address.mobileDialingCode,
                customerTitle: addressModel.address.customerTitle.value,
                selectedAddressID: addressModel.address.ID
            };
        } else {
            result.billingAddress = {
                firstName: billingAddress.addressFields.firstName.value,
                lastName: billingAddress.addressFields.lastName.value,
                address1: billingAddress.addressFields.address1.value,
                address2: billingAddress.addressFields.address2.value,
                city: billingAddress.addressFields.city.value,
                postalCode: billingAddress.addressFields.postalCode.value,
                countryCode: billingAddress.addressFields.country.value,
                stateCode: billingAddress.addressFields.stateCode.value,
                phone: billingAddress.addressFields.phone.value,
                custom: {
                    email: billingAddress.addressFields.email.value,
                    mobileDialingCode: billingAddress.addressFields.mobileDialingCode.value,
                    customerTitle: billingAddress.addressFields.customerTitle.value
                }
            };
            var billingAddressIdToUse = addressId || addressHelpers.generateAddressID(result.billingAddress);

            result.billingAddress.custom.selectedAddressID = billingAddressIdToUse;

            if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated
                && req.currentCustomer.raw.profile && billingAddressIdToUse) {
                try {
                    var customerAddressBook = req.currentCustomer.raw.profile.getAddressBook();

                    if (customerAddressBook && !customerAddressBook.getAddress(billingAddressIdToUse)) {
                        addressHelpers.saveAddress({
                            firstName: billingAddress.addressFields.firstName.value,
                            lastName: billingAddress.addressFields.lastName.value,
                            address1: billingAddress.addressFields.address1.value,
                            address2: billingAddress.addressFields.address2.value,
                            city: billingAddress.addressFields.city.value,
                            postalCode: billingAddress.addressFields.postalCode.value,
                            country: billingAddress.addressFields.country.value,
                            stateCode: billingAddress.addressFields.stateCode.value,
                            phone: billingAddress.addressFields.phone.value,
                            email: billingAddress.addressFields.email.value,
                            mobileDialingCode: billingAddress.addressFields.mobileDialingCode.value,
                            customerTitle: billingAddress.addressFields.customerTitle.value
                        }, req.currentCustomer, billingAddressIdToUse);
                    }
                } catch (e) {
                    Logger.getLogger('ckc', 'CheckoutAddressServices').error(
                        'SaveBillingAddress: Failed to persist address to address book. CustomerNo={0} AddressId={1}',
                        req.currentCustomer.profile ? req.currentCustomer.profile.customerNo : 'unknown',
                        result.billingAddress.selectedAddressID
                    );
                }
            }
        }

        res.setViewData(result);

        this.on('route:BeforeComplete', function (req, res) { // eslint-disable-line no-shadow
            var AccountModel = require('*/cartridge/models/account');
            var OrderModel = require('*/cartridge/models/order');
            var Locale = require('dw/util/Locale');

            var billingData = res.getViewData();

            COHelpers.copyBillingAddressToBasket(billingData.billingAddress, currentBasket);

            var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');

            COHelpers.recalculateBasket(currentBasket);

            var currentLocale = Locale.getLocale(req.locale.id);
            var basketModel = new OrderModel(
                currentBasket,
                {
                    usingMultiShipping: usingMultiShipping,
                    shippable: true,
                    countryCode: currentLocale.country,
                    containerView: 'basket'
                }
            );

            res.json({
                order: basketModel,
                customer: new AccountModel(req.currentCustomer, { countryCode: currentLocale.country }),
                form: server.forms.getForm('billing'),
                success: true
            });
        });
    }
    return next();
});

/**
 * CheckoutAddressServices-AddNewAddress : The CheckoutAddressServices-AddNewAddress. Only In multiShip. get invoked when saving a new shipping address
 * @name Base/CheckoutAddressServices-AddNewAddress
 * @function
 * @memberof CheckoutAddressServices
 * @param {middleware} - server.middleware.https
 * @param {middleware} - csrfProtection.validateAjaxRequest
 * @param {httpparameter} - productLineItemUUID - product line item UUID
 * @param {httpparameter} - originalShipmentUUID - shipment UUID
 * @param {httpparameter} - shipmentUUID - shipment UUID
 * @param {httpparameter} - shipmentSelector - A shipment UUID containing the address that matches the selected address or ab_<address-name-from-address-book>" of the selected address from the address book
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_firstName - Input field for the shoppers's first name
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_lastName - Input field for the shoppers's last name
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_address1 - Input field for the shoppers's address 1 - street
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_address2 - Input field for the shoppers's address 2 - street
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_country -  Input field for the shoppers's address - country
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_states_stateCode -  Input field for the shoppers's address - state code
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_city -  Input field for the shoppers's address - city
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_postalCode -  Input field for the shoppers's address - postal code
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_phone -  Input field for the shoppers's phone
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_shippingMethodID - input field for shipping method ID
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_giftMessage - input field for shopper's gift message
 * @param {httpparameter} - csrf_token - hidden input field CSRF token
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.replace(
    'AddNewAddress',
    server.middleware.https,
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var BasketMgr = require('dw/order/BasketMgr');
        var Transaction = require('dw/system/Transaction');
        var AccountModel = require('*/cartridge/models/account');
        var OrderModel = require('*/cartridge/models/order');
        var URLUtils = require('dw/web/URLUtils');
        var UUIDUtils = require('dw/util/UUIDUtils');
        var ShippingHelper = require('*/cartridge/scripts/checkout/shippingHelpers');
        var Locale = require('dw/util/Locale');
        var CustomerMgr = require('dw/customer/CustomerMgr');
        var AddressModel = require('*/cartridge/models/address');
        var addressHelpers = require('*/cartridge/scripts/helpers/addressHelpers');
        var Logger = require('dw/system/Logger');

        var pliUUID = req.form.productLineItemUUID;
        var shipmentUUID = req.form.shipmentSelector || req.form.shipmentUUID;
        var origUUID = req.form.originalShipmentUUID;

        var form = server.forms.getForm('shipping');
        var shippingAddress = form.toObject().shippingAddress.addressFields;
        var shippingFormErrors = COHelpers.validateShippingForm(form.shippingAddress.addressFields);

        var basket = BasketMgr.getCurrentBasket();
        if (!basket) {
            res.json({
                redirectUrl: URLUtils.url('Cart-Show').toString(),
                error: true
            });

            return next();
        }

        var result = {};

        var fromAddressBook = req.querystring.fromAddressBook === 'true';

        var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');

        if (Object.keys(shippingFormErrors).length > 0) {
            if (shipmentUUID === 'new') {
                req.session.privacyCache.set(origUUID, 'invalid');
            } else {
                req.session.privacyCache.set(shipmentUUID, 'invalid');
            }
            res.json({
                form: form,
                fieldErrors: [shippingFormErrors],
                serverErrors: [],
                error: true
            });
        } else {
            var updateAddress = req.querystring.updateAddress === 'true';
            var addressId = req.form.addressId;
            var customer;

            if (updateAddress) {
                customer = CustomerMgr.getCustomerByCustomerNumber(
                    req.currentCustomer.profile.customerNo
                );
                var addressFormObj = form.toObject();
                addressHelpers.updateAddressBookEntry(addressId, addressFormObj.shippingAddress.addressFields, customer);
            }

            if (fromAddressBook) {
                customer = CustomerMgr.getCustomerByCustomerNumber(
                    req.currentCustomer.profile.customerNo
                );
                var addressBook = customer.getProfile().getAddressBook();
                var rawAddress = addressBook.getAddress(addressId);
                var addressModel = new AddressModel(rawAddress);

                result.address = {
                    firstName: addressModel.address.firstName,
                    lastName: addressModel.address.lastName,
                    address1: addressModel.address.address1,
                    address2: addressModel.address.address2,
                    city: addressModel.address.city,
                    postalCode: addressModel.address.postalCode,
                    countryCode: addressModel.address.countryCode.value,
                    stateCode: addressModel.address.stateCode,
                    phone: addressModel.address.phone,
                    email: addressModel.address.email,
                    mobileDialingCode: addressModel.address.mobileDialingCode,
                    customerTitle: addressModel.address.customerTitle.value,
                    selectedAddressID: addressId
                };
            } else {
                var addressIdToUse = addressId || addressHelpers.generateAddressID(shippingAddress);

                result.address = {
                    firstName: shippingAddress.firstName,
                    lastName: shippingAddress.lastName,
                    address1: shippingAddress.address1,
                    address2: shippingAddress.address2,
                    city: shippingAddress.city,
                    postalCode: shippingAddress.postalCode,
                    countryCode: shippingAddress.country,
                    phone: shippingAddress.phone,
                    email: shippingAddress.email,
                    stateCode: shippingAddress.stateCode,
                    mobileDialingCode: shippingAddress.mobileDialingCode,
                    customerTitle: shippingAddress.customerTitle,
                    selectedAddressID: addressIdToUse
                };

                if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated
                    && req.currentCustomer.raw.profile && addressIdToUse) {
                    try {
                        var customerAddressBook = req.currentCustomer.raw.profile.getAddressBook();
                        if (customerAddressBook && !customerAddressBook.getAddress(addressIdToUse)) {
                            addressHelpers.saveAddress(shippingAddress, req.currentCustomer, addressIdToUse);
                        }
                    } catch (e) {
                        Logger.getLogger('ckc', 'CheckoutAddressServices').error(
                            'AddNewAddress: Failed to persist address to address book. CustomerNo={0} AddressId={1}',
                            req.currentCustomer.profile ? req.currentCustomer.profile.customerNo : 'unknown',
                            addressIdToUse
                        );
                    }
                }
            }

            res.setViewData(result);
        }

        this.on('route:BeforeComplete', function (req, res) { // eslint-disable-line no-shadow
            var viewData = res.getViewData();

            if (viewData.error) {
                res.json(viewData);
                return;
            }

            var shipment;

            if (!COHelpers.isShippingAddressInitialized()) {
                // First use always applies to defaultShipment
                COHelpers.copyShippingAddressToShipment(viewData, basket.defaultShipment);
                shipment = basket.defaultShipment;
            } else {
                try {
                    Transaction.wrap(function () {
                        if (origUUID === shipmentUUID) {
                            // An edit to the address or shipping method
                            shipment = ShippingHelper.getShipmentByUUID(basket, shipmentUUID);
                            COHelpers.copyShippingAddressToShipment(viewData, shipment);
                        } else {
                            var productLineItem = COHelpers.getProductLineItem(basket, pliUUID);
                            if (shipmentUUID === 'new') {
                                // Choosing a new address for this pli
                                if (origUUID === basket.defaultShipment.UUID
                                    && basket.defaultShipment.productLineItems.length === 1) {
                                    // just replace the built-in one
                                    shipment = basket.defaultShipment;
                                } else {
                                    // create a new shipment and associate the current pli (later)
                                    shipment = basket.createShipment(UUIDUtils.createUUID());
                                }
                            } else if (shipmentUUID.indexOf('ab_') === 0) {
                                shipment = basket.createShipment(UUIDUtils.createUUID());
                            } else {
                                // Choose an existing shipment for this PLI
                                shipment = ShippingHelper.getShipmentByUUID(basket, shipmentUUID);
                            }
                            COHelpers.copyShippingAddressToShipment(viewData, shipment);

                            shipment.setShippingMethod(dw.order.ShippingMgr.getDefaultShippingMethod());

                            productLineItem.setShipment(shipment);

                            COHelpers.ensureNoEmptyShipments(req);
                        }
                    });
                } catch (e) {
                    viewData.error = e;
                }
            }

            if (shipment && shipment.UUID) {
                req.session.privacyCache.set(shipment.UUID, 'valid');
                viewData.shipmentUUID = shipment.UUID;
            }

            // Loop through all shipments and make sure all are valid
            var isValid;
            var allValid = true;
            for (var i = 0, ii = basket.shipments.length; i < ii; i++) {
                isValid = req.session.privacyCache.get(basket.shipments[i].UUID);
                if (isValid !== 'valid') {
                    allValid = false;
                    break;
                }
            }

            if (shipment && viewData && !!viewData.isGift) {
                var giftResult = COHelpers.setGift(shipment, viewData.isGift, viewData.giftMessage);

                if (giftResult.error) {
                    res.json({
                        error: giftResult.error,
                        fieldErrors: [],
                        serverErrors: [giftResult.errorMessage]
                    });
                    return;
                }
            }

            if (!basket.billingAddress) {
                if (req.currentCustomer.addressBook
                    && req.currentCustomer.addressBook.preferredAddress) {
                    // Copy over preferredAddress (use addressUUID for matching)
                    COHelpers.copyBillingAddressToBasket(req.currentCustomer.addressBook.preferredAddress, basket);
                } else {
                    // Copy over first shipping address (use shipmentUUID for matching)
                    COHelpers.copyBillingAddressToBasket(basket.defaultShipment.shippingAddress, basket);
                }
            }

            COHelpers.recalculateBasket(basket);

            var currentLocale = Locale.getLocale(req.locale.id);
            var basketModel = new OrderModel(
                basket,
                {
                    usingMultiShipping: usingMultiShipping,
                    shippable: allValid,
                    countryCode: currentLocale.country,
                    containerView: 'basket'
                }
            );

            var accountModel = new AccountModel(req.currentCustomer);

            res.json({
                form: form,
                data: viewData,
                order: basketModel,
                customer: accountModel,
                fieldErrors: [],
                serverErrors: [],
                error: false,
                success: true
            });
        });

        return next();
    }
);

module.exports = server.exports();
