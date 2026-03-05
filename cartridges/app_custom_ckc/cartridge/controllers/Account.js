'use strict';

var server = require('server');
server.extend(module.superModule);
const loginHelper = require('*/cartridge/scripts/helpers/loginHelperForValidation');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var mergeCartHelper = require('*/cartridge/scripts/helpers/mergeCartHelper');
const csrfProtection = require('*/cartridge/scripts/middleware/csrf');
const sapHelper = require('*/cartridge/scripts/services/sapHelper');
const CustomerMgr = require('dw/customer/CustomerMgr');
const Transaction = require('dw/system/Transaction');
const Resource = require('dw/web/Resource');
const Status = require('dw/system/Status');
const Logger = require('dw/system/Logger');
var storeHelper = require('*/cartridge/scripts/helpers/storeHelpers.js');
const renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');
var loginPostActions = require('*/cartridge/scripts/cart/guestcustomer.js');
var URLUtils = require('dw/web/URLUtils');
var loyaltyClubPageHelper = require('*/cartridge/scripts/helpers/loyaltyClubPageHelper.js');
var Calendar = require('dw/util/Calendar');
var inspirationBoardHelper = require('*/cartridge/scripts/helpers/inspirationBoardHelper');
var StringUtils = require('dw/util/StringUtils');
var addressHelper = require('*/cartridge/scripts/helpers/addressHelpers');
var createLeadHelpers = require('*/cartridge/scripts/helpers/createLeadHelpers');
var customerAPIHelpers = require('*/cartridge/scripts/helpers/customerAPIHelpers');
var userLoggedIn = require('*/cartridge/scripts/middleware/userLoggedIn');
var lifeTimeBenefitHelper = require('*/cartridge/scripts/helpers/lifeTimeBenefitHelper');
var cacheHelper = require('*/cartridge/scripts/helpers/cacheHelper');
var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var orderHelpers = require('*/cartridge/scripts/order/orderHelpers');
var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
var ProductListMgr = require('dw/customer/ProductListMgr');
var newsLetterAPIHelper = require('*/cartridge/scripts/helpers/newsLetterAPIHelper');
var dashboardHelper = require('*/cartridge/scripts/helpers/dashboardHelper');
var StoreMgr = require('dw/catalog/StoreMgr');
var ServiceNameConfig = {
    pickupServiceName: preferenceHelper.getCustomPreference('pickupServiceName') || '',
    vintageServiceName: preferenceHelper.getCustomPreference('vintageServiceName') || '',
    JewelleryValuation: preferenceHelper.getCustomPreference('JewelleryValuation') || ''
};

/**
 * Checks if a customer exists by phone or email and sends the appropriate response.
 * @param {Object} options - Options object
 * @param {boolean} options.customerExistsByPhone - Whether customer exists by phone
 * @param {boolean} options.customerExistsByEmail - Whether customer exists by email
 * @param {string} options.email - The email address
 * @param {string} options.phone - The phone number
 * @returns {boolean} true if customer exists and response sent, false otherwise
 */
function handleCustomerExistsResponse(options) {
    var exists;
    if (options.customerExistsByPhone || options.customerExistsByEmail || options.serviceResponseForEmail || options.serviceResponseForMobile) {
        if ((options.customerExistsByPhone || options.serviceResponseForMobile) && (options.serviceResponseForEmail || options.customerExistsByEmail)) {
            exists = {
                error: Resource.msg('error.customer.exists', 'common', null),
                email: options.email,
                phone: options.phone
            };
        } else if (options.customerExistsByPhone || options.serviceResponseForMobile) {
            exists = {
                error: Resource.msg('error.customer.exists', 'common', null),
                phone: options.phone
            };
        } else {
            exists = {
                error: Resource.msg('error.customer.exists', 'common', null),
                email: options.email
            };
        }
    }
    return exists;
}

/**
 * Account-Header : The Account-Header endpoint is used as a remote include to include the login/account menu in the header
 * @name Base/Account-Header
 * @function
 * @memberof Account
 * @param {middleware} - server.middleware.include
 * @param {Function} - get
 */
server.append('Header', server.middleware.include, function (req, res, next) {
    var viewData = res.getViewData();
    var currentCustomer = req.currentCustomer.raw;
    var customerPhone = (currentCustomer.profile && (currentCustomer.profile.phoneMobile || currentCustomer.profile.phoneHome)) ? (currentCustomer.profile.phoneMobile || currentCustomer.profile.phoneHome) : '';

    var customerOBJ = {
        firstName: (currentCustomer.profile && currentCustomer.profile.firstName) ? currentCustomer.profile.firstName : '',
        lastName: (currentCustomer.profile && currentCustomer.profile.lastName) ? currentCustomer.profile.lastName : '',
        customerEmail: (currentCustomer.profile && currentCustomer.profile.email) ? currentCustomer.profile.email : '',
        customerPhone: customerPhone
    };
    viewData.currentCustomer = currentCustomer.profile;
    viewData.customer = customerOBJ;
    res.setViewData(viewData);
    next();
});

/**
 * Account-Show : The Account-Show endpoint renders the account page
 * @name Base/Account-Show
 * @function
 * @memberof Account
 */
server.append('Show', userLoggedIn.validateLoggedIn, function (req, res, next) {
    var BasketMgr = require('dw/order/BasketMgr');
    var viewData = res.getViewData();
    var activePage = req.querystring.page || 'dashboard';
    viewData.activePage = activePage;
    var customer = req.currentCustomer.raw;
    var erpCustomerId;
    var currentDate;

    // Handle My Inspiration Board page
    if (activePage === 'myinspirationboard') {
        viewData.inspirationImages = inspirationBoardHelper.handle('loadImages', { customer: customer });
        var fileNames = viewData.inspirationImages.map(function (img) { return img.id; }).join(',');
        Transaction.wrap(function () {
            customer.profile.custom.inspirationFileNames = fileNames;
        });
        viewData.existingFileNames = fileNames;
        viewData.customerName = (customer && customer.profile && customer.profile.firstName) ? customer.profile.firstName : 'My';
        viewData.customerNo = (customer && customer.profile && customer.profile.customerNo) ? customer.profile.customerNo : 'GuestUsers';
        viewData.maxImagesLimit = preferenceHelper.getCustomPreference('inspirationBoardMaxImages') || 15;
        viewData.currentImageCount = viewData.inspirationImages.length;
    }

    if (activePage === 'loyaltypoints') {
        erpCustomerId = req.currentCustomer.raw.profile.custom.erpCustomerId;
        var currentBasket = BasketMgr.getCurrentBasket();
        var loyaltyClubData = loyaltyClubPageHelper.getLoyaltyClubData(erpCustomerId, currentBasket);
        viewData.loyaltyClubData = loyaltyClubData;
        viewData.currentBasket = currentBasket;
        viewData.erpCustomerId = erpCustomerId;
    }

    if (activePage === 'inspectionbills') {
        var inspectionBillsHelper = require('*/cartridge/scripts/helpers/inspectionBillsHelper');
        var currentCustomer = req.currentCustomer.raw;

        // Check if customer is logged in and has ERP customer ID
        if (currentCustomer && currentCustomer.profile && currentCustomer.profile.custom.erpCustomerId) {
            var customerERPId = currentCustomer.profile.custom.erpCustomerId;

            // Get date range from site preference (in months)
            var inspectionBillsMonths = preferenceHelper.getCustomPreference('inspectionBillsDateRangeMonths') || 1;
            currentDate = new Date();
            var startDate = new Date();
            startDate.setMonth(currentDate.getMonth() - inspectionBillsMonths);

            // Fetch inspection bills data
            var inspectionBillsData = inspectionBillsHelper.getInspectionBillsData(
                customerERPId,
                startDate,
                currentDate
            );

            if (inspectionBillsData.success) {
                viewData.bills = inspectionBillsData.bills;
                viewData.totalCount = inspectionBillsData.bills.length;
                viewData.totalDueAmount = inspectionBillsData.totalDueAmount || 0;
                viewData.startDate = startDate;
                viewData.endDate = currentDate;
                viewData.customImgURL = URLUtils.staticURL(URLUtils.CONTEXT_LIBRARY, null, 'images/staticPages/inspection-img.jpg').toString();
            } else {
                viewData.billsError = inspectionBillsData.error || Resource.msg('error.inspection.bills.fetch', 'account', null);
            }
        } else {
            viewData.billsError = Resource.msg('error.inspection.bills.no.customer', 'account', null);
        }
    }
    if (activePage === 'appointments') {
        var CRMAuthCredentials = {
            crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
            crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
            crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
        };
        var appointmentService = require('*/cartridge/scripts/services/appointmentService');
        var appointmentFetchLogger = Logger.getLogger('appointmentFetch', 'appointmentFetch');
        var customerProfile = customer && customer.profile ? customer.profile : null;
        var customerEmail = customerProfile && customerProfile.email ? customerProfile.email : '';
        var customerPhone = customerProfile && customerProfile.phoneHome ? customerProfile.phoneHome : '';
        var sortedStores = storeHelper.getSortedStores();
        var tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        var holidays = productHelpers.getTryAtShowRoomHolidaysList(tokenCreated);

        appointmentFetchLogger.debug('Fetching appointments - email: {0}, phone: {1}', customerEmail, customerPhone);
        var appointmentsResult = { success: false, appointments: [], error: 'Unable to fetch appointments' };
        try {
            tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
            if (tokenCreated) {
                appointmentFetchLogger.debug('CRM auth token generated successfully');
                appointmentsResult = appointmentService.fetchCustomerAppointments(customerEmail, customerPhone, tokenCreated);
                appointmentFetchLogger.debug('Appointments fetch result - success: {0}, count: {1}', appointmentsResult.success, appointmentsResult.appointments ? appointmentsResult.appointments.length : 0);
            } else {
                tokenCreated = createLeadHelpers.generateCRMAuthToken(CRMAuthCredentials);
                appointmentFetchLogger.debug('CRM auth token generated successfully');
                appointmentsResult = appointmentService.fetchCustomerAppointments(customerEmail, customerPhone, tokenCreated);
                appointmentFetchLogger.debug('Appointments fetch result - success: {0}, count: {1}', appointmentsResult.success, appointmentsResult.appointments ? appointmentsResult.appointments.length : 0);
            }
        } catch (e) {
            appointmentFetchLogger.error('Exception while fetching appointments: {0}', e.message);
            appointmentsResult.error = 'An error occurred while fetching appointments.';
        }

        var customerAppointments = appointmentsResult.appointments || [];
        var uniqueServiceNames = [];
        var seenServiceNames = {};
        currentDate = new Date();
        currentDate.setHours(0, 0, 0, 0);
        for (var appointmentIndex = 0; appointmentIndex < customerAppointments.length; appointmentIndex++) {
            var appointment = customerAppointments[appointmentIndex];
            if (appointment.appointmentDate) {
                var dateParts = appointment.appointmentDate.split('-');
                if (dateParts.length === 3) {
                    appointment.formattedAppointmentDate = dateParts[2] + '/' + dateParts[1] + '/' + dateParts[0];
                    // Check if appointment date is in the past
                    var appointmentDate = new Date(dateParts[0], parseInt(dateParts[1], 10) - 1, dateParts[2]);
                    appointmentDate.setHours(0, 0, 0, 0);
                    appointment.isPastAppointment = appointmentDate < currentDate;

                    if (appointment.appointmentDate && appointment.appointmentStartTime) {
                        dashboardHelper.isAppointmentModificationAllowed(appointment);
                    }
                }
            }
            if (appointment.serviceName) {
                try {
                    appointment.customServiceName = String(appointment.serviceName).trim().replace(/\s+/g, '');
                } catch (e) {
                    appointment.customServiceName = appointment.serviceName;
                }

                if (!seenServiceNames[appointment.serviceName]) {
                    seenServiceNames[appointment.serviceName] = true;
                    uniqueServiceNames.push(appointment.serviceName);
                }
            }
            if (appointment.storeId) {
                try {
                    var store = StoreMgr.getStore(appointment.storeId);
                    appointment.storeName = store ? store.name : appointment.storeId;
                } catch (e) {
                    appointment.storeName = appointment.storeId;
                }
            }
        }
        viewData.appointments = customerAppointments;
        viewData.holidays = JSON.stringify(holidays);
        viewData.uniqueServiceNames = uniqueServiceNames;
        viewData.sortedStores = sortedStores;
        viewData.appointmentsError = appointmentsResult.error || null;
        viewData.appointmentsSuccess = appointmentsResult.success;
        viewData.customerEmail = customerEmail;
        viewData.customerPhone = customerPhone;
        viewData.ServiceNameConfig = ServiceNameConfig;
    }

    if (activePage === 'lifetimebenefits') {
        var erpId = customer && customer.profile && customer.profile.custom.erpCustomerId ? customer.profile.custom.erpCustomerId : '';
        var metalRates = lifeTimeBenefitHelper.getMetalRates();
        if (erpId) {
            var ckcjPayload = {
                erpCustomerId: erpId,
                sdt: '',
                edt: ''
            };
            var serviceResponseCKCJ = sapHelper.LifeTimeBenifitForCKCJ(ckcjPayload);
            var responseCKCJ = serviceResponseCKCJ.object[0] ? serviceResponseCKCJ.object[0].ltBill : [];
            var filteredResponseCKCJ = lifeTimeBenefitHelper.categorizeBills(responseCKCJ, false);

            var serviceResponseCKCS = sapHelper.LifeTimeBenifitForCKCS(ckcjPayload);
            var filteredResponseCKCS = lifeTimeBenefitHelper.categorizeBills(serviceResponseCKCS.object[0].ltBill, true);

            var finalResponse = lifeTimeBenefitHelper.mergeBills(filteredResponseCKCJ, filteredResponseCKCS);
            finalResponse.rppAmount = finalResponse.rpp.map(function (item) { return item.casBen + item.avgBen; }).reduce(function (acc, val) { return acc + val; }, 0);
            finalResponse.loyalAmount = finalResponse.loyal.map(function (item) { return item.loyal; }).reduce(function (acc, val) { return acc + val; }, 0);
            finalResponse.promotionsAmounnt = finalResponse.erpPromotion.map(function (item) { return item.promotion + item.flatDis; }).reduce(function (acc, val) { return acc + val; }, 0);
            finalResponse.myDayAmount = finalResponse.myday.map(function (item) { return item.myDay; }).reduce(function (acc, val) { return acc + val; }, 0);
            finalResponse.starClubAmount = finalResponse.star.map(function (item) { return item.loyal; }).reduce(function (acc, val) { return acc + val; }, 0);
            finalResponse.discountAmount = finalResponse.discount.map(function (item) { return item.zdvrDv; }).reduce(function (acc, val) { return acc + val; }, 0);
            finalResponse.totalAmount = finalResponse.rppAmount + finalResponse.loyalAmount + finalResponse.promotionsAmounnt + finalResponse.myDayAmount + finalResponse.starClubAmount + finalResponse.discountAmount;
            viewData.metalRates = metalRates;
            viewData.finalResponse = finalResponse;
        } else {
            viewData.metalRates = metalRates;
            viewData.finalResponse = null;
        }
    }

    if (activePage === 'manageregistry') {
        var registries = req.currentCustomer.raw.profile.custom.giftRegistryListUUIDs;
        var registryArray;
        if (registries) {
            registryArray = JSON.parse(registries);
        }

        var manageRegistryDetails = [];
        var totalProducts = 0;
        if (registryArray) {
            registryArray.forEach(function (registry) {
                var registrydetails = ProductListMgr.getProductList(registry);
                var creationDate = StringUtils.formatCalendar(new Calendar(new Date(registrydetails.creationDate)), 'dd/MM/yyyy');
                var date = creationDate.split('/');
                var validDate = new Date(date[2], date[1] - 1, date[0]);
                var validCalenderDate = new Calendar(validDate);
                validCalenderDate.add(Calendar.DATE, 30);
                var validFinalDate = StringUtils.formatCalendar(validCalenderDate, 'dd/MM/yyyy');
                var eventDate = StringUtils.formatCalendar(new Calendar(new Date(registrydetails.eventDate)), 'dd/MM/yyyy');
                var details = {
                    registryId: registrydetails.ID,
                    name: registrydetails.name,
                    occasion: registrydetails.eventType || '',
                    isPublic: registrydetails.isPublic(),
                    eventDate: eventDate || '',
                    showRegistryUrl: URLUtils.url('GiftRegistry-Show', 'registryId', registrydetails.ID, 'isRegistry', true) || '',
                    itemsCount: registrydetails.items.length || 0,
                    creationDate: creationDate,
                    validFinalDate: validFinalDate
                };
                manageRegistryDetails.push(details);
                totalProducts += registrydetails.items.length;
            });
        }
        viewData.manageRegistry = manageRegistryDetails;
        viewData.totalProducts = totalProducts;
    }

    if (activePage === 'manageregistryDetails') {
        var ProductMgr = require('dw/catalog/ProductMgr');
        var registryId = req.querystring.registryId;

        // Extract Registry ID if it's the new format
        if (registryId && registryId.indexOf('_') > -1) {
            var parts = registryId.split('_');
            if (parts.length >= 3) {
                registryId = parts[parts.length - 1];
            }
        }

        var registry = null;
        var eventDate;
        var createdOn;
        var validFinalDate;
        if (registryId) {
            registry = ProductListMgr.getProductList(registryId);
            eventDate = StringUtils.formatCalendar(new Calendar(new Date(registry.eventDate)), 'dd/MM/yyyy');
            createdOn = StringUtils.formatCalendar(new Calendar(new Date(registry.creationDate)), 'dd/MM/yyyy');
            var date = createdOn.split('/');
            var validDate = new Date(date[2], date[1] - 1, date[0]);
            var validCalenderDate = new Calendar(validDate);
            validCalenderDate.add(Calendar.DATE, 30);
            validFinalDate = StringUtils.formatCalendar(validCalenderDate, 'dd/MM/yyyy');
        }

        var products = [];
        if (registry.productItems) {
            for (let i = 0; i < registry.productItems.length; i++) {
                var product;
                var pid = registry.productItems[i].productID;
                var apiProduct = ProductMgr.getProduct(pid);
                if (apiProduct) {
                    var ProductModel = require('*/cartridge/models/giftProduct');
                    product = ProductModel(apiProduct);
                    product.formattedPrice = StringUtils.formatMoney(product.priceModel.price).split('.')[0];
                }
                products.push(product);
            }
        }

        viewData.registry = registry;
        viewData.registryId = registryId;
        viewData.validFinalDate = validFinalDate;
        viewData.eventDate = eventDate;
        viewData.createdOn = createdOn;
        viewData.products = products;
        viewData.symbol = session.currency.symbol;
    }

    if (activePage === 'dashboard') {
        var birthDay = customer.profile.birthday ? StringUtils.formatCalendar(new Calendar(new Date(customer.profile.birthday)), 'dd/MM/yyyy') : '';
        var birthMonth = birthDay.split('/')[1];
        var today = StringUtils.formatCalendar(new Calendar(new Date()), 'dd/MM/yyyy');
        var currentMonth = today.split('/')[1];
        if (birthMonth === currentMonth) {
            viewData.birthDate = true;
            viewData.customerName = customer.profile.firstName;
        } else {
            viewData.birthDate = false;
        }
        if (customer.profile.custom.erpCustomerId) {
            viewData.lifetimeBenefitsData = dashboardHelper.lifeTimeBenifits(customer.profile.custom.erpCustomerId);
        }
        viewData.loyaltyClubData = loyaltyClubPageHelper.getLoyaltyClubData(customer.profile.custom.erpCustomerId, BasketMgr.getCurrentBasket());
        viewData.openServiceAppointments = dashboardHelper.openServiceAppointments(customer.profile.custom.erpCustomerId);
        viewData.erpCustomerId = (customer && customer.profile && customer.profile.custom && customer.profile.custom.erpCustomerId) ? customer.profile.custom.erpCustomerId : null;
        viewData.openOrdersCount = dashboardHelper.getOpenOrdersCount(req.currentCustomer, req.locale.id);
        viewData.isCorporateCustomer = customer.profile.custom.recordType && customer.profile.custom.recordType.value === Resource.msg('register.corporate.selection', 'login', null);
    }

    if (activePage === 'orders') {
        var OrderMgr = require('dw/order/OrderMgr');
        var orderId = req.querystring.orderID;
        if (orderId) {
            var order = OrderMgr.getOrder(orderId);
            orderHelpers.postOrderUpdate(order);
        }
    }

    viewData.currentCustomerNo = req.currentCustomer && req.currentCustomer.raw.profile.customerNo ? req.currentCustomer.raw.profile.customerNo : null;
    res.setViewData(viewData);
    next();
});

/**
 * Upload inspiration board image
 *
 * Accepts a multipart file upload and stores the file under the customer's gallery directory.
 * Enforces allowed extensions/content-type via `inspirationBoardHelper` and validates size/count via site preferences.
 *
 * @name Account-UploadInspirationImage
 * @function
 * @memberof Account
 */
server.post('UploadInspirationImage', function (req, res, next) {
    var File = require('dw/io/File');
    var logger = Logger.getLogger('Account', 'InspirationImage');

    try {
        var customer = req.currentCustomer.raw;
        var guestId = preferenceHelper.getCustomPreference('inspirationBoardGuestUserIdentifier') || 'GuestUsers';
        var customerNumber = (customer && customer.isAuthenticated() && customer.profile && customer.profile.customerNo) ? customer.profile.customerNo : guestId;
        var maxFileSizeBytes = (preferenceHelper.getCustomPreference('inspirationBoardMaxFileSizeKB') || 5120) * 1024;
        var maxImagesLimit = preferenceHelper.getCustomPreference('inspirationBoardMaxImages') || 15;

        logger.info('Upload request - Customer: {0}', customerNumber);

        var currentImages = inspirationBoardHelper.handle('loadImages', { customer: customer });
        if (currentImages.length >= maxImagesLimit) {
            logger.warn('Upload failed - Max limit reached for customer: {0}', customerNumber);
            res.json({ success: false, error: Resource.msg('error.inspiration.max.limit', 'account', null) });
            return next();
        }

        var customerDir = new File(File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/Gallery/');

        if (!customerDir.exists()) {
            try {
                var jobResult = ocapiHelper.executeOcapiJob({
                    jobId: preferenceHelper.getCustomPreference('customerDirectoryJobID'),
                    parameters: {
                        customerNumber: customerNumber,
                        libraryFolders: 'Gallery'
                    }
                });

                if (!jobResult || !customerDir.exists()) {
                    logger.error('Directory creation failed for customer: {0}', customerNumber);
                    res.json({ success: false, error: Resource.msg('error.inspiration.directory.creation', 'account', null) });
                    return next();
                }
            } catch (e) {
                logger.error('Job execution failed: {0}', e.message);
                res.json({ success: false, error: Resource.msg('error.inspiration.directory.creation', 'account', null) });
                return next();
            }
        }

        var uploadedFiles = [];
        var timestamp = new Date().getTime();

        req.httpParameterMap.processMultipart(function (field, contentType, fileName) {
            if (!fileName) return null;

            var validation = inspirationBoardHelper.handle('validate', { fileName: fileName, contentType: contentType });
            if (!validation.valid) return null;

            var finalFileName = timestamp + '-' + fileName;
            var tempFile = new File(customerDir, finalFileName);
            uploadedFiles.push({ file: tempFile, name: finalFileName });
            return tempFile;
        });

        if (uploadedFiles.length === 0) {
            logger.error('No valid files uploaded for customer: {0}', customerNumber);
            res.json({ success: false, error: Resource.msg('error.inspiration.upload.failed', 'account', null) });
            return next();
        }

        logger.info('Processing {0} file(s) for customer: {1}', uploadedFiles.length, customerNumber);

        var invalidFiles = [];
        for (var i = 0; i < uploadedFiles.length; i++) {
            var fileSize = uploadedFiles[i].file.length();
            if (fileSize === 0 || fileSize > maxFileSizeBytes) {
                invalidFiles.push(uploadedFiles[i]);
            }
        }

        if (invalidFiles.length > 0) {
            logger.warn('Invalid file sizes detected - Removing {0} file(s) for customer: {1}', uploadedFiles.length, customerNumber);
            for (var j = 0; j < uploadedFiles.length; j++) {
                uploadedFiles[j].file.remove();
            }
            res.json({ success: false, error: Resource.msg('error.inspiration.file.size', 'account', null) });
            return next();
        }

        var uploadedFileNames = [];
        for (var k = 0; k < uploadedFiles.length; k++) {
            uploadedFileNames.push(uploadedFiles[k].name);
        }

        Transaction.wrap(function () {
            var existingFileNames = customer.profile.custom.inspirationFileNames || '';
            var newFileNames = uploadedFileNames.join(',');
            customer.profile.custom.inspirationFileNames = existingFileNames ? existingFileNames + ',' + newFileNames : newFileNames;
        });

        logger.info('Upload successful - {0} file(s) uploaded for customer: {1}', uploadedFiles.length, customerNumber);
        res.json({ success: true });
    } catch (e) {
        logger.error('Upload error: {0}', e.message);
        res.json({ success: false, error: Resource.msg('error.inspiration.upload.failed', 'account', null) });
    }

    return next();
});

/**
 * Delete inspiration board image
 *
 * Deletes a previously uploaded file from the customer's gallery directory.
 *
 * @name Account-DeleteInspirationImage
 * @function
 * @memberof Account
 */
server.post('DeleteInspirationImage', function (req, res, next) {
    var logger = Logger.getLogger('Account', 'DeleteInspirationImage');
    var fileName = req.form.fileName;

    if (!fileName) {
        res.json({ success: false, error: 'No filename provided' });
        return next();
    }

    try {
        var customer = req.currentCustomer.raw;
        var result = inspirationBoardHelper.handle('delete', { customer: customer, fileName: fileName });

        if (result.success) {
            Transaction.wrap(function () {
                var existingFileNames = customer.profile.custom.inspirationFileNames || '';
                var fileNamesArray = existingFileNames.split(',').filter(function (name) {
                    return name && name !== fileName;
                });
                customer.profile.custom.inspirationFileNames = fileNamesArray.join(',');
            });
        }

        res.json(result);
    } catch (e) {
        var errorMessage = e instanceof Error ? e.message : String(e);
        logger.error('Error: {0}', errorMessage);
        res.json({ success: false, error: errorMessage });
    }

    return next();
});

server.replace(
    'Login',
    server.middleware.https,
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
        var accountHelpers = require('*/cartridge/scripts/helpers/accountHelpers');
        var emailHelpers = require('*/cartridge/scripts/helpers/emailHelpers');
        var hooksHelper = require('*/cartridge/scripts/helpers/hooks');
        var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

        var mergedProducts;
        var cid = req.form.cid;
        var rpp = req.form.rrplanding;
        var getLoyaltyEnrolmentStatus = req.form.getLoyaltyEnrolmentStatus;
        var email = req.form.email;
        var phone = req.form.phone;
        var password = req.form.password;
        var pid = req.form.wishlistpid;
        var redirectUrl = URLUtils.url('Checkout-Begin').toString();
        var buyNowFlow = req.form.buynow || false;

        var config = {
            qty: 1,
            optionId: null,
            optionValue: null,
            req: req,
            type: 10
        };
        var rememberMe = req.form.rememberMe ? (!!req.form.rememberMe) : false;
        var otp = req.form.otp ? req.form.otp : '';
        var resJson = {};
        var otpValidation;
        var isLoyaltyProgramEnrolled;
        var customer;
        if (phone) {
            var customerProfile = CustomerMgr.searchProfile('phoneHome = {0}', phone);
            customer = CustomerMgr.getCustomerByLogin(customerProfile.email);
        } else {
            customer = CustomerMgr.getCustomerByLogin(email);
        }

        // Traditional login with email and password
        if (email && password) {
            var isPasswordResetRequiredForImportedCustomer = customer && customer.profile && customer.profile.custom.isPasswordResetRequiredForImportedCustomer && customer.profile.custom.isPasswordResetRequiredForImportedCustomer === true;
            if (isPasswordResetRequiredForImportedCustomer) {
                res.json({
                    error: Resource.msg('error.label.unable.to.login', 'login', null),
                    isImportedCustomer: true
                });
                return next();
            }
            var customerLoginResult = accountHelpers.loginCustomer(email, password, rememberMe);
            if (customerLoginResult.error) {
                if (customerLoginResult.status === 'ERROR_CUSTOMER_LOCKED') {
                    var context = {
                        customer: CustomerMgr.getCustomerByLogin(email) || null
                    };

                    var emailObj = {
                        to: email,
                        subject: Resource.msg('subject.account.locked.email', 'login', null),
                        from: preferenceHelper.getCustomPreference('customerServiceEmail') || 'no-reply@testorganization.com',
                        type: emailHelpers.emailTypes.accountLocked
                    };

                    hooksHelper('app.customer.email', 'sendEmail', [emailObj, 'account/accountLockedEmail', context], function () { });
                }

                res.json({
                    error: [customerLoginResult.errorMessage || Resource.msg('error.message.login.form', 'login', null)]
                });

                return next();
            }

            if (customerLoginResult.authenticatedCustomer) {
                res.setViewData({ authenticatedCustomer: customerLoginResult.authenticatedCustomer });
                loginPostActions.addGuestWishlistAfterLogin(customerLoginResult.authenticatedCustomer, pid, config);
                // changes for mergedProducts
                mergedProducts = mergeCartHelper.mergeBasket(buyNowFlow);
                resJson.mergedProducts = mergedProducts;
                let currentBasket = dw.order.BasketMgr.getCurrentBasket();
                if (currentBasket) {
                    productPriceHelpers.removeAllAppliedBenefits(currentBasket);
                }
                if (customer.profile.custom && customer.profile.custom.isLoyaltyProgramEnrolled) {
                    isLoyaltyProgramEnrolled = true;
                } else {
                    isLoyaltyProgramEnrolled = false;
                }
                res.json({
                    success: true,
                    redirectUrl: redirectUrl,
                    resJson: resJson,
                    cid: cid,
                    rpp: rpp,
                    getLoyaltyEnrolmentStatus: getLoyaltyEnrolmentStatus,
                    isLoyaltyProgramEnrolled: isLoyaltyProgramEnrolled
                });

                req.session.privacyCache.set('args', null);
            }
        } else if (otp && email) {
            // OTP-based login with email
            otpValidation = OTPHelper.validateAndProcessOTP({
                otp: otp,
                email: email,
                context: 'login'
            });

            if (otpValidation.success) {
                var loginValidationForEmail = loginHelper.otpValidationForEmail(email);
                if (loginValidationForEmail && loginValidationForEmail.success) {
                    loginPostActions.addGuestWishlistAfterLogin(loginValidationForEmail.customerdetails.customer, pid, config);
                    // changes for mergedProducts
                    mergedProducts = mergeCartHelper.mergeBasket(buyNowFlow);

                    resJson.mergedProducts = mergedProducts;
                    let currentBasket = dw.order.BasketMgr.getCurrentBasket();
                    if (currentBasket) {
                        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
                    }
                    if (customer.profile.custom && customer.profile.custom.isLoyaltyProgramEnrolled) {
                        isLoyaltyProgramEnrolled = true;
                    } else {
                        isLoyaltyProgramEnrolled = false;
                    }
                }
                res.json({
                    loginValidationForEmail: loginValidationForEmail,
                    resJson: resJson,
                    redirectUrl: redirectUrl,
                    cid: cid,
                    getLoyaltyEnrolmentStatus: getLoyaltyEnrolmentStatus,
                    isLoyaltyProgramEnrolled: isLoyaltyProgramEnrolled
                });
            } else {
                res.json({ error: [otpValidation.error || Resource.msg('Entered Otp Is Invalid', 'common', null)] });
            }
            return next();
        } else if (otp && phone) {
            // OTP-based login with phone
            otpValidation = OTPHelper.validateAndProcessOTP({
                otp: otp,
                phone: phone,
                context: 'login'
            });

            if (otpValidation.success) {
                var loginValidationForPhone = loginHelper.otpValidationForPhone(phone);
                if (loginValidationForPhone && loginValidationForPhone.success) {
                    loginPostActions.addGuestWishlistAfterLogin(loginValidationForPhone.customerdetails.customer, pid, config);
                    // changes for mergedProducts
                    mergedProducts = mergeCartHelper.mergeBasket(buyNowFlow);
                    resJson.mergedProducts = mergedProducts;
                    let currentBasket = dw.order.BasketMgr.getCurrentBasket();
                    if (currentBasket) {
                        productPriceHelpers.removeAllAppliedBenefits(currentBasket);
                    }
                    if (customer.profile.custom && customer.profile.custom.isLoyaltyProgramEnrolled) {
                        isLoyaltyProgramEnrolled = true;
                    } else {
                        isLoyaltyProgramEnrolled = false;
                    }
                }
                res.json({
                    loginValidationForPhone: loginValidationForPhone,
                    resJson: resJson,
                    redirectUrl: redirectUrl,
                    cid: cid,
                    getLoyaltyEnrolmentStatus: getLoyaltyEnrolmentStatus,
                    isLoyaltyProgramEnrolled: isLoyaltyProgramEnrolled
                });
            } else {
                res.json({ error: [otpValidation.error || Resource.msg('Entered Otp Is Invalid', 'common', null)] });
            }
            return next();
        } else {
            res.json({ error: [Resource.msg('error.message.login.form', 'login', null)] });
        }
        return next();
    }
);

server.get('CustomerTitle', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var customerTitle = (customer && customer.profile && customer.profile.custom && customer.profile.custom.customerTitle && customer.profile.custom.customerTitle.displayValue) || '';

    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;

    res.render('account/customerTitle', {
        salutationOptions: salutationOptions,
        customerTitle: customerTitle
    });
    next();
});

server.get('CountryList', function (req, res, next) {
    var parsedCountries = preferenceHelper.getCustomPreference('countrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('countrySelectorConfig')) : '';
    res.render('account/countryList', {
        parsedCountries: parsedCountries
    });
    next();
});

server.get('IndividualRegister', function (req, res, next) {
    var form = server.forms.getForm('ckcRegisterForm');
    var genderOptions;
    var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
    if (genderPreference) {
        genderOptions = Object.values(genderPreference);
    }
    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
    var countryValues = preferenceHelper.getCustomPreference('countrySelectorConfig');
    var parsedCountries = countryValues ? JSON.parse(countryValues) : '';
    form.clear();
    res.render('account/ckcRegisterForm', {
        form: form,
        genderOptions: genderOptions,
        parsedCountries: parsedCountries,
        salutationOptions: salutationOptions
    });
    next();
});

server.post(
    'VerifyDetails',
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
        var form = server.forms.getForm('ckcRegisterForm');
        var email = form.ckcCustomer.email.htmlValue.toLowerCase();
        var phone = form.ckcCustomer.phone.htmlValue;
        var phoneDialingCode = '91';
        var customerPayLoad = { email: email, phone: phone };

        var serviceResponse = sapHelper.checkCustomer(customerPayLoad);
        if (!serviceResponse.object) {
            Logger.error('SAP checkCustomer failed: {0}', serviceResponse);
        }

        var customerExistsByPhone = CustomerMgr.searchProfile('phoneHome = {0}', phone);
        var customerExistsByEmail = CustomerMgr.searchProfile('email = {0}', email);

        var options = {
            customerExistsByPhone: customerExistsByPhone,
            customerExistsByEmail: customerExistsByEmail,
            email: email,
            phone: phone,
            serviceResponseForEmail: serviceResponse.object[0].emailExist !== 'False',
            serviceResponseForMobile: serviceResponse.object[0].mobileExist !== 'False'
        };
        var customerExisted = handleCustomerExistsResponse(options);

        if (!empty(customerExisted)) {
            res.json(customerExisted);
            return next();
        }

        if (!form.valid) {
            res.render('account/ckcRegisterForm', { form: form });
        } else {
            // Get customer name from form
            var customerName = form.ckcCustomer.firstname.htmlValue;
            if (form.ckcCustomer.lastname.htmlValue) {
                customerName += ' ' + form.ckcCustomer.lastname.htmlValue;
            }

            // Use centralized OTP handler
            var otpResult = OTPHelper.handleOTPRequest({
                phone: phone,
                email: email,
                phoneDialingCode: phoneDialingCode,
                customerName: customerName,
                context: 'registration'
            });

            if (!otpResult.success) {
                res.json({
                    error: otpResult.error || Resource.msg('error.otp.send.failed', 'common', null),
                    details: otpResult.details
                });
                return next();
            }

            var passwordForm = server.forms.getForm('ckcRegisterPassword');
            passwordForm.clear();
            res.render('account/ckcPasswordRegisterForm', { passwordForm: passwordForm });
            return next();
        }
        return next();
    }
);

server.post(
    'RegisterUser',
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
        var passwordForm = server.forms.getForm('ckcRegisterPassword');
        var registerForm = server.forms.getForm('ckcRegisterForm');
        var otp = req.form.otp;
        var pid = req.form.wishlistpid;
        var genderKey;
        var cid = req.form.cid;

        var config = {
            qty: 1,
            optionId: null,
            optionValue: null,
            req: req,
            type: 10
        };

        var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
        if (genderPreference) {
            genderKey = Object.keys(genderPreference).find(
                (key) => genderPreference[key] === registerForm.ckcCustomer.gender.htmlValue
            );
        }

        var dobParts = registerForm.ckcCustomer.dateofbirth.htmlValue.split('/');
        var day = parseInt(dobParts[0], 10);
        var month = parseInt(dobParts[1], 10);
        var year = parseInt(dobParts[2], 10);

        var calendar = new Calendar();
        calendar.set(year, month - 1, day);
        var parsedDate = calendar.getTime();

        var customerTypeValue = registerForm.ckcCustomer.country.htmlValue === Resource.msg('register.customer.domestic.country', 'login', null) ? Resource.msg('register.customer.type.domestic', 'login', null) : Resource.msg('register.customer.type.international', 'login', null);

        var registrationFormObj = {
            firstName: registerForm.ckcCustomer.firstname.htmlValue,
            lastName: registerForm.ckcCustomer.lastname.htmlValue,
            phone: registerForm.ckcCustomer.phone.htmlValue,
            email: registerForm.ckcCustomer.email.htmlValue ? registerForm.ckcCustomer.email.htmlValue.toLowerCase() : '',
            password: req.form.password,
            countryCode: req.form.countrycode,
            country: registerForm.ckcCustomer.country.htmlValue,
            dateofbirth: parsedDate,
            gender: genderKey,
            customerTypeValue: customerTypeValue,
            customerTitle: req.form.customerTitle
        };

        var GtCustRequest = {
            firstName: registrationFormObj.firstName,
            lastName: registrationFormObj.lastName,
            email: registrationFormObj.email,
            mobileCountryCode: registrationFormObj.countryCode,
            mobile: registrationFormObj.phone,
            gender: registrationFormObj.gender,
            country: registrationFormObj.country,
            dob: registrationFormObj.dateofbirth
        };

        // Validate OTP using centralized helper
        var otpValidation = OTPHelper.validateRegistrationOTP({
            otp: otp
        });

        if (otpValidation.valid) {
            var erpCustomerCreation = preferenceHelper.getCustomPreference('erpCustomerCreation');
            var serviceResponse;
            var custId;
            if (erpCustomerCreation) {
                serviceResponse = sapHelper.createCustomer(GtCustRequest);
                if (!serviceResponse.object) {
                    Logger.error(serviceResponse);
                } else if (serviceResponse && serviceResponse.object[0] && serviceResponse.object[0].custid) {
                    custId = serviceResponse.object[0].custid;
                }
            }
            if (passwordForm.valid && registerForm.valid && (!erpCustomerCreation || custId)) {
                var authenticatedCustomer;
                try {
                    Transaction.wrap(function () {
                        var newCustomer = CustomerMgr.createCustomer(registrationFormObj.email, registrationFormObj.password);
                        var authenticateCustomerResult = CustomerMgr.authenticateCustomer(registrationFormObj.email, registrationFormObj.password);
                        if (authenticateCustomerResult.status !== 'AUTH_OK') {
                            res.json({ error: Resource.msg('error.register.authentication.failed', 'common', null) });
                            return next();
                        }
                        authenticatedCustomer = CustomerMgr.loginCustomer(authenticateCustomerResult, false);
                        if (!authenticatedCustomer) {
                            res.json({ error: Resource.msg('error.register.unable.customer.login', 'common', null) });
                            return next();
                        }
                        var newCustomerProfile = newCustomer.getProfile();

                        newCustomerProfile.firstName = registrationFormObj.firstName;
                        newCustomerProfile.lastName = registrationFormObj.lastName;
                        newCustomerProfile.phoneHome = registrationFormObj.phone;
                        newCustomerProfile.gender = registrationFormObj.gender;
                        newCustomerProfile.birthday = registrationFormObj.dateofbirth;
                        newCustomerProfile.email = registrationFormObj.email ? registrationFormObj.email.toLowerCase() : '';
                        newCustomerProfile.custom.mobileDialingCode = registrationFormObj.countryCode;
                        newCustomerProfile.custom.customerCountry = registrationFormObj.country;
                        newCustomerProfile.custom.customerType = registrationFormObj.customerTypeValue;
                        newCustomerProfile.custom.recordType = Resource.msg('register.individual.selection', 'login', null);
                        newCustomerProfile.custom.customerRecordType = registrationFormObj.customerTypeValue === Resource.msg('register.customer.type.domestic', 'login', null) ? 'CKC1' : 'CKC2';
                        newCustomerProfile.custom.customerTitle = registrationFormObj.customerTitle;
                        if (erpCustomerCreation) {
                            newCustomerProfile.custom.erpCustomerId = custId;
                        }

                        return Status.OK;
                    });

                    // Execute OCAPI job to create customer directory
                    var customerDirectoryJobID = preferenceHelper.getCustomPreference('customerDirectoryJobID');
                    var ocapiHelperService = require('*/cartridge/scripts/helpers/ocapiHelper.js');

                    if (customerDirectoryJobID) {
                        var jobResult = ocapiHelperService.executeOcapiJob({
                            jobId: customerDirectoryJobID,
                            parameters: {
                                customerNumber: authenticatedCustomer.profile.customerNo
                            }
                        });

                        if (!jobResult) {
                            Logger.error('OCAPI job failed to create directory for customer: {0}', authenticatedCustomer.profile.customerNo);
                        }
                    } else {
                        Logger.error('customerDirectoryJobID preference not configured');
                    }

                    Transaction.wrap(function () {
                        authenticatedCustomer.profile.custom.isFolderCreated = true;
                    });

                    // Send all registration welcome notifications (Email, SMS, WhatsApp)
                    var registrationLogger = Logger.getLogger('RegistrationNotification', 'customRegistrationLog');
                    try {
                        var notificationIntegration = require('*/cartridge/scripts/helpers/notificationIntegration');
                        notificationIntegration.sendRegistrationNotifications(authenticatedCustomer);
                        registrationLogger.info('Registration welcome notifications completed');
                    } catch (notificationError) {
                        registrationLogger.error('FAILED to send registration notifications: {0}', notificationError.message);
                        registrationLogger.error('Stack trace: {0}', notificationError.stack);
                    }

                    loginPostActions.addGuestWishlistAfterLogin(authenticatedCustomer, pid, config);
                    OTPHelper.clearOTPSession();
                    passwordForm.clear();
                    registerForm.clear();
                    res.json({
                        registerd: true,
                        cid: cid
                    });
                    return next();
                } catch (error) {
                    Logger.error('error res-->', error);
                    res.json({ error: Resource.msg('error.registeration.technical', 'common', null) });
                    return next();
                }
            } else {
                if (erpCustomerCreation) {
                    res.json({ error: Resource.msg('error.registeration.technical', 'common', null) + serviceResponse });
                } else {
                    res.json({ error: Resource.msg('error.registeration.technical', 'common', null) });
                }
                return next();
            }
        } else {
            res.json({
                error: otpValidation.error || Resource.msg('error.registeration.technical', 'common', null),
                otp: otp
            });
        }
        return next();
    }
);

server.get('CorporateRegister', function (req, res, next) {
    var form = server.forms.getForm('ckcCorporateRegister');
    var genderOptions;
    form.clear();
    var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
    if (genderPreference) {
        genderOptions = Object.values(genderPreference);
    }
    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
    var parsedCountries = preferenceHelper.getCustomPreference('countrySelectorConfig') ? JSON.parse(preferenceHelper.getCustomPreference('countrySelectorConfig')) : '';
    res.render('account/ckcCorporateRegister', {
        form: form,
        genderOptions: genderOptions,
        parsedCountries: parsedCountries,
        salutationOptions: salutationOptions
    });
    next();
});

server.post(
    'CorporateVerifyDetails',
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
        var form = server.forms.getForm('ckcCorporateRegister');
        var phone = form.ckcCorporate.phone.htmlValue;
        var email = form.ckcCorporate.email.htmlValue;
        var phoneDialingCode = req.form.countrycode;
        var gstNumber = form.ckcCorporate.gstnnumber.htmlValue;

        var customerExistsByPhone = CustomerMgr.searchProfile('phoneHome = {0}', phone);
        var customerExistsByEmail = CustomerMgr.searchProfile('email = {0}', email);

        var customerPayLoad = { email: email, phone: phone };
        var serviceResponse = sapHelper.checkCustomer(customerPayLoad);
        if (!serviceResponse.object) {
            Logger.error(serviceResponse);
        }
        var GstPayload = { gstnumber: gstNumber };
        var checkGstNumber = sapHelper.checkGstNumber(GstPayload);

        var options = {
            customerExistsByPhone: customerExistsByPhone,
            customerExistsByEmail: customerExistsByEmail,
            email: email,
            phone: phone,
            serviceResponseForEmail: serviceResponse.object[0].emailExist !== 'False',
            serviceResponseForMobile: serviceResponse.object[0].mobileExist !== 'False'
        };
        var customerExisted = handleCustomerExistsResponse(options);

        if (!empty(customerExisted)) {
            res.json(customerExisted);
            return next();
        }

        if (!(checkGstNumber.object && checkGstNumber.object.data && checkGstNumber.object.data.basicDetails && checkGstNumber.object.data.basicDetails.gstin)) {
            res.json({ error: Resource.msg('register.error.gstn.exists.error', 'common', null) });
            return next();
        }

        if (!form.valid) {
            res.render('account/ckcCorporateRegister', { form: form });
        } else {
            // Get customer name from form
            var customerName = form.ckcCorporate.firstname.htmlValue;
            if (form.ckcCorporate.lastname.htmlValue) {
                customerName += ' ' + form.ckcCorporate.lastname.htmlValue;
            }
            // Use centralized OTP handler
            var otpResult = OTPHelper.handleOTPRequest({
                phone: phone,
                email: email,
                phoneDialingCode: phoneDialingCode,
                customerName: customerName,
                context: 'registration'
            });

            if (!otpResult.success) {
                res.json({
                    error: otpResult.error || Resource.msg('error.otp.send.failed', 'common', null),
                    details: otpResult.details
                });
                return next();
            }

            var passwordForm = server.forms.getForm('ckcRegisterPassword');
            res.render('account/ckcPasswordRegisterForm', { passwordForm: passwordForm });
        }
        return next();
    }
);

server.post(
    'CorporateRegisterUser',
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
        var passwordForm = server.forms.getForm('ckcRegisterPassword');
        var registerForm = server.forms.getForm('ckcCorporateRegister');
        var pid = req.form.wishlistpid;
        var genderKey;
        var cid = req.form.cid;

        var config = {
            qty: 1,
            optionId: null,
            optionValue: null,
            req: req,
            type: 10
        };

        var otp = req.form.otp;
        var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
        if (genderPreference) {
            genderKey = Object.keys(genderPreference).find(
                (key) => genderPreference[key] === registerForm.ckcCorporate.gender.htmlValue
            );
        }

        var customerTypeValue = registerForm.ckcCorporate.country.htmlValue === Resource.msg('register.customer.domestic.country', 'login', null) ? Resource.msg('register.customer.type.domestic', 'login', null) : Resource.msg('register.customer.type.international', 'login', null);

        var registrationFormObj = {
            firstName: registerForm.ckcCorporate.firstname.htmlValue,
            lastName: registerForm.ckcCorporate.lastname.htmlValue,
            phone: registerForm.ckcCorporate.phone.htmlValue,
            email: registerForm.ckcCorporate.email.htmlValue,
            password: req.form.password,
            passwordConfirm: passwordForm.ckcRegister.passwordconfirm.htmlValue,
            companyname: registerForm.ckcCorporate.companyname.htmlValue,
            gstnumber: registerForm.ckcCorporate.gstnnumber.htmlValue,
            countryCode: req.form.countrycode,
            country: registerForm.ckcCorporate.country.htmlValue,
            gender: genderKey,
            customerTypeValue: customerTypeValue,
            customerTitle: req.form.customerTitle
        };

        var GtCustRequest = {
            firstName: registrationFormObj.firstName,
            lastName: registrationFormObj.lastName,
            email: registrationFormObj.email,
            mobileCountryCode: registrationFormObj.countryCode,
            mobile: registrationFormObj.phone,
            gender: registrationFormObj.gender,
            country: registrationFormObj.country,
            dob: registrationFormObj.dateofbirth
        };

        // Validate OTP using centralized helper
        var otpValidation = OTPHelper.validateRegistrationOTP({
            otp: otp
        });

        if (otpValidation.valid) {
            var erpCustomerCreation = preferenceHelper.getCustomPreference('erpCustomerCreation');
            var serviceResponse;
            var custId;
            if (erpCustomerCreation) {
                serviceResponse = sapHelper.createCustomer(GtCustRequest);
                if (!serviceResponse.object) {
                    Logger.error(serviceResponse);
                } else if (serviceResponse && serviceResponse.object[0] && serviceResponse.object[0].custid) {
                    custId = serviceResponse.object[0].custid;
                }
            }

            if (passwordForm.valid && registerForm.valid && (!erpCustomerCreation || custId)) {
                var authenticatedCustomer;
                try {
                    Transaction.wrap(function () {
                        var newCustomer = CustomerMgr.createCustomer(registrationFormObj.email, registrationFormObj.password);
                        var authenticateCustomerResult = CustomerMgr.authenticateCustomer(registrationFormObj.email, registrationFormObj.password);
                        if (authenticateCustomerResult.status !== 'AUTH_OK') {
                            Logger.error(authenticateCustomerResult.status);
                            res.json({ error: Resource.msg('error.register.authentication.failed', 'common', null) });
                            return next();
                        }
                        authenticatedCustomer = CustomerMgr.loginCustomer(authenticateCustomerResult, false);
                        if (!authenticatedCustomer) {
                            Logger.error(authenticatedCustomer);
                            res.json({ error: Resource.msg('error.register.unable.customer.login', 'common', null) });
                            return next();
                        }
                        var newCustomerProfile = newCustomer.getProfile();

                        newCustomerProfile.firstName = registrationFormObj.firstName;
                        newCustomerProfile.lastName = registrationFormObj.lastName;
                        newCustomerProfile.phoneHome = registrationFormObj.phone;
                        newCustomerProfile.gender = registrationFormObj.gender;
                        newCustomerProfile.email = registrationFormObj.email ? registrationFormObj.email.toLowerCase() : '';
                        newCustomerProfile.custom.mobileDialingCode = registrationFormObj.countryCode;
                        newCustomerProfile.companyName = registrationFormObj.companyname;
                        newCustomerProfile.custom.gstnumber = registrationFormObj.gstnumber;
                        newCustomerProfile.custom.customerCountry = registrationFormObj.country;
                        newCustomerProfile.custom.customerType = registrationFormObj.customerTypeValue;
                        newCustomerProfile.custom.recordType = Resource.msg('register.corporate.selection', 'login', null);
                        newCustomerProfile.custom.customerRecordType = 'CKC3';
                        newCustomerProfile.custom.customerTitle = registrationFormObj.customerTitle;
                        if (erpCustomerCreation) {
                            newCustomerProfile.custom.erpCustomerId = custId;
                        }

                        return Status.OK;
                    });

                    // Execute OCAPI job to create customer directory
                    var customerDirectoryJobID = preferenceHelper.getCustomPreference('customerDirectoryJobID');
                    var ocapiHelperService = require('*/cartridge/scripts/helpers/ocapiHelper.js');

                    if (customerDirectoryJobID) {
                        var jobResult = ocapiHelperService.executeOcapiJob({
                            jobId: customerDirectoryJobID,
                            parameters: {
                                customerNumber: authenticatedCustomer.profile.customerNo
                            }
                        });

                        if (!jobResult) {
                            Logger.error('OCAPI job failed to create directory for customer: {0}', authenticatedCustomer.profile.customerNo);
                        }
                    } else {
                        Logger.error('customerDirectoryJobID preference not configured');
                    }

                    Transaction.wrap(function () {
                        authenticatedCustomer.profile.custom.isFolderCreated = true;
                    });

                    // Send all registration welcome notifications (Email, SMS, WhatsApp)
                    var registrationLogger = Logger.getLogger('RegistrationNotification', 'customRegistrationLog');
                    registrationLogger.info('======== ABOUT TO SEND CORPORATE REGISTRATION WELCOME NOTIFICATIONS ========');
                    registrationLogger.info('Corporate Customer Email: {0}', authenticatedCustomer.profile.email);
                    registrationLogger.info('Corporate Customer Name: {0} {1}', authenticatedCustomer.profile.firstName, authenticatedCustomer.profile.lastName);
                    try {
                        var notificationIntegration = require('*/cartridge/scripts/helpers/notificationIntegration');
                        notificationIntegration.sendRegistrationNotifications(authenticatedCustomer);
                        registrationLogger.info('======== Corporate registration welcome notifications completed ========');
                    } catch (notificationError) {
                        registrationLogger.error('======== FAILED to send corporate registration notifications: {0} ========', notificationError.message);
                        registrationLogger.error('Stack trace: {0}', notificationError.stack || 'No stack trace available');
                    }

                    loginPostActions.addGuestWishlistAfterLogin(authenticatedCustomer, pid, config);
                    OTPHelper.clearOTPSession();
                    passwordForm.clear();
                    registerForm.clear();
                    res.json({
                        registerd: true,
                        cid: cid
                    });
                    return next();
                } catch (error) {
                    Logger.error('error res-->', error);
                    res.json({ error: Resource.msg('error.register.technical.wrong', 'common', null) });
                    return next();
                }
            }
        } else {
            res.json({
                error: otpValidation.error || Resource.msg('error.registeration.technical', 'common', null),
                otp: otp
            });
        }
        return next();
    }
);

server.post('ResetVerifyMail', function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var email = req.form.login ? req.form.login.toLocaleLowerCase() : '';

    var customer = CustomerMgr.searchProfile('email = {0}', email);
    if (!customer) {
        res.json({ error: Resource.msg('label.reset.customer.exists.error', 'login', null) });
    } else {
        // Get phone and dialing code from customer profile for SMS/WhatsApp
        // searchProfile returns Profile object directly, not Customer
        var phone = customer.phoneHome;
        var phoneDialingCode = customer.custom.mobileDialingCode || '';

        // Get customer name from profile
        var customerName = customer.firstName || '';
        if (customer.lastName) {
            customerName += (customerName ? ' ' : '') + customer.lastName;
        }

        // Use centralized OTP handler for password reset with all channels
        var otpResult = OTPHelper.handleOTPRequest({
            email: email,
            phone: phone,
            phoneDialingCode: phoneDialingCode,
            customerName: customerName,
            context: 'reset'
        });

        if (!otpResult.success) {
            res.json({ error: otpResult.error || Resource.msg('error.otp.send.failed', 'login', null) });
        } else {
            res.json({ success: true });
        }
    }
    next();
});

server.post('VerifyOtp', function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var otp = req.form.otp;
    var email = req.form.email;

    var password = server.forms.getForm('resetPassword');
    password.clear();
    var html = renderTemplateHelper.getRenderedHtml(
        { password: password },
        'account/resetPasswordForm'
    );

    // Validate OTP using centralized helper
    var otpValidation = OTPHelper.validateAndProcessOTP({
        otp: otp,
        email: email,
        context: 'reset'
    });

    if (otpValidation.success) {
        res.json({
            sucess: true,
            email: email,
            html: html
        });
    } else {
        res.json({ error: otpValidation.error || Resource.msg('error.otp.verfication.form', 'login', null) });
    }
    next();
});

server.post('ResetPassWord', function (req, res, next) {
    var password = server.forms.getForm('resetPassword');
    var email = req.form.email;
    var customer = CustomerMgr.getCustomerByLogin(email);
    if (customer) {
        var credentials = customer.getProfile().getCredentials();
        var newPassword = password.ckcResetPassword.reenterpassword.htmlValue;
        try {
            Transaction.wrap(function () {
                var reset = credentials.createResetPasswordToken();
                credentials.setPasswordWithToken(reset, newPassword);
                customer.profile.custom.isPasswordResetRequiredForImportedCustomer = false;
            });
        } catch (e) {
            res.json({ error: Resource.msg('reset.password.failed', 'login', null) });
        }
        res.json({ sucess: true });
        return next();
    }
    res.json({ error: 'something went wrong' });
    return next();
});

server.get('GetToken', function (req, res, next) {
    var tokenName = dw.web.CSRFProtection.getTokenName();
    var csrfToken = dw.web.CSRFProtection.generateToken();
    res.render('account/csrfToken', {
        tokenName: tokenName,
        csrfToken: csrfToken
    });
    next();
});

server.replace(
    'EditProfile',
    userLoggedIn.validateLoggedIn,
    function (req, res, next) {
        try {
            var profileForm = server.forms.getForm('ckcProfile');
            var email = profileForm.ckcProfile.email.htmlValue;
            var phone = profileForm.ckcProfile.phone.htmlValue;
            var customer = req.currentCustomer.raw;
            var parsedDate;
            var otpFormRequired = false;
            var city = profileForm.ckcProfile.city.htmlValue;

            if (!customer) {
                res.json({ success: false, error: Resource.msg('error.profile.notfound', 'account', null) });
                return next();
            }

            var birthDate = profileForm.ckcProfile.dateofbirth.htmlValue ? profileForm.ckcProfile.dateofbirth.htmlValue.split('/') : '';
            if (birthDate) {
                var day = parseInt(birthDate[0], 10);
                var month = parseInt(birthDate[1], 10);
                var year = parseInt(birthDate[2], 10);
                var calendar = new Calendar();
                calendar.set(year, month - 1, day);
                parsedDate = calendar.getTime();
            }

            var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
            var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
            var countryValues = preferenceHelper.getCustomPreference('countrySelectorConfig');

            var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
            var genderOptions = genderPreference ? Object.values(genderPreference) : null;
            var parsedCountries = countryValues ? JSON.parse(countryValues) : '';

            var genderKey = genderPreference ? Object.keys(genderPreference).find(function (key) {
                return genderPreference[key] === profileForm.ckcProfile.gender.htmlValue;
            }) : null;

            if (!customer.addressBook.preferredAddress) {
                var addressBook = customer.getProfile().getAddressBook();
                var addressObj = {
                    firstName: profileForm.ckcProfile.firstname.htmlValue,
                    lastName: profileForm.ckcProfile.lastname.htmlValue,
                    country: customer.profile.custom.customerCountry,
                    address1: profileForm.ckcProfile.address1.htmlValue,
                    address2: profileForm.ckcProfile.address2.htmlValue,
                    city: city,
                    postalCode: profileForm.ckcProfile.pincode.htmlValue,
                    phone: customer.profile.phoneHome,
                    email: customer.profile.email,
                    mobileDialingCode: customer.profile.custom.mobileDialingCode
                };
                var addressUUID = addressHelper.generateAddressID(addressObj);
                Transaction.wrap(function () {
                    var preferredAddress = addressBook.createAddress(addressUUID);
                    preferredAddress.setFirstName(addressObj.firstName);
                    preferredAddress.setLastName(addressObj.lastName);
                    preferredAddress.custom.mobileDialingCode = addressObj.mobileDialingCode;
                    preferredAddress.custom.email = addressObj.email;
                    preferredAddress.setPhone(addressObj.phone);
                    preferredAddress.custom.customerTitle = req.form.customerTitle;
                });
            }

            Transaction.wrap(function () {
                customer.profile.firstName = profileForm.ckcProfile.firstname.htmlValue;
                customer.profile.lastName = profileForm.ckcProfile.lastname.htmlValue;
                customer.profile.gender = genderKey;
                customer.profile.birthday = parsedDate;
                customer.profile.custom.facebookProfile = profileForm.ckcProfile.facebook.htmlValue || '';
                customer.profile.custom.linkedinProfile = profileForm.ckcProfile.linkedin.htmlValue || '';
                customer.profile.custom.twitterProfile = profileForm.ckcProfile.twitter.htmlValue || '';
                customer.profile.custom.instagramProfile = profileForm.ckcProfile.instagram.htmlValue || '';
                customer.addressBook.preferredAddress.address1 = profileForm.ckcProfile.address1.htmlValue;
                customer.addressBook.preferredAddress.address2 = profileForm.ckcProfile.address2.htmlValue;
                customer.addressBook.preferredAddress.city = city;
                customer.addressBook.preferredAddress.countryCode = profileForm.ckcProfile.country.htmlValue;
                customer.addressBook.preferredAddress.stateCode = profileForm.ckcProfile.state.htmlValue;
                customer.addressBook.preferredAddress.postalCode = profileForm.ckcProfile.pincode.htmlValue;
                customer.profile.custom.customerTitle = req.form.customerTitle;
            });

            var dateOfBirth = profileForm.ckcProfile.dateofbirth.htmlValue ? profileForm.ckcProfile.dateofbirth.htmlValue : '';
            profileForm.clear();

            if ((customer.profile && customer.profile.email !== email.toLowerCase()) || (customer.profile && customer.profile.phoneHome !== phone)) {
                otpFormRequired = loginHelper.getOtpStatus(customer, phone, email.toLowerCase(), req.form.phoneDialingCode);
            }
            var selectedCustomerType = customer.profile.custom.customerType.value === Resource.msg('register.customer.type.international', 'login', null) ? Resource.msg('register.customer.type.international', 'login', null) : Resource.msg('register.customer.type.domestic', 'login', null);
            var profile = renderTemplateHelper.getRenderedHtml(
                {
                    form: profileForm,
                    genderOptions: genderOptions,
                    parsedCountries: parsedCountries,
                    customer: customer,
                    dateOfBirth: dateOfBirth,
                    salutationOptions: salutationOptions,
                    selectedCustomerType: selectedCustomerType
                },
                'account/ckcProfileUpdate'
            );
            res.json({
                profile: profile,
                success: true,
                otpFormRequired: otpFormRequired,
                firstName: customer.profile.firstName,
                lastName: customer.profile.lastName,
                city: city
            });
            return next();
        } catch (e) {
            Logger.error('EditProfile failed: {0}', e.message);
            res.json({ success: false, error: e.message });
            return next();
        }
    }
);

server.get(
    'Profile',
    userLoggedIn.validateLoggedIn,
    server.middleware.https,
    function (req, res, next) {
        var profileForm = server.forms.getForm('ckcProfile');
        var customer = req.currentCustomer.raw;
        var maxPanNForm60FileSize = preferenceHelper.getCustomPreference('maxPanNForm60FileSize') || 5242880;

        var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
        var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
        var countryValues = preferenceHelper.getCustomPreference('shippingCountrySelectorConfig');
        var parsedCountries = countryValues ? JSON.parse(countryValues) : '';
        var panAllowedTypes = preferenceHelper.getCustomPreference('panAllowedTypes');

        var genderOptions = genderPreference ? Object.values(genderPreference) : null;
        var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
        var dateOfBirth = customer.profile && customer.profile.birthday ? StringUtils.formatCalendar(new Calendar(new Date(customer.profile.birthday)), 'dd/MM/yyyy') : '';
        var selectedCustomerType = customer.profile.custom.customerType.value === Resource.msg('register.customer.type.international', 'login', null) ? Resource.msg('register.customer.type.international', 'login', null) : Resource.msg('register.customer.type.domestic', 'login', null);

        if (customer.profile && customer.profile.custom.erpCustomerId) {
            var erpProfile = renderTemplateHelper.getRenderedHtml(
                {
                    genderOptions: genderOptions,
                    parsedCountries: parsedCountries,
                    customer: customer,
                    panAllowedTypes: panAllowedTypes,
                    dateOfBirth: dateOfBirth,
                    salutationOptions: salutationOptions,
                    maxPanNForm60FileSize: maxPanNForm60FileSize,
                    selectedCustomerType: selectedCustomerType
                },
                'account/erpCustomerProfile'
            );
            res.json({
                success: true,
                profile: erpProfile,
                customer: !!customer.profile.custom.erpCustomerId
            });
            return next();
        }

        var profile = renderTemplateHelper.getRenderedHtml(
            {
                form: profileForm,
                genderOptions: genderOptions,
                parsedCountries: parsedCountries,
                customer: customer,
                panAllowedTypes: panAllowedTypes,
                dateOfBirth: dateOfBirth,
                salutationOptions: salutationOptions,
                maxPanNForm60FileSize: maxPanNForm60FileSize,
                selectedCustomerType: selectedCustomerType
            },
            'account/ckcProfile'
        );

        res.json({
            profile: profile,
            success: true
        });
        return next();
    }
);

server.get('PersonalDetails', userLoggedIn.validateLoggedIn, function (req, res, next) {
    var profileForm = server.forms.getForm('ckcProfile');
    var customer = req.currentCustomer.raw;
    var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var countryValues = preferenceHelper.getCustomPreference('countrySelectorConfig');
    var parsedCountries = countryValues ? JSON.parse(countryValues) : '';
    var genderOptions = genderPreference ? Object.values(genderPreference) : null;
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
    var dateOfBirth = customer.profile && customer.profile.birthday ? StringUtils.formatCalendar(new Calendar(new Date(customer.profile.birthday)), 'dd/MM/yyyy') : '';
    var selectedCustomerType = customer.profile.custom.customerType.value === Resource.msg('register.customer.type.international', 'login', null) ? Resource.msg('register.customer.type.international', 'login', null) : Resource.msg('register.customer.type.domestic', 'login', null);
    var profile = renderTemplateHelper.getRenderedHtml(
        {
            form: profileForm,
            genderOptions: genderOptions,
            parsedCountries: parsedCountries,
            customer: customer,
            dateOfBirth: dateOfBirth,
            salutationOptions: salutationOptions,
            selectedCustomerType: selectedCustomerType
        },
        'account/ckcProfileUpdate'
    );

    res.json({
        profile: profile,
        success: true
    });
    next();
});

server.get('PanDetails', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var panAllowedTypes = preferenceHelper.getCustomPreference('panAllowedTypes');
    var maxPanNForm60FileSize = preferenceHelper.getCustomPreference('maxPanNForm60FileSize') || 5242880;
    var panForm = renderTemplateHelper.getRenderedHtml(
        {
            maxPanNForm60FileSize: maxPanNForm60FileSize,
            customer: customer,
            panAllowedTypes: panAllowedTypes
        },
        'account/profilePan'
    );

    res.json({
        panForm: panForm,
        success: true
    });
    next();
});

server.get('GstDetails', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var gstForm = renderTemplateHelper.getRenderedHtml(
        {
            customer: customer
        },
        'account/gstUpdate'
    );

    res.json({
        gstForm: gstForm,
        success: true
    });
    next();
});

server.post('UpdateSocialProfiles', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer) {
        res.json({ success: false, error: Resource.msg('error.profile.notfound', 'account', null) });
        return next();
    }

    Transaction.wrap(function () {
        customer.profile.custom.facebookProfile = req.form.facebook || '';
        customer.profile.custom.linkedinProfile = req.form.linkedin || '';
        customer.profile.custom.twitterProfile = req.form.twitter || '';
        customer.profile.custom.instagramProfile = req.form.instagram || '';
    });

    var socialProfileForm = renderTemplateHelper.getRenderedHtml(
        {
            customer: customer
        },
        'account/socialProfileUpdate'
    );

    res.json({
        success: true,
        socialProfileForm: socialProfileForm
    });
    return next();
});

server.get('ErpRequestForm', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var dateOfBirth;
    if (!customer.profile) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    if (customer.profile.birthday) {
        dateOfBirth = customer.profile && customer.profile.birthday ? StringUtils.formatCalendar(new Calendar(new Date(customer.profile.birthday)), 'dd/MM/yyyy') : '';
    }
    var countryValues = preferenceHelper.getCustomPreference('countrySelectorConfig');
    var salutationPreference = preferenceHelper.getCustomPreference('customerTitlesList') ? JSON.parse(preferenceHelper.getCustomPreference('customerTitlesList')) : '';
    var salutationOptions = salutationPreference ? Object.values(salutationPreference) : null;
    var parsedCountries = countryValues ? JSON.parse(countryValues) : '';
    var profileRequestForm = renderTemplateHelper.getRenderedHtml(
        {
            customer: customer,
            parsedCountries: parsedCountries,
            salutationOptions: salutationOptions,
            dateOfBirth: dateOfBirth
        },
        'account/erpCustomerRequestForm'
    );
    res.json({
        profileRequestForm: profileRequestForm,
        success: true
    });
    return next();
});

server.post('ErpUpdateProfile', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer.profile) {
        res.json({
            success: false,
            redirectUrl: URLUtils.url('Home-Show').toString()
        });
        return next();
    }
    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    var credentials = createLeadHelpers.generateCRMAuthToken(CRMAuthCredentials);
    var dateOfBirth = '';
    if (req.form.dateOfBirth) {
        var birthDate = req.form.dateOfBirth.split('/');
        dateOfBirth = birthDate[2] + '-' + birthDate[1] + '-' + birthDate[0];
    }

    var customerData = {
        customerId: customer.profile.custom.erpCustomerId,
        firstname: req.form.firstname || '',
        lastname: req.form.lastname || '',
        email: req.form.email || '',
        phone: req.form.phone || '',
        mobileDialingCode: req.form.phone ? req.form.mobileDialingCode : '',
        dateOfBirth: dateOfBirth || '',
        address1: req.form.address1 || '',
        address2: req.form.address2 || '',
        city: req.form.address1 ? req.form.city : '',
        state: req.form.state || '',
        postalCode: req.form.pincode || '',
        country: req.form.country || '',
        customerTitle: req.form.firstname ? req.form.customerTitle : '',
        otherQueries: req.form.others || ''
    };

    var customerUpdatePayload = customerAPIHelpers.createCustomerUpdatePayload(customerData);

    var customerUpdateService = customerAPIHelpers.updateErpCustomerProfile(credentials);
    var customerUpdateResult = customerUpdateService.call(customerUpdatePayload);
    var serviceResponse = customerUpdateResult.ok && JSON.parse(customerUpdateResult.object.text).Success === 'true';
    if (!serviceResponse) {
        if (JSON.parse(customerUpdateResult.object.text).message === Resource.msg('error.update.request.exists', 'login', null)) {
            Logger.debug(customerUpdateResult);
            res.json({ success: false, message: Resource.msg('error.update.request.exists', 'login', null) });
            return next();
        }
        Logger.error(customerUpdateResult);
        res.json({ success: false, error: Resource.msg('error.profile.update', 'login', null) });
        return next();
    }
    res.json({ success: true, customerUpdateService: customerUpdateResult });
    return next();
});

server.get('ERPPanDetails', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var panAllowedTypes = preferenceHelper.getCustomPreference('panAllowedTypes');
    var maxPanNForm60FileSize = preferenceHelper.getCustomPreference('maxPanNForm60FileSize') || 5242880;
    var panForm = renderTemplateHelper.getRenderedHtml(
        {
            maxPanNForm60FileSize: maxPanNForm60FileSize,
            customer: customer,
            panAllowedTypes: panAllowedTypes
        },
        'account/erpPanCard'
    );

    res.json({
        panForm: panForm,
        success: true
    });
    next();
});

server.get('SocialProfileDetails', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var socialProfileForm = renderTemplateHelper.getRenderedHtml(
        {
            customer: customer
        },
        'account/socialProfileUpdate'
    );
    res.json({
        socialProfileForm: socialProfileForm,
        success: true
    });
    next();
});

server.post('VerifyProfileOTP', function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var phoneOtp = req.form.phoneOtp;
    var email = req.form.email;
    var emailOtp = req.form.emailOtp;
    var phone = req.form.phone;
    var mobileDialingCode = req.form.mobileDialingCode;

    // Validate OTP using centralized helper
    var otpValidation = OTPHelper.validateOTPForProfile(phoneOtp, emailOtp);
    var externalProfile;

    if (otpValidation.success) {
        var customer = req.currentCustomer.raw;
        Transaction.wrap(function () {
            if (phoneOtp && emailOtp) {
                externalProfile = customer.getExternalProfile('ckcOtpLogin', customer.profile.email);
                if (externalProfile) {
                    customer.removeExternalProfile(externalProfile);
                }
                var newExternalProfile = customer.createExternalProfile('ckcOtpLogin', email.toLowerCase());
                newExternalProfile.email = email.toLowerCase();
                customer.profile.email = email.toLowerCase();
                customer.profile.phoneHome = phone;
                customer.profile.custom.mobileDialingCode = mobileDialingCode;
                customer.profile.credentials.login = email.toLowerCase();
            } else if (phone && phoneOtp) {
                customer.profile.phoneHome = phone;
                customer.profile.custom.mobileDialingCode = mobileDialingCode;
            } else {
                externalProfile = customer.getExternalProfile('ckcOtpLogin', customer.profile.email);
                if (externalProfile) {
                    customer.removeExternalProfile(externalProfile);
                    var customerExternalProfile = customer.createExternalProfile('ckcOtpLogin', email.toLowerCase());
                    customerExternalProfile.email = email.toLowerCase();
                }
                customer.profile.email = email.toLowerCase();
                customer.profile.credentials.login = email.toLowerCase();
            }
        });
        res.json({
            success: true,
            email: email,
            phone: phone
        });
    } else {
        res.json({
            success: false,
            otpValidation: otpValidation
        });
    }
    next();
});
//
server.post('SendOTP', function (req, res, next) {
    var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
    var email = req.form.email;
    var phone = req.form.phone;
    var mobileDialingCode = req.form.mobileDialingCode;
    var params = {
        email: email,
        phone: phone,
        phoneDialingCode: mobileDialingCode
    };

    // Validate OTP using centralized helper
    var otpValidation = OTPHelper.handleOTPRequestForProfile(params);
    if (otpValidation.success) {
        res.json({
            success: true
        });
    } else {
        res.json({
            success: false,
            otpValidation: otpValidation
        });
    }
    next();
});

/**
 * Account-CreateTemporaryBasketForPayment : Creates a temporary basket with product, addresses, and payment for processing
 * @name Base/Account-CreateTemporaryBasketForPayment
 * @function
 * @memberof Account
 */
server.post('CreateTemporaryBasketForPayment', function (req, res, next) {
    var ProductMgr = require('dw/catalog/ProductMgr');
    var ShippingMgr = require('dw/order/ShippingMgr');
    var BasketMgr = require('dw/order/BasketMgr');
    var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
    var serviceOrderHelper = require('*/cartridge/scripts/helpers/serviceOrderHelper'); // serviceOrderHelper
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var customer = req.currentCustomer.raw;
    var InspectionLogger = Logger.getLogger('InspectionLogger', 'InspectionLogger');
    var orderNumber = req.form.orderNo || '';
    var dueAmount = req.form.dueAmount || '0';
    var adavanceAmount = req.form.advanceAmount || '0';
    var serviceName = req.form.serviceName || '';
    var tempBasket;
    try {
        Transaction.wrap(function () {
            // Get current basket to copy addresses from
            var sourceBasket = BasketMgr.getCurrentBasket();

            // Create new temporary basket
            tempBasket = serviceOrderHelper.createNewTemporaryBasket();

            if (!tempBasket) {
                throw new Error('Failed to create temporary basket.');
            }

            // Set customer details
            tempBasket.customerEmail = customer.profile ? customer.profile.email : '';
            tempBasket.customerName = customer.profile ? customer.profile.firstName + ' ' + customer.profile.lastName : 'Guest';

            // Get the product
            var inspectionBillProductID = preferenceHelper.getCustomPreference('inspectionProductId') || 'inspection-bill-prd';
            var product = ProductMgr.getProduct(inspectionBillProductID); // site preference can be used here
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
            lineItem.setPriceValue(Number(dueAmount));
            lineItem.custom.isServiceBasedOrder = true;
            lineItem.custom.serviceType = 'InspectionBillPayment';
            lineItem.custom.itemType = 'InspectionBillPayment';
            lineItem.custom.entity = serviceName || 'CKCJ';
            if (!serviceName) {
                InspectionLogger.info('Service name not provided in request for order number: ' + orderNumber);
            }
            lineItem.custom.customOrder = orderNumber;
            var inspectionBillPaymentDetails = {
                customerId: customer.profile.custom.erpCustomerId || '',
                orderNumber: orderNumber,
                orderDate: req.form.orderDate || '',
                server: serviceName,
                advanceAmount: adavanceAmount || '0'
            };
            lineItem.custom.inspectionBillPayment = JSON.stringify(inspectionBillPaymentDetails) || '';

            // Copy shipping address from current basket or use customer's preferred address
            var shipment = tempBasket.defaultShipment;
            shipment.createShippingAddress();

            if (sourceBasket && sourceBasket.defaultShipment && sourceBasket.defaultShipment.shippingAddress) {
                // Copy shipping address from current basket
                var sourceShippingAddr = sourceBasket.defaultShipment.shippingAddress;
                var tempShippingAddr = shipment.shippingAddress;

                tempShippingAddr.setFirstName(sourceShippingAddr.firstName || '');
                tempShippingAddr.setLastName(sourceShippingAddr.lastName || '');
                tempShippingAddr.setAddress1(sourceShippingAddr.address1 || '');
                tempShippingAddr.setAddress2(sourceShippingAddr.address2 || '');
                tempShippingAddr.setCity(sourceShippingAddr.city || '');
                tempShippingAddr.setPostalCode(sourceShippingAddr.postalCode || '');
                tempShippingAddr.setStateCode(sourceShippingAddr.stateCode || '');
                tempShippingAddr.setCountryCode(sourceShippingAddr.countryCode || 'IN');
                tempShippingAddr.setPhone(sourceShippingAddr.phone || '');
                if (sourceShippingAddr.custom && sourceShippingAddr.custom.email) {
                    tempShippingAddr.custom.email = sourceShippingAddr.custom.email;
                }
                if (sourceShippingAddr.custom && sourceShippingAddr.custom.mobileDialingCode) {
                    tempShippingAddr.custom.mobileDialingCode = sourceShippingAddr.custom.mobileDialingCode;
                }
                if (sourceShippingAddr.custom && sourceShippingAddr.custom.customerTitle) {
                    tempShippingAddr.custom.customerTitle = sourceShippingAddr.custom.customerTitle;
                }
                if (sourceShippingAddr.custom && sourceShippingAddr.custom.selectedAddressID) {
                    tempShippingAddr.custom.selectedAddressID = sourceShippingAddr.custom.selectedAddressID;
                }
            } else if (req.currentCustomer.addressBook && req.currentCustomer.addressBook.preferredAddress) {
                // Fallback to customer's preferred address
                COHelpers.copyCustomerAddressToShipment(req.currentCustomer.addressBook.preferredAddress, shipment);
            }

            // Copy billing address from current basket or use shipping address
            tempBasket.createBillingAddress();

            if (sourceBasket && sourceBasket.billingAddress) {
                // Copy billing address from current basket
                var sourceBillingAddr = sourceBasket.billingAddress;
                var tempBillingAddr = tempBasket.billingAddress;

                tempBillingAddr.setFirstName(sourceBillingAddr.firstName || '');
                tempBillingAddr.setLastName(sourceBillingAddr.lastName || '');
                tempBillingAddr.setAddress1(sourceBillingAddr.address1 || '');
                tempBillingAddr.setAddress2(sourceBillingAddr.address2 || '');
                tempBillingAddr.setCity(sourceBillingAddr.city || '');
                tempBillingAddr.setPostalCode(sourceBillingAddr.postalCode || '');
                tempBillingAddr.setStateCode(sourceBillingAddr.stateCode || '');
                tempBillingAddr.setCountryCode(sourceBillingAddr.countryCode || 'IN');
                tempBillingAddr.setPhone(sourceBillingAddr.phone || '');
                if (sourceBillingAddr.custom && sourceBillingAddr.custom.email) {
                    tempBillingAddr.custom.email = sourceBillingAddr.custom.email;
                }
                if (sourceBillingAddr.custom && sourceBillingAddr.custom.mobileDialingCode) {
                    tempBillingAddr.custom.mobileDialingCode = sourceBillingAddr.custom.mobileDialingCode;
                }
                if (sourceBillingAddr.custom && sourceBillingAddr.custom.customerTitle) {
                    tempBillingAddr.custom.customerTitle = sourceBillingAddr.custom.customerTitle;
                }
                if (sourceBillingAddr.custom && sourceBillingAddr.custom.selectedAddressID) {
                    tempBillingAddr.custom.selectedAddressID = sourceBillingAddr.custom.selectedAddressID;
                }
            } else {
                // Fallback to copying shipping address to billing
                COHelpers.copyBillingAddressToBasket(shipment.shippingAddress, tempBasket);
            }

            // Add payment instrument if none exist
            if (tempBasket.getPaymentInstruments().length === 0) {
                var Money = require('dw/value/Money');
                tempBasket.createPaymentInstrument('RAZORPAY', new Money(Number(dueAmount), tempBasket.currencyCode));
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

            res.json({
                success: true,
                message: 'Temporary basket created successfully for payment.'
            });
        });
    } catch (error) {
        InspectionLogger.error('CreateTemporaryBasketForPayment error: ' + error.message);
        res.json({
            success: false,
            error: true,
            errorMessage: error.message
        });
    }
    return next();
});

server.get('CreateInspectionOrderConfirmation', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var inSpectionBillHelpers = require('*/cartridge/scripts/helpers/inspectionBillsHelper');
    var OrderMgr = require('dw/order/OrderMgr');
    var erpCustomerId = req.currentCustomer.raw.profile.custom.erpCustomerId;
    var orderId = req.querystring.orderID;
    var orderToken = req.querystring.orderToken;
    var order = OrderMgr.getOrder(orderId);
    Transaction.wrap(function () {
        order.custom.isServiceBasedOrder = true;
        order.custom.serviceType = 'InspectionBillPayment';
        order.custom.paymentMode = (order.paymentInstruments.length > 0 && order.paymentInstruments[0].getPaymentMethod()) ? order.paymentInstruments[0].getPaymentMethod() : '';
    });
    if (order) {
        if (order.orderToken !== orderToken) {
            res.redirect(URLUtils.url('Home-Show'));
            return next();
        }
    }
    inSpectionBillHelpers.createInspectionBillsOrderConfirmation(order, erpCustomerId);
    var viewData = {
        order: {
            orderNumber: orderId
        }
    };
    orderHelpers.postOrderUpdate(viewData);
    res.redirect(URLUtils.https('Account-Show', 'page', 'inspectionbills'));
    return next();
});

/**
 * Account-UploadProfileImage : Uploads a profile image for the customer
 * @name Account-UploadProfileImage
 * @function
 * @memberof Account
 * @param {middleware} - server.middleware.https
 * @param {mixin} - user must be logged in
 */
server.post('UploadProfileImage', server.middleware.https, require('*/cartridge/scripts/middleware/userLoggedIn').validateLoggedIn, function (req, res, next) {
    var File = require('dw/io/File');
    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');
    var customer = req.currentCustomer.raw;
    var result = {
        success: false,
        message: Resource.msg('error.profile.image.upload', 'account', null)
    };

    var sharedLibPath = File.LIBRARIES + '/CKC/default/customers/' + customer.profile.customerNo + '/profile_images';
    var sharedLibDir = new File(sharedLibPath);

    if (sharedLibDir.exists()) {
        var existingFiles = sharedLibDir.listFiles();
        if (existingFiles) {
            for (var i = 0; i < existingFiles.length; i++) {
                if (existingFiles[i].isFile()) {
                    existingFiles[i].remove();
                }
            }
        }
    }

    var uploadResult = fileUploadHelper.uploadToCustomerLibrary(req, customer.profile.customerNo, 'profile_images', 'ProfileImg');

    if (uploadResult.success) {
        var imagePath = fileUploadHelper.getLibraryPublicUrl(req.host, customer.profile.customerNo, 'profile_images', uploadResult.fileName);

        Transaction.wrap(function () {
            customer.profile.custom.profileImage = imagePath;
        });

        result.success = true;
        result.message = Resource.msg('text.profile.image.success', 'account', null);
        result.imageUrl = URLUtils.staticURL(URLUtils.CONTEXT_LIBRARY, null, imagePath).toString();
    } else {
        result.message = uploadResult.error || Resource.msg('error.profile.image.upload.error', 'account', null);
    }

    res.json(result);
    return next();
});

/**
 * Account-FilterAppointmentsByService : Filter appointments by selected service name
 * @name Base/Account-FilterAppointmentsByService
 * @function
 * @memberof Account
 */
server.get('FilterAppointmentsByService', userLoggedIn.validateLoggedIn, function (req, res, next) {
    var serviceName = req.querystring.serviceName;
    var customer = req.currentCustomer.raw;
    var appointmentFetchLogger = Logger.getLogger('appointmentFetch', 'appointmentFetch');

    // Trim whitespace - SFCC already decodes query parameters
    if (serviceName) {
        serviceName = serviceName.trim();
    }

    appointmentFetchLogger.debug('Received service name parameter: {0}', serviceName);

    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };

    var appointmentService = require('*/cartridge/scripts/services/appointmentService');
    var customerProfile = customer && customer.profile ? customer.profile : null;
    var customerEmail = customerProfile && customerProfile.email ? customerProfile.email : '';
    var customerPhone = customerProfile && customerProfile.phoneHome ? customerProfile.phoneHome : '';

    appointmentFetchLogger.debug('Filtering appointments by service - email: {0}, phone: {1}, service: {2}', customerEmail, customerPhone, serviceName);

    var tokenCreated;
    var appointmentsResult = { success: false, appointments: [], error: 'Unable to fetch appointments' };

    try {
        tokenCreated = cacheHelper.getCRMAuthToken(CRMAuthCredentials);
        if (tokenCreated) {
            appointmentFetchLogger.debug('CRM auth token generated successfully');
            appointmentsResult = appointmentService.fetchCustomerAppointments(customerEmail, customerPhone, tokenCreated);
            appointmentFetchLogger.debug('Appointments fetch result - success: {0}, count: {1}', appointmentsResult.success, appointmentsResult.appointments ? appointmentsResult.appointments.length : 0);
        } else {
            appointmentFetchLogger.error('Failed to generate CRM access token');
            appointmentsResult.error = 'Authentication failed. Please try again later.';
        }
    } catch (e) {
        appointmentFetchLogger.error('Exception while fetching appointments: {0}', e.message);
        appointmentsResult.error = 'An error occurred while fetching appointments.';
    }

    // Filter appointments by selected service name
    var customerAppointments = appointmentsResult.appointments || [];
    var filteredAppointments = [];
    var currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    var showAll = !serviceName || serviceName === '' || serviceName.toLowerCase() === 'all';

    for (var appointmentIndex = 0; appointmentIndex < customerAppointments.length; appointmentIndex++) {
        var appointment = customerAppointments[appointmentIndex];
        if (appointment.serviceName) {
            try {
                appointment.customServiceName = String(appointment.serviceName).trim().replace(/\s+/g, '');
            } catch (e) {
                appointment.customServiceName = appointment.serviceName;
            }
        }
        if (appointment.storeId) {
            try {
                var store = StoreMgr.getStore(appointment.storeId);
                appointment.storeName = store ? store.name : appointment.storeId;
            } catch (e) {
                appointment.storeName = appointment.storeId;
            }
        }
        if (appointment.appointmentDate) {
            var dateParts = appointment.appointmentDate.split('-');
            if (dateParts.length === 3) {
                appointment.formattedAppointmentDate = dateParts[2] + '/' + dateParts[1] + '/' + dateParts[0];
                var appointmentDate = new Date(dateParts[0], parseInt(dateParts[1], 10) - 1, dateParts[2]);
                appointmentDate.setHours(0, 0, 0, 0);
                appointment.isPastAppointment = appointmentDate < currentDate;
            }
        }

        if (showAll || (appointment.serviceName && appointment.serviceName === serviceName)) {
            filteredAppointments.push(appointment);
        }
    }

    appointmentFetchLogger.debug('Filtered appointments count: {0}', filteredAppointments.length);

    res.render('account/filteredAppointments', {
        appointments: filteredAppointments,
        serviceName: serviceName,
        appointmentsError: appointmentsResult.error || null,
        appointmentsSuccess: appointmentsResult.success,
        customerEmail: customerEmail,
        customerPhone: customerPhone,
        ServiceNameConfig: ServiceNameConfig
    });

    next();
});

server.get('ProfileMenu', function (req, res, next) {
    res.render('components/header/profileMenuFrame');
    next();
});

server.get('Cancelappointment', function (req, res, next) {
    var orderid = req.querystring.orderid;
    var appointmentid = req.querystring.appointmentid;
    res.render(
        'account/appointmentcancel',
        {
            orderid: orderid,
            appointmentid: appointmentid
        }
    );
    next();
});

server.post('NewsLetter', function (req, res, next) {
    var customer = req.currentCustomer;
    var CRMAuthCredentials = {
        crmAuthclientID: preferenceHelper.getCustomPreference('CRMClient_ID') || '',
        crmAuthSecretKey: preferenceHelper.getCustomPreference('CRMClient_Secret') || '',
        crmAuthGrant_Type: preferenceHelper.getCustomPreference('CRMGrant_Type') || ''
    };
    var credentials = createLeadHelpers.generateCRMAuthToken(CRMAuthCredentials);
    var payload = {
        lastName: customer.profile && customer.profile.lastName ? customer.profile.lastName : req.form.email,
        email: req.form.email,
        leadSource: 'Newsletter'
    };
    var newsLetterPayload = newsLetterAPIHelper.createNewsLetterPayload(payload);
    var newsLetterService = newsLetterAPIHelper.newsLetterAPI(credentials);
    var newsLetterResponse = newsLetterService.call(newsLetterPayload);
    if (!newsLetterResponse.ok) {
        var parsedResponse = JSON.parse(newsLetterResponse.errorMessage);
        var duplicateResult = parsedResponse[0].duplicateResult;
        if (duplicateResult) {
            res.json({
                suceess: false,
                message: Resource.msg('newsletter.already.subscribed', 'login', null)
            });
        } else {
            res.json({
                success: false,
                message: Resource.msg('newsletter.error.msg', 'login', null)
            });
        }
        return next();
    }

    res.json({
        success: true,
        message: Resource.msg('newsletter.subscribed.Successfully', 'login', null)
    });

    return next();
});

/**
 * Controller to fetch the current customer's rate protection plans for dashboard view.
 * Replicates the execution flow of RateProtection-GetCustomerRateProtectionPlans.
 *
 * @name GetCustomerRateProtectionPlansDashboard
 */
server.get('GetCustomerRateProtectionPlansDashboard', userLoggedIn.validateLoggedIn, server.middleware.https, function (req, res, next) {
    var rateProtectionHelper = require('*/cartridge/scripts/helpers/rateProtectionHelper');

    var customerNo;
    if (req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile && req.currentCustomer.raw.profile.custom && req.currentCustomer.raw.profile.custom.erpCustomerId) {
        customerNo = req.currentCustomer.raw.profile.custom.erpCustomerId;
    } else {
        customerNo = req.querystring.customerNo;
    }

    var requestData = {
        CUSTOMER_NO: customerNo,
        ORDER_NO: ''
    };

    var plans = rateProtectionHelper.getCustomerRateProtectionPlans(requestData) || {
        plans: [],
        planCount: 0,
        maturedPlanCount: 0,
        totalSavedValue: 0
    };
    var minAmountValue = preferenceHelper.getCustomPreference('minimumPlanAmount') || 0;

    var allPlans = (plans && plans.plans) ? plans.plans : [];

    var planStartTime = dashboardHelper.planStartTime;

    var activePlans = allPlans.filter(function (plan) {
        return plan && plan.planStatus !== 'SETTLED CLOSED';
    });

    activePlans.sort(function (a, b) {
        return planStartTime(a) - planStartTime(b);
    });

    var latestActivePlan = activePlans.length ? activePlans[activePlans.length - 1] : null;
    var dashboardPlans = latestActivePlan ? [latestActivePlan] : [];

    res.render('account/dashboard/rateProtectionPlanDetailsDashboard', {
        plans: dashboardPlans,
        planCount: plans.planCount,
        maturedPlanCount: plans.maturedPlanCount,
        customerNo: customerNo,
        savedValue: plans.totalSavedValue,
        minAmountValue: minAmountValue
    });

    return next();
});

module.exports = server.exports();
