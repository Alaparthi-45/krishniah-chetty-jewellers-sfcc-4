'use strict';

/**
 * DiamondOnCall Product Helper
 * Transforms DiamondOnCall API data to SFCC product model format
 */

var Logger = require('dw/system/Logger');
var URLUtils = require('dw/web/URLUtils');
var Resource = require('dw/web/Resource');
var StringUtils = require('dw/util/StringUtils');

/**
 * Helper: Format price with currency symbol
 * @param {number} price - Price value
 * @param {string} currency - Currency code (INR or USD)
 * @returns {string} - Formatted price with symbol
 */
function formatPrice(price, currency) {
    var symbol = currency === 'INR' ? '\u20b9' : '$';

    if (price === null || price === undefined || price === '') {
        return symbol + '0';
    }

    var numericPrice = Number(price);
    if (Number.isNaN(numericPrice)) {
        return symbol + '0';
    }

    var locale = currency === 'INR' ? 'en_IN' : 'en_US';
    return symbol + StringUtils.formatNumber(numericPrice, '#,##0', locale);
}

/**
 * Helper: Generate product name from diamond data
 * @param {Object} data - Diamond data from API
 * @returns {string} - Generated product name
 */
function generateProductName(data) {
    var nameParts = [];
    if (data.CARAT) nameParts.push(data.CARAT + ' ct');
    if (data.SHAPE) nameParts.push(data.SHAPE);
    if (data.COLOR) nameParts.push(data.COLOR);
    if (data.CLARITY) nameParts.push(data.CLARITY);
    return nameParts.length > 0 ? nameParts.join(' ') + ' Diamond' : 'Diamond';
}

/**
 * Helper: Generate product description
 * @param {Object} data - Diamond data from API
 * @returns {string} - Generated description
 */
function generateDescription(data) {
    var desc = [];
    if (data.CUT) desc.push('Cut: ' + data.CUT);
    if (data.POLISH) desc.push('Polish: ' + data.POLISH);
    if (data.SYMMETRY) desc.push('Symmetry: ' + data.SYMMETRY);
    if (data.FLUORESCENCE) desc.push('Fluorescence: ' + data.FLUORESCENCE);
    if (data.LAB) desc.push('Lab: ' + data.LAB);
    if (data.CERTIFICATE_NO) desc.push('Certificate: ' + data.CERTIFICATE_NO);
    return desc.join(', ');
}

/**
 * Helper: Generate keywords for SEO
 * @param {Object} data - Diamond data from API
 * @returns {string} - Comma-separated keywords
 */
function generateKeywords(data) {
    var keywords = ['diamond'];
    if (data.SHAPE) keywords.push(data.SHAPE.toLowerCase());
    if (data.COLOR) keywords.push(data.COLOR.toLowerCase());
    if (data.CLARITY) keywords.push(data.CLARITY.toLowerCase());
    return keywords.join(', ');
}

/**
 * Transforms DiamondOnCall diamond data to SFCC product model
 * @param {Object} diamondData - Raw diamond data from API
 * @param {string} stockId - Stock ID
 * @returns {Object} - Product model compatible with PDP template
 */
function transformDiamondToProduct(diamondData, stockId) {
    if (!diamondData) {
        return null;
    }

    // Log the price data for debugging
    Logger.debug(
        'DiamondOnCall price data: TOTAL_PRICE={0}, PRICE_PER_CTS={1}, CURRENCY={2}',
        diamondData.TOTAL_PRICE,
        diamondData.PRICE_PER_CTS,
        diamondData.CURRENCY
    );

    var product = {
        // Basic product info
        id: 'DOC-' + stockId,
        ID: 'DOC-' + stockId,
        productName: generateProductName(diamondData),
        productType: 'standard',
        master: false,
        variant: false,

        // Product not in SFCC catalog
        isVirtual: true,
        isDiamondOnCall: true,

        // Availability
        available: true,
        availabilityMessage: 'Available',
        readyToOrder: true,
        orderable: true,
        productOrderable: true,

        // Pricing
        price: {
            sales: {
                value: diamondData.TOTAL_PRICE || diamondData.total_price || 0,
                currency: diamondData.CURRENCY || diamondData.currency || 'INR',
                formatted: formatPrice(diamondData.TOTAL_PRICE || diamondData.total_price, diamondData.CURRENCY || diamondData.currency),
                decimalPrice: (diamondData.TOTAL_PRICE || diamondData.total_price) ? (diamondData.TOTAL_PRICE || diamondData.total_price).toFixed(2) : '0.00'
            },
            list: null
        },
        pricePerCarat: {
            value: diamondData.PRICE_PER_CTS || diamondData.price_per_cts || 0,
            formatted: formatPrice(diamondData.PRICE_PER_CTS || diamondData.price_per_cts, diamondData.CURRENCY || diamondData.currency)
        },

        // Images
        images: {
            large: [{
                url: diamondData.IMAGE || '',
                alt: generateProductName(diamondData),
                title: generateProductName(diamondData)
            }],
            small: [{
                url: diamondData.IMAGE || '',
                alt: generateProductName(diamondData),
                title: generateProductName(diamondData)
            }]
        },

        // Video
        video: diamondData.VIDEO ? {
            url: diamondData.VIDEO,
            type: 'external'
        } : null,

        // Diamond specifications
        diamondSpecs: {
            stockId: diamondData.STOCK_ID,
            shape: diamondData.SHAPE || '',
            carat: diamondData.CARAT || 0,
            color: diamondData.FANCY_COLOR || 'N/A',
            clarity: diamondData.CLARITY || '',
            cut: diamondData.CUT || 'N/A',
            polish: diamondData.POLISH || '',
            symmetry: diamondData.SYMMETRY || '',
            fluorescence: diamondData.FLUORESCENCE || '',
            lab: diamondData.LAB || '',
            certificateNo: diamondData.CERTIFICATE_NO || '',
            certificateLink: diamondData.CERTIFICATE_LINK || '',

            // Measurements
            length: diamondData.LENGTH || 0,
            width: diamondData.WIDTH || 0,
            depth: diamondData.DEPTH || 0,
            depthPercent: diamondData.DEPTH_PER || 0,
            tablePercent: diamondData.TABLE_PER || 0,
            ratio: diamondData.RATIO || 0,

            // Additional attributes
            treatment: diamondData.TREATMENT || '',
            growthType: diamondData.Growth_Type || '',
            fancyIntensity: diamondData.FANCY_INTENSITY || '',
            fancyOvertone: diamondData.FANCY_OVERTONE || '',
            shade: diamondData.SHADE || '',
            milky: diamondData.MILKY || '',
            eyeClean: diamondData.EYE_CLEAN || '',

            // Girdle & Culet
            girdle: diamondData.GIRDLE || '',
            girdleCondition: diamondData.GIRDLE_CONDITION || '',
            culet: diamondData.CULET || '',

            // Crown & Pavilion
            crownAngle: diamondData.CROWNANGLE || '',
            crownHeight: diamondData.CROWNHEIGHT || '',
            pavilionAngle: diamondData.PAVILIONANGLE || '',
            pavilionHeight: diamondData.PAVILIONHEIGHT || '',

            keyToSymbol: diamondData.KEY_TO_SYMBOL || ''
        },

        // Shipping
        shippingDays: diamondData.Shipping_Days || 0,
        country: diamondData.COUNTRY || 'INDIA',

        // Breadcrumbs
        breadcrumbs: [],

        // URLs
        pdpUrl: URLUtils.url('Product-ShowDiamond', 'stockId', stockId).toString(),

        // SEO
        pageTitle: generateProductName(diamondData),
        pageDescription: generateDescription(diamondData),
        pageKeywords: generateKeywords(diamondData),

        // Quantity
        quantities: [{ value: '1', selected: true, url: '#' }],
        selectedQuantity: 1,
        minOrderQuantity: 1,
        maxOrderQuantity: 1,

        // Additional flags
        giftVoucher: false,
        coinOrBar: false,
        isCustomizable: false,
        inWishlist: false
    };

    return product;
}

/**
 * Validates stock ID format
 * @param {string} stockId - Stock ID to validate
 * @returns {boolean} - True if valid
 */
function isValidStockId(stockId) {
    if (!stockId) {
        return false;
    }

    // Stock ID should be numeric
    var stockIdNum = parseInt(stockId, 10);
    return !Number.isNaN(stockIdNum) && stockIdNum > 0;
}

/**
 * Creates breadcrumbs for diamond product
 * @param {Object} product - Product object
 * @returns {Array} - Breadcrumb array
 */
function createDiamondBreadcrumbs(product) {
    var breadcrumbs = [];

    breadcrumbs.push({
        htmlValue: Resource.msg('breadcrumbs.home', 'common', null),
        url: URLUtils.home().toString()
    });

    breadcrumbs.push({
        htmlValue: 'Lab Grown Diamonds',
        url: '#'
    });

    breadcrumbs.push({
        htmlValue: product.productName,
        url: product.pdpUrl
    });

    return breadcrumbs;
}

module.exports = {
    transformDiamondToProduct: transformDiamondToProduct,
    isValidStockId: isValidStockId,
    createDiamondBreadcrumbs: createDiamondBreadcrumbs,
    generateProductName: generateProductName
};
