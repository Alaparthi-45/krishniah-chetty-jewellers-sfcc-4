'use strict';

var CSRFProtection = require('*/cartridge/scripts/middleware/csrf');
var server = require('server');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
var { currencyUpdate } = require('*/cartridge/scripts/middleware/middleware');
var URLUtils = require('dw/web/URLUtils');

/**
 * Inscription Form rendering controller
 */
server.get('Show', CSRFProtection.generateToken, function (req, res, next) {
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');

    var inscriptionForm = server.forms.getForm('inscriptionForm');
    var taxPercent = preferenceHelper.getCustomPreference('serviceTaxPercentage');
    var getCustomObject = CustomObjectMgr.getCustomObject('PersonalizationServices', 'Inscription');

    var textCharge = (getCustomObject && 'textCharge' in getCustomObject.custom) ? JSON.parse(getCustomObject.custom.textCharge) : 0;
    var imageCharge = (getCustomObject && 'imageCharge' in getCustomObject.custom) ? JSON.parse(getCustomObject.custom.imageCharge) : 0;

    // Convert charges to selected currency if not INR
    if (session.getCurrency().currencyCode !== 'INR') {
        textCharge = feedHelpers.priceByCurrency(textCharge, session.getCurrency().currencyCode + 'PriceBook');
        imageCharge = feedHelpers.priceByCurrency(imageCharge, session.getCurrency().currencyCode + 'PriceBook');
    }

    var inscriptionConfig = {
        title: (getCustomObject && 'displayName' in getCustomObject.custom) ? getCustomObject.custom.displayName : '',
        description: (getCustomObject && 'description' in getCustomObject.custom) ? getCustomObject.custom.description : '',
        characterLimit: (getCustomObject && 'messageCharLimit' in getCustomObject.custom) ? getCustomObject.custom.messageCharLimit : '',
        suggestions: (getCustomObject && 'MessageOptions' in getCustomObject.custom) ? getCustomObject.custom.MessageOptions : '',
        imageFormat: (getCustomObject && 'allowedImageFormats' in getCustomObject.custom) ? JSON.stringify(getCustomObject.custom.allowedImageFormats) : '',
        fontOptions: (getCustomObject && 'fontOptions' in getCustomObject.custom) ? JSON.parse(getCustomObject.custom.fontOptions) : '',
        textCharge: textCharge,
        imageCharge: imageCharge,
        maxImageSize: (getCustomObject && 'maxImageSize' in getCustomObject.custom) ? JSON.parse(getCustomObject.custom.maxImageSize) : 0
    };

    inscriptionConfig.imageFormatArray = inscriptionConfig.imageFormat
        .split(',')
        .map(function (f) {
            return '.' + f.replace(/"/g, '').trim();
        })
        .join(', ');

    var currencySymbol = session.currency.symbol || '₹';

    res.render('forms/inscriptionForm', {
        inscriptionForm: inscriptionForm,
        inscriptionConfig: inscriptionConfig,
        taxPercent: taxPercent,
        currencySymbol: currencySymbol,
        currencyCode: session.currency.currencyCode
    });
    next();
});

/**
 * Inscription Update on PLI
 */
server.post('Save', currencyUpdate, CSRFProtection.validateRequest, function (req, res, next) {
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentOrNewBasket();
    var File = require('dw/io/File');
    var Logger = require('dw/system/Logger');
    var logger = Logger.getLogger('Inscription', 'Save');
    var customer = req.currentCustomer.raw;

    var taxPercent = preferenceHelper.getCustomPreference('serviceTaxPercentage');
    var getCustomObject = CustomObjectMgr.getCustomObject('PersonalizationServices', 'Inscription');

    var inscriptionConfig = {
        characterLimit: (getCustomObject && 'messageCharLimit' in getCustomObject.custom) ? getCustomObject.custom.messageCharLimit : ''
    };
    var data = req.form;
    logger.info('Inscription Save started - ProductID: {0}, Customer: {1}', data.productID, customer.isAuthenticated() ? customer.profile.customerNo : 'Guest');

    var result = {};
    result.messageError = !data.message || data.message.trim() === '';
    result.imageError = !data.imageName;
    result.termsError = data.isTermsAgreed === false || data.isTermsAgreed === 'false';
    result.fontsError = !data.font;
    result.characterLimitError = data.message && data.message.length > inscriptionConfig.characterLimit;
    result.error = (result.messageError && result.imageError) || result.termsError || result.fontsError || result.characterLimitError;

    var textCharge = (getCustomObject && 'textCharge' in getCustomObject.custom) ? JSON.parse(getCustomObject.custom.textCharge) : 0;
    var imageCharge = (getCustomObject && 'imageCharge' in getCustomObject.custom) ? JSON.parse(getCustomObject.custom.imageCharge) : 0;
    var currencyCode = session.getCurrency().currencyCode;

    var totalInscribedChargeINR = (data.message ? textCharge : 0) + (data.imageName ? imageCharge : 0);
    var inrPrice = (data.message || data.imageName)
        ? ((1 + taxPercent / 100) * totalInscribedChargeINR) || 0
        : 0;

    if (currencyCode !== 'INR') {
        textCharge = feedHelpers.priceByCurrency(textCharge, currencyCode + 'PriceBook');
        imageCharge = feedHelpers.priceByCurrency(imageCharge, currencyCode + 'PriceBook');
    }
    var totalInscribedCharge = (data.message ? Number(textCharge) : 0) + (data.imageName ? Number(imageCharge) : 0);
    var inscribedGSTAmount = (taxPercent / 100) * totalInscribedCharge;

    inscriptionConfig = {
        characterLimit: (getCustomObject && 'messageCharLimit' in getCustomObject.custom) ? getCustomObject.custom.messageCharLimit : '',
        textCharge: textCharge,
        imageCharge: imageCharge
    };

    if (result.error) {
        logger.warn('Inscription validation failed - Errors: {0}', JSON.stringify(result));
        res.json({ result: result });
    } else {
        var totalCharge = 0;
        var webDavFileUrl = '';
        var keepExistingImage = data.keepExistingImage === 'true';

        if (data.message || data.imageName) {
            totalCharge = (1 + taxPercent / 100) * totalInscribedCharge;
        }

        // Handle file upload if image exists
        if (data.imageName && !keepExistingImage) {
            logger.info('Starting file upload - Image: {0}, Product: {1}', data.imageName, data.productID);

            var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');
            var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
            var productId = data.productID;
            var customerNumber = customer.isAuthenticated() ? customer.profile.customerNo : 'GuestUsers';
            var inscriptionJobId = preferenceHelper.getCustomPreference('inscriptionProductFolderJobID');

            if (inscriptionJobId) {
                ocapiHelper.executeOcapiJob({
                    jobId: inscriptionJobId,
                    parameters: {
                        customerNumber: customerNumber,
                        productId: productId
                    }
                });
            }

            var uploadResult = fileUploadHelper.uploadFile({
                req: req,
                targetPath: File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/Inscription/' + productId,
                customerNumber: customerNumber,
                libraryFolders: 'Inscription/' + productId
            });

            if (!uploadResult.success) {
                logger.error('File upload failed: {0}', uploadResult.error);
                res.json({ success: false, error: true, message: uploadResult.error });
                return next();
            }

            logger.info('File uploaded successfully: {0}', uploadResult.filePath);
            webDavFileUrl = fileUploadHelper.generateLibraryStaticUrl(customerNumber, 'Inscription/' + productId, uploadResult.fileName);
            logger.info('Generated image path: {0}', webDavFileUrl);
        } else if (keepExistingImage && data.imageName) {
            logger.info('Keeping existing image for product: {0}', data.productID);
            // Retrieve existing image URL from the product line item
            var productLineItems = currentBasket.getProductLineItems(data.productID);
            var productLineItem = productLineItems && productLineItems.length > 0 ? productLineItems[0] : null;
            if (productLineItem && productLineItem.custom.inscribedImage) {
                webDavFileUrl = productLineItem.custom.inscribedImage;
            }
        }

        var inscribedDetails = {
            inscribedText: data.message ? data.message : '',
            inscribedFont: data.font ? data.font : '',
            inscribedImage: webDavFileUrl || '',
            inscribedCharge: totalCharge || 0,
            inscribedImageName: data.imageName ? data.imageName : '',
            inscribedImageSize: data.imageSize ? data.imageSize : '',
            inscribedINRPrice: inrPrice || 0,
            totalInscribedCharge: totalInscribedCharge || 0,
            inscribedGSTAmount: inscribedGSTAmount || 0
        };

        var response = productHelpers.handleProductLineItemInscription(currentBasket, data.productID, true, inscribedDetails);
        logger.info('Inscription saved successfully - Product: {0}, Response: {1}', data.productID, JSON.stringify(response));

        result.error = false;
        result.response = response;
        result.inscribedImage = webDavFileUrl ? URLUtils.staticURL(URLUtils.CONTEXT_LIBRARY, null, webDavFileUrl).toString() : '';
        res.json({ result: result });
    }
    return next();
});

/**
 * Inscription Delete from PLI
 */
server.post('Delete', function (req, res, next) {
    var productHelpers = require('../scripts/helpers/productHelpers');
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentOrNewBasket();

    var data = req.form;
    var result = productHelpers.handleProductLineItemInscription(currentBasket, data.productID, false, null);
    res.json({ result: result });
    next();
});

/**
 * Prefill inscription modal if inscription exists in PLI
 */
server.post('Prefill', function (req, res, next) {
    var productHelpers = require('../scripts/helpers/productHelpers');
    var BasketMgr = require('dw/order/BasketMgr');
    var currentBasket = BasketMgr.getCurrentOrNewBasket();

    var data = req.form;
    var result = productHelpers.checkExistingLineItemInscription(currentBasket, data.productID);

    // Convert relative path to static URL for display
    if (result.inscribedImage && result.inscribedImage.indexOf('customers/') === 0) {
        result.inscribedImage = URLUtils.staticURL(URLUtils.CONTEXT_LIBRARY, null, result.inscribedImage).toString();
    } else if (result.inscribedImage && result.inscribedImage.indexOf('customers/') > -1) {
        var relativePath = result.inscribedImage.substring(result.inscribedImage.indexOf('customers/'));
        result.inscribedImage = URLUtils.staticURL(URLUtils.CONTEXT_LIBRARY, null, relativePath).toString();
    }

    res.json({ result: result });

    next();
});

/**
 * Get customer inscription images
 */
server.get('GetImages', function (req, res, next) {
    var customer = req.currentCustomer.raw;

    res.render('account/inscriptionImages', {
        customer: customer
    });

    next();
});

module.exports = server.exports();
