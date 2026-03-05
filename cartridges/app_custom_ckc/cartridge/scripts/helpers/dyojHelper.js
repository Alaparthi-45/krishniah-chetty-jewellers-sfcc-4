'use strict';

/**
 * DYOJ Helper - Design Your Own Jewellery
 */

var collections = require('*/cartridge/scripts/util/collections');
var File = require('dw/io/File');
var ProductMgr = require('dw/catalog/ProductMgr');
var Logger = require('dw/system/Logger');
var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');

/**
 * Handle multipart upload and job execution
 * @param {dw.system.Request} req - Request object
 * @param {string} customerNo - Customer Number
 * @returns {Object} Result with image URLs and form fields
 */
function handleMultipartUpload(req, customerNo) {
    var dyojLogger = Logger.getLogger('dyoj', 'helper');
    var uploadedImageUrls = [];
    var formFields = {};
    var productId = req.querystring.pid;
    var filenamePrefix = 'customizedImage';

    if (productId) {
        var apiProduct = ProductMgr.getProduct(productId);
        if (apiProduct && apiProduct.name) {
            // Sanitize product name: replace non-alphanumeric chars with underscore, trim
            filenamePrefix = apiProduct.name.replace(/[^a-zA-Z0-9]/g, '_').replace(/^_+|_+$/g, '');
        }
    }

    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');
    var fileCount = 0;

    try {
        fileUploadHelper.uploadMultipleFiles({
            req: req,
            targetPath: File.LIBRARIES + '/CKC/default/customers/' + customerNo + '/dyoj_customized_product_images/',
            fileNameGenerator: function (fileName) {
                var ext = fileName.substring(fileName.lastIndexOf('.'));
                var destFileName = filenamePrefix + (fileCount > 0 ? '_' + fileCount : '') + ext;
                var imageUrl = 'https://' + req.host + '/on/demandware.static/-/Sites-CKC-Library/default/customers/' + customerNo + '/dyoj_customized_product_images/' + encodeURIComponent(destFileName);
                uploadedImageUrls.push(imageUrl);
                fileCount++;
                return destFileName;
            }
        });

        dyojLogger.info('Multipart processing complete. Files processed: {0}', fileCount);

        // Collect other form fields
        req.httpParameterMap.getParameterNames().toArray().forEach(function (name) {
            formFields[name] = req.httpParameterMap.get(name).stringValue;
        });

        // Execute job to move images if any were uploaded
        if (uploadedImageUrls.length > 0) {
            dyojLogger.info('Executing CustomozeProductImageJob for {0} images', uploadedImageUrls.length);
            var customozeJobId = preferenceHelper.getCustomPreference('customizeProductImageJobID');
            if (customozeJobId) {
                ocapiHelper.executeOcapiJob({
                    jobId: customozeJobId,
                    parameters: {}
                });
            }
        }
    } catch (e) {
        dyojLogger.error('Error processing upload: {0}', e.message);
    }

    return {
        uploadedImageUrls: uploadedImageUrls,
        formFields: formFields
    };
}

/**
 * Process uploaded files from multipart request
 *
 * @param {dw.system.Request} req - SFCC request object
 * @param {string} paramName - HTTP parameter name
 * @returns {Array<Object>} Array of uploaded file metadata
 */
function processUploadedFiles(req, paramName) {
    if (!req || !req.httpParameterMap) {
        return [];
    }

    var param = req.httpParameterMap[paramName];
    if (!param || !param.submitted || !param.fileCount) {
        return [];
    }

    var files = [];

    for (var i = 0; i < param.fileCount; i++) {
        var file = param.getFile(i);
        if (file && file.fileName) {
            files.push({
                fileName: file.fileName,
                size: file.fileSize || 0,
                contentType: file.httpFileItem
                    ? file.httpFileItem.contentType
                    : null
            });
        }
    }

    return files;
}

/**
 * Format date string from DD/MM/YYYY to DD-MM-YYYY
 * @param {string} date - Date string
 * @returns {string} Formatted date
 */
function formatDeliveryDate(date) {
    if (!date) return '';
    var parts = date.split('/');
    // Check if format is DD/MM/YYYY
    if (parts.length === 3) {
        return parts[0] + '-' + parts[1] + '-' + parts[2];
    }
    return date;
}

/**
 * Build customization payload
 *
 * @param {Object} form - Request form object
 * @param {dw.system.Request} req - SFCC request object
 * @param {Array} uploadedImageUrls - Array of uploaded image URLs
 * @returns {Object} Customization payload
 */
function buildCustomizationPayload(form, req, uploadedImageUrls) {
    var profile = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile;
    var payload = {
        scenarioType: 'DYOJ',
        title: (profile && profile.custom && profile.custom.customerTitle && profile.custom.customerTitle.displayValue) || '',
        firstName: profile ? profile.firstName || '' : '',
        lastName: profile ? profile.lastName || '' : '',
        email: profile ? profile.email || '' : '',
        phone: profile ? profile.phoneHome || profile.phoneMobile || '' : '',
        countryCode: profile && profile.custom ? profile.custom.mobileDialingCode || '' : '',
        netWeight: form.productNetWeight ? Number(form.productNetWeight) : null,
        grossWeight: form.productGrossWeight ? Number(form.productGrossWeight) : null,
        metalType: form.metalType || '',
        polishType: form.polishType || '',
        settingType: form.settingType || '',
        quantity: form.quantity ? parseInt(form.quantity, 10) : 1,
        expectedDeliveryDate: formatDeliveryDate(form.expectedDeliveryDate),
        videoUrl: '',
        products: [],
        notes: form.customRequirements || '',
        fileUrl: []
    };

    /**
     * Products mapping
     * Supports diamond + gemstone OR single product
     */
    if (form.selectedDiamond) {
        payload.products.push({
            productId: form.selectedDiamond,
            productName: form.selectedDiamondName || ''
        });
    }

    if (form.selectedGemstone) {
        payload.products.push({
            productId: form.selectedGemstone,
            productName: form.selectedGemstoneName || ''
        });
    }

    if (uploadedImageUrls && uploadedImageUrls.length > 0) {
        payload.fileUrl = payload.fileUrl.concat(uploadedImageUrls);
    }

    if (req && req.httpParameterMap) {
        var video = req.httpParameterMap.videoReferenceLink;
        if (video && video.submitted) {
            payload.videoUrl = video.stringValue;
        }
    }

    return payload;
}

/**
 * Get online product IDs from category
 *
 * @param {dw.catalog.Category} category - Category object
 * @param {number} maxProducts - Maximum products to return
 * @returns {string[]} Array of product IDs
 */
function getOnlineProductIds(category, maxProducts) {
    if (!category || !category.online) {
        return [];
    }

    var limit = maxProducts || Number.MAX_SAFE_INTEGER;
    var result = [];
    var it = category.getProducts().iterator();

    while (it.hasNext() && result.length < limit) {
        var product = it.next();
        if (product && product.online) {
            result.push(product.ID);
        }
    }

    return result;
}

/**
 * Get online product IDs from category for a page
 *
 * @param {dw.catalog.Category} category - Category object
 * @param {number} startIndex - Zero-based start index
 * @param {number} pageSize - Page size
 * @returns {string[]} Array of product IDs
 */
function getOnlineProductIdsPaginated(category, startIndex, pageSize) {
    if (!category || !category.online) {
        return [];
    }

    var start = Math.max(0, parseInt(startIndex, 10) || 0);
    var size = Math.max(0, parseInt(pageSize, 10) || 0);

    if (!size) {
        return [];
    }

    var result = [];
    var it = category.getProducts().iterator();
    var index = 0;

    while (it.hasNext() && result.length < size) {
        var product = it.next();
        if (product && product.online) {
            if (index >= start) {
                result.push(product.ID);
            }
            index++;
        }
    }

    return result;
}

/**
 * Get category and product data for landing page
 *
 * @param {dw.catalog.Category} rootCategory - Root category
 * @param {number} maxProducts - Max products per category
 * @returns {Array<Object>} Category data array
 */
function getCategoryData(rootCategory, maxProducts) {
    var result = [];

    if (!rootCategory || !rootCategory.online) {
        return result;
    }

    collections.forEach(rootCategory.getSubCategories(), function (subCat) {
        if (!subCat || !subCat.online) return;

        var productIds = getOnlineProductIds(subCat, maxProducts);
        if (!productIds.length) return;

        var image = '';
        if (subCat.custom && subCat.custom.dyojCategoryImagePath) {
            image = subCat.custom.dyojCategoryImagePath.getAbsURL().toString();
        }

        result.push({
            category: {
                id: subCat.ID,
                name: subCat.displayName,
                image: image
            },
            productIds: productIds
        });
    });

    return result;
}

/**
 * Get custom attribute options for product
 *
 * @param {dw.catalog.Product} apiProduct - Product object
 * @param {string[]} attributeNames - Custom attribute IDs
 * @returns {Object} Attribute options map
 */
function getProductAttributeOptions(apiProduct, attributeNames) {
    if (!apiProduct || !attributeNames || !attributeNames.length) {
        return {};
    }

    var description = apiProduct.describe();
    var result = {};

    attributeNames.forEach(function (attrId) {
        var def = description.getCustomAttributeDefinition(attrId);
        if (!def || !def.values) return;

        var values = [];
        var it = def.values.iterator();

        while (it.hasNext()) {
            var val = it.next();
            values.push({
                value: val.value,
                label: val.displayValue || val.value
            });
        }

        if (values.length) {
            result[attrId] = values;
        }
    });

    return result;
}

module.exports = {
    buildCustomizationPayload: buildCustomizationPayload,
    processUploadedFiles: processUploadedFiles,
    getOnlineProductIds: getOnlineProductIds,
    getOnlineProductIdsPaginated: getOnlineProductIdsPaginated,
    getCategoryData: getCategoryData,
    getProductAttributeOptions: getProductAttributeOptions,
    handleMultipartUpload: handleMultipartUpload
};
