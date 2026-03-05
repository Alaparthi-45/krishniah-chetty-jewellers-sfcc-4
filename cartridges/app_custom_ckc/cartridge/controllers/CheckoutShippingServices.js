'use strict';

var server = require('server');

server.extend(module.superModule);

var csrfProtection = require('*/cartridge/scripts/middleware/csrf');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');

/**
 * CheckoutShippingServices-ToggleMultiShip : The CheckoutShippingServices-ToggleMultiShip endpoint handles splitting the basket in to multiple shipments or condenses everything down into one shipment depending on the usingMultiShip flag
 * @name Base/CheckoutShippingServices-ToggleMultiShip
 * @function
 * @memberof CheckoutShippingServices
 * @param {middleware} - server.middleware.https
 * @param {httpparameter} - usingMultiShip - A boolean that determins wheter or not the shopper wants to use multishipping in the chekcout process
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.replace('ToggleMultiShip', server.middleware.https, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var Transaction = require('dw/system/Transaction');
    var AccountModel = require('*/cartridge/models/account');
    var OrderModel = require('*/cartridge/models/order');
    var URLUtils = require('dw/web/URLUtils');
    var collections = require('*/cartridge/scripts/util/collections');
    var Locale = require('dw/util/Locale');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var shippingHelpers = require('*/cartridge/scripts/checkout/shippingHelpers');
    var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');

    var currentBasket = BasketMgr.getCurrentBasket();
    if (!currentBasket) {
        res.json({
            error: true,
            cartError: true,
            fieldErrors: [],
            serverErrors: [],
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return;
    }

    var shipments = currentBasket.shipments;
    var defaultShipment = currentBasket.defaultShipment;
    var usingMultiShipping = req.form.usingMultiShip === 'true';
    var preferredAddress = (req.currentCustomer.addressBook && req.currentCustomer.addressBook.preferredAddress)
        ? req.currentCustomer.addressBook.preferredAddress
        : null;

    req.session.privacyCache.set('usingMultiShipping', usingMultiShipping);

    if (usingMultiShipping) {
        var UUIDUtils = require('dw/util/UUIDUtils');
        // split line items into separate shipments
        Transaction.wrap(function () {
            collections.forEach(shipments, function (shipment) {
                if (shipment.productLineItems.length > 1) {
                    collections.forEach(shipment.productLineItems, function (lineItem) {
                        var uuid = UUIDUtils.createUUID();
                        var newShipment = currentBasket.createShipment(uuid);

                        if (COHelpers.isBopisLineItem(lineItem)) {
                            var store = COHelpers.getStoreForLineItem(lineItem);
                            if (store) {
                                COHelpers.setShipmentAddressFromStore(newShipment, store);
                            }
                        } else if (preferredAddress) {
                            COHelpers.copyCustomerAddressToShipment(preferredAddress, newShipment);
                        }

                        shippingHelpers.selectShippingMethod(newShipment);
                        lineItem.setShipment(newShipment);
                    });
                }
            });

            shippingHelpers.selectShippingMethod(defaultShipment);
            // defaultShipment.createShippingAddress();

            COHelpers.ensureNoEmptyShipments(req);

            // Ensure ALL non-BOPIS shipments use preferred customer address (incl. custom attrs)
            if (preferredAddress) {
                collections.forEach(currentBasket.shipments, function (shipment) {
                    COHelpers.copyCustomerAddressToShipment(preferredAddress, shipment);
                });
            }

            // Ensure any BOPIS-only shipments always use store address
            collections.forEach(currentBasket.shipments, function (shipment) {
                COHelpers.applyBopisAddressForShipment(shipment);
            });

            basketCalculationHelpers.calculateTotals(currentBasket);
        });
    } else {
        // combine multiple shipments into a single one
        Transaction.wrap(function () {
            collections.forEach(shipments, function (shipment) {
                if (!shipment.default) {
                    collections.forEach(shipment.productLineItems, function (lineItem) {
                        lineItem.setShipment(defaultShipment);
                    });
                    currentBasket.removeShipment(shipment);
                }
            });

            shippingHelpers.selectShippingMethod(defaultShipment);
            defaultShipment.createShippingAddress();

            COHelpers.ensureNoEmptyShipments(req);

            if (req.currentCustomer.addressBook && req.currentCustomer.addressBook.preferredAddress) {
                COHelpers.copyCustomerAddressToShipment(preferredAddress);
            }

            // If the resulting shipment is BOPIS-only, force store address.
            COHelpers.applyBopisAddressForShipment(defaultShipment);

            basketCalculationHelpers.calculateTotals(currentBasket);
        });
    }

    var currentLocale = Locale.getLocale(req.locale.id);

    var basketModel = new OrderModel(
        currentBasket,
        { usingMultiShipping: usingMultiShipping, countryCode: currentLocale.country, containerView: 'basket' }
    );

    // Used by UI to disable add/edit address when single-shipping is BOPIS-only.
    basketModel.bopisOnlySingleShipping = !usingMultiShipping
        && currentBasket
        && currentBasket.defaultShipment
        && !shippingBopisShippingHelper.shipmentHasNonBopisItem(currentBasket.defaultShipment)
        && currentBasket.defaultShipment.productLineItems
        && currentBasket.defaultShipment.productLineItems.length > 0;

    res.json({
        customer: new AccountModel(req.currentCustomer),
        order: basketModel
    });

    next();
});

/**
 * Handle Ajax shipping form submit
 */
/**
 * CheckoutShippingServices-SubmitShipping : The CheckoutShippingServices-SubmitShipping endpoint submits the shopper's shipping addresse(s) and shipping method(s) and saves them to the basket
 * @name Base/CheckoutShippingServices-SubmitShipping
 * @function
 * @memberof CheckoutShippingServices
 * @param {middleware} - server.middleware.https
 * @param {middleware} - csrfProtection.validateAjaxRequest
 * @param {httpparameter} - shipmentUUID - The universally unique identifier of the shipment
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_shippingMethodID - The selected shipping method id
 * @param {httpparameter} - shipmentSelector - For Guest shopper: A shipment UUID that contains address that matches the selected address, For returning shopper: ab_<address-name-from-address-book>" of the selected address. For both type of shoppers: "new" if a brand new address is entered
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_firstName - shipping address input field, shopper's shipping first name
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_lastName - shipping address input field, shopper's last name
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_address1 - shipping address input field, address line 1
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_address2 - shipping address nput field address line 2
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_country - shipping address input field, country
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_states_stateCode - shipping address input field, state code (Not all locales have state code)
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_city - shipping address input field, city
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_postalCode - shipping address input field, postal code (or zipcode)
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_addressFields_phone - shipping address input field, shopper's phone number
 * @param {httpparameter} - dwfrm_shipping_shippingAddress_giftMessage - text area for gift message
 * @param {httpparameter} - csrf_token - Hidden input field CSRF token
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.replace('SubmitShipping', currencyUpdate, server.middleware.https, csrfProtection.validateAjaxRequest, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var URLUtils = require('dw/web/URLUtils');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var validationHelpers = require('*/cartridge/scripts/helpers/basketValidationHelpers');
    var CustomerMgr = require('dw/customer/CustomerMgr');
    var AddressModel = require('*/cartridge/models/address');
    var addressHelpers = require('*/cartridge/scripts/helpers/addressHelpers');
    var Transaction = require('dw/system/Transaction');
    var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');
    var Logger = require('dw/system/Logger');

    var currentBasket = BasketMgr.getCurrentOrNewBasket();
    if (!currentBasket) {
        res.json({
            error: true,
            cartError: true,
            fieldErrors: [],
            serverErrors: [],
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    var validatedProducts = validationHelpers.validateProducts(currentBasket);
    if (validatedProducts.error) {
        res.json({
            error: true,
            cartError: true,
            fieldErrors: [],
            serverErrors: [],
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    var guestUser = !req.currentCustomer.authenticated && req.querystring.guest === 'true';

    var fromAddressBook = req.querystring.fromAddressBook === 'true';

    var form;
    var shippingForm;
    var billingForm;

    if (guestUser) {
        form = server.forms.getForm('guestShippingBilling');
        var guestObj = form.toObject();
        shippingForm = guestObj.shippingAddress.addressFields;
        billingForm = guestObj.billingAddress.addressFields;
    } else {
        form = server.forms.getForm('shipping');
        shippingForm = form.toObject().shippingAddress.addressFields;
    }

    var result = {};

    var billingSameAsShipping = req.form.billingSameAsShipping === 'true';

    // verify shipping form data
    var shippingFormErrors = COHelpers.validateShippingForm(form.shippingAddress);

    if (Object.keys(shippingFormErrors).length > 0) {
        req.session.privacyCache.set(currentBasket.defaultShipment.UUID, 'invalid');

        res.json({
            form: form,
            fieldErrors: [shippingFormErrors],
            serverErrors: [],
            error: true
        });
    } else {
        req.session.privacyCache.set(currentBasket.defaultShipment.UUID, 'valid');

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
                selectedAddressID: addressModel.address.ID
            };
        } else {
            result.address = {
                firstName: shippingForm.firstName,
                lastName: shippingForm.lastName,
                address1: shippingForm.address1,
                address2: shippingForm.address2,
                city: shippingForm.city,
                postalCode: shippingForm.postalCode,
                countryCode: shippingForm.country,
                phone: shippingForm.phone,
                stateCode: shippingForm.stateCode,
                email: shippingForm.email,
                mobileDialingCode: shippingForm.mobileDialingCode,
                customerTitle: shippingForm.customerTitle
            };
            var addressIdToUse = addressId || addressHelpers.generateAddressID(result.address);
            result.address.selectedAddressID = addressIdToUse;

            if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.authenticated
                && req.currentCustomer.raw.profile && addressIdToUse) {
                try {
                    var customerAddressBook = req.currentCustomer.raw.profile.getAddressBook();
                    if (customerAddressBook && !customerAddressBook.getAddress(addressIdToUse)) {
                        addressHelpers.saveAddress({
                            firstName: shippingForm.firstName,
                            lastName: shippingForm.lastName,
                            address1: shippingForm.address1,
                            address2: shippingForm.address2,
                            city: shippingForm.city,
                            postalCode: shippingForm.postalCode,
                            country: shippingForm.country,
                            stateCode: shippingForm.stateCode || '',
                            phone: shippingForm.phone,
                            email: shippingForm.email,
                            mobileDialingCode: shippingForm.mobileDialingCode,
                            customerTitle: shippingForm.customerTitle
                        }, req.currentCustomer, addressIdToUse);
                    }
                } catch (e) {
                    Logger.getLogger('ckc', 'CheckoutShippingServices').error(
                        'SubmitShipping: Failed to persist address to address book. CustomerNo={0} AddressId={1}',
                        req.currentCustomer.profile ? req.currentCustomer.profile.customerNo : 'unknown',
                        addressIdToUse
                    );
                }
            }
        }

        if (guestUser) {
            result.billingAddress = {
                firstName: billingForm.firstName,
                lastName: billingForm.lastName,
                address1: billingForm.address1,
                address2: billingForm.address2,
                city: billingForm.city,
                postalCode: billingForm.postalCode,
                countryCode: billingForm.country,
                stateCode: billingForm.stateCode,
                phone: billingForm.phone,
                custom: {
                    email: billingForm.email,
                    mobileDialingCode: billingForm.mobileDialingCode,
                    customerTitle: billingForm.customerTitle
                }
            };

            result.billingAddress.custom.selectedAddressID = addressHelpers.generateAddressID(result.billingAddress);
        }

        res.setViewData(result);

        this.on('route:BeforeComplete', function (req, res) { // eslint-disable-line no-shadow
            var AccountModel = require('*/cartridge/models/account');
            var OrderModel = require('*/cartridge/models/order');
            var Locale = require('dw/util/Locale');

            var shippingData = res.getViewData();

            COHelpers.copyShippingAddressToShipment(
                shippingData,
                currentBasket.defaultShipment
            );

            var usingMultiShipping = req.session.privacyCache.get('usingMultiShipping');
            if (usingMultiShipping === true && currentBasket.shipments.length < 2) {
                req.session.privacyCache.set('usingMultiShipping', false);
                usingMultiShipping = false;
            }

            // If this is a BOPIS-only single-shipping basket, always force the shipment address to store address.
            var isBopisOnlySingleShipping = !usingMultiShipping
                && currentBasket
                && currentBasket.defaultShipment
                && !shippingBopisShippingHelper.shipmentHasNonBopisItem(currentBasket.defaultShipment)
                && currentBasket.defaultShipment.productLineItems
                && currentBasket.defaultShipment.productLineItems.length > 0;

            if (isBopisOnlySingleShipping) {
                Transaction.wrap(function () {
                    COHelpers.applyBopisAddressForShipment(currentBasket.defaultShipment);
                });
            }

            if (currentBasket.defaultShipment) {
                Transaction.wrap(function () {
                    currentBasket.defaultShipment.setShippingMethod(dw.order.ShippingMgr.getDefaultShippingMethod());
                });
            }

            if (guestUser) {
                COHelpers.copyBillingAddressToBasket(shippingData.billingAddress, currentBasket);
                // Set customer email for guest users
                Transaction.wrap(function () {
                    currentBasket.setCustomerEmail(shippingData.address.email);
                });
            } else if (billingSameAsShipping) {
                COHelpers.copyBillingAddressToBasket(shippingData.address, currentBasket);
            }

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

            basketModel.bopisOnlySingleShipping = isBopisOnlySingleShipping;

            res.json({
                customer: new AccountModel(req.currentCustomer),
                order: basketModel,
                form: server.forms.getForm('shipping'),
                success: true
            });
        });
    }

    return next();
});

module.exports = server.exports();
