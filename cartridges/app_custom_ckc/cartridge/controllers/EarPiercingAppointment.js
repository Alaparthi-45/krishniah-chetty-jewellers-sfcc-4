'use strict';

var server = require('server');

var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var Transaction = require('dw/system/Transaction');
var ProductMgr = require('dw/catalog/ProductMgr');
var ShippingMgr = require('dw/order/ShippingMgr');
var getErpNumber = require('*/cartridge/scripts/helpers/createErpnumber');
var serviceOrderHelper = require('*/cartridge/scripts/helpers/serviceOrderHelper'); // serviceOrderHelper
var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');
var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');
var productPriceHelpersLocal = require('*/cartridge/scripts/helpers/productPriceHelpers');
var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');

var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};

server.get('ShowearPiercingPage', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer.authenticated) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    var earPiercingType = preferenceHelper.getCustomPreference('earPiercingType') || 'Ear Piercing & Nose Piercing';
    var sortedStores = storeHelper.getSortedStores(earPiercingType);
    var tokenCreated;
    var earPiercingHolidays = {};

    // Get prepopulation data from query parameters
    var piercingDate = req.querystring.piercingDate || req.httpParameterMap.piercingDate.stringValue || '';
    var piercingTime = req.querystring.piercingTime || req.httpParameterMap.piercingTime.stringValue || '';
    var selectedStore = req.querystring.selectedStore || req.httpParameterMap.selectedStore.stringValue || '';

    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    earPiercingHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
    res.render('earPiercingAppointment/earPiercingStorepage', {
        storeData: sortedStores,
        earPiercingHolidays: JSON.stringify(earPiercingHolidays),
        selectedPiercingDate: piercingDate,
        selectedPiercingTime: piercingTime,
        selectedStoreID: selectedStore
    });
    return next();
});

server.get('PiercingForm', function (req, res, next) {
    var earpiercingForm = server.forms.getForm('earpiercingForm');
    var Salutation = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var piercingType = preferenceHelper.getCustomPreference('piercingtype');
    var customerData = {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        customerTitle: ''
    };
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
        var profile = req.currentCustomer.raw.profile;
        customerData.firstName = profile.firstName || '';
        customerData.lastName = profile.lastName || '';
        customerData.email = profile.email || '';
        customerData.phone = profile.phoneHome || '';
        customerData.customerTitle = profile.custom.customerTitle.displayValue || profile.custom.customerTitle;
    }

    res.render('earPiercingAppointment/earPiercingForm', {
        earpiercingForm: earpiercingForm,
        piercing: piercingType,
        Salutation: Salutation,
        customerData: customerData
    });
    next();
});

server.post('SubmitForm', function (req, res, next) {
    var formData = req.form;
    var formobject;
    formobject = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        age: formData.ageofbirth,
        month: formData.month,
        piercingType: formData.Piercingtype,
        email: formData.email,
        phone: formData.phone,
        experience: formData.Experience || '',
        storeName: formData.selectedStoreName || '',
        storeID: formData.selectedStore || '',
        piercingDate: formData.piercingDate || '',
        piercingTime: formData.piercingTime || '',
        storeAddress: formData.selectedStoreAddress || '',
        salutation: formData.salutation || '',
        countryCode: formData.countryCode || '',
        termandconditionAccepted: String(formData.termandconditionAccepted) === 'true'
    };

    var appointmentID;
    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    }

    Transaction.wrap(function () {
        var appointmentObj = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);
        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('EarPiercingAppointment', appointmentID);
        }
        appointmentObj.custom.firstName = formobject.firstName || '';
        appointmentObj.custom.lastName = formobject.lastName || '';
        appointmentObj.custom.email = formobject.email || '';
        appointmentObj.custom.phone = formobject.phone || '';
        appointmentObj.custom.age = formobject.age || '';
        appointmentObj.custom.month = formobject.month || '0';
        appointmentObj.custom.piercingType = formobject.piercingType || '';
        appointmentObj.custom.experience = formobject.experience || '';
        appointmentObj.custom.storeName = formobject.storeName || '';
        appointmentObj.custom.storeID = formobject.storeID || '';
        appointmentObj.custom.piercingDate = formobject.piercingDate || '';
        appointmentObj.custom.piercingTime = formobject.piercingTime || '';
        appointmentObj.custom.storeAddress = formobject.storeAddress || '';
        appointmentObj.custom.salutation = formobject.salutation || '';
        appointmentObj.custom.countrycode = formobject.countryCode || '';
        appointmentObj.custom.termandconditionAccepted = formobject.termandconditionAccepted || false;
    });

    res.json({
        success: true,
        message: 'Form submitted successfully',
        piercingURL: URLUtils.url('EarPiercingAppointment-PiercingPricePage').toString(),
        appointmentID: appointmentID
    });

    return next();
});

server.get('PiercingPricePage', function (req, res, next) {
    var appointmentID;
    var earPiercingPriceList;
    var tokenCreated;
    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    }
    if (appointmentID) {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        earPiercingPriceList = createLeadHelper.getEarPiercingPriceList(tokenCreated);
    }
    if (earPiercingPriceList) {
        var earCharges = parseFloat(earPiercingPriceList.earPiercingCharges);
        var noseCharges = parseFloat(earPiercingPriceList.nosePiercingCharges);

        // var earGstCharges = (earCharges * 0.18).toFixed(2);
        var earFinalAmount = earCharges;
        earPiercingPriceList.earTotalCharges = earCharges.toFixed(2);
        // earPiercingPriceList.earGstCharges = earGstCharges;
        earPiercingPriceList.earFinalAmount = earFinalAmount.toFixed(2);

        // var noseGstCharges = (noseCharges * 0.18).toFixed(2);
        var noseFinalAmount = noseCharges;
        earPiercingPriceList.noseTotalCharges = noseCharges.toFixed(2);
        // earPiercingPriceList.noseGstCharges = noseGstCharges;
        earPiercingPriceList.noseFinalAmount = noseFinalAmount.toFixed(2);

        var totalCharges = earCharges + noseCharges;
        // var gstCharges = (totalCharges * 0.18).toFixed(2);
        var finalAmount = totalCharges;
        earPiercingPriceList.totalCharges = totalCharges.toFixed(2);
        // earPiercingPriceList.gstCharges = gstCharges;
        earPiercingPriceList.finalAmount = finalAmount.toFixed(2);
        var piercingtype;
        Transaction.wrap(function () {
            var appointmentObjToUpdate = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);
            if (!appointmentObjToUpdate) {
                appointmentObjToUpdate = CustomObjectMgr.createCustomObject('EarPiercingAppointment', appointmentID);
            }
            appointmentObjToUpdate.custom.earPiercingCharges = earPiercingPriceList.earFinalAmount || '';
            appointmentObjToUpdate.custom.nosePiercingCharges = earPiercingPriceList.noseFinalAmount || '';
            appointmentObjToUpdate.custom.totalPiercingCharges = earPiercingPriceList.finalAmount || '';
            piercingtype = appointmentObjToUpdate.custom.piercingType || '';
        });
        var appointmentObjAfter = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);
        var piercingAmount;
        var piercingchargesAmount;
        if (appointmentObjAfter) {
            if (piercingtype === 'piercing-ear') {
                piercingAmount = appointmentObjAfter.custom.earPiercingCharges || '';
                piercingchargesAmount = earPiercingPriceList.earTotalCharges || '';
            } else if (piercingtype === 'piercing-nose') {
                piercingAmount = appointmentObjAfter.custom.nosePiercingCharges || '';
                piercingchargesAmount = earPiercingPriceList.noseTotalCharges || '';
            } else {
                piercingAmount = appointmentObjAfter.custom.totalPiercingCharges || '';
                piercingchargesAmount = earPiercingPriceList.totalCharges || '';
            }
        }
        var tempBasket;
        Transaction.wrap(function () {
            // Create new temporary basket
            tempBasket = serviceOrderHelper.createNewTemporaryBasket();

            if (!tempBasket) {
                throw new Error('Failed to create temporary basket.');
            }
            var customerID = customer && customer.authenticated && customer.profile ? customer.profile.custom.erpCustomerId : '';
            // // Set customer details
            tempBasket.customerEmail = customer.profile ? customer.profile.email : '';
            tempBasket.customerName = customer.profile ? customer.profile.firstName + ' ' + customer.profile.lastName : 'Guest';

            // Get the product
            var earPiercingProductID = preferenceHelper.getCustomPreference('earPiercingProductId') || 'ear-piercing-prd';
            var product = ProductMgr.getProduct(earPiercingProductID); // site preference can be used here
            if (!product) {
                throw new Error('Product not found.');
            }

            // Get default shipment
            var defaultShipment = tempBasket.defaultShipment;
            if (!defaultShipment) {
                throw new Error('Default shipment not available.');
            }

            // Add product to basket
            var lineItem = tempBasket.createProductLineItem(product, product.optionModel, defaultShipment);
            lineItem.setQuantityValue(1);
            lineItem.setPriceValue(Number(piercingchargesAmount) || 0);
            lineItem.custom.isServiceBasedOrder = true;
            lineItem.custom.serviceType = 'EarPiercing';
            lineItem.custom.itemType = 'Appointment';
            lineItem.custom.entity = product.custom.entity || 'CKCJ';
            lineItem.custom.serviceDetails = JSON.stringify({
                netAmount: piercingchargesAmount,
                customerID: customerID
            });
            lineItem.custom.crmAttributes = JSON.stringify({
                appointmentID: appointmentID
            });

            var customerData = {
                firstName: '',
                lastName: '',
                email: '',
                phone: '',
                customerTitle: '',
                gender: '',
                dateOfBirth: ''
            };

            var appointmentObjBefore = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);
            var selectedShowroomID = appointmentObjBefore && appointmentObjBefore.custom && appointmentObjBefore.custom.storeID ? appointmentObjBefore.custom.storeID : '';
            if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
                var profile = req.currentCustomer.raw.profile;
                customerData.firstName = profile.firstName || '';
                customerData.lastName = profile.lastName || '';
                customerData.email = profile.email || '';
                customerData.phone = profile.phoneHome || '';
                customerData.customerTitle = profile.custom.customerTitle.displayValue || profile.custom.customerTitle;
                customerData.gender = profile.gender && profile.gender.displayValue ? profile.gender.displayValue : '';
                customerData.country = profile.custom && profile.custom.customerCountry ? profile.custom.customerCountry : '';
                customerData.storeid = selectedShowroomID;
            }

            var CustRequest = {
                firstName: customerData.firstName,
                lastName: customerData.lastName,
                email: customerData.email,
                mobileCountryCode: customerData.countryCode || '+91',
                mobile: customerData.phone,
                gender: customerData.gender,
                country: customerData.country
            };

            getErpNumber.getOrCreateERPCustomer(req, CustRequest);
            var storeDetails = storeHelper.getSortedStores();
            var getSelectedStoreDetails = getErpNumber.getSelectedStoreDetails(storeDetails, customerData);
            var shipment = tempBasket.defaultShipment;
            if (!shipment.shippingAddress) {
                shipment.createShippingAddress();
            }
            var tempShipping = shipment.shippingAddress;
            tempShipping.setFirstName(getSelectedStoreDetails.firstName || '');
            tempShipping.setLastName(getSelectedStoreDetails.lastName || '');
            tempShipping.setAddress1(getSelectedStoreDetails.address1 || '');
            tempShipping.setCity(getSelectedStoreDetails.city || '');
            tempShipping.setPostalCode(getSelectedStoreDetails.postalCode || '');
            tempShipping.setStateCode('');
            tempShipping.setCountryCode('IN');
            tempShipping.setPhone(getSelectedStoreDetails.phone || '');

            if (!tempBasket.billingAddress) {
                tempBasket.createBillingAddress();
            }

            var tempBilling = tempBasket.billingAddress;
            tempBilling.setFirstName(getSelectedStoreDetails.firstName || '');
            tempBilling.setLastName(getSelectedStoreDetails.lastName || '');
            tempBilling.setAddress1(getSelectedStoreDetails.address1 || '');
            tempBilling.setCity(getSelectedStoreDetails.city || '');
            tempBilling.setPostalCode(getSelectedStoreDetails.postalCode || '');
            tempBilling.setStateCode('');
            tempBilling.setCountryCode('IN');
            tempBilling.setPhone(getSelectedStoreDetails.phone || '');

            // Add payment instrument if none exist
            if (tempBasket.getPaymentInstruments().length === 0) {
                var Money = require('dw/value/Money');
                tempBasket.createPaymentInstrument('RAZORPAY', new Money(Number(piercingchargesAmount), tempBasket.currencyCode));
            }

            if (!shipment.shippingMethod) {
                var shippingMethods = ShippingMgr.getAllShippingMethods();
                if (shippingMethods.length > 0) {
                    shipment.setShippingMethod(shippingMethods[0]);
                } else {
                    throw new Error('No shipping method available.');
                }
            }

            // Calculate basket totals
            basketCalculationHelpers.calculateTotals(tempBasket);
        });
        var grandTotalFormatted;
        if (tempBasket) {
            var totalGrossPrice = tempBasket.totalGrossPrice;

            var roundedMoney = (totalGrossPrice && totalGrossPrice.value > 0)
                ? productPriceHelpersLocal.roundToNearest10(totalGrossPrice)
                : new dw.value.Money(0, tempBasket.currencyCode);

            grandTotalFormatted = moneyHelpers.formatMoney(roundedMoney);
            // Mark terms as accepted for Razorpay validation
            session.custom.termsAccepted = true;
            res.render('earPiercingAppointment/piercingPricePage', {
                appointmentID: appointmentID,
                tokenCreated: tokenCreated,
                earPiercingPriceList: earPiercingPriceList,
                piercingtype: piercingtype,
                totalNetAmount: tempBasket.totalNetPrice.valueOrNull || 0,
                totalGrossAmount: grandTotalFormatted,
                totalTaxAmount: tempBasket.totalTax.valueOrNull || 0,
                piercingchargesAmount: piercingchargesAmount,
                piercingAmount: piercingAmount,
                bothPiercingtype: earPiercingPriceList
            });
        }
    }
    next();
});

server.get('PiercingConfirmationPage', function (req, res, next) {
    var EarPiercingMainPage = preferenceHelper.getCustomPreference('earpiercingMianPage') || 'earpiercingserviceappointment';
    var appointmentID;
    var appointmentDetails = {};
    var convertedDatepickerInput;
    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    }

    var appointmentObj = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);
    if (appointmentObj) {
        appointmentDetails = {
            storeName: appointmentObj.custom.storeName || '',
            storeID: appointmentObj.custom.storeID || '',
            piercingDate: appointmentObj.custom.piercingDate || '',
            piercingTime: appointmentObj.custom.piercingTime || '',
            storeAddress: appointmentObj.custom.storeAddress || ''
        };
        convertedDatepickerInput = storeHelper.convertDate(appointmentObj.custom.piercingDate) || '';
        res.render('earPiercingAppointment/piercingComfirmation', {
            appointmentDetails: appointmentDetails,
            convertedDatepickerInput: convertedDatepickerInput
        });
        Transaction.wrap(function () {
            CustomObjectMgr.remove(appointmentObj);
        });
    } else {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Page-Show', 'cid', EarPiercingMainPage).toString()
        });
    }
    next();
});

server.post('ServicePayment', function (req, res, next) {
    var appointmentObjToUpdate;
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue;
    var emailOption = req.httpParameterMap.emailOption ? req.httpParameterMap.emailOption.stringValue : 'false';
    var whatsappOption = req.httpParameterMap.whatsappOption ? req.httpParameterMap.whatsappOption.stringValue : 'false';
    var textmessage = req.httpParameterMap.textmessage ? req.httpParameterMap.textmessage.stringValue : 'false';
    Transaction.wrap(function () {
        appointmentObjToUpdate = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);
        if (!appointmentObjToUpdate) {
            appointmentObjToUpdate = CustomObjectMgr.createCustomObject('EarPiercingAppointment', appointmentID);
        }
        appointmentObjToUpdate.custom.emailOption = emailOption === 'true';
        appointmentObjToUpdate.custom.whatsappOption = whatsappOption === 'true';
        appointmentObjToUpdate.custom.textmessage = textmessage === 'true';
    });
    if (appointmentObjToUpdate) {
        res.json({
            success: true,
            message: 'Temporary basket created successfully for payment.'
        });
    }
    next();
});

server.get('CreateEarPiercingOrderConfirmation', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var earPiercingComfirmationPage = preferenceHelper.getCustomPreference('earPiercingComfirmationPage') || 'earpiercingcomfirmation';
    var EarPiercingMainPage = preferenceHelper.getCustomPreference('earpiercingMianPage') || 'earpiercingserviceappointment';
    var OrderMgr = require('dw/order/OrderMgr');
    var orderId = req.querystring.orderID;
    var orderToken = req.querystring.orderToken;
    var order = OrderMgr.getOrder(orderId);
    var paymentInstrument;
    var appointmentObj;
    var crmAttributes = {};
    var tokenCreated;
    var earPiercingServiceResult;
    var appointmentDetails = {};
    var erpCustomerId;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
        var profile = req.currentCustomer.raw.profile;
        erpCustomerId = profile.custom.erpCustomerId || '';
    }
    if (order) {
        Transaction.wrap(function () {
            paymentInstrument = order.getPaymentInstruments('RAZORPAY')[0];
            if (paymentInstrument != null) {
                // Add payment details to each product line item's serviceDetails
                var productLineItems = order.getAllProductLineItems();
                var iter = productLineItems.iterator();
                while (iter.hasNext()) {
                    var lineItem = iter.next();
                    crmAttributes = lineItem.custom.crmAttributes ? JSON.parse(lineItem.custom.crmAttributes) : {};
                }
            }
            order.custom.isServiceBasedOrder = true;
            order.custom.serviceType = 'EarPiercing';
            order.custom.paymentMode = (order.paymentInstruments.length > 0 && order.paymentInstruments[0].getPaymentMethod()) ? order.paymentInstruments[0].getPaymentMethod() : '';
            appointmentObj = CustomObjectMgr.getCustomObject('EarPiercingAppointment', crmAttributes.appointmentID);
            if (appointmentObj) {
                appointmentDetails = {
                    storeName: appointmentObj.custom.storeName || '',
                    customerId: erpCustomerId,
                    storeID: appointmentObj.custom.storeID || '',
                    piercingDate: appointmentObj.custom.piercingDate || '',
                    piercingTime: appointmentObj.custom.piercingTime || '',
                    storeAddress: appointmentObj.custom.storeAddress || '',
                    firstName: appointmentObj.custom.firstName || '',
                    lastName: appointmentObj.custom.lastName || '',
                    email: appointmentObj.custom.email || '',
                    phone: appointmentObj.custom.phone || '',
                    piercingType: appointmentObj.custom.piercingType || '',
                    emailOption: appointmentObj.custom.emailOption,
                    whatsappOption: appointmentObj.custom.whatsappOption,
                    textmessage: appointmentObj.custom.textmessage,
                    age: appointmentObj.custom.age || '',
                    month: appointmentObj.custom.month || '',
                    experience: appointmentObj.custom.experience || '',
                    salutation: appointmentObj.custom.salutation || '',
                    countryCode: appointmentObj.custom.countrycode || '',
                    termandconditionAccepted: appointmentObj.custom.termandconditionAccepted || false,
                    earPiercingCharges: appointmentObj.custom.earPiercingCharges ? JSON.parse(appointmentObj.custom.earPiercingCharges) : {}
                };
            }
        });
        if (appointmentDetails) {
            tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
            earPiercingServiceResult = createLeadHelper.createEarPiercingLead(tokenCreated, appointmentDetails, paymentInstrument, order);
        }
        var viewData = {
            order: {
                orderNumber: orderId
            }
        };
        orderHelpers.postOrderUpdate(viewData);
        if (earPiercingServiceResult && earPiercingServiceResult.success) {
            res.redirect(URLUtils.https('Page-Show', 'cid', earPiercingComfirmationPage));
            return next();
        }
        res.redirect(URLUtils.https('Page-Show', 'cid', EarPiercingMainPage, 'error', Resource.msg('error.order.confirmation', 'account', null)));
        return next();
    }
    if (order) {
        if (order.orderToken !== orderToken) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }
    }
    return next();
});

server.get('PaymentFailed', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var backFromPG = req.querystring.backFromPG ? req.querystring.backFromPG : false;
    if (backFromPG) {
        res.redirect(URLUtils.https('Home-Show', 'backFromPG', backFromPG));
    }
    return next();
});

server.post('CancelAppointment', function (req, res, next) {
    var appointmentID = req.form.appointmentID;

    if (!appointmentID) {
        res.json({
            success: false,
            message: 'Appointment ID is required'
        });
        return next();
    }

    var appointmentObj = CustomObjectMgr.getCustomObject('EarPiercingAppointment', appointmentID);

    if (!appointmentObj) {
        res.json({
            success: false,
            message: 'Appointment not found'
        });
        return next();
    }

    Transaction.wrap(function () {
        CustomObjectMgr.remove(appointmentObj);
    });

    res.json({
        success: true,
        message: 'Appointment cancelled successfully'
    });

    return next();
});

module.exports = server.exports();
