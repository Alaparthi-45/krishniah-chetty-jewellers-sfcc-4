'use strict';

var server = require('server');

var Transaction = require('dw/system/Transaction');
var Resource = require('dw/web/Resource');
var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var URLUtils = require('dw/web/URLUtils');
var createLeadHelper = require('*/cartridge/scripts/helpers/createLeadHelpers.js');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var ProductMgr = require('dw/catalog/ProductMgr');
var ShippingMgr = require('dw/order/ShippingMgr');
var serviceOrderHelper = require('*/cartridge/scripts/helpers/serviceOrderHelper');
var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
var getErpNumber = require('*/cartridge/scripts/helpers/createErpnumber');
var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');
var CRMAuthCredentials = {
    crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
    crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
    crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
};
var storeHoliday = require('*/cartridge/scripts/helpers/holidaysfromstore');
var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');
var astralAppointmentMainPage = preferenceHelper.getCustomPreference('astralAppointmentMainPage') || 'astralserviceappointment';
var productPriceHelpersLocal = require('*/cartridge/scripts/helpers/productPriceHelpers');
var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');

server.get('ShowAstralPage', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer.authenticated) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    res.render('astralAppointments/astralpage');
    return next();
});

server.get('AstralOnlinePage', function (req, res, next) {
    var selectedoption = req.querystring.selectedoption || req.httpParameterMap.selectedoption.stringValue || req.querystring.astralService || req.httpParameterMap.astralService.stringValue;
    var backselectedSlot = req.querystring.backselectedSlot || req.httpParameterMap.backselectedSlot.stringValue || '';
    var backselectedDate = req.querystring.backselectedDate || req.httpParameterMap.backselectedDate.stringValue || '';
    var tokenCreated;
    var astraldateHolidays = {};
    tokenCreated = createLeadHelper.generateCRMAuthToken(CRMAuthCredentials);
    astraldateHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);

    res.render('astralAppointments/Astralonlinepage', {
        selectedoption: selectedoption,
        astraldateHolidays: JSON.stringify(astraldateHolidays),
        onlinebackselectedSlot: backselectedSlot,
        onlinebackselectedDate: backselectedDate
    });
    next();
});

server.get('AstralOfflinePage', function (req, res, next) {
    var selectedoption = req.querystring.selectedoption || req.httpParameterMap.selectedoption.stringValue || req.querystring.astralService || req.httpParameterMap.astralService.stringValue;
    var astrostaffid = req.querystring.staffid || req.httpParameterMap.staffid.stringValue || '';
    var astralbackselectedDate = req.querystring.selectedDate || req.httpParameterMap.selectedDate.stringValue || '';
    var astralbackselectedSlot = req.querystring.selectedSlot || req.httpParameterMap.selectedSlot.stringValue || '';
    var astralbackselectedStore = req.querystring.selectedStore || req.httpParameterMap.selectedStore.stringValue || '';
    var backselectedSlot = req.querystring.backselectedSlot || req.httpParameterMap.backselectedSlot.stringValue || '';
    var backselectedDate = req.querystring.backselectedDate || req.httpParameterMap.backselectedDate.stringValue || '';
    var backselectedStore = req.querystring.backselectedStore || req.httpParameterMap.backselectedStore.stringValue || '';
    var tokenCreated;
    var astraldateHolidays = {};
    var getAllAstroShowroomList = [];
    var SalesCloudAstroServiceResult;
    var astroShowroomHolidays = {};
    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    astraldateHolidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);
    if (astrostaffid) {
        SalesCloudAstroServiceResult = createLeadHelper.getAstrologerShowroomList(tokenCreated, astrostaffid);
    }
    if (SalesCloudAstroServiceResult && SalesCloudAstroServiceResult.success) {
        getAllAstroShowroomList = createLeadHelper.getAstroShowRoomDetails(SalesCloudAstroServiceResult);
    }
    if (astrostaffid && getAllAstroShowroomList.length > 0) {
        astroShowroomHolidays = createLeadHelper.getAstrologerShowRoomHolidaysList(tokenCreated, getAllAstroShowroomList, astrostaffid);
    }
    var storeHolidayArray = storeHoliday.getStoreHolidayArrayForISML(astroShowroomHolidays);
    var astrologerType = preferenceHelper.getCustomPreference('astrologerType') || 'Astro';
    var offlinestoresorted = storeHelper.getSortedStores(astrologerType);
    res.render('astralAppointments/Astralofflinepage', {
        storeData: getAllAstroShowroomList,
        selectedoption: selectedoption,
        SalesCloudAstroServiceResult: SalesCloudAstroServiceResult,
        storeHolidayData: storeHolidayArray,
        astrostaffid: astrostaffid,
        offlinestoresorted: offlinestoresorted,
        astraldateHolidays: JSON.stringify(astraldateHolidays),
        astralbackselectedDate: astralbackselectedDate,
        astralbackselectedSlot: astralbackselectedSlot,
        astralbackselectedStore: astralbackselectedStore,
        offlinebackselectedStore: backselectedStore,
        offlinebackselectedDate: backselectedDate,
        offlinebackselectedSlot: backselectedSlot
    });
    next();
});

server.get('AstrologerPage', function (req, res, next) {
    res.render('astralAppointments/Astrologerpage');
    next();
});

server.get('AstrologerDetailsPage', function (req, res, next) {
    var tokenCreated;
    var offlineAstrologerServiceResult;
    var onlineAstrologerServiceResult;
    var selectedoption = req.querystring.astralService || req.httpParameterMap.astralService.stringValue || req.querystring.selectedoption || req.httpParameterMap.selectedoption.stringValue;
    var offSelectedStore = req.querystring.offSelectedStore || req.httpParameterMap.offSelectedStore.stringValue || req.querystring.backselectedStore || req.httpParameterMap.backselectedStore.stringValue || '';
    var offSelectedSlot = req.querystring.offSelectedSlot || req.httpParameterMap.offSelectedSlot.stringValue || req.querystring.backselectedSlot || req.httpParameterMap.backselectedSlot.stringValue || '';
    var offlineselectedDate = req.querystring.offlineselectedDate || req.httpParameterMap.offlineselectedDate.stringValue || req.querystring.backselectedDate || req.httpParameterMap.backselectedDate.stringValue || '';
    var astralbackselectedStaffId = req.querystring.selectedAstrologer || req.httpParameterMap.selectedAstrologer.stringValue || '';
    var offlinebackselectedstaffid = req.querystring.selectedAstrologer || req.httpParameterMap.selectedAstrologer.stringValue || '';
    var onlineselectedslot = req.querystring.onlineselectedslot || req.httpParameterMap.onlineselectedslot.stringValue || '';
    var onlineselecteddate = req.querystring.onlineselecteddate || req.httpParameterMap.onlineselecteddate.stringValue || '';
    var appointmentObj;
    var appointmentID = '';
    if (empty(appointmentID)) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    }
    var offlinedetails = {
        store: offSelectedStore,
        slot: offSelectedSlot,
        date: offlineselectedDate
    };

    var onlineDetails = {
        slot: onlineselectedslot,
        date: onlineselecteddate
    };

    var onlinedata = (onlineselectedslot && onlineselecteddate) ? onlineDetails : offlinedetails;
    var SalesCloudAstrologerServiceResult = [];
    var SalesCloudAstroServiceResult;
    tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
    Transaction.wrap(function () {
        appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);

        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('AstralAppointmentDetails', appointmentID);
        }
        if (selectedoption && tokenCreated) {
            SalesCloudAstroServiceResult = createLeadHelper.createAstrologerLeadHelper(tokenCreated);
            if (selectedoption === 'astrologer' && SalesCloudAstroServiceResult && SalesCloudAstroServiceResult.astrologerData && SalesCloudAstroServiceResult.astrologerData[0].availableStaff.length > 0) {
                appointmentObj.custom.mode = 'Astrologer';
                createLeadHelper.storeAreaOfInterests(SalesCloudAstroServiceResult.astrologerData[0].availableStaff);
            }
        }
        if (offlinedetails && tokenCreated) {
            offlineAstrologerServiceResult = createLeadHelper.createOfflineAstrologerLeadHelper(tokenCreated, offlinedetails);
            if (selectedoption === 'offline' && offlineAstrologerServiceResult && offlineAstrologerServiceResult.astrologerData && offlineAstrologerServiceResult.astrologerData.availableStaff.length > 0) {
                appointmentObj.custom.mode = 'Offline';
                createLeadHelper.storeAreaOfInterests(offlineAstrologerServiceResult.astrologerData.availableStaff);
            }
        }
        if (onlineDetails && tokenCreated) {
            onlineAstrologerServiceResult = createLeadHelper.createOnlineAstrologerLeadHelper(tokenCreated, onlinedata);
            if (selectedoption === 'online' && onlineAstrologerServiceResult && onlineAstrologerServiceResult.astrologerData && onlineAstrologerServiceResult.astrologerData[0].availableStaff.length > 0) {
                appointmentObj.custom.mode = 'Online';
                createLeadHelper.storeAreaOfInterests(onlineAstrologerServiceResult.astrologerData[0].availableStaff);
            }
        }
    });
    if (SalesCloudAstroServiceResult && SalesCloudAstroServiceResult.success) {
        SalesCloudAstrologerServiceResult = SalesCloudAstroServiceResult.astrologerData;
        res.render('astralAppointments/astrologerDetailspage', {
            selectedoption: selectedoption,
            astrologerData: SalesCloudAstrologerServiceResult,
            offlinedetails: offlinedetails,
            onlineDetails: onlineDetails,
            offlineAstrologerServiceResult: offlineAstrologerServiceResult,
            onlineAstrologerServiceResult: onlineAstrologerServiceResult,
            selectedStaffId: astralbackselectedStaffId || offlinebackselectedstaffid
        });
    }
    next();
});

/**
 * Fetches astrologer showroom details and holidays
 * and renders the Astral offline appointment page.
 *
 * @name AstralFormDetails
 * @param {dw.system.Request} req - Request object
 * @param {dw.system.Response} res - Response object
 * @param {Function} next - Middleware callback
 * @returns {void}
 */
server.get('AstralFormDetails', function (req, res, next) {
    var selectedoption = req.querystring.selectedoption || req.httpParameterMap.selectedoption.stringValue;
    var staffid = req.querystring.staffid || req.httpParameterMap.staffid.stringValue || '';
    var Salutation = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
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

    var astralregisterForm = server.forms.getForm('astralregisterForm');
    res.render('astralAppointments/astralFormDetails', {
        astralregisterForm: astralregisterForm,
        selectedoption: selectedoption,
        staffid: staffid,
        Salutation: Salutation,
        customerData: customerData
    });
    next();
});

/**
 * StoreAstralFormData endpoint - Handles appointment form submission
 */
server.post('StoreAstralFormData', function (req, res, next) {
    var formData = req.form;

    var appointmentData = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        dateofbirth: formData.dateofbirth || '',
        timeofbirth: formData.timeofbirth || '',
        placeofbirth: formData.placeofbirth || '',
        uploadFileBase64: formData.uploadFileBase64 || '',
        optionattribute: formData.optionattribute || '',
        selectedoption: formData.selectedoption || '',
        Salutation: formData.Salutation,
        countryCode: formData.countryCode,
        selectedSlot: formData.selectedSlot,
        selectedDate: formData.selectedDate,
        slectedStaffid: formData.slectedStaffid,
        slectedShowroomID: formData.slectedShowroomID,
        selectedStaffName: formData.selectedStaffName,
        storeName: formData.storeName,
        storeAddress: formData.storeAddress
    };

    var appointmentObj;

    var appointmentID;

    if (!appointmentID) {
        var customerNo = '';
        if (req.currentCustomer.profile && req.currentCustomer.profile.customerNo) {
            customerNo = req.currentCustomer.profile.customerNo;
        } else {
            customerNo = 'GUEST';
        }
        appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    } else {
        appointmentID = formData.appointmentID;
    }

    Transaction.wrap(function () {
        appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);

        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('AstralAppointmentDetails', appointmentID);
        }
        appointmentObj.custom.firstName = appointmentData.firstName || '';
        appointmentObj.custom.lastName = appointmentData.lastName || '';
        appointmentObj.custom.email = appointmentData.email || '';
        appointmentObj.custom.phone = appointmentData.phone || '';
        appointmentObj.custom.dateofbirth = appointmentData.dateofbirth || '';
        appointmentObj.custom.timeofbirth = appointmentData.timeofbirth || '';
        appointmentObj.custom.placeofbirth = appointmentData.placeofbirth || '';
        appointmentObj.custom.toupload = appointmentData.uploadFileBase64 || '';
        appointmentObj.custom.optionattribute = appointmentData.optionattribute || '';
        appointmentObj.custom.selectedoption = appointmentData.selectedoption || '';
        appointmentObj.custom.slectedShowroomID = appointmentData.slectedShowroomID || '';
        appointmentObj.custom.slectedStaffid = appointmentData.slectedStaffid || '';
        appointmentObj.custom.selectedDate = appointmentData.selectedDate || '';
        appointmentObj.custom.selectedSlot = appointmentData.selectedSlot || '';
        appointmentObj.custom.countryCode = (appointmentData.countryCode || '').trim();
        appointmentObj.custom.Salutation = appointmentData.Salutation || '';
        appointmentObj.custom.selectedAstrologerName = appointmentData.selectedStaffName || '';
        appointmentObj.custom.storeName = appointmentData.storeName || '';
        appointmentObj.custom.storeAddress = appointmentData.storeAddress || '';
    });

    res.json({
        success: true,
        message: 'Appointment saved successfully',
        appointmentID: appointmentID,
        redirectUrl: URLUtils.url('AstralAppointment-AstralCustomerFocusedPage').toString()
    });

    return next();
});

/**
 * SaveUploadedFile endpoint - Saves uploaded file immediately to custom object
 */
server.post('SaveUploadedFile', function (req, res, next) {
    var Logger = require('dw/system/Logger');
    var customer = req.currentCustomer;
    var result = {
        success: false,
        message: Resource.msg('error.profile.image.upload', 'account', null)
    };

    var customerNo = '';
    if (customer.profile && customer.profile.customerNo) {
        customerNo = customer.profile.customerNo;
    } else {
        customerNo = 'GUEST';
    }
    var appointmentID = 'CKC-' + customerNo + '-CKC-CUSTOMER';
    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');

    try {
        var uploadResult = fileUploadHelper.uploadToCustomerLibrary(req, customerNo, 'astral_images', 'astroImage');

        if (uploadResult.success) {
            var astralImageJobID = preferenceHelper.getCustomPreference('astralImageJobID');

            if (astralImageJobID) {
                var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper.js');
                ocapiHelper.executeOcapiJob({
                    jobId: astralImageJobID,
                    parameters: {}
                });
            }

            // URL points to Public Static Content (served from Shared Library)
            var imageUrl = fileUploadHelper.getLibraryWebDavUrl(req.host, customerNo, 'astral_images', uploadResult.fileName);

            // Save to custom object
            Transaction.wrap(function () {
                var appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);

                if (!appointmentObj) {
                    appointmentObj = CustomObjectMgr.createCustomObject('AstralAppointmentDetails', appointmentID);
                }
                appointmentObj.custom.toupload = imageUrl;
                appointmentObj.custom.uploadFileName = uploadResult.fileName;
            });

            result.success = true;
            result.message = Resource.msg('text.profile.image.success', 'account', null);
            result.imageUrl = imageUrl;
            result.fileName = uploadResult.fileName;
        } else if (!result.message) {
            result.message = Resource.msg('error.profile.image.upload.nofile', 'account', null);
        }
    } catch (e) {
        Logger.error('Astral image upload failed for customer {0}: {1}\nStack: {2}', customerNo, e.message, e.stack);
        result.message = Resource.msg('error.profile.image.upload.error', 'account', null);
    }

    res.json(result);
    return next();
});

server.get('AstralCustomerFocusedPage', function (req, res, next) {
    var appointmentID = req.querystring.appointmentID || req.httpParameterMap.appointmentID.stringValue;
    var staffID = '';
    try {
        if (appointmentID) {
            var appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);
            if (appointmentObj) {
                staffID = appointmentObj.custom.slectedStaffid || '';
            }
        }
    } catch (e) {
        staffID = '';
    }
    var sessionAreaOfInterests = [];
    var basePrice = '';
    try {
        var byStaffRaw = session && session.custom && session.custom.salesCloudAstroAreaOfInterestsByStaff;
        var byStaff = byStaffRaw ? (typeof byStaffRaw === 'string' ? JSON.parse(byStaffRaw) : byStaffRaw) : [];//eslint-disable-line
        if (Array.isArray(byStaff) && staffID) {
            var staffEntry = byStaff.find(function (s) {
                return s && String(s.staffId || '').trim() === String(staffID || '').trim();
            });
            if (staffEntry && Array.isArray(staffEntry.areaOfInterests)) {
                sessionAreaOfInterests = staffEntry.areaOfInterests;
                basePrice = staffEntry.basePrice;
            }
        }
    } catch (e) {
        sessionAreaOfInterests = [];
    }
    session.custom.filteredAreaOfInterests = JSON.stringify(sessionAreaOfInterests);
    session.custom.filteredbasePrice = JSON.stringify(basePrice);
    res.render('astralAppointments/astralCustomerfocusedpage', {
        appointmentID: appointmentID,
        staffID: staffID,
        sessionAreaOfInterests: sessionAreaOfInterests,
        basePrice: basePrice
    });
    return next();
});

server.post('Payment', function (req, res, next) {
    var formData = req.form;
    var appointmentID;
    var storeDetails;
    var totalAmount = formData.totalAmount ? formData.totalAmount : 0;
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
        var tempBasket;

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
        var astralProductID = preferenceHelper.getCustomPreference('astralProductId') || 'astralProduct';
        var product = ProductMgr.getProduct(astralProductID); // site preference can be used here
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
        lineItem.setPriceValue(Number(totalAmount) || 0);
        lineItem.custom.isServiceBasedOrder = true;
        lineItem.custom.serviceType = 'Astraloger';
        lineItem.custom.itemType = 'Appointment';
        lineItem.custom.entity = product.custom.entity || 'CKCJ';
        lineItem.custom.serviceDetails = JSON.stringify({
            totalAmount: totalAmount,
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

        storeDetails = storeHelper.getSortedStores();
        var defaultstore = storeDetails && storeDetails.length > 0 ? storeDetails[0].storeData.ID : null;
        var appointmentObjBefore = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);
        var selectedShowroomID = appointmentObjBefore && appointmentObjBefore.custom && appointmentObjBefore.custom.slectedShowroomID ? appointmentObjBefore.custom.slectedShowroomID : '';
        if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
            var profile = req.currentCustomer.raw.profile;
            customerData.firstName = profile.firstName || '';
            customerData.lastName = profile.lastName || '';
            customerData.email = profile.email || '';
            customerData.phone = profile.phoneHome || '';
            customerData.customerTitle = profile.custom.customerTitle.displayValue || profile.custom.customerTitle;
            customerData.gender = profile.gender && profile.gender.displayValue ? profile.gender.displayValue : '';
            customerData.country = profile.custom && profile.custom.customerCountry ? profile.custom.customerCountry : '';
            customerData.storeid = selectedShowroomID || defaultstore;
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
            tempBasket.createPaymentInstrument('RAZORPAY', new Money(Number(totalAmount), tempBasket.currencyCode));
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

        // Mark terms as accepted for Razorpay validation
        session.custom.termsAccepted = true;
        var grandTotalFormatted;
        var netAmount;
        var gstAmount;
        if (tempBasket) {
            var totalGrossPrice = tempBasket.totalGrossPrice;
            var roundedMoney = (totalGrossPrice && totalGrossPrice.value > 0)
                ? productPriceHelpersLocal.roundToNearest10(totalGrossPrice)
                : new dw.value.Money(0, tempBasket.currencyCode);

            grandTotalFormatted = moneyHelpers.formatMoney(roundedMoney);
            netAmount = moneyHelpers.formatMoney(tempBasket.totalNetPrice);
            gstAmount = moneyHelpers.formatMoney(tempBasket.totalTax);
        }
        res.json({
            success: true,
            netAmount: netAmount ? netAmount : '₹ 0.00', //eslint-disable-line
            grossAmount: grandTotalFormatted ? grandTotalFormatted : '₹ 0.00', //eslint-disable-line
            gstAmount: gstAmount ? gstAmount : '₹ 0.00' //eslint-disable-line
        });
    });
    next();
});

/**
 * SaveSelectedTags endpoint - Saves selected areas of importance to custom object
 */
server.post('ServicePayment', function (req, res, next) {
    var formData = req.form;
    var appointmentObj;
    var selectedTags = formData.selectedTags || '';
    var appointmentID = formData.appointmentID || '';
    var emailOption = formData.emailOption || false;
    var whatsappOption = formData.whatsappOption || false;
    var textmessage = formData.textmessage || false;
    Transaction.wrap(function () {
        appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);
        if (!appointmentObj) {
            appointmentObj = CustomObjectMgr.createCustomObject('AstralAppointmentDetails', appointmentID);
        }
        appointmentObj.custom.emailOption = emailOption === 'true' ? true : false; // eslint-disable-line
        appointmentObj.custom.whatsappOption = whatsappOption === 'true' ? true : false; // eslint-disable-line
        appointmentObj.custom.textmessage = textmessage === 'true' ? true : false; // eslint-disable-line
        appointmentObj.custom.selectedTags = selectedTags;
    });
    if (appointmentObj) {
        res.json({
            success: true
        });
    } else {
        res.json({
            success: false
        });
    }
    next();
});

server.get('CreateAstralogerOrderConfirmation', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var OrderMgr = require('dw/order/OrderMgr');
    var astralComfirmationPage = preferenceHelper.getCustomPreference('astralAppointmentComfirmationPage') || 'astralconfirmation';
    var orderId = req.querystring.orderID;
    var orderToken = req.querystring.orderToken;
    var order = OrderMgr.getOrder(orderId);
    var crmAttributes = {};
    var paymentInstrument;
    var tokenCreated;
    var astrologerServiceResult;
    var appointmentDetails = {};
    var erpCustomerId;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
        var profile = req.currentCustomer.raw.profile;
        erpCustomerId = profile.custom.erpCustomerId || '';
    }
    if (order) {
        Transaction.wrap(function () {
            var appointmentObj;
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
            order.custom.serviceType = 'Astraloger';
            order.custom.paymentMode = (order.paymentInstruments.length > 0 && order.paymentInstruments[0].getPaymentMethod()) ? order.paymentInstruments[0].getPaymentMethod() : '';
            appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', crmAttributes.appointmentID);
            var fileUpload = appointmentObj.custom && appointmentObj.custom.toupload ? appointmentObj.custom.toupload.split(',') : [];
            if (appointmentObj) {
                appointmentDetails = {
                    firstName: appointmentObj.custom.firstName || '',
                    lastName: appointmentObj.custom.lastName || '',
                    customerId: erpCustomerId,
                    email: appointmentObj.custom.email || '',
                    phone: appointmentObj.custom.phone || '',
                    salutation: appointmentObj.custom.Salutation || '',
                    countryCode: appointmentObj.custom.countryCode || '',
                    dateofbirth: appointmentObj.custom.dateofbirth || '',
                    timeofbirth: appointmentObj.custom.timeofbirth || '',
                    placeofbirth: appointmentObj.custom.placeofbirth || '',
                    optionattribute: appointmentObj.custom.optionattribute || '',
                    fileURL: fileUpload || [],
                    fileName: appointmentObj.custom.uploadFileName || '',
                    appointmentMode: appointmentObj.custom.mode || '',
                    appointmentDate: appointmentObj.custom.selectedDate || '',
                    selectedSlot: appointmentObj.custom.selectedSlot || '',
                    showroomId: appointmentObj.custom.slectedShowroomID || '',
                    slectedStaffid: appointmentObj.custom.slectedStaffid || '',
                    selectedStaffName: appointmentObj.custom.selectedAstrologerName || '',
                    selectedTags: appointmentObj.custom.selectedTags || '',
                    emailOption: appointmentObj.custom.emailOption,
                    whatsappOption: appointmentObj.custom.whatsappOption,
                    textmessage: appointmentObj.custom.textmessage
                };
            }
        });
        if (appointmentDetails) {
            tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
            astrologerServiceResult = createLeadHelper.createAstralAppointmentLead(tokenCreated, appointmentDetails, paymentInstrument, order);
        }
        var viewData = {
            order: {
                orderNumber: orderId
            }
        };
        orderHelpers.postOrderUpdate(viewData);
        if (astrologerServiceResult && astrologerServiceResult.success) {
            res.redirect(URLUtils.https('Page-Show', 'cid', astralComfirmationPage));
            return next();
        }
        res.redirect(URLUtils.https('Page-Show', 'cid', astralAppointmentMainPage, 'error', Resource.msg('error.order.confirmation', 'account', null)));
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

server.get('AstralConfirmationPage', function (req, res, next) {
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

    var appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);
    if (appointmentObj) {
        appointmentDetails = {
            appointmentDate: appointmentObj.custom.selectedDate || '',
            selectedSlot: appointmentObj.custom.selectedSlot || '',
            showroomId: appointmentObj.custom.slectedShowroomID || '',
            astrologerName: appointmentObj.custom.selectedAstrologerName || '',
            storeAddress: appointmentObj.custom.storeAddress || '',
            storeName: appointmentObj.custom.storeName || '',
            selectedoption: appointmentObj.custom.selectedoption || ''
        };
        convertedDatepickerInput = storeHelper.convertDate(appointmentObj.custom.selectedDate) || '';
        res.render('astralAppointments/appointmentConfirmation', {
            appointmentDetails: appointmentDetails,
            convertedDatepickerInput: convertedDatepickerInput
        });
        Transaction.wrap(function () {
            CustomObjectMgr.remove(appointmentObj);
        });
    } else {
        res.json({
            success: false,
            message: Resource.msg('error.appointment.not.found', 'account', null),
            redirectUrl: URLUtils.url('Page-Show', 'cid', astralAppointmentMainPage).toString()
        });
    }
    next();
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

    var appointmentObj = CustomObjectMgr.getCustomObject('AstralAppointmentDetails', appointmentID);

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
