'use strict';

var server = require('server');
var ProductListMgr = require('dw/customer/ProductListMgr');
var ProductList = require('dw/customer/ProductList');
var ProductMgr = require('dw/catalog/ProductMgr');
var Transaction = require('dw/system/Transaction');
var URLUtils = require('dw/web/URLUtils');
var Site = require('dw/system/Site');
var File = require('dw/io/File');
var CustomLogger = require('dw/system/Logger').getLogger('GiftRegistry', 'GiftRegistry');
var Resource = require('dw/web/Resource');
var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
var registryHelpers = require('*/cartridge/scripts/helpers/registryHelpers');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var Calendar = require('dw/util/Calendar');
/**
 * POST: Add product to registry
 */
server.post('AddToRegistry', function (req, res, next) {
    var productId = req.form.pid;
    var quantity = req.form.qty || 1;
    var registryId = session.privacy.lastCreatedRegistryId;

    // Extract Registry ID if it's the new format
    if (registryId && registryId.indexOf('_') > -1) {
        var idParts = registryId.split('_');
        if (idParts.length >= 3) {
            registryId = idParts[idParts.length - 1];
        }
    }

    var registry = registryId ? ProductListMgr.getProductList(registryId) : null;
    if (!registry) {
        CustomLogger.error('Registry not found for AddToRegistry. RegistryId: {0}', registryId);
        res.json({
            success: false,
            msg: Resource.msg('error.registry.notfound', 'giftRegistry', null)
        });
        return next();
    }

    var product = ProductMgr.getProduct(productId);
    if (!product) {
        CustomLogger.error('Invalid product for AddToRegistry. ProductId: {0}', productId);
        res.json({ success: false, msg: Resource.msg('error.product.invalid', 'giftRegistry', null) });
        return next();
    }

    Transaction.wrap(function () {
        var item = registry.createProductItem(product);
        item.setQuantityValue(parseInt(quantity, 10));
    });

    res.json({
        success: true,
        modalTitle: Resource.msg('modal.title.giftRegistry.added', 'giftRegistry', null),
        modalMessage: Resource.msgf('model.message.giftRegistry.added', 'giftRegistry', null, product.name)
    });

    return next();
});

/**
 * GET: Show registry details (Public or Private with Invite)
 */
server.get('Show', server.middleware.https, function (req, res, next) {
    var registryUrl = req.querystring.registryId;
    var registryId = registryUrl;
    if (registryUrl && registryUrl.indexOf('_') > -1) {
        var parts = registryUrl.split('_');
        if (parts.length >= 3) {
            registryId = parts[parts.length - 1];
        }
    }

    var registry = ProductListMgr.getProductList(registryId);

    if (!registry) {
        res.setStatusCode(404);
        res.render('error/notFound', {
            errorMessage: Resource.msg('error.registry.notfound', 'giftRegistry', null)
        });
        return next();
    }

    var uploadedFiles = registry.custom.registryUploadedFiles;
    if (uploadedFiles && typeof uploadedFiles === 'string') {
        try {
            uploadedFiles = JSON.parse(uploadedFiles);
        } catch (e) {
            uploadedFiles = [];
        }
    }

    var isPublic = registry.public;
    var isCreator = false;
    var isInvited = false;

    // Check if Creator
    // 1. Check session
    var lastCreatedId = session.privacy.lastCreatedRegistryId;
    if (lastCreatedId) {
        if (lastCreatedId === registryId || lastCreatedId.indexOf(registryId) > -1) {
            isCreator = true;
        }
    }
    // 2. Check owner
    if (req.currentCustomer.profile && registry.owner && req.currentCustomer.profile.customerNo === registry.owner.profile.customerNo) {
        isCreator = true;
    }
    var formattedDate;

    if (registry.eventDate) {
        var eventDate = new Calendar(registry.eventDate);
        formattedDate = eventDate.get(Calendar.DAY_OF_MONTH) + '/' + (eventDate.get(Calendar.MONTH) + 1) + '/' + eventDate.get(Calendar.YEAR);
    }

    if (isPublic || isCreator) {
        res.render('product/giftRegistry/publicRegistryPage', {
            registry: registry,
            uploadedFiles: uploadedFiles,
            formattedDate: formattedDate
        });
    } else {
        // Private and not creator
        if (!req.currentCustomer.profile) {
            res.setStatusCode(404);
            res.render('error/notFound', {
                errorMessage: Resource.msg('error.registry.notfound', 'giftRegistry', null)
            });
            return next();
        }

        // Logged in -> Check Invited List
        var owner = registry.owner;
        if (owner && owner.profile) {
            var key = owner.ID + '_' + owner.profile.email + '_' + registryId;
            var co = CustomObjectMgr.getCustomObject('customerRegistryInvite', key);

            if (co && co.custom.customerInvitedList) {
                var invitedList = [];
                try {
                    invitedList = JSON.parse(co.custom.customerInvitedList);
                } catch (e) {
                    CustomLogger.error('Error parsing invited list: {0}', e.message);
                }

                var userEmail = req.currentCustomer.profile.email;
                var userPhone = req.currentCustomer.profile.phoneMobile || req.currentCustomer.profile.phoneHome || req.currentCustomer.profile.phoneBusiness;

                if (invitedList && invitedList.length > 0) {
                    for (var i = 0; i < invitedList.length; i++) {
                        var invitee = invitedList[i];
                        if (typeof invitee === 'string') {
                            if (invitee === userEmail || (userPhone && invitee === userPhone)) {
                                isInvited = true;
                                break;
                            }
                        } else if (typeof invitee === 'object') {
                            if ((invitee.email && invitee.email === userEmail) || (invitee.mobile && userPhone && invitee.mobile === userPhone)) {
                                isInvited = true;
                                break;
                            }
                        }
                    }
                }
            }
        }

        if (isInvited) {
            res.render('product/giftRegistry/publicRegistryPage', {
                registry: registry,
                uploadedFiles: uploadedFiles,
                formattedDate: formattedDate
            });
        } else {
            res.setStatusCode(404);
            res.render('error/notFound', {
                errorMessage: Resource.msg('error.registry.notfound', 'giftRegistry', null)
            });
        }
    }
    return next();
});

/**
 * GET: Render modal with registry items
 */
server.get('ShowRegistry', currencyUpdate, function (req, res, next) {
    var registryId = session.privacy.lastCreatedRegistryId;

    // Extract Registry ID if it's the new format
    if (registryId && registryId.indexOf('_') > -1) {
        var parts = registryId.split('_');
        if (parts.length >= 3) {
            registryId = parts[parts.length - 1];
        }
    }

    var registry = null;
    if (registryId) {
        registry = ProductListMgr.getProductList(registryId);
    }

    res.render('product/giftRegistry/registryShowModal', {
        registry: registry,
        registryId: registryId
    });
    return next();
});

server.post('CreateRegistry', server.middleware.https, function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var registryId = null;

    Transaction.wrap(function () {
        var registry = ProductListMgr.createProductList(customer, ProductList.TYPE_GIFT_REGISTRY);
        registryId = registry.ID;
    });

    var registryJobId = Site.getCurrent().getCustomPreferenceValue('giftRegistryJobID');
    var customerNumber = customer.isAuthenticated() ? customer.profile.customerNo : 'guest';

    var jobExecutionResult = ocapiHelper.executeOcapiJob({
        jobId: registryJobId,
        parameters: {
            customerNumber: customerNumber,
            registryId: registryId
        }
    });

    if (!jobExecutionResult) {
        CustomLogger.error('OCAPI job failed for Gift Registry.');
    }

    // Send gift registry email
    if (customer && customer.isAuthenticated() && customer.profile && customer.profile.email) {
        try {
            var customEmailHelper = require('*/cartridge/scripts/helpers/customEmailHelper');
            var firstName = customer.profile.firstName || '';
            var lastName = customer.profile.lastName || '';
            var customerName = (firstName + ' ' + lastName).trim() || 'Valued Customer';

            CustomLogger.info('Sending gift registry email - Registry: {0}, Email: {1}', registryId || 'unknown', customer.profile.email);

            customEmailHelper.sendCustomEmail('mail/giftRegistryEmail', {
                customerEmail: customer.profile.email,
                customerName: customerName,
                context: 'gift-registry'
            });

            CustomLogger.info('Gift registry email sent successfully - Registry: {0}', registryId || 'unknown');
        } catch (e) {
            CustomLogger.error('Failed to send gift registry email for registry {0}: {1}', registryId || 'unknown', e.message);
            CustomLogger.error('Stack trace: {0}', e.stack || 'No stack available');
        }
    }

    res.json({
        success: true,
        registryId: registryId
    });
    return next();
});

server.post('Save', function (req, res, next) {
    var customer = req.currentCustomer.raw;
    var data = req.form;
    var uploadedFileNamesParam = req.httpParameterMap.uploadedFileNames;
    var uploadedFileNames = [];

    try {
        uploadedFileNames = JSON.parse(uploadedFileNamesParam.stringValue || '[]');
    } catch (e) {
        uploadedFileNames = [];
    }

    var timeStamp = new Date().getTime();
    var webDavFileUrls = [];
    var registryId = data.registryId;

    Transaction.wrap(function () {
        var registry = ProductListMgr.getProductList(registryId);
        if (!registry) {
            CustomLogger.error('Registry not found for Save. RegistryId: {0}', registryId);
            return;
        }
        registry.setName(data.occasion || '');
        registry.custom.registryFirstName = data.firstName || '';
        registry.custom.registryLastName = data.lastName || '';
        registry.setEventType(data.occasion || '');
        if (data.eventDate) {
            var parts = data.eventDate.split('/');
            if (parts.length === 3) {
                registry.setEventDate(new Date(parts[2], parts[1] - 1, parts[0]));
            }
        }
        if (data.occasion && data.occasion.toLowerCase() === 'wedding') {
            registry.custom.brideName = data.brideName || '';
            registry.custom.groomName = data.groomName || '';
            registry.custom.registryPartyName = data.familyName || '';
        }
        registry.custom.shippingAddress1 = data.houseFlat || '';
        registry.custom.shippingAddress2 = data.apartmentRoadArea || '';
        if (data.pinCode) {
            registry.custom.shippingAddress2 += registry.custom.shippingAddress2 ? ', ' + data.pinCode : data.pinCode;
        }
        registry.setEventCity(data.city || '');
        if (uploadedFileNames.length > 0) {
            registry.custom.registryUploadedFiles = uploadedFileNamesParam.stringValue;
        }
        registry.setPublic(data.visibility === 'public');
        registry.custom.isForSomeoneElse = data.isForSomeoneElse === 'true';
        if (registry.custom.isForSomeoneElse) {
            registry.custom.creatorName = data.creatorName || '';
            registry.custom.relationship = data.relationship || '';
        }
        if (customer.profile) {
            var existing = customer.profile.custom.giftRegistryListUUIDs;
            var registryIDs = existing ? JSON.parse(existing) : [];
            registryIDs.push(registryId);
            customer.profile.custom.giftRegistryListUUIDs = JSON.stringify(registryIDs);
        }
        if (customer.profile) {
            if (data.visibility === 'private') {
                var invitedListStr = data.invitedList || '[]';
                var key = registryHelpers.createRegistryInvite(customer, registryId, invitedListStr, uploadedFileNamesParam.stringValue);
                if (key) {
                    session.privacy.lastCreatedRegistryId = key;
                }
            } else {
                session.privacy.lastCreatedRegistryId = registryId;
            }
        } else {
            session.privacy.lastCreatedRegistryId = registryId;
        }
    });

    var uploadDirectory = null;
    if (uploadedFileNames.length > 0) {
        var customerNumber = customer.isAuthenticated() ? customer.profile.customerNo : 'guest';
        uploadDirectory = new File(
            File.IMPEX + '/customers/' + customerNumber + '/GiftRegistry/' + registryId + '/'
        );
        var uploadedFilesList = [];
        var uploadedFileMap = req.httpParameterMap.processMultipart(function (fieldName, contentType, originalFileName) {
            var renamedFileName = timeStamp + '-' + originalFileName;
            var file = new File(uploadDirectory, renamedFileName);
            uploadedFilesList.push(file);
            return file;
        });
        CustomLogger.info('Uploaded File Map: {0}', uploadedFileMap);
        if (uploadedFilesList.length === 0) {
            res.json({ success: false, message: Resource.msg('error.file.nofile', 'giftRegistry', null) });
            return next();
        }
        uploadedFilesList.forEach(function (file) {
            if (file && file.exists()) {
                webDavFileUrls.push('/on/demandware.servlet/webdav/Sites' + file.fullPath);
            }
        });
    }

    var landingURL = Site.getCurrent().getCustomPreferenceValue('giftRegistryLandingURL') || URLUtils.url('Home-Show').toString();
    res.json({
        success: true,
        redirectUrl: landingURL,
        uploadedFiles: webDavFileUrls
    });
    return next();
});

server.post('ClearLastRegistryId', function (req, res, next) {
    var lastId = session.privacy.lastCreatedRegistryId;
    var deleted = false;
    var info = '';

    if (lastId) {
        var registryId = lastId;
        if (registryId.indexOf('_') > -1) {
            var parts = registryId.split('_');
            if (parts.length >= 3) {
                registryId = parts[parts.length - 1];
            }
        }

        var registry = ProductListMgr.getProductList(registryId);
        if (registry) {
            try {
                Transaction.wrap(function () {
                    var ownerProfile = (registry.owner && registry.owner.profile) ? registry.owner.profile : (req.currentCustomer.profile || null);
                    if (ownerProfile && ownerProfile.custom) {
                        var existing = ownerProfile.custom.giftRegistryListUUIDs;
                        var ids = [];
                        if (existing) {
                            ids = JSON.parse(existing);
                        }
                        var filtered = [];
                        for (var i = 0; i < ids.length; i++) {
                            if (ids[i] !== registryId) {
                                filtered.push(ids[i]);
                            }
                        }
                        ownerProfile.custom.giftRegistryListUUIDs = filtered.length > 0 ? JSON.stringify(filtered) : null;
                    }

                    ProductListMgr.removeProductList(registry);
                });
                deleted = true;
                info = 'Registry deleted.';
            } catch (e) {
                CustomLogger.error('ClearLastRegistryId failed for registry {0}: {1}', registryId, e.message);
                info = 'Failed to delete registry: ' + e.message;
            }
        } else {
            info = Resource.msg('error.registry.notfound', 'giftRegistry', null);
        }
    } else {
        info = Resource.msg('error.registry.notfound', 'giftRegistry', null);
    }

    session.privacy.lastCreatedRegistryId = null;

    res.json({ success: true, deleted: deleted, message: info });
    return next();
});

server.get('DeleteAllRegistries', server.middleware.https, function (req, res, next) {
    var customer = req.currentCustomer.raw;
    if (!customer) {
        res.json({ success: false, message: 'Customer not found.' });
        return next();
    }

    var registriesArray = ProductListMgr.getProductLists(customer, ProductList.TYPE_GIFT_REGISTRY);

    Transaction.wrap(function () {
        for (var registryIndex = 0; registryIndex < Math.min(registriesArray.length, 3); registryIndex++) {
            ProductListMgr.removeProductList(registriesArray[registryIndex]);
        }
        if (customer.profile && customer.profile.custom.giftRegistryListUUIDs) {
            customer.profile.custom.giftRegistryListUUIDs = null;
        }
        session.privacy.lastCreatedRegistryId = null;
    });
    res.json({ success: true, message: Resource.msg('success.delete.allregistries', 'giftRegistry', null) });
    return next();
});

server.get('GetAllRegistries', server.middleware.https, function (req, res, next) {
    var customer = req.currentCustomer.raw;

    if (!customer) {
        res.json({ success: false, message: Resource.msg('error.customer.notfound', 'giftRegistry', null) });
        return next();
    }

    var registries = ProductListMgr.getProductLists(customer, ProductList.TYPE_GIFT_REGISTRY);
    var registryArray = registries.toArray(); // convert Collection to array

    var result = registryArray.map(function (registry) {
        return {
            registryId: registry.ID,
            name: registry.name,
            firstName: registry.custom.registryFirstName || '',
            lastName: registry.custom.registryLastName || '',
            occasion: registry.eventType || '',
            isPublic: registry.isPublic(),
            showRegistryUrl: registry.custom.showRegistryUrl || ''
        };
    });

    res.json({
        success: true,
        registries: result
    });

    return next();
});

server.post('ClearSessionLastRegistryId', function (req, res, next) {
    var customer = req.currentCustomer.raw;

    // Send gift registry notifications
    if (customer && customer.authenticated) {
        try {
            var notificationIntegration = require('*/cartridge/scripts/helpers/notificationIntegration');
            notificationIntegration.sendGiftRegistryNotifications(customer);
        } catch (notificationError) {
            CustomLogger.error('Error sending gift registry notifications: {0}', notificationError.message);
        }
    }

    session.privacy.lastCreatedRegistryId = null;
    res.json({ success: true });
    return next();
});

server.get('ProductDetails', function (req, res, next) {
    var product = null;
    var pid = req.querystring.pid;
    if (pid) {
        var apiProduct = ProductMgr.getProduct(pid);
        if (apiProduct) {
            var ProductModel = require('*/cartridge/models/giftProduct');
            product = ProductModel(apiProduct);
            product.symbol = session.currency.symbol;
        }
    }

    res.render('product/giftRegistry/productDetailsMiniCart', {
        product: product
    });
    return next();
});

server.post('RemoveFromRegistry', function (req, res, next) {
    var productId = req.form.pid;
    var registryId = session.privacy.lastCreatedRegistryId;

    if (registryId && registryId.indexOf('_') > -1) {
        var idParts = registryId.split('_');
        if (idParts.length >= 3) {
            registryId = idParts[idParts.length - 1];
        }
    }

    var registry = registryId ? ProductListMgr.getProductList(registryId) : null;
    if (!registry) {
        CustomLogger.error(
            'Registry not found for RemoveFromRegistry. RegistryId: {0}',
            registryId
        );
        res.json({
            success: false,
            msg: Resource.msg('error.registry.notfound', 'giftRegistry', null)
        });
        return next();
    }

    var product = ProductMgr.getProduct(productId);
    if (!product) {
        CustomLogger.error(
            'Invalid product for RemoveFromRegistry. ProductId: {0}',
            productId
        );
        res.json({
            success: false,
            msg: Resource.msg('error.product.invalid', 'giftRegistry', null)
        });
        return next();
    }

    var productItemToRemove = null;
    // Check if product exists in registry
    var items = registry.getProductItems().iterator();
    while (items.hasNext()) {
        var item = items.next();
        if (item.getProductID() === productId) {
            productItemToRemove = item;
            break;
        }
    }

    if (!productItemToRemove) {
        res.json({
            success: false,
            msg: Resource.msg(
                'error.product.notinregistry',
                'giftRegistry',
                null
            )
        });
        return next();
    }

    Transaction.wrap(function () {
        registry.removeItem(productItemToRemove);
    });

    res.json({
        success: true,
        modalTitle: Resource.msg(
            'modal.title.giftRegistry.removed',
            'giftRegistry',
            null
        ),
        modalMessage: Resource.msgf(
            'model.message.giftRegistry.removed',
            'giftRegistry',
            null,
            product.name
        )
    });

    return next();
});

server.get('DeleteRegistry', function (req, res, next) {
    var lastId = req.querystring.registryId;
    var deleted = false;
    var info = '';

    if (lastId) {
        var registryId = lastId;
        if (registryId.indexOf('_') > -1) {
            var parts = registryId.split('_');
            if (parts.length >= 3) {
                registryId = parts[parts.length - 1];
            }
        }

        var registry = ProductListMgr.getProductList(registryId);
        if (registry) {
            try {
                Transaction.wrap(function () {
                    var ownerProfile = (registry.owner && registry.owner.profile) ? registry.owner.profile : (req.currentCustomer.profile || null);
                    if (ownerProfile && ownerProfile.custom) {
                        var existing = ownerProfile.custom.giftRegistryListUUIDs;
                        var ids = [];
                        if (existing) {
                            ids = JSON.parse(existing);
                        }
                        var filtered = [];
                        for (var i = 0; i < ids.length; i++) {
                            if (ids[i] !== registryId) {
                                filtered.push(ids[i]);
                            }
                        }
                        ownerProfile.custom.giftRegistryListUUIDs = filtered.length > 0 ? JSON.stringify(filtered) : null;
                    }

                    ProductListMgr.removeProductList(registry);
                });
                deleted = true;
                info = 'Registry deleted.';
            } catch (e) {
                CustomLogger.error('ClearLastRegistryId failed for registry {0}: {1}', registryId, e.message);
                info = 'Failed to delete registry: ' + e.message;
            }
        } else {
            info = Resource.msg('error.registry.notfound', 'giftRegistry', null);
        }
    } else {
        info = Resource.msg('error.registry.notfound', 'giftRegistry', null);
    }

    session.privacy.lastCreatedRegistryId = null;

    res.json({ success: true, deleted: deleted, message: info });
    return next();
});

module.exports = server.exports();
