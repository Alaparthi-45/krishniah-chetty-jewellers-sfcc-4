'use strict';

var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');

/**
 * Get product schema information
 * @param {Object} product - Product Object
 *
 * @returns {Object} - Product Schema object
 */
function getProductSchema(product) {
    var schema = {
        '@context': 'http://schema.org/',
        '@type': 'Product',
        name: product.productName,
        sku: product.id,
        brand: product.brand,
        image: product.images.large ? product.images.large[0].url : null
    };
    if (product.price) {
        schema.offers = {};
        if (product.price.type === 'range') {
            schema.offers['@type'] = 'AggregateOffer';
            schema.offers.priceCurrency = product.price.currency;
            schema.offers.lowprice = product.price.min;
            schema.offers.highprice = product.price.max;
        } else {
            schema.offers['@type'] = 'Offer';
            if (product.price.sales) {
                schema.offers.price = product.price.sales.decimalPrice;
                schema.offers.priceCurrency = product.price.sales.currency;
            } else if (product.price.list) {
                schema.offers.priceCurrency = product.price.list.currency;
                schema.offers.price = product.price.list.decimalPrice;
            }
        }
        schema.offers.availability = 'http://schema.org/InStock';
        if (product.available) {
            if (product.availability && product.availability.messages[0] === require('dw/web/Resource').msg('label.preorder', 'common', null)) {
                schema.offers.availability = 'http://schema.org/PreOrder';
            }
        } else {
            schema.offers.availability = 'http://schema.org/OutOfStock';
        }
    }
    return schema;
}

/**
 * Get product listing page schema information
 * @param {List} productIds - Product Ids
 *
 * @returns {Object} - Listing Schema object
 */
function getListingPageSchema(productIds) {
    var schema = {
        '@context': 'http://schema.org/',
        '@type': 'ItemList',
        itemListElement: []
    };
    Object.keys(productIds).forEach(function (item) {
        var productID = productIds[item].productID;
        schema.itemListElement.push({
            '@type': 'ListItem',
            position: Number(item) + 1,
            url: require('dw/web/URLUtils').abs('Product-Show', 'pid', productID).toString()
        });
    });
    return schema;
}

/**
* Get breadcrumb page schema information
* @param {List} breadcrumbs - breadcrumbs
* @param {Object} product - product object containing productName and id
* @param {boolean} addHome - add home breadcrumb or not
*
* @returns {Object} - Listing Schema object
*/
function getBreadcrumbsSchema(breadcrumbs, product, addHome) {
    var schema = {
        '@context': 'http://schema.org/',
        '@type': 'BreadcrumbList',
        itemListElement: []
    };

    var index = 1;
    if (addHome) {
        schema.itemListElement.push({
            '@type': 'ListItem',
            position: 1,
            name: Resource.msg('breadcrumbs.home', 'common', null),
            item: URLUtils.abs('Home-Show').toString()
        });
        index += 1;
    }

    if (breadcrumbs) {
        breadcrumbs.forEach((breadcrumb) => {
            var schemaObj = {
                '@type': 'ListItem',
                position: index,
                name: breadcrumb.htmlValue,
                item: ''
            };

            if (breadcrumb.url) {
                if (typeof breadcrumb.url === 'string') {
                    schemaObj.item = breadcrumb.url;
                    schemaObj.item = encodeURI(breadcrumb.url);
                } else {
                    schemaObj.item = breadcrumb.url.abs().toString();
                    schemaObj.item = encodeURI(breadcrumb.url.abs().toString());
                }
            }

            schema.itemListElement.push(schemaObj);
            index += 1;
        });
    }

    if (product) {
        schema.itemListElement.push({
            '@type': 'ListItem',
            position: index,
            name: product && product.hlProductTitle ? product.hlProductTitle : '',
            item: URLUtils.abs('Product-Show', 'pid', product.id).toString()
        });
    }

    return schema;
}

module.exports = {
    getProductSchema: getProductSchema,
    getListingPageSchema: getListingPageSchema,
    getBreadcrumbsSchema: getBreadcrumbsSchema
};
