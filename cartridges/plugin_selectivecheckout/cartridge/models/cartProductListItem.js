'use strict';

var Resource = require('dw/web/Resource');

var preferences = require('*/cartridge/config/preferences');
var collections = require('*/cartridge/scripts/util/collections');
var priceFactory = require('*/cartridge/scripts/factories/price');
var ImageModel = require('*/cartridge/models/product/productImages');
var availability = require('*/cartridge/models/product/decorators/availability');
var readyToOrder = require('*/cartridge/models/product/decorators/readyToOrder');
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');
var variationAttributes = require('*/cartridge/models/product/decorators/variationAttributes');

/**
 * returns an array of listItemobjects bundled into an array
 * @param {dw.customer.ProductListItem} listItem - productlist Item
 * @returns {Array} an array of listItms
 */
function getBundledListItems(listItem) {
    var bundledItems = [];
    if (!(listItem && listItem.product && listItem.product.bundledProducts)) return bundledItems;

    listItem.product.bundledProducts.toArray().forEach(function (bundledItem) {
        var result = {
            pid: bundledItem.ID,
            productName: bundledItem.name,
            images: new ImageModel(bundledItem, { types: ['small'], quantity: 'single' })
        };
        if (!bundledItem.master) {
            variationAttributes(result, bundledItem.variationModel, {
                attributes: '*',
                endPoint: 'Variation'
            });
        }
        bundledItems.push(result);
    });
    return bundledItems || [];
}

/**
 * returns an array of options of a listItem
 * @param {dw.customer.ProductListItem} listItem - productlist Item
 * @returns {Array} an array of listItms options
 */
function getOptions(listItem) {
    var options = listItem.productOptionModel ? [] : false;
    if (options) {
        listItem.productOptionModel.options.toArray().forEach(function (option) {
            var selectedOption = listItem.productOptionModel.getSelectedOptionValue(option);
            var result = {
                displayName: option.displayName + ' ' + selectedOption.displayValue,
                displayValue: selectedOption.displayValue,
                optionId: option.ID,
                selectedValueId: selectedOption.ID
            };
            options.push(result);
        });
    }
    return options;
}

/**
 * returns an array of selected options that can be passed into cart
 * @param {Object[]} options - Array of options for a given product returned from getOptions function
 * @return {Object[]} an array of selected options
 */
function getSelectedOptions(options) {
    if (options) {
        return options.map(function (option) {
            return { optionId: option.optionId, selectedValueId: option.selectedValueId };
        });
    }
    return null;
}

/**
 * Constructs a string with the variant attributes and their values. Example for variant attributes are size and color
 * of a product. If the product has no attributes or the product is not a variant, it will return an empty string.
 * Example String: "Color:Red Size:M"
 * @param {dw.catalog.Product} product Product to get the list of variant attributes for.
 * @return {string} A list of variant attributes and their values.
 */
function getVariantAttributes(product) {
    if (!(product && product.variant) || !(product.variationModel && product.variationModel.getProductVariationAttributes())) return '';
    var attributes = collections.map(
        product.variationModel.getProductVariationAttributes(),
        function (attribute) {
            var attributeValue = product.variationModel.getSelectedValue(attribute);
            var attributeDisplayValue = attributeValue ? attributeValue.getDisplayValue() : null;
            return Resource.msgf(
                'variation.attribute.name.and.value',
                'productlist',
                null,
                attribute.getDisplayName(),
                attributeDisplayValue
            );
        }
    );
    return attributes.join(Resource.msg('list.joiner', 'productlist', null));
}

/**
 * set the max orderable quantity of the product.
 * @param {Object} product - api product object
 * @returns {number} - max quantity.
 */
function getMaxOrderQuantity(product) {
    var maxOrderQty = preferences.maxOrderQty || 50;
    var ATS = 0;

    if (product && product.availabilityModel && product.availabilityModel.inventoryRecord && product.availabilityModel.inventoryRecord.ATS && product.availabilityModel.inventoryRecord.ATS.value) {
        ATS = product.availabilityModel.inventoryRecord.ATS.value;
    }

    maxOrderQty = Math.min(maxOrderQty, ATS);
    return maxOrderQty;
}

/**
 * Return type of the current product
 * @param  {dw.catalog.ProductVariationModel} product - Current product
 * @return {string} type of the current product
 */
function getProductType(product) {
    var result;
    if (product.master) {
        result = 'master';
    } else if (product.variant) {
        result = 'variant';
    } else if (product.variationGroup) {
        result = 'variationGroup';
    } else if (product.productSet) {
        result = 'set';
    } else if (product.bundle) {
        result = 'bundle';
    } else if (product.optionProduct) {
        result = 'optionProduct';
    } else {
        result = 'standard';
    }
    return result;
}

/**
 * creates a plain object that contains product list item information
 * @param {dw.customer.ProductListItem} productListItemObject - productlist Item
 * @returns {Object} an object that contains information about the users address
 */
function createProductListItemObject(productListItemObject) {
    var result = {};

    if (productListItemObject && productListItemObject.product) {
        var product = productListItemObject.product;
        var options = getOptions(productListItemObject);
        var maxOrderQuantity = getMaxOrderQuantity(product);
        var priceTotal = {};
        var productType = getProductType(product);

        try {
            priceTotal = selectiveCheckoutHelper.getTotalPrice(productListItemObject);
        } catch (er) { /* do nothing */ }

        result = {
            id: productListItemObject.productID,
            productType: productType,
            UUID: productListItemObject.UUID,
            itemID: productListItemObject.ID,
            productName: product.name,
            quantityOptions: {
                minOrderQuantity: product.minOrderQuantity.value || 1,
                maxOrderQuantity: maxOrderQuantity || 1
            },
            qty: productListItemObject.quantityValue,
            lastModified: productListItemObject.getLastModified() ? productListItemObject.getLastModified().getTime() : new Date().getTime(),
            creationDate: productListItemObject.getCreationDate().getTime(),
            publicItem: productListItemObject.public,
            images: new ImageModel(product, { types: ['small'], quantity: 'single' }),
            price: priceFactory.getPrice(product, null, true, null, productListItemObject.productOptionModel),
            master: product.master,
            bundle: product.bundle,
            bundledProductLineItems: product.bundle ? getBundledListItems(productListItemObject) : [],
            options: options,
            selectedOptions: getSelectedOptions(options),
            variantAttributes: getVariantAttributes(product),
            priceTotal: priceTotal,
            quantity: productListItemObject.quantityValue,
            type: 'productListItem',
            giftRegistry: productListItemObject.custom.isGiftRegistry,
            availabilityStatusValue: product.custom.availabilityStatus.value,
            inscription: product.custom.inscription,
            availableForInStorePickup: product.custom.availableForInStorePickup,
            articleType: product.custom.articleType,
            metalPurity: product.custom.metalPurity,
            netMetalWeight: product.custom.netMetalWeight,
            netMetalWeightUnit: product.custom.netMetalWeightUnits.displayValue,
            size: product.custom.size,
            giftVoucher: product.custom.giftVoucher,
            paperGold: product.custom.paperGold,
            paperSilver: product.custom.paperSilver,
            coinOrBar: product.custom.coinOrBar,
            giftWrapAvailable: product.custom.giftWrapAvailable
        };
        readyToOrder(result, product.variationModel);
        availability(result, productListItemObject.quantityValue, product.minOrderQuantity.value, product.availabilityModel);
        if (!product.master && product.variant) {
            variationAttributes(result, product.variationModel, {
                attributes: '*',
                endPoint: 'Variation'
            });
        }
    } else {
        result = null;
    }
    return result;
}

/**
 * Address class that represents an productListItem
 * @param {dw.customer.ProductListItem} productListItemObject - Item in a product list
 * @constructor
 */
function productListItem(productListItemObject) {
    this.productListItem = createProductListItemObject(productListItemObject);
}

module.exports = productListItem;
