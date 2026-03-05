'use strict';

var base = module.superModule;
var Transaction = require('dw/system/Transaction');
var OrderMgr = require('dw/order/OrderMgr');
var Currency = require('dw/util/Currency');
var System = require('dw/system/System');
var Logger = require('dw/system/Logger');
var ProductMgr = require('dw/catalog/ProductMgr');
var StoreMgr = require('dw/catalog/StoreMgr');

var somHelper = require('*/cartridge/scripts/helpers/somHelpers');
var SomOrderModel = require('*/cartridge/models/somOrder');

var productHelper = require('*/cartridge/scripts/helpers/productHelpers');
var utilHelpers = require('*/cartridge/scripts/helpers/utilHelpers');
var productDecorators = require('*/cartridge/models/product/decorators/index');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
// var commonHelpers = require('*/cartridge/scripts/helpers/commonHelpers');
var somPreferences = require('*/cartridge/config/somPreferences');
var som = require('*/cartridge/scripts/som');
var paperGoldOrdersLog = Logger.getLogger('paperGoldOrders', 'paperGoldOrders');
var paperSilverOrdersLog = Logger.getLogger('paperSilverOrders', 'paperSilverOrders');
var giftVoucherProductsLog = Logger.getLogger('giftVoucherProducts', 'giftVoucherProducts');
var serviceBaseOrdersLog = Logger.getLogger('serviceBasedOrders', 'serviceBasedOrders');
/**
 * Get Order fulfillment status
 * @param {Object} OrderModel - an object of the customer order
 * @returns {string} fulfillment status
 */
function getFulfillmentStatus(OrderModel) {
    var fulfillmentStatus = '';
    if (OrderModel.orderedStatusGroupItems.length > 0) {
        fulfillmentStatus = somPreferences.statusOrdered;
    } else if (OrderModel.inProgressStatusGroupItems.length > 0) {
        fulfillmentStatus = somPreferences.statusInProgress;
    } else if (OrderModel.shippedStatusGroupItems.length > 0) {
        fulfillmentStatus = somPreferences.statusShipped;
    }
    return fulfillmentStatus;
}

/**
 * Split ordered items by type
 * @param {Object} somApiOrder - response object from SOM
 * @returns {Array} returns product lists grouped by type
 */
function splitDeliveryItems(somApiOrder) {
    var items = {
        Product: [],
        Other: []
    };
    for (var i = 0; i < somApiOrder.OrderItemSummaries.records.length; i++) {
        var item = somApiOrder.OrderItemSummaries.records[i];
        // TODO: change delivery recognise
        if (item.TypeCode === 'Product') {
            items.Product.push(item);
        } else {
            items.Other.push(item);
        }
    }
    return items;
}

/**
 * Updates line-item and order-level custom attributes
 *
 * @param {Object} order - The view data object passed from the controller.
 */
function postOrderAdjustmentUpdate(order) {
    var logger = Logger.getLogger('orderPromotion', 'orderPromotion');
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
    /** @type {{GiftVoucher: Array, sfccPromotions: Array<{promotionId: string}>}} */
    var orderAdjustmentData = {
        GiftVoucher: [],
        sfccPromotions: []
    };

    if (order) {
        // Line-item level adjustments
        var allLineItems = order.getAllProductLineItems().toArray();
        var isErpDiscountApplied = false;
        var isEcomPromotionApplied = false;

        allLineItems.forEach(function (pli) {
            // Reset adjustment data for each line item to prevent duplication
            /** @type {{loyalityPoints: Array, DiscountVoucher: Array, RateProtectionPlan: Array, MyDay: Array, sfccPromotions: Array<{promotionId: string}>}} */
            var pliAdjustmentData = {
                loyalityPoints: [],
                DiscountVoucher: [],
                RateProtectionPlan: [],
                MyDay: [],
                sfccPromotions: []
            };

            // Calculate ERP Discount (List Price - Sale Price)
            try {
                var listPrice = productPriceHelpers.getListPrice(pli.product);
                var salePrice = pli.basePrice;

                if (listPrice.available && salePrice.available && listPrice.value > salePrice.value) {
                    isErpDiscountApplied = true;
                }
            } catch (e) {
                logger.error('Error calculating ERP Discount for product: ' + pli.productID + ', Error: ' + e.message);
            }

            var priceAdjustments = pli.getPriceAdjustments().toArray();
            priceAdjustments.forEach(function (adj) {
                var type = adj.custom && adj.custom.adjustmentType ? adj.custom.adjustmentType : null;
                var adjObject = {};

                if (type === 'LoyaltyPoints') {
                    adjObject = {
                        promotionId: adj.promotionID || '',
                        adjustmentType: type,
                        externalAdjustmentId: (adj.custom && adj.custom.externalAdjustmentId) || '',
                        loyaltyPointsApplied: (adj.custom && adj.custom.loyaltyPointsApplied) || ''
                    };
                    pliAdjustmentData.loyalityPoints.push(adjObject);
                } else if (type === 'DiscountVoucher') {
                    adjObject = {
                        promotionId: adj.promotionID || '',
                        adjustmentType: type,
                        externalAdjustmentId: (adj.custom && adj.custom.externalAdjustmentId) || '',
                        DiscountVoucherNumber: (adj.custom && adj.custom.externalAdjustmentId) || '',
                        DiscountVoucherAmount: (adj.custom && adj.custom.discountVoucherAmountApplied) || ''
                    };
                    pliAdjustmentData.DiscountVoucher.push(adjObject);
                } else if (type === 'RPP') {
                    var rppPlanVal = (pli.custom && pli.custom.rppPlanID) || '';
                    if (rppPlanVal && Array.isArray(rppPlanVal)) {
                        try {
                            rppPlanVal = rppPlanVal[0];
                        } catch (e) {
                            rppPlanVal = '';
                        }
                    }
                    adjObject = {
                        promotionId: adj.promotionID || '',
                        adjustmentType: type,
                        externalAdjustmentId: (adj.custom && adj.custom.externalAdjustmentId) || '',
                        rppPlanID: rppPlanVal || '',
                        rppBenefitAppliedAmount: (adj.custom && adj.custom.rppBenefitAppliedAmount) || '',
                        rppInstallmentAppliedAmount: (adj.custom && adj.custom.rppInstallmentAppliedAmount) || '',
                        rppTotalAppliedAmount: (adj.custom && adj.custom.rppTotalAppliedAmount) || '',
                        benefitType: (adj.custom && adj.custom.rppBenefitType) || '',
                        Status: (adj.custom && adj.custom.rppStatus) || '',
                        amountSettledG: (adj.custom && adj.custom.amountSettledG) || ''
                    };
                    pliAdjustmentData.RateProtectionPlan.push(adjObject);
                } else if (type === 'MyDayDiscount') {
                    adjObject = {
                        promotionId: adj.promotionID || '',
                        adjustmentType: type,
                        externalAdjustmentId: (adj.custom && adj.custom.externalAdjustmentId) || '',
                        myDayReferenceId: (adj.custom && adj.custom.myDayReferenceId) || '',
                        myDayDiscountPercentage: (adj.custom && adj.custom.myDayDiscountPercentage) || '',
                        myDayDiscountAmount: (adj.custom && adj.custom.myDayDiscountAmount) || ''
                    };
                    pliAdjustmentData.MyDay.push(adjObject);
                }

                // Collect only system-applied promotions (not manual adjustments)
                try {
                    var isManual = (typeof adj.manual !== 'undefined') ? adj.manual : false;
                    if (!isManual) {
                        pliAdjustmentData.sfccPromotions.push({
                            promotionId: adj.promotionID || ''
                        });
                        isEcomPromotionApplied = true;
                        logger.debug('PLI Promotion Added - Product: ' + pli.productID + ', Promo: ' + adj.promotionID);
                    } else {
                        logger.debug('PLI Manual/Custom Adjustment Skipped - Product: ' + pli.productID + ', Promo: ' + adj.promotionID + ', Type: ' + type + ', isManual: ' + isManual);
                    }
                } catch (e) {
                    logger.error('PLI Promotion Error - Product: ' + pli.productID + ', Error: ' + e.message);
                }
            });
            pli.custom.appliedAdjustments = JSON.stringify(pliAdjustmentData);

            // Reformat BOPIS date to YYYY-MM-DD
            var dateValue = pli.custom.bopisDate; // this is a Date object
            if (dateValue instanceof Date) {
                var year = dateValue.getFullYear();
                var month = String(dateValue.getMonth() + 1).padStart(2, '0');
                var day = String(dateValue.getDate()).padStart(2, '0');

                pli.custom.bopisDateFormatted = `${year}-${month}-${day}`;
            }
        });

        // Set Order Level ERP Discount
        try {
            order.custom.erpDiscountApplied = isErpDiscountApplied;
        } catch (e) {
            logger.error('Error setting Order ERP Discount: ' + e.message);
        }

        // Order-level adjustments (gift/prepaid vouchers)
        if (order && order.getPriceAdjustments) {
            var orderAdjs = order.getPriceAdjustments().toArray();
            orderAdjs.forEach(function (adj) {
                var type = adj.custom && adj.custom.adjustmentType ? adj.custom.adjustmentType : null;
                var adjObject = {};

                if (type === 'PrepaidVoucher') {
                    adjObject = {
                        promotionId: adj.promotionID || '',
                        adjustmentType: type,
                        externalAdjustmentId: adj.custom.externalAdjustmentId || '',
                        GiftVoucherNumber: adj.custom.externalAdjustmentId || '',
                        prepaidVoucherAmountApplied: adj.custom.prepaidVoucherAmountApplied || ''
                    };
                    orderAdjustmentData.GiftVoucher.push(adjObject);
                }
                // Collect only system-applied order-level promotions (exclude custom adjustments)
                try {
                    var isOrderAdjManual = (typeof adj.manual !== 'undefined') ? adj.manual : false;
                    var isOrderCustomAdjustment = type !== null || adj.promotionID === 'RoundOffAdjustment';
                    if (!isOrderAdjManual && !isOrderCustomAdjustment) {
                        orderAdjustmentData.sfccPromotions.push({
                            promotionId: adj.promotionID || ''
                        });
                        isEcomPromotionApplied = true;
                        logger.debug('Order Promotion Added - Order: ' + order.orderNo + ', Promo: ' + adj.promotionID);
                    } else {
                        logger.debug('Order Manual/Custom Adjustment Skipped - Order: ' + order.orderNo + ', Promo: ' + adj.promotionID + ', Type: ' + type + ', isManual: ' + isOrderAdjManual);
                    }
                } catch (e) {
                    logger.error('Order Promotion Error - Order: ' + order.orderNo + ', Error: ' + e.message);
                }
            });
            order.custom.appliedAdjustments = JSON.stringify(orderAdjustmentData);
            var currencyCode = session.custom.currencyCode ? Currency.getCurrency(session.custom.currencyCode) : null;
            order.custom.currencyCode = currencyCode ? currencyCode.getCurrencyCode() : 'INR';
            var exchangeRate;
            if (order.custom.currencyCode !== 'INR') {
                try {
                    var priceBookPrefName = order.custom.currencyCode + 'PriceBook';
                    var PriceBookConfig = System.getPreferences().getCustom()[priceBookPrefName];
                    if (PriceBookConfig) {
                        var parsedConfig = JSON.parse(PriceBookConfig);
                        exchangeRate = parsedConfig[0]['exchange-rate'];
                    }
                } catch (e) {
                    Logger.error('Error parsing price book config for ' + order.custom.currencyCode + ': ' + e.message);
                }
                order.custom.currencyExchangeRate = exchangeRate;
            }

            // Check for Coupons
            if (order.couponLineItems && order.couponLineItems.length > 0) {
                isEcomPromotionApplied = true;
            }

            order.custom.ecomPromotionApplied = isEcomPromotionApplied;
            // Set metal rates at order level
            // var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');
            order.custom.metalRate = productPriceHelpers.getMetalRatesData();

            // Set billing information
            var billingAddress = order.billingAddress;
            if (billingAddress) {
                order.custom.billingInformation = JSON.stringify({
                    customerTitle: (billingAddress.custom && billingAddress.custom.customerTitle) ? billingAddress.custom.customerTitle.value : '',
                    firstName: billingAddress.firstName || '',
                    lastName: billingAddress.lastName || '',
                    email: billingAddress.custom.email || '',
                    mobileDialingCode: (billingAddress.custom && billingAddress.custom.mobileDialingCode) ? billingAddress.custom.mobileDialingCode : '',
                    phone: billingAddress.phone || ''
                });
            }

            // Set shipping information for each shipment
            var shipments = order.getShipments().toArray();
            shipments.forEach(function (shipment) {
                var shippingAddress = shipment.shippingAddress;
                if (shippingAddress) {
                    shipment.custom.shippingInformation = JSON.stringify({
                        customerTitle: (shippingAddress.custom && shippingAddress.custom.customerTitle) ? shippingAddress.custom.customerTitle.value : '',
                        firstName: shippingAddress.firstName || '',
                        lastName: shippingAddress.lastName || '',
                        email: shippingAddress.custom.email || '',
                        mobileDialingCode: (shippingAddress.custom && shippingAddress.custom.mobileDialingCode) ? shippingAddress.custom.mobileDialingCode : '',
                        phone: shippingAddress.phone || ''
                    });
                }
            });
        }

        // Set account information
        var profile = order.customer.profile;
        if (profile) {
            var dateOfBirth = '';
            if (profile && profile.birthday) {
                var dob = new Date(profile.birthday);
                var dobMonth = String(dob.getMonth() + 1).padStart(2, '0');
                var dobDay = String(dob.getDate()).padStart(2, '0');
                var dobYear = dob.getFullYear();
                dateOfBirth = dobMonth + '/' + dobDay + '/' + dobYear;
            }
            order.custom.accountInformation = JSON.stringify({
                customerTitle: (profile.custom && profile.custom.customerTitle) ? profile.custom.customerTitle.value : '',
                customerNumber: profile.customerNo || '',
                firstName: profile.firstName || '',
                lastName: profile.lastName || '',
                email: profile.email || '',
                mobileDialingCode: (profile.custom && profile.custom.mobileDialingCode) ? profile.custom.mobileDialingCode : '',
                phone: profile.phoneHome || '',
                customerRecordType: (profile && profile.custom.customerRecordType.value) ? profile.custom.customerRecordType.value : '',
                customerType: (profile && profile.custom.customerType.value) ? profile.custom.customerType.value : '',
                gender: (profile.gender && profile.gender.value) ? profile.gender.value : '',
                dateOfBirth: dateOfBirth,
                gstnumber: (profile.custom && profile.custom.gstnumber) ? profile.custom.gstnumber : '',
                companyName: (profile && profile.companyName) ? profile.companyName : '',
                panCardSubmitted: (profile.custom && profile.custom.panCardSubmitted) ? profile.custom.panCardSubmitted : '',
                panCardFileUrl: (profile.custom && profile.custom.panCardFilePath) ? profile.custom.panCardFilePath : '',
                panCardNumber: (profile.custom && profile.custom.panCardNumber) ? profile.custom.panCardNumber : '',
                form60FileUrl: (profile.custom && profile.custom.form60FilePath) ? profile.custom.form60FilePath : ''
            });
        }
    }
}

/**
 * Updates order-level custom attributes (erpCustomerId and gender)
 * using the corresponding customer profile attributes after order placement.
 *
 * @param {Object} order - The order object.
 *
 * @returns {void}
 */
function postOrderUpdate(order) {
    if (order && order.orderNo) {
        var currentOrder = OrderMgr.getOrder(order.orderNo);
        if (currentOrder) {
            var profile = currentOrder.customer.profile;
            Transaction.wrap(function () {
                if (profile && profile.custom.erpCustomerId) {
                    currentOrder.custom.erpCustomerId = profile.custom.erpCustomerId;
                }
                if (currentOrder) {
                    var paymentInstruments = currentOrder.getPaymentInstruments();
                    currentOrder.custom.paymentMode = (paymentInstruments.length > 0 && paymentInstruments[0].getPaymentMethod()) ? paymentInstruments[0].getPaymentMethod() : '';
                }
                postOrderAdjustmentUpdate(currentOrder);
            });
        }
    }
}

/**
 * Builds a formatted confirmation date and time object (IST) from the given creation date.
 *
 * @param {Date|dw.util.Calendar|number|string} creationDate
 *   The order creation date/time value used to initialize a {@link dw.util.Calendar}.
 *   Typically a JavaScript {@link Date} or a SFCC date/time value accepted by {@link dw.util.Calendar}.
 * @returns {{date: string, time: string}}
 *   An object containing:
 *   - `date`: formatted as `dd/MM/yyyy`
 *   - `time`: formatted as `hh:mm a`
 */
function getConfirmationDateTime(creationDate) {
    var Calendar = require('dw/util/Calendar');
    var StringUtils = require('dw/util/StringUtils');

    var calendar = new Calendar(creationDate);
    calendar.setTimeZone('Asia/Kolkata'); // IST (UTC +05:30)

    return {
        date: StringUtils.formatCalendar(calendar, 'dd/MM/yyyy'),
        time: StringUtils.formatCalendar(calendar, 'hh:mm a')
    };
}

/**
 * Calculate date range for past one month from today
 * @returns {Object} - Object containing startDate and endDate in DD.MM.YYYY format
 */
function getPastMonthDateRange() {
    var today = new Date();
    var oneMonthAgo = new Date();
    oneMonthAgo.setDate(today.getDate() - 30);

    // Format dates as DD.MM.YYYY
    var formatDate = function (date) {
        var day = String(date.getDate()).padStart(2, '0');
        var month = String(date.getMonth() + 1).padStart(2, '0');
        var year = date.getFullYear();
        return day + '.' + month + '.' + year;
    };

    return {
        startDate: formatDate(oneMonthAgo),
        endDate: formatDate(today)
    };
}

/**
 * Sort orders by orderDate in ascending order
 * @param {Array} orders - Array of order objects
 * @returns {Array} - Sorted array of orders
 */
function sortOrdersByDate(orders) {
    if (!Array.isArray(orders)) {
        return [];
    }

    return orders.sort(function (a, b) {
        var dateA = new Date(a.orderDate);
        var dateB = new Date(b.orderDate);

        // Handle invalid dates
        if (Number.isNaN(dateA.getTime()) && Number.isNaN(dateB.getTime())) {
            return 0;
        }
        if (Number.isNaN(dateA.getTime())) {
            return 1; // Move invalid dates to end
        }
        if (Number.isNaN(dateB.getTime())) {
            return -1; // Move invalid dates to end
        }

        return dateA - dateB; // Ascending order
    });
}

/**
 * Filter orders where orderSlNo is exactly divisible by 150
 * @param {Array} orders - Array of order objects
 * @returns {Array} - Filtered array of orders
 */
function filteredShowroomOrders(orders) {
    var returnObj = {};
    returnObj.mainOrders = [];
    returnObj.allShowRoomOrders = [];

    let mainOrder;
    let consecutiveOrderNo;
    var showRoomCustomOrderList = preferenceHelper.getCustomPreference('elgibleShowroomCustomOrderList') ? preferenceHelper.getCustomPreference('elgibleShowroomCustomOrderList') : ['J101', 'J102', 'J103', 'S101', 'S102', 'S104'];

    var allFilteredOrders = orders.filter(function (order) {
        var slNo = parseInt(order.orderSlNo, 10);
        var isMainOrder = !Number.isNaN(slNo) && slNo % 150 === 0;
        if (isMainOrder) {
            mainOrder = order;
            returnObj.mainOrders.push(order);
        }
        if (mainOrder && ((parseInt(mainOrder.orderSlNo, 10) + 1) === parseInt(order.orderSlNo, 10))) {
            consecutiveOrderNo = order.orderSlNo;
            returnObj.mainOrders.push(order);
        } else {
            mainOrder = '';
        }
        if (consecutiveOrderNo && ((parseInt(consecutiveOrderNo, 10) + 1) === parseInt(order.orderSlNo, 10))) {
            returnObj.mainOrders.push(order);
            consecutiveOrderNo = order.orderSlNo;
        } else {
            consecutiveOrderNo = '';
        }
        var orderStatus = order.orderStatus.toLowerCase() !== 'cancelled';
        var orderType = order.orderType === 'ZCO' || '';
        var orderTokenStoreId = showRoomCustomOrderList.includes(order.orderTakenStoreId);
        return orderStatus && orderType && orderTokenStoreId;
    });

    returnObj.allShowRoomOrders = allFilteredOrders;
    return returnObj;
}

/**
 * Combine and filter orders from CKCPL and CKCJ services
 * @param {Array|Object} ckcplOrders - Orders from CKCPL service
 * @param {Array|Object} ckcjOrders - Orders from CKCJ service
 * @returns {Array} - Combined and filtered orders as single list
 */
function combineAndFilterOrders(ckcplOrders, ckcjOrders) {
    var allOrders = [];

    // Handle CKCPL orders
    if (ckcplOrders.ok && ckcplOrders.object && ckcplOrders.object.length > 0) {
        allOrders.push.apply(allOrders, ckcplOrders.object);
    }

    // Handle CKCJ orders
    if (ckcjOrders.ok && ckcjOrders.object && ckcjOrders.object.length > 0) {
        allOrders.push.apply(allOrders, ckcjOrders.object);
    }

    // Filter out SETTLED orders
    allOrders = allOrders.filter(function (order) {
        return order.orderStatus !== 'SETTLED';
    });

    var filteredOrders = filteredShowroomOrders(allOrders);
    // Create sorted orders object
    var sortedOrders = {};
    for (var status in filteredOrders.mainOrders) { // eslint-disable-line
        sortedOrders[status] = sortOrdersByDate(filteredOrders.mainOrders[status]);
    }
    return {
        mainOrderentities: filteredOrders.mainOrders,
        sortedOrders: sortedOrders,
        allShowRoomOrders: filteredOrders.allShowRoomOrders
    };
}

/**
 * Filter showroom design orders
 * @param {Array} orders - Array of order objects
 * @returns {Object} - Filtered orders
 */
function filterShowroomDesignOrders(orders) {
    var allOrders = [];
    if (orders && orders.itOrder && orders.itOrder.length > 0) {
        allOrders.push.apply(allOrders, orders.itOrder);
    }

    return {
        mainOrderentities: allOrders
    };
}

/**
 * Get store name from store ID with error handling
 * @param {string} storeId - The store ID to lookup
 * @returns {string} - The store name or store ID as fallback
 */
function getStoreName(storeId) {
    if (!storeId) {
        return '';
    }

    try {
        var store = StoreMgr.getStore(storeId);
        return store && store.name ? store.name : storeId;
    } catch (e) {
        Logger.error('Error retrieving store name for store ID ' + storeId + ': ' + e.message);
        return storeId; // Fallback to store ID if error occurs
    }
}

/**
 * Returns only failed orders for the current customer using getOrders() and filtering
 * @param {Object} currentCustomer - SFCC currentCustomer object
 * @returns {Object} - Object with ok flag and array of failed order models
 */
function getFailedOrders(currentCustomer) {
    var orders = [];
    var orderIter = OrderMgr.searchOrders('customerNo = {0} AND status != {1} AND status != {2}', 'creationDate desc', currentCustomer.profile.customerNo, 2, 3);
    while (orderIter.hasNext()) {
        orders.push(orderIter.next());
    }
    orderIter.close();

    return {
        ok: true,
        orders: orders
    };
}

/**
 * Extends base addProductData to add product ID to the order item.
 *
 * @param {Object} orderItem - The order item object.
 * @param {string} currencyCode - The currency code used for formatting prices.
 */
function addProductData(orderItem, currencyCode) {
    var giftVoucherArticleType = preferenceHelper.getCustomPreference('giftVoucherArticleType');
    var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType');
    var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType');
    var productID = orderItem.sfccProductId ? orderItem.sfccProductId : orderItem.productCode;
    var apiProduct = ProductMgr.getProduct(productID);
    serviceBaseOrdersLog.debug('Adding product data for order item. Product ID: ' + productID + ', Order Item ID: ' + orderItem.ID);
    if (apiProduct !== null) {
        var variationsPLI = productHelper.getVariationModel(apiProduct, null);
        if (variationsPLI) {
            apiProduct = variationsPLI.getSelectedVariant() || apiProduct; // eslint-disable-line
        }

        // Immediate return check
        var nonRMA = false;
        if (somPreferences.checkNonRMA && apiProduct.custom[somPreferences.nonRMAProductCustomAttribute]) {
            nonRMA = apiProduct.custom[somPreferences.nonRMAProductCustomAttribute];
        }

        // Return Order RMA check
        var nonReturnOrderRMA = false;
        if (somPreferences.checkNonReturnOrderRMA && apiProduct.custom[somPreferences.nonReturnOrderRMAProductCustomAttribute]) {
            nonReturnOrderRMA = apiProduct.custom[somPreferences.nonReturnOrderRMAProductCustomAttribute];
        }

        var product = Object.create(null);
        var productType = productHelper.getProductType(apiProduct);
        // var returnStatusResult = commonHelpers.getProductReturnStatus(apiProduct.ID);
        // var returnEnabled = returnStatusResult.returnEnabled;
        productDecorators.base(product, apiProduct, productType);
        productDecorators.images(product, apiProduct, { types: ['small'], quantity: 'single' });
        productDecorators.variationAttributes(product, variationsPLI, {
            attributes: 'selected'
        });

        var quantity;
        var grossPrice;
        if (orderItem.quantityCanceled !== 0) {
            var cancelOrderProduct = orderItem.cancelOrderProduct;
            quantity = cancelOrderProduct && cancelOrderProduct.Quantity__c ? cancelOrderProduct.Quantity__c : 0;
            grossPrice = orderItem
                && orderItem.cancelProductPrice
                ? Math.abs(orderItem.cancelProductPrice)
                : null;
        }
        if (orderItem.returnOrderProduct) {
            var returnOrderProduct = orderItem.returnOrderProduct;
            quantity = returnOrderProduct && returnOrderProduct.QuantityExpected ? returnOrderProduct.QuantityExpected : 0;
            grossPrice = returnOrderProduct && returnOrderProduct.TotalAmount ? returnOrderProduct.TotalAmount : null;
        }
        var productDisplay;
        var articleTypeValue = apiProduct.custom && apiProduct.custom.articleType ? apiProduct.custom.articleType : '';
        var serviceBasedProduct = apiProduct && apiProduct.custom && apiProduct.custom.isServiceBasedOrder ? apiProduct.custom.isServiceBasedOrder : false;
        if (articleTypeValue === giftVoucherArticleType || articleTypeValue === paperGoldArticleType || articleTypeValue === paperSilverArticleType || serviceBasedProduct) {
            productDisplay = false;
        } else {
            productDisplay = true;
        }

        orderItem.ID = apiProduct.ID;
        orderItem.productName = product.productName; // eslint-disable-line no-param-reassign

        orderItem.productDisplay = productDisplay;

        orderItem.Qty = orderItem.quantityOrdered ? orderItem.quantityOrdered : quantity; // eslint-disable-line no-param-reassign
        orderItem.Size = apiProduct.custom && apiProduct.custom.size ? apiProduct.custom.size : ''; // eslint-disable-line no-param-reassign
        orderItem.Purity = apiProduct.custom && apiProduct.custom.metalPurity ? apiProduct.custom.metalPurity.displayValue : ''; // eslint-disable-line no-param-reassign
        orderItem.netWeight = apiProduct.custom && apiProduct.custom.netMetalWeight ? apiProduct.custom.netMetalWeight : '';
        orderItem.grossWeight = apiProduct.custom && apiProduct.custom.grossItemWeight ? apiProduct.custom.grossItemWeight : '';
        // Get store name using helper function
        orderItem.showroomName = getStoreName(apiProduct.custom && apiProduct.custom.storeId ? apiProduct.custom.storeId : ''); // eslint-disable-line no-param-reassign
        // Use product-level returnEnabled if available, otherwise fall back to order-level
        // orderItem.returnEnabled = returnEnabled !== null && returnEnabled !== undefined ? returnEnabled : (orderItem.orderReturnEnabled || false); // eslint-disable-line no-param-reassign
        orderItem.variationAttributes = product.variationAttributes; // eslint-disable-line no-param-reassign
        orderItem.images = product.images; // eslint-disable-line no-param-reassign
        var resolvedQuantity = orderItem.quantityOrdered ? orderItem.quantityOrdered : quantity;
        var resolvedUnitPrice = (typeof orderItem.price !== 'undefined' && orderItem.price !== null) ? orderItem.price : grossPrice;
        orderItem.cost = orderItem.cost || (resolvedUnitPrice ? (resolvedUnitPrice * resolvedQuantity) : 0); // eslint-disable-line no-param-reassign
        orderItem.totalPrice = utilHelpers.formatMoney(orderItem.cost, currencyCode); // eslint-disable-line no-param-reassign
        orderItem.nonRMA = nonRMA; // eslint-disable-line no-param-reassign
        orderItem.nonReturnOrderRMA = nonReturnOrderRMA; // eslint-disable-line no-param-reassign
        orderItem.quantityAvailableToReturn = (orderItem.nonRMA && orderItem.nonReturnOrderRMA) ? 0 : orderItem.quantityAvailableToReturn; // eslint-disable-line no-param-reassign
        orderItem.quantityAvailableToReturnTotalPrice = orderItem.quantityAvailableToReturnTotalPrice ? utilHelpers.formatMoney(orderItem.quantityAvailableToReturnTotalPrice, currencyCode) : ''; // eslint-disable-line no-param-reassign
        orderItem.getTotalPriceByStatus = function (status) { // eslint-disable-line no-param-reassign
            var orderquantity = orderItem.quantityOrdered;
            if (status === somPreferences.statusReturnInitiated) {
                orderquantity = orderItem.quantityReturnInitiated;
            } else if (status === somPreferences.statusReturned) {
                orderquantity = orderItem.quantityReturned;
            } else if (status === somPreferences.statusCancelled) {
                orderquantity = orderItem.quantityCancelled;
            }
            var formattedPrice = utilHelpers.formatMoney(
                orderquantity ? orderquantity * orderItem.price : quantity * (grossPrice || 0),
                orderItem.currencyCode
            );
            return formattedPrice ? formattedPrice.split('.')[0] : formattedPrice;
        };
    }
}

/**
 * Create order models from SOM API response
 * @param {Object} somApiResponse - SOM API response object
 * @param {Object} customSomApiResponse - Custom SOM API response object for canceled orders
 * @param {boolean} returnOrderStatus - Flag to include return order status
 * @param {boolean} loadDetailedStatus - Flag to load detailed order status tracking info
 * @returns {Array} - Array of SomOrderModel instances
 */
function createOrderModels(somApiResponse, customSomApiResponse, returnOrderStatus, loadDetailedStatus) {
    var orders = [];
    var compositeResponses = somApiResponse.object.responseObj;
    if (compositeResponses && compositeResponses.compositeResponse[0] && compositeResponses.compositeResponse[0].body && compositeResponses.compositeResponse[0].body.records && compositeResponses.compositeResponse[0].body.records.length > 0) {
        var orderModel;
        var somApiOrders = compositeResponses.compositeResponse[0];
        var somApiFulfillmentOrders = compositeResponses.compositeResponse[1];
        var somApiPayment = compositeResponses.compositeResponse[2];
        var somApiShipments = compositeResponses.compositeResponse[5];
        var somCancelApiOrders = null;
        var somCancelOrderRecords = [];
        var somReturnApiOrders = null;
        var somReturnOrderRecords = [];
        if (
            customSomApiResponse
            && customSomApiResponse.object
            && customSomApiResponse.object.responseObj
            && customSomApiResponse.object.responseObj.compositeResponse
            && customSomApiResponse.object.responseObj.compositeResponse.length > 0
        ) {
            somCancelApiOrders = customSomApiResponse.object.responseObj.compositeResponse[0];
            if (somCancelApiOrders && somCancelApiOrders.body && Array.isArray(somCancelApiOrders.body.records)) {
                somCancelOrderRecords = somCancelApiOrders.body.records;
            }
        }
        if (
            returnOrderStatus
            && returnOrderStatus.object
            && returnOrderStatus.object.responseObj
            && returnOrderStatus.object.responseObj.compositeResponse
            && returnOrderStatus.object.responseObj.compositeResponse.length > 0
        ) {
            somReturnApiOrders = returnOrderStatus.object.responseObj.compositeResponse[0];
            if (somReturnApiOrders && somReturnApiOrders.body && Array.isArray(somReturnApiOrders.body.records)) {
                somReturnOrderRecords = somReturnApiOrders.body.records;
            }
        }
        var orderSummaryToFulfillmentMap = null;
        orderSummaryToFulfillmentMap = somHelper.createFulfillmentOrderMapObjects(somApiFulfillmentOrders, orderSummaryToFulfillmentMap);
        var orderSummaryMap = null;
        orderSummaryMap = somHelper.createOrderSummaryMapObjects(somApiOrders, somApiPayment);
        var shipmentMap = null;
        shipmentMap = somHelper.createShipmentMapObjects(somApiShipments);
        // if (shipmentMap)

        var somApiOrder;
        for (var i = 0; i < somApiOrders.body.records.length; i++) {
            somApiOrder = somApiOrders.body.records[i];

            if (
                compositeResponses.compositeResponse[3]
                && compositeResponses.compositeResponse[3].body
                && compositeResponses.compositeResponse[3].body.records
                && compositeResponses.compositeResponse[3].body.records[i]
            ) {
                somApiOrder.Account = compositeResponses.compositeResponse[3].body.records[i];
            }
            if (
                compositeResponses.compositeResponse[4]
                && compositeResponses.compositeResponse[4].body
                && compositeResponses.compositeResponse[4].body.records
                && compositeResponses.compositeResponse[4].body.records[i]
            ) {
                somApiOrder.DeliveryMethod = compositeResponses.compositeResponse[4].body.records[i];
            }

            somApiOrder.OrderItemGrouped = splitDeliveryItems(somApiOrder);
            somApiOrder.OrderItemSummaries.totalSize = somApiOrder.OrderItemGrouped.Product.length;

            // IMPORTANT:
            // The cancel order query can return cancel records for multiple orders.
            // We must only attach the cancel records that belong to the current order;
            // otherwise every order model will display the same canceled items.
            var somCancelApiOrdersForOrder = null;
            var cancelRecordsForOrder = [];
            if (somCancelOrderRecords && somCancelOrderRecords.length > 0) {
                var cancelCurrentOrderNumber = somApiOrder && somApiOrder.OrderNumber;
                var currentOrderId = somApiOrder && somApiOrder.Id;
                for (var cr = 0; cr < somCancelOrderRecords.length; cr++) {
                    var cancelOrder = somCancelOrderRecords[cr];
                    var orderSummary = cancelOrder && cancelOrder.Order_Summary__r;
                    // Prefer OrderNumber match (most stable), fallback to Id match.
                    if (
                        orderSummary
                        && (
                            (orderSummary.OrderNumber && cancelCurrentOrderNumber && orderSummary.OrderNumber === cancelCurrentOrderNumber)
                            || (orderSummary.Id && currentOrderId && orderSummary.Id === currentOrderId)
                        )
                    ) {
                        cancelRecordsForOrder.push(cancelOrder);
                    }
                }

                if (cancelRecordsForOrder.length > 0) {
                    somCancelApiOrdersForOrder = {
                        body: {
                            records: cancelRecordsForOrder
                        }
                    };
                }
            }

            var somReturnApiOrdersForOrder = null;
            if (somReturnOrderRecords && somReturnOrderRecords.length > 0) {
                var returnRecordsForOrder = [];
                var returnCurrentOrderNumber = somApiOrder && somApiOrder.OrderNumber;
                var returnCurrentOrderId = somApiOrder && somApiOrder.Id;

                for (var rr = 0; rr < somReturnOrderRecords.length; rr++) {
                    var returnOrder = somReturnOrderRecords[rr];
                    var returnOrderSummary = returnOrder && returnOrder.OrderSummary;
                    var returnOrderNumber = returnOrderSummary && returnOrderSummary.OrderNumber;
                    var returnOrderSummaryId = returnOrder && returnOrder.OrderSummaryId;
                    if (
                        (returnOrderSummary && returnCurrentOrderNumber && returnOrderNumber && returnOrderNumber === returnCurrentOrderNumber)
                        || (returnOrderSummaryId && returnCurrentOrderId && returnOrderSummaryId === returnCurrentOrderId)
                    ) {
                        returnRecordsForOrder.push(returnOrder);
                    }
                }

                if (returnRecordsForOrder.length > 0) {
                    somReturnApiOrdersForOrder = {
                        body: {
                            records: returnRecordsForOrder
                        }
                    };
                }
            }

            orderModel = new SomOrderModel(
                somApiOrder,
                orderSummaryMap.orderSummaryToOrderItemSummaries,
                orderSummaryToFulfillmentMap.orderSummaryToFulfillmentOrders,
                orderSummaryMap.orderSummaryToOrderPaymentSummaries,
                shipmentMap.fulfillmentOrderToShipments,
                somCancelApiOrdersForOrder,
                somReturnApiOrdersForOrder,
                loadDetailedStatus
            );

            if (orderModel) {
                orders.push(orderModel);
            }
        }
    }
    return orders;
}

/**
 * Returns a filters object used in a som query,
 * @param {Object} queryString - object of query string parameters
 *                   expected properties off of queryString are
 *                   filterUnit - unit of time eg days, weeks, etc
 *                   filterValue - is the number of times the filterUnit needs to be multiplied
 *                                 if the parameter queryString.filterUnit = 'all' an empty object is returned
 *                   filterYear - the year to use for querying orders
 * @returns {Object} - Returns a filters object used in a som query
 * */
function getFilters(queryString) {
    var returnObj = {};
    var dateStr;

    if (!somPreferences || !somPreferences.filters || !somPreferences.filters[0]) {
        return returnObj;
    }

    // Default to "Last 3 Months" if no explicit filter parameters are provided
    var hasExplicitFilter = queryString && (queryString.filterUnit || queryString.filterYear || queryString.fromDate);

    if (!hasExplicitFilter) {
        var now = new Date();
        var startOfMonth = new Date(now.getFullYear(), now.getMonth() - 3, 1);
        var mo = startOfMonth.getMonth() + 1;
        var da = startOfMonth.getDate();
        dateStr = '' + startOfMonth.getFullYear() + '-' + (mo < 10 ? '0' : '') + mo + '-' + (da < 10 ? '0' : '') + da + 'T00:00:00.000Z';
        returnObj.fromDate = dateStr;
        return returnObj;
    }

    var defaultFilter = somPreferences && somPreferences.filters[0] ? somPreferences.filters[0] : [];
    var filterUnit = queryString && queryString.filterUnit ? queryString.filterUnit : defaultFilter.filterName;
    var filterMultplier = queryString && queryString.filterValue ? queryString.filterValue : defaultFilter.multiplier;
    var getAllFilter = filterUnit === 'all';

    // Check for Custom Date Range
    if (queryString && queryString.fromDate) {
        returnObj.fromDate = queryString.fromDate.indexOf('T') > -1 ? queryString.fromDate : queryString.fromDate + 'T00:00:00.000Z';
        if (queryString.toDate) {
            returnObj.toDate = queryString.toDate.indexOf('T') > -1 ? queryString.toDate : queryString.toDate + 'T23:59:59.999Z';
        }
        return returnObj;
    }

    var filterYear = 0;
    if (filterUnit === 'year' || queryString.filterYear) {
        filterYear = queryString && queryString.filterYear ? queryString.filterYear : somPreferences.filters[0].multiplier;
    }
    var filterUnitValue = 0;
    var offsetValue = 0;

    if (filterUnit && filterYear === 0 && !getAllFilter) {
        switch (filterUnit) {
            case 'days':
                filterUnitValue = somPreferences.filterUnits.days;
                break;
            case 'weeks':
                filterUnitValue = somPreferences.filterUnits.weeks;
                break;
            case 'months':
                filterUnitValue = somPreferences.filterUnits.months;
                break;
            case 'years':
                filterUnitValue = somPreferences.filterUnits.years;
                break;
            default:
                return returnObj;
        }
    }

    if (filterUnitValue && !getAllFilter) {
        offsetValue = filterUnitValue * filterMultplier;
        var today = new Date();
        var newDate = Date.parse(today) - offsetValue;
        var offsetDate = new Date(newDate);
        var day = offsetDate.getDate();
        var month = offsetDate.getMonth();

        dateStr = '' + offsetDate.getFullYear() + '-' + (month < 9 ? '0' : '') + (month + 1) + '-' + (day < 10 ? '0' : '') + day + 'T00:00:00.000Z';
        returnObj.fromDate = dateStr;
    } else if (filterYear && !getAllFilter) {
        returnObj.year = filterYear;
    }

    return returnObj;
}

/**
 * Extracts fulfillment order IDs from SOM API responses
 * @param {Object} somApiResponse - SOM API response object
 * @param {Object} customSomApiResponse - Custom SOM API response object for canceled orders
 * @returns {Array} - Array of fulfillment order IDs
 */
function getFulfillmentOrderIDs(somApiResponse, customSomApiResponse) {
    var fulfillmentOrderIds = [];
    var fulfillmentOrderIdMap = {};
    var responses = [somApiResponse, customSomApiResponse];
    for (var r = 0; r < responses.length; r++) {
        var response = responses[r];
        if (!response || !response.object || !response.object.responseObj || !response.object.responseObj.compositeResponse) {
            // eslint-disable-next-line no-continue
            continue;
        }
        // In our standard composite payload, fulfillment orders are at index 1.
        // For custom composite payloads this may not exist; handle safely.
        var compositeResponses = response.object.responseObj.compositeResponse;
        var somApiFulfillmentOrders = compositeResponses.length > 1 ? compositeResponses[1] : null;

        if (
            somApiFulfillmentOrders
            && somApiFulfillmentOrders.httpStatusCode !== 400
            && somApiFulfillmentOrders.body
            && somApiFulfillmentOrders.body.records
            && Array.isArray(somApiFulfillmentOrders.body.records)
        ) {
            somApiFulfillmentOrders.body.records.forEach(function (fulfillmentOrder) {
                if (fulfillmentOrder && fulfillmentOrder.Id && !fulfillmentOrderIdMap[fulfillmentOrder.Id]) {
                    fulfillmentOrderIdMap[fulfillmentOrder.Id] = true;
                    fulfillmentOrderIds.push(fulfillmentOrder.Id);
                }
            });
        }
    }

    return fulfillmentOrderIds;
}

/** Appends shipments to the SOM API response
 * @param {Object} somApiResponse - SOM API response object
 * @param {Object} customSomApiResponse - Custom SOM API response object for canceled orders
 */
function appendShipments(somApiResponse, customSomApiResponse) {
    // We were hitting the composite query processing limit, so we need to split
    // the shipment query into a separate request
    var fulfillmentOrderIDs = getFulfillmentOrderIDs(somApiResponse, customSomApiResponse);
    var somShipmentApiResponse = som.getShipments(fulfillmentOrderIDs);

    // Add the shipment response back into the original response
    if (
        somShipmentApiResponse
        && somShipmentApiResponse.ok
        && somShipmentApiResponse.object
        && somShipmentApiResponse.object.responseObj
        && somShipmentApiResponse.object.responseObj.compositeResponse
        && somShipmentApiResponse.object.responseObj.compositeResponse.length > 0
    ) {
        var compositeResponses = somApiResponse.object
            && somApiResponse.object.responseObj
            && somApiResponse.object.responseObj.compositeResponse
            ? somApiResponse.object.responseObj.compositeResponse
            : null;

        if (compositeResponses) {
            var shipmentComposite = somShipmentApiResponse.object.responseObj.compositeResponse[0];
            var shipmentIndex = 5;

            shipmentComposite.isShipmentResponse = true;

            if (compositeResponses.length > shipmentIndex) {
                var existingEntry = compositeResponses[shipmentIndex];
                if (existingEntry && existingEntry.isShipmentResponse) {
                    compositeResponses[shipmentIndex] = shipmentComposite;
                } else {
                    compositeResponses.splice(shipmentIndex, 0, shipmentComposite);
                }
            } else {
                while (compositeResponses.length < shipmentIndex) {
                    compositeResponses.push(null);
                }
                compositeResponses.push(shipmentComposite);
            }
        }
    }
}

/**
 * Get Order Summary Response by orderNumber
 * @param {string} orderNumber - The order number for the order
 * @returns {Object} an object of the customer's last order
 */
function getOrderSummary(orderNumber) {
    var OrderModel = {};
    var somApiResponse = som.getOrdersSummary([orderNumber]);
    if (somApiResponse && somApiResponse.ok) {
        appendShipments(somApiResponse, null);
        OrderModel = createOrderModels(somApiResponse, null)[0];
        // Full order data wasn't returned from the API and the model couldn't be created,
        // so show error message
        if (!OrderModel) {
            return {
                ok: false,
                order: null
            };
        }
        OrderModel.fulfillmentStatus = getFulfillmentStatus(OrderModel);
    } else {
        Logger.error('Error getting orders from SOM in getOrderDetails. \n ' + JSON.stringify(somApiResponse, null, 4));
    }
    return {
        ok: somApiResponse.ok,
        order: OrderModel
    };
}

/**
 * Returns a list of orders for the current customer with filters values
 * @param {Object} currentCustomer - object with customer properties
 * @param {Object} queryString - object of query string parameters
 * @returns {Object} - Object with an array of order models and filters
 * */
function getOrders(currentCustomer, queryString) {
    var orders = [];
    var filters = getFilters(queryString);

    var somApiResponse = som.getOrders(currentCustomer.raw, filters);
    var orderManagement = Logger.getLogger('orderManagements', 'orderManagements');
    orderManagement.debug('SOM Get Orders Response: {0}', JSON.stringify(somApiResponse && somApiResponse.object));

    if (somApiResponse && somApiResponse.ok) {
        var compositeResponse = somApiResponse
            && somApiResponse.object
            && somApiResponse.object.responseObj
            && somApiResponse.object.responseObj.compositeResponse;

        // getOrders() returns composite responses in this order:
        // [0] OrderSummaries, [1] CancelOrderSummaries, [2..] FulfillmentOrders (or a single fulfillments response)
        // createOrderModels() expects fulfillment orders at index 1, so normalize here.
        var orderSummaries = compositeResponse && compositeResponse.length > 0 ? compositeResponse[0] : null;
        var cancelOrders = compositeResponse && compositeResponse.length > 0 ? compositeResponse[1] : null;
        var returnOrders = compositeResponse && compositeResponse.length > 0 ? compositeResponse[2] : null;

        // Build a combined FulfillmentOrders response
        var fulfillmentOrdersCombined = {
            httpStatusCode: 200,
            body: {
                records: []
            }
        };

        if (compositeResponse && compositeResponse.length > 2) {
            for (var fi = 2; fi < compositeResponse.length; fi++) {
                var foResp = compositeResponse[fi];
                if (foResp && foResp.body && foResp.body.records) {
                    for (var fr = 0; fr < foResp.body.records.length; fr++) {
                        var foRecord = foResp.body.records[fr];
                        // FulfillmentOrder records have OrderSummaryId; cancel order records do not.
                        if (foRecord && foRecord.OrderSummaryId) {
                            fulfillmentOrdersCombined.body.records.push(foRecord);
                        }
                    }
                }
            }
        }

        // Preserve canceled items through the existing canceled-items model flow
        var customSomApiResponse = null;
        if (cancelOrders && cancelOrders.httpStatusCode !== 400) {
            customSomApiResponse = {
                object: {
                    responseObj: {
                        compositeResponse: [cancelOrders]
                    }
                }
            };
        }

        var returnOrdersResponse = null;
        if (returnOrders && returnOrders.httpStatusCode !== 400) {
            returnOrdersResponse = {
                object: {
                    responseObj: {
                        compositeResponse: [returnOrders]
                    }
                }
            };
        }

        // Create a normalized response object for createOrderModels()
        var normalizedSomApiResponse = {
            ok: true,
            object: {
                responseObj: {
                    compositeResponse: [orderSummaries, fulfillmentOrdersCombined, null, null, null, returnOrdersResponse]
                }
            }
        };

        // Add shipments back at index 5 so UI can display shipment status
        appendShipments(normalizedSomApiResponse, null);

        orders = createOrderModels(normalizedSomApiResponse, customSomApiResponse, returnOrdersResponse, false);
    } else {
        Logger.error('Error getting orders from SOM. \n ' + JSON.stringify(somApiResponse, null, 4));
    }

    return {
        ok: somApiResponse && somApiResponse.ok,
        orders: orders,
        filterValues: somPreferences.filters ? somPreferences.filters : []
    };
}

/**
 * Shallow-clone an object so all enumerable fields are visible/serializable.
 * @param {Object} source - plain JSON object
 * @returns {Object} cloned object
 */
function cloneOwnProps(source) {
    var result = {};
    if (!source) {
        return result;
    }

    var keys = Object.keys(source);
    for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        result[key] = source[key];
    }
    return result;
}

/**
 * Gets a best-effort product image.
 * @param {dw.catalog.Product} apiProduct - SFCC Product
 * @returns {Object|null} Object with keys: url (string), alt (string|null)
 */
function getSFCCProductImage(apiProduct) {
    var product = Object.create(null);
    var productType = productHelper.getProductType(apiProduct);
    // var returnStatusResult = commonHelpers.getProductReturnStatus(apiProduct.ID);
    // var returnEnabled = returnStatusResult.returnEnabled;
    productDecorators.base(product, apiProduct, productType);
    productDecorators.images(product, apiProduct, { types: ['small'], quantity: 'single' });

    if (!product) {
        return null;
    }

    return {
        product: product
    };
}

/**
 * Loads SFCC product data for a given product id.
 * @param {string} productID - SFCC Product ID (using StockKeepingUnit value from SOM)
 * @returns {Object|null} Object with keys: name (string|null), image ({url:string, alt:string|null}|null)
 */
function getSFCCProductData(productID) {
    if (!productID) {
        return null;
    }

    var apiProduct = ProductMgr.getProduct(productID);
    if (!apiProduct) {
        return null;
    }

    return {
        product: getSFCCProductImage(apiProduct)
    };
}
/**
 * Normalizes the Gift Voucher service result into a records array.
 * @param {Object} voucherDetails - dw.svc.Result from som.getGiftVoucherDetails
 * @returns {Array} records
 */
function getGiftVoucherRecords(voucherDetails) {
    try {
        if (
            voucherDetails
            && voucherDetails.object
            && voucherDetails.object.responseObj
            && voucherDetails.object.responseObj.compositeResponse
            && voucherDetails.object.responseObj.compositeResponse[0]
            && voucherDetails.object.responseObj.compositeResponse[0].body
            && Array.isArray(voucherDetails.object.responseObj.compositeResponse[0].body.records)
        ) {
            return voucherDetails.object.responseObj.compositeResponse[0].body.records;
        }
    } catch (e) {
        // ignore
    }
    return [];
}

/**
 * Fills gift voucher details from SOM response
 * @param {Object} voucherDetails - dw.svc.Result from som.getGiftVoucherDetails
 * @returns {Array} giftVoucherDetails
 */
function fillGiftVoucherDetails(voucherDetails) {
    var giftVoucherDetails = [];
    var giftVoucherRecords = getGiftVoucherRecords(voucherDetails);
    if (giftVoucherRecords && giftVoucherRecords.length > 0) {
        for (var gv = 0; gv < giftVoucherRecords.length; gv++) {
            var gvRecord = giftVoucherRecords[gv];
            var denominationsRel = gvRecord && gvRecord.Gift_Voucher_Denominations__r;
            var denominations = (denominationsRel && Array.isArray(denominationsRel.records)) ? denominationsRel.records : [];

            var orderSummary = gvRecord && gvRecord.Order_Summary__r ? gvRecord.Order_Summary__r : null;
            var orderProductSummary = gvRecord && gvRecord.Order_Product_Summary__r ? gvRecord.Order_Product_Summary__r : null;
            var orderProductSummaryProduct = orderProductSummary && orderProductSummary.Product2 ? orderProductSummary.Product2 : null;

            var invoiceBillID = orderProductSummary && orderProductSummary.Bill_ID__c ? orderProductSummary.Bill_ID__c : null;
            var voucherOrderID = orderProductSummary && orderProductSummary.Prepaid_Gift_Voucher_Order_ID__c ? orderProductSummary.Prepaid_Gift_Voucher_Order_ID__c : null;

            var sfccProductID = orderProductSummaryProduct && orderProductSummaryProduct.StockKeepingUnit;
            var sfccProductData = getSFCCProductData(sfccProductID);

            // Loop denominations records and store ALL fields
            var denominationsCloned = [];
            for (var d = 0; d < denominations.length; d++) {
                var denomRecord = denominations[d];
                var denomItem = cloneOwnProps(denomRecord);
                // Add parent context fields (optional, but useful)
                denomItem.orderItemSummaryId = gvRecord && gvRecord.Id;
                denomItem.productCode = gvRecord && gvRecord.ProductCode;
                denomItem.itemType__c = gvRecord && gvRecord.itemType__c;
                denomItem.sfccProductID = sfccProductID;
                denomItem.sfccProductName = sfccProductData && sfccProductData.product && sfccProductData.product.product && sfccProductData.product.product.productName;
                denomItem.sfccProductImage = sfccProductData && sfccProductData.product && sfccProductData.product.product && sfccProductData.product.product.images;
                denominationsCloned.push(denomItem);
            }

            // Put ALL SOM record fields directly on the model item
            var giftVoucherItem = cloneOwnProps(gvRecord);

            // Convenience/normalized fields (do not remove SOM fields)
            giftVoucherItem.orderItemSummaryId = gvRecord && gvRecord.Id;
            giftVoucherItem.orderNumber = gvRecord && gvRecord.OrderSummary && gvRecord.OrderSummary.OrderNumber;
            giftVoucherItem.itemType = gvRecord && gvRecord.itemType__c;
            giftVoucherItem.sfccProductID = sfccProductID;
            giftVoucherItem.sfccProductName = sfccProductData && sfccProductData.product && sfccProductData.product.product && sfccProductData.product.product.productName;
            giftVoucherItem.sfccProductImage = sfccProductData && sfccProductData.product && sfccProductData.product.product && sfccProductData.product.product.images;

            giftVoucherItem.articleCode = gvRecord ? gvRecord.Article_Code__c : null;
            giftVoucherItem.barcodePlain = gvRecord ? gvRecord.BarCodeIdPlain__c : null;
            giftVoucherItem.denominationValue = gvRecord ? gvRecord.Denomination__c : null;
            giftVoucherItem.issuedOn = gvRecord ? gvRecord.Issued_on__c : null;
            giftVoucherItem.voucherName = gvRecord ? gvRecord.Name : null;
            giftVoucherItem.orderNumber = orderSummary ? orderSummary.OrderNumber : giftVoucherItem.orderNumber;
            giftVoucherItem.quantity = orderSummary ? orderSummary.Quantity__c : null;
            giftVoucherItem.validUpto = orderSummary ? orderSummary.Valid_Upto__c : null;
            giftVoucherItem.stockKeepingUnit = orderProductSummaryProduct ? orderProductSummaryProduct.StockKeepingUnit : null;

            // Ensure relationship object is always present as the same key SOM uses
            giftVoucherItem.Gift_Voucher_Denominations__r = denominationsRel || null;

            // Convenience arrays for easy loops
            giftVoucherItem.denominations = denominationsCloned;
            giftVoucherItem.invoiceBillID = invoiceBillID;
            giftVoucherItem.voucherOrderID = voucherOrderID;
            giftVoucherItem.denominationsAllFields = denominationsCloned;
            giftVoucherItem.denominationsDone = denominationsRel && typeof denominationsRel.done !== 'undefined' ? denominationsRel.done : null;
            giftVoucherItem.denominationsTotalSize = denominationsRel && typeof denominationsRel.totalSize !== 'undefined' ? denominationsRel.totalSize : null;
            giftVoucherItem.Gift_Voucher_Denominations__r_records = denominationsCloned;

            giftVoucherDetails.push(giftVoucherItem);
        }
    }
    return giftVoucherDetails;
}

/**
 * Returns a list of gift card orders for the current customer with filters values
 * @param {Object} currentCustomer - object with customer properties
 * @param {Object} queryString - object of query string parameters
 * @returns {Object} - Object with an array of gift card order models and filters
 */
function getGiftCardOrders(currentCustomer, queryString) {
    var orders = [];
    var giftCardDetails;
    var filters = getFilters(queryString);

    var somApiResponse = som.getGiftVoucherDetails(currentCustomer.raw, filters);
    giftVoucherProductsLog.debug('SOM Get Orders Response: {0}', JSON.stringify(somApiResponse.object));

    if (somApiResponse.ok) {
        giftCardDetails = fillGiftVoucherDetails(somApiResponse);
        orders = giftCardDetails;
        giftVoucherProductsLog.debug('SOM Get Orders Response: {0}', JSON.stringify(giftCardDetails));
    }
    return {
        ok: somApiResponse.ok,
        orders: orders,
        filterValues: somPreferences.filters ? somPreferences.filters : []
    };
}

/**
 * Creates a SOM order model for order detail page
 * @param {Object} req - the request object
 * @returns {Object} an object of the som order model
 */
function getOrderDetails(req) {
    var orderSummaryId;
    if (req.querystring && req.querystring.orderSummaryId) {
        orderSummaryId = req.querystring.orderSummaryId;
    } else {
        orderSummaryId = req;
    }
    var orderID = req && req.querystring ? req.querystring.orderID : null;
    var somApiResponse = som.getOrderAndFulfillment(orderSummaryId);
    var customSomApiResponse = som.getCustomOrderAndFulfillment(orderSummaryId);
    var returnOrderItemStatus;
    if (orderID) {
        returnOrderItemStatus = som.getReturnOrderItemStatus(orderID);
    }
    var orders = null;
    var orderModel = null;

    if ((somApiResponse && somApiResponse.ok) || (customSomApiResponse && customSomApiResponse.ok)) {
        appendShipments(somApiResponse, customSomApiResponse);

        orders = createOrderModels(somApiResponse, customSomApiResponse, returnOrderItemStatus, true);
        if (orders && orders.length) {
            orderModel = orders[0];
        }
        orderModel.fulfillmentStatus = getFulfillmentStatus(orderModel);
        return orderModel;
    }
    Logger.error('Error getting orders from SOM in getOrderDetails. \n ' + JSON.stringify(somApiResponse, null, 4));
    Logger.error('Error getting orders from SOM in getOrderDetails. \n ' + JSON.stringify(customSomApiResponse, null, 4));

    return orderModel;
}

/**
 * Normalizes SAP service collections into plain arrays.
 * @param {Object} candidate - Potential collection from SAP service.
 * @returns {Array} normalized array
 */
function normalizeSapCollection(candidate) {
    if (!candidate) {
        return [];
    }

    if (typeof candidate.toArray === 'function') {
        try {
            return candidate.toArray();
        } catch (conversionError) {
            Logger.debug('getPaperGoldOrders failed to convert response list via toArray: {0}', conversionError.message);
        }
    }

    if (typeof candidate.iterator === 'function') {
        var converted = [];
        try {
            var iterator = candidate.iterator();
            while (iterator.hasNext()) {
                converted.push(iterator.next());
            }
            return converted;
        } catch (iterationError) {
            Logger.debug('getPaperGoldOrders failed to iterate response list: {0}', iterationError.message);
        }
    }

    if (Array.isArray(candidate)) {
        return candidate;
    }

    return [];
}

/* eslint-disable */
/**
 * Formats a date string for paper orders to dd/MM/yyyy
 * @param {string|Date} dateVal - The date value to format
 * @returns {string} - Formatted date string
 */
function formatPaperOrderDate(dateVal) {
    var StringUtils = require('dw/util/StringUtils');
    var Calendar = require('dw/util/Calendar');

    if (!dateVal) return dateVal;
    // Simple check if it looks like dd/MM/yyyy or dd-MM-yyyy
    if (/^\d{2}[\/.-]\d{2}[\/.-]\d{4}$/.test(dateVal)) {
        return dateVal.replace(/-/g, '/').replace(/\./g, '/');
    }
    var dt = new Date(dateVal);
    if (!isNaN(dt.getTime())) {
        return StringUtils.formatCalendar(new Calendar(dt), 'dd/MM/yyyy');
    }
    return dateVal;
}
/* eslint-enable */
/**
 * Accumulates paper gold/silver orders from SAP responses.
 * @param {Object} response - SAP service response wrapper.
 * @param {Object} accumulator - Shared accumulator with arrays and error message.
 */
function mergePaperOrdersFromResponse(response, accumulator) {
    if (!accumulator || !response) {
        return;
    }

    if (!response.ok && !accumulator.errorMessage) {
        accumulator.errorMessage = response.errorMessage || 'Service error';
    }

    if (!response.object || typeof response.object !== 'object') {
        return;
    }

    var responseBody = response.object;
    var sampleOrders = [];
    var candidateKeys = ['orders', 'OrderItems', 'PaperGoldOrders', 'records'];

    for (var ck = 0; ck < candidateKeys.length; ck++) {
        var key = candidateKeys[ck];
        var candidateValue = null;
        try {
            candidateValue = responseBody[key];
        } catch (accessError) {
            candidateValue = null;
        }
        var normalized = normalizeSapCollection(candidateValue);
        if (normalized.length) {
            sampleOrders = normalized;
            break;
        }
    }

    if (!sampleOrders.length) {
        sampleOrders = normalizeSapCollection(responseBody);
    }

    for (var oi = 0; oi < sampleOrders.length; oi++) {
        var orderItem = sampleOrders[oi];

        if (orderItem.orderDate) {
            orderItem.orderDate = formatPaperOrderDate(orderItem.orderDate);
        }
        if (orderItem.orderItemDueDate) {
            orderItem.orderItemDueDate = formatPaperOrderDate(orderItem.orderItemDueDate);
        } else if (orderItem.orderDueDate) {
            // Check for correct key name, logic often uses orderDueDate interchangeably
            orderItem.orderDueDate = formatPaperOrderDate(orderItem.orderDueDate);
        }

        var jewelType = (orderItem && orderItem.jewelType) ? String(orderItem.jewelType).toUpperCase() : '';

        if (jewelType === 'GHO') {
            accumulator.paperGoldOrders.push(orderItem);
            accumulator.orders.push(orderItem);
        } else if (jewelType === 'SHO') {
            accumulator.paperSilverOrders.push(orderItem);
            accumulator.orders.push(orderItem);
        }
    }
}

/**
 * Retrieves paper gold orders from SAP for the current customer
 * @param {Object} currentCustomer - SFCC currentCustomer object
 * @param {Object} queryString - Query string parameters
 * @returns {Object} - Object with ok flag, array of orders, and filter values
 */
function getPaperGoldOrders(currentCustomer, queryString) {
    var sapHelper = require('int_sap/cartridge/scripts/services/sapHelper');
    var orders = [];
    var erpCustomerId = null;

    if (
        currentCustomer
        && currentCustomer.raw
        && currentCustomer.raw.profile
        && currentCustomer.raw.profile.custom
        && currentCustomer.raw.profile.custom.erpCustomerId
    ) {
        erpCustomerId = currentCustomer.raw.profile.custom.erpCustomerId;
    }

    if (!erpCustomerId) {
        return {
            ok: false,
            orders: orders,
            filterValues: somPreferences.filters ? somPreferences.filters : [],
            errorMessage: 'Missing ERP customer ID'
        };
    }

    var dateRange = getPastMonthDateRange();
    var startDate = dateRange.startDate;
    var endDate = dateRange.endDate;

    if (queryString && queryString.startDate) {
        var startParts = queryString.startDate.split('-');
        if (startParts.length === 3) {
            startDate = startParts[2] + '.' + startParts[1] + '.' + startParts[0];
        }
    }

    if (queryString && queryString.endDate) {
        var endParts = queryString.endDate.split('-');
        if (endParts.length === 3) {
            endDate = endParts[2] + '.' + endParts[1] + '.' + endParts[0];
        }
    }

    var sapPayload = {
        ImCustomerId: erpCustomerId,
        StartDate: startDate,
        EndDate: endDate
    };

    var serviceResponseCKCJ = sapHelper.getZibcibOrderDetailCkcj(sapPayload);
    var serviceResponseCKCS = sapHelper.getZibcibOrderDetailCkcpl(sapPayload);
    paperGoldOrdersLog.debug('SAP response for CKCJ: {0}', JSON.stringify(serviceResponseCKCJ));
    paperGoldOrdersLog.debug('SAP response for CKCS: {0}', JSON.stringify(serviceResponseCKCS));
    var paperGoldOrders = [];
    var paperSilverOrders = [];
    var accumulator = {
        orders: orders,
        paperGoldOrders: paperGoldOrders,
        paperSilverOrders: paperSilverOrders,
        errorMessage: null
    };

    mergePaperOrdersFromResponse(serviceResponseCKCJ, accumulator);
    mergePaperOrdersFromResponse(serviceResponseCKCS, accumulator);

    var okFlag = false;
    if ((serviceResponseCKCJ && serviceResponseCKCJ.ok) || (serviceResponseCKCS && serviceResponseCKCS.ok)) {
        okFlag = true;
    }
    paperGoldOrdersLog.debug('Paper gold orders retrieved: {0}', paperGoldOrders.length);
    paperGoldOrdersLog.debug('Paper gold orders: {0}', JSON.stringify(paperGoldOrders));
    paperSilverOrdersLog.debug('Paper silver orders retrieved: {0}', paperSilverOrders.length);
    paperSilverOrdersLog.debug('Paper silver orders: {0}', JSON.stringify(paperSilverOrders));
    return {
        ok: okFlag,
        orders: orders,
        paperGoldOrders: paperGoldOrders,
        paperSilverOrders: paperSilverOrders,
        filterValues: somPreferences.filters ? somPreferences.filters : [],
        errorMessage: okFlag ? null : accumulator.errorMessage
    };
}

/**
 * Retrieves stone details from order line items
 * @param {Object} order - dw.order.Order object
 * @returns {Array} - Array of stone details objects
 */
function getOrderStoneDetails(order) {
    var collectedStoneDetails = [];

    if (!order) {
        return collectedStoneDetails;
    }

    var productLineItems = order.getAllProductLineItems ? order.getAllProductLineItems() : null;
    if (empty(productLineItems)) {
        return collectedStoneDetails;
    }

    var pliIterator = productLineItems.iterator();
    while (pliIterator.hasNext()) {
        var pli = pliIterator.next();
        var rawStoneDetails = pli.custom.stoneDetails;
        var normalizedStoneDetails = [];

        if (rawStoneDetails) {
            try {
                var parsed = JSON.parse(rawStoneDetails);
                if (parsed) {
                    if (parsed instanceof Array) {
                        normalizedStoneDetails = parsed;
                    } else {
                        normalizedStoneDetails = [parsed];
                    }
                }
            } catch (parseError) {
                normalizedStoneDetails = [{ raw: rawStoneDetails }];
            }
        } else {
            normalizedStoneDetails = [rawStoneDetails];
        }

        collectedStoneDetails.push({
            orderNo: order.orderNo || null,
            productID: pli.productID || null,
            lineItemUUID: pli.UUID || null,
            lineItemText: pli.getLineItemText ? pli.getLineItemText() : null,
            stoneDetails: normalizedStoneDetails
        });
    }

    return collectedStoneDetails;
}

/**
 * Resolves the first non-empty value from a list of candidates.
 * @param {Array} candidates - Array of potential values
 * @returns {any} The first non-empty value, or null if none found
 */
function resolveFirstNonEmpty(candidates) {
    for (var i = 0; i < candidates.length; i++) {
        var candidate = candidates[i];
        if (typeof candidate === 'undefined' || candidate === null) {
            continue; // eslint-disable-line no-continue
        }

        if (typeof candidate === 'string') {
            if (candidate) {
                return candidate;
            }
        } else {
            return candidate;
        }
    }
    return null;
}

/**
 * Resolves a boolean flag from a list of candidates, interpreting various types.
 * @param {Array} candidates - Array of potential boolean values in various formats
 * @returns {boolean|null
 * } The resolved boolean value, or null if no valid value found
 */
function resolveBooleanFlag(candidates) {
    for (var i = 0; i < candidates.length; i++) {
        var candidate = candidates[i];
        if (typeof candidate === 'undefined' || candidate === null) {
            continue; // eslint-disable-line no-continue
        }

        if (typeof candidate === 'boolean') {
            return candidate;
        }

        if (typeof candidate === 'string') {
            var lowered = candidate.toLowerCase();
            if (lowered === 'true' || lowered === '1') {
                return true;
            }
            if (lowered === 'false' || lowered === '0') {
                return false;
            }
        }
        return Boolean(candidate);
    }
    return null;
}

/**
 * Retrieves the order item summary source object from various potential locations on the order item.
 * @param {Object} orderItem - The order item object to extract summary from
 * @returns {Object|null
 * } The order item summary source object, or null if not found
 */
function getOrderItemSummarySource(orderItem) {
    if (!orderItem) {
        return null;
    }

    if (orderItem.orderProductSummary) {
        return orderItem.orderProductSummary;
    }

    if (orderItem.cancelOrderProduct && orderItem.cancelOrderProduct.Order_Product_Summary__r) {
        return orderItem.cancelOrderProduct.Order_Product_Summary__r;
    }

    if (orderItem.returnOrderProduct && orderItem.returnOrderProduct.OrderItemSummary) {
        return orderItem.returnOrderProduct.OrderItemSummary;
    }

    return null;
}

/**
 * Merges invoice-related fields from a source object into a target invoice record, without overwriting existing non-empty values.
 * @param {Object} target - The target invoice record to be updated
 * @param {Object} source - The source object containing potential invoice fields
 */
function mergeInvoiceRecord(target, source) {
    var scalarKeys = [
        'orderItemSummaryId',
        'sfccProductId',
        'productCode',
        'billID',
        'customizedBillID',
        'inscribeBillID',
        'shippingInvoiceBillID',
        'itemType'
    ];
    var booleanKeys = ['isCustomProduct', 'isInscribeProduct'];

    for (var i = 0; i < scalarKeys.length; i++) {
        var scalarKey = scalarKeys[i];
        if ((typeof target[scalarKey] === 'undefined' || target[scalarKey] === null || target[scalarKey] === '')
            && (typeof source[scalarKey] !== 'undefined' && source[scalarKey] !== null && source[scalarKey] !== '')) {
            target[scalarKey] = source[scalarKey];
        }
    }

    for (var j = 0; j < booleanKeys.length; j++) {
        var booleanKey = booleanKeys[j];
        if (typeof target[booleanKey] === 'undefined' || target[booleanKey] === null) {
            if (typeof source[booleanKey] !== 'undefined' && source[booleanKey] !== null) {
                target[booleanKey] = source[booleanKey];
            }
        }
    }

    if (!target.orderNumber && source.orderNumber) {
        target.orderNumber = source.orderNumber;
    }

    if (source.sourceGroups && source.sourceGroups.length) {
        if (!target.sourceGroups) {
            target.sourceGroups = [];
        }
        for (var sg = 0; sg < source.sourceGroups.length; sg++) {
            var groupValue = source.sourceGroups[sg];
            if (target.sourceGroups.indexOf(groupValue) === -1) {
                target.sourceGroups.push(groupValue);
            }
        }
    }

    if (source.statuses && source.statuses.length) {
        if (!target.statuses) {
            target.statuses = [];
        }
        for (var st = 0; st < source.statuses.length; st++) {
            var statusValue = source.statuses[st];
            if (target.statuses.indexOf(statusValue) === -1) {
                target.statuses.push(statusValue);
            }
        }
    }
}

/**
 * Builds a normalized invoice descriptor for the given order item.
 * @param {Object} orderItem - raw SOM order item decorated by addProductData
 * @param {Object} order - parent order model containing sfccOrderNumber
 * @param {string} groupKey - source grouping identifier (e.g. orderedStatusGroupItems)
 * @param {string} status - human readable status for the group item
 * @returns {Object|null} normalized invoice payload or null when no invoice data exists
 */
function buildInvoiceRecord(orderItem, order, groupKey, status) {
    var orderSummarySource = getOrderItemSummarySource(orderItem);
    var summaryProduct = orderSummarySource && orderSummarySource.Product2 ? orderSummarySource.Product2 : null;
    var summaryProductCode = orderSummarySource ? orderSummarySource.ProductCode : null;
    var summarySku = summaryProduct && summaryProduct.StockKeepingUnit ? summaryProduct.StockKeepingUnit : null;

    var orderItemSummaryId = resolveFirstNonEmpty([
        orderItem.orderItemSummaryId,
        orderItem.orderItemSummaryID,
        orderItem.returnOrderItemId,
        orderItem.cancelOrderItemId,
        orderItem.returnOrderProductId,
        orderItem.cancelOrderProductId,
        orderSummarySource ? orderSummarySource.Id : null
    ]);

    var sfccProductId = resolveFirstNonEmpty([
        orderItem.sfccProductId,
        orderItem.productCode,
        summarySku,
        summaryProductCode
    ]);

    var productCode = resolveFirstNonEmpty([
        orderItem.productCode,
        summaryProductCode,
        summarySku,
        sfccProductId
    ]);

    var billID = resolveFirstNonEmpty([
        orderItem.billID,
        orderItem.invoiceBillID,
        orderItem.Bill_ID__c,
        orderSummarySource ? orderSummarySource.Bill_ID__c : null
    ]);

    var customizedBillID = resolveFirstNonEmpty([
        orderItem.customizedBillID,
        orderItem.advanceOrderBillID,
        orderItem.advanceOrder,
        orderItem.Advance_Order__c,
        orderSummarySource ? orderSummarySource.Advance_Order__c : null
    ]);

    var inscribeBillID = resolveFirstNonEmpty([
        orderItem.inscribeBillID,
        orderItem.inscriptionsBillID,
        orderSummarySource ? orderSummarySource.inscriptions_Bill_Id__c : null
    ]);

    var shippingInvoiceBillID = resolveFirstNonEmpty([
        orderItem.shippingInvoiceBillID,
        orderItem.shippingInvoiceBillId,
        orderItem.COD_VCHC_Shipping_Charges_Bill_ID__c,
        orderSummarySource ? orderSummarySource.COD_VCHC_Shipping_Charges_Bill_ID__c : null
    ]);

    var itemType = resolveFirstNonEmpty([
        orderItem.itemType,
        orderItem.itemType__c,
        orderSummarySource ? orderSummarySource.itemType__c : null,
        orderSummarySource ? orderSummarySource.Item_Type__c : null
    ]);

    var isCustomProduct = resolveBooleanFlag([
        typeof orderItem.isCustomProduct !== 'undefined' ? orderItem.isCustomProduct : null,
        orderItem.customOrder,
        orderItem.Custom_Order__c,
        orderSummarySource ? orderSummarySource.Custom_Order__c : null
    ]);

    var isInscribeProduct = resolveBooleanFlag([
        typeof orderItem.isInscribeProduct !== 'undefined' ? orderItem.isInscribeProduct : null,
        orderItem.inscribed,
        orderSummarySource ? orderSummarySource.inscribed__c : null
    ]);

    var hasRelevantData = billID || customizedBillID || inscribeBillID || shippingInvoiceBillID || itemType;
    if (!hasRelevantData && isCustomProduct === null && isInscribeProduct === null) {
        return null;
    }

    var record = {
        orderNumber: order && order.sfccOrderNumber ? order.sfccOrderNumber : null,
        orderItemSummaryId: orderItemSummaryId,
        sfccProductId: sfccProductId,
        productCode: productCode,
        productName: orderItem.productName || (summaryProduct && summaryProduct.Name) || null,
        billID: billID,
        customizedBillID: customizedBillID,
        inscribeBillID: inscribeBillID,
        shippingInvoiceBillID: shippingInvoiceBillID,
        isCustomProduct: isCustomProduct,
        isInscribeProduct: isInscribeProduct,
        itemType: itemType,
        sourceGroups: [],
        statuses: []
    };

    if (groupKey) {
        record.sourceGroups.push(groupKey);
    }

    if (status) {
        record.statuses.push(status);
    }

    return record;
}

/**
 * Categorizes an invoice record into 'product', 'shipping', 'vchc', or 'other' based on its properties.
 * @param {Object} record - The invoice record to categorize
 * @returns {string} The category of the invoice record
 */
function categorizeInvoiceRecord(record) {
    if (!record) {
        return 'other';
    }

    var normalizedType = record.itemType ? String(record.itemType).toUpperCase() : '';
    if (normalizedType === 'SHIPPING_CHARGE') {
        return 'shipping';
    }

    if (normalizedType === 'VCHC_CHARGE') {
        return 'vchc';
    }

    if (record.productName || record.sfccProductId || record.productCode) {
        return 'product';
    }

    return 'other';
}

/**
 * Groups invoice records by order number and categorizes them into products, shipping, vchc, and other charges.
 * @param {Array} invoiceList - Array of invoice records to group
 * @returns {Object} An object containing the order sequence and grouped records
 */
function groupInvoiceEntriesByOrder(invoiceList) {
    var orderKeys = [];
    var groups = {};

    for (var idx = 0; idx < invoiceList.length; idx++) {
        var entry = invoiceList[idx];
        var orderKey = entry.orderNumber || '__default';
        if (!groups[orderKey]) {
            groups[orderKey] = {
                products: [],
                shipping: [],
                vchc: [],
                other: [],
                seenProductKeys: {}
            };
            orderKeys.push(orderKey);
        }

        var group = groups[orderKey];
        var category = categorizeInvoiceRecord(entry);
        entry.displayCategory = category;

        if (category === 'product') {
            var productKey = entry.orderItemSummaryId
                || entry.sfccProductId
                || entry.productCode
                || entry.billID
                || (entry.productName ? 'name:' + entry.productName : null);

            if (productKey) {
                if (!group.seenProductKeys[productKey]) {
                    group.seenProductKeys[productKey] = true;
                    group.products.push(entry);
                }
            } else {
                group.products.push(entry);
            }
        } else if (category === 'shipping') {
            group.shipping.push(entry);
        } else if (category === 'vchc') {
            group.vchc.push(entry);
        } else {
            group.other.push(entry);
        }
    }

    return {
        orderSequence: orderKeys,
        grouped: groups
    };
}

/**
 * Organizes invoice records by order and interleaves shipping and vchc charges with products when multiple charges exist.
 * @param {Array} invoiceList - Array of invoice records to organize
 * @returns {Array} Organized array of invoice records
 */
function organizeInvoiceDetails(invoiceList) {
    var grouping = groupInvoiceEntriesByOrder(invoiceList);
    var orderKeys = grouping.orderSequence;
    var groups = grouping.grouped;
    var ordered = [];

    for (var ok = 0; ok < orderKeys.length; ok++) {
        var key = orderKeys[ok];
        var group = groups[key];

        // Process products and associate charges
        if (group.products.length > 0) {
            for (var i = 0; i < group.products.length; i++) {
                var productItem = group.products[i];

                // Use new properties to store linked charge IDs directly on the product item
                productItem.linkedShippingBillID = null;
                productItem.linkedVchcBillID = null;

                // Handle Shipping - distribute
                if (group.shipping.length > 0) {
                    var shippingItem = null;
                    if (i < group.shipping.length) {
                        shippingItem = group.shipping[i];
                    } else if (group.shipping.length === 1) {
                        // Duplicate single shipping charge for subsequent products
                        shippingItem = group.shipping[0];
                    }

                    if (shippingItem && shippingItem.shippingInvoiceBillID) {
                        productItem.linkedShippingBillID = shippingItem.shippingInvoiceBillID;
                    }
                }

                // Handle VCHC - distribute
                if (group.vchc.length > 0) {
                    var vchcItem = null;
                    if (i < group.vchc.length) {
                        vchcItem = group.vchc[i];
                    } else if (group.vchc.length === 1) {
                        // Duplicate single VCHC charge for subsequent products
                        vchcItem = group.vchc[0];
                    }

                    if (vchcItem && vchcItem.shippingInvoiceBillID) {
                        productItem.linkedVchcBillID = vchcItem.shippingInvoiceBillID;
                    }
                }
                ordered.push(productItem);
            }

            // Append any "extra" charges that exceeded the product count
            // These don't get linked to a specific product as there's no corresponding product left
            if (group.shipping.length > group.products.length) {
                for (var s = group.products.length; s < group.shipping.length; s++) {
                    ordered.push(group.shipping[s]);
                }
            }

            if (group.vchc.length > group.products.length) {
                for (var v = group.products.length; v < group.vchc.length; v++) {
                    ordered.push(group.vchc[v]);
                }
            }
        } else {
            // No products, just dump all charges sequentially
            if (group.shipping.length) {
                ordered.push.apply(ordered, group.shipping);
            }
            if (group.vchc.length) {
                ordered.push.apply(ordered, group.vchc);
            }
        }

        if (group.other.length) {
            ordered.push.apply(ordered, group.other);
        }
    }

    return ordered;
}

/**
 * Collates invoice data across every SOM order grouping for downstream use.
 * @param {Object} order - SOM order view model populated by createOrderModels
 * @returns {Array} array of normalized invoice descriptors
 */
function getAllInvoiceDetails(order) {
    var collectedInvoiceDetails = [];

    if (!order) {
        return collectedInvoiceDetails;
    }

    var groups = [
        { key: 'orderedStatusGroupItems', items: order.orderedStatusGroupItems },
        { key: 'inProgressStatusGroupItems', items: order.inProgressStatusGroupItems },
        { key: 'shippedStatusGroupItems', items: order.shippedStatusGroupItems },
        { key: 'canceledStatusGroupItems', items: order.canceledStatusGroupItems },
        { key: 'canceledItemsGroup', items: order.canceledItemsGroup },
        { key: 'returnInitiatedStatusGroupItems', items: order.returnInitiatedStatusGroupItems },
        { key: 'returnedStatusGroupItems', items: order.returnedStatusGroupItems },
        { key: 'returnItemsGroup', items: order.returnItemsGroup }
    ];

    var seenRecords = {};

    for (var g = 0; g < groups.length; g++) {
        var groupConfig = groups[g];
        if (!groupConfig.items || !groupConfig.items.length) {
            continue; // eslint-disable-line no-continue
        }

        for (var gi = 0; gi < groupConfig.items.length; gi++) {
            var groupItem = groupConfig.items[gi];
            if (!groupItem) {
                continue; // eslint-disable-line no-continue
            }

            var groupStatus = null;
            if (groupItem.status) {
                groupStatus = groupItem.status;
            } else if (groupItem.returnOrderStatus) {
                groupStatus = groupItem.returnOrderStatus;
            } else if (groupItem.cancelItemStatus) {
                groupStatus = groupItem.cancelItemStatus;
            }

            var groupOrderItems = groupItem.orderItems && groupItem.orderItems.orderItems ? groupItem.orderItems.orderItems : null;
            if (!groupOrderItems || !groupOrderItems.length) {
                continue; // eslint-disable-line no-continue
            }

            for (var oi = 0; oi < groupOrderItems.length; oi++) {
                var orderItem = groupOrderItems[oi];
                var invoiceRecord = buildInvoiceRecord(orderItem, order, groupConfig.key, groupStatus);
                if (!invoiceRecord) {
                    continue; // eslint-disable-line no-continue
                }

                var mapKey = invoiceRecord.orderItemSummaryId
                    || (invoiceRecord.sfccProductId ? 'product:' + invoiceRecord.sfccProductId : null)
                    || (invoiceRecord.productCode ? 'code:' + invoiceRecord.productCode : null)
                    || (invoiceRecord.billID ? 'bill:' + invoiceRecord.billID : null)
                    || (invoiceRecord.customizedBillID ? 'custom:' + invoiceRecord.customizedBillID : null)
                    || (invoiceRecord.inscribeBillID ? 'inscribe:' + invoiceRecord.inscribeBillID : null)
                    || (invoiceRecord.shippingInvoiceBillID ? 'shipping:' + invoiceRecord.shippingInvoiceBillID : null)
                    || ('generated:' + collectedInvoiceDetails.length + ':' + groupConfig.key);

                if (seenRecords[mapKey]) {
                    mergeInvoiceRecord(seenRecords[mapKey], invoiceRecord);
                } else {
                    seenRecords[mapKey] = invoiceRecord;
                    collectedInvoiceDetails.push(invoiceRecord);
                }
            }
        }
    }

    return organizeInvoiceDetails(collectedInvoiceDetails);
}

/**
 * Collects invoice details for the order detail view using SOM aggregation.
 * @param {Object} somOrder - SOM order view model
 * @returns {Array} normalized invoice descriptors
 */
function getOrderInvoiceDetails(somOrder) {
    var invoiceDetails = getAllInvoiceDetails(somOrder);

    if (somOrder && typeof somOrder === 'object') {
        try {
            somOrder.invoiceDetails = invoiceDetails;
        } catch (assignmentError) {
            // ignore if somOrder is immutable
        }
    }

    return invoiceDetails;
}

/**
 * Tracks order status using a tracking number and phone number
 * @param {string} trackingNumber - The tracking number for the order
 * @param {string} phoneNumber - The phone number associated with the order
 * @param {string} countryCode - The country code for the order (optional)
 * @returns {Object|null} An object containing tracking information, or null if tracking number or phone number is not provided
 */
function trackOrderStatus(trackingNumber, phoneNumber, countryCode) {
    var trackingStatus = null;
    if (!trackingNumber || !phoneNumber) {
        return null;
    }

    trackingStatus = som.getTrackingNumberStatus(trackingNumber, phoneNumber, countryCode);
    if (!trackingStatus || trackingStatus.error || !trackingStatus.object) {
        return trackingStatus;
    }

    var responseObj = trackingStatus.object.responseObj || null;
    var compositeResponse = responseObj && responseObj.compositeResponse;
    var hasCompositeArray = compositeResponse && compositeResponse.length > 0;
    var firstComposite = hasCompositeArray ? compositeResponse[0] : null;
    var records = firstComposite && firstComposite.body && Array.isArray(firstComposite.body.records)
        ? firstComposite.body.records
        : [];
    var orderNumber = null;
    var orderSummaryId = null;

    // Loop records to find the first entry that contains order summary data.
    for (var ri = 0; ri < records.length; ri++) {
        var record = records[ri];
        if (!record || !record.OrderSummary) {
            // eslint-disable-next-line no-continue
            continue;
        }

        var summary = record.OrderSummary;
        if (!orderNumber && summary.OrderNumber) {
            orderNumber = summary.OrderNumber;
        }

        if (!orderSummaryId) {
            if (summary.OrderSummaryId) {
                orderSummaryId = summary.OrderSummaryId;
            } else if (record.OrderSummaryId) {
                orderSummaryId = record.OrderSummaryId;
            }
        }

        if (orderNumber && orderSummaryId) {
            break;
        }
    }

    return {
        rawServiceResult: trackingStatus,
        orderNumber: orderNumber,
        orderSummaryId: orderSummaryId,
        trackingRecords: records
    };
}

/**
 * Determines if return or cancel options should be displayed for an order
 * @param {Object} order - The order object
 * @returns {Object} An object containing flags for return/cancel display
 */
function isDisplayReturnCancel(order) {
    var collectedReturnCancelDetails = {
        appliedAdjustments: false,
        inScribedProduct: false,
        coinOrBar: false,
        domesticCustomer: false
    };

    if (!order) {
        return collectedReturnCancelDetails;
    }

    var selectedCountry = session.custom.selectedCountry;
    var countryCode = session.custom && session.custom.localeSelected;
    var domesticUser = session.custom && session.custom.localeSelectedValue;
    var domesticLocaleMatches = ['EN_IN', 'IN'];
    if ((countryCode || selectedCountry) && domesticLocaleMatches.indexOf(String(countryCode).toUpperCase()) > -1) {
        collectedReturnCancelDetails.domesticCustomer = true;
    } else if (domesticUser && domesticLocaleMatches.indexOf(String(domesticUser).toUpperCase()) > -1) {
        collectedReturnCancelDetails.domesticCustomer = true;
    }

    var orderCustomAttributes = order && order.custom && order.custom;
    if (orderCustomAttributes) {
        var adjustmentKeys = [
            'myDayDiscountApplied',
            'rppApplied',
            'loyaltyApplied',
            'ecomPromotionApplied',
            'erpDiscountApplied',
            'discountVoucherApplied',
            'ecomCouponApplied',
            'prepaidVoucherApplied'
        ];
        var hasAppliedAdjustments = false;

        for (var ak = 0; ak < adjustmentKeys.length; ak++) {
            var key = adjustmentKeys[ak];
            var rawValue = orderCustomAttributes[key];
            var normalizedValue = false;

            if (typeof rawValue === 'string') {
                normalizedValue = rawValue.toLowerCase() === 'true';
            } else {
                normalizedValue = !!rawValue;
            }

            if (normalizedValue) {
                hasAppliedAdjustments = true;
                break;
            }
        }

        collectedReturnCancelDetails.appliedAdjustments = hasAppliedAdjustments;
    }

    var productLineItems = order.getAllProductLineItems ? order.getAllProductLineItems() : null;
    if (productLineItems) {
        var pliIterator = productLineItems.iterator();
        while (pliIterator.hasNext()) {
            var pli = pliIterator.next();
            var inScribedProduct = pli.custom && pli.custom.totalInscribedCharge;

            if (inScribedProduct) {
                collectedReturnCancelDetails.inScribedProduct = true;
            }

            var productId = pli.productID || pli.ID || pli.productId || pli.sku;
            if (productId) {
                var pliProduct = ProductMgr.getProduct(productId);
                if (pliProduct && pliProduct.custom) {
                    var coinOrBarFlag = pliProduct.custom.coinOrBar;
                    if (coinOrBarFlag) {
                        collectedReturnCancelDetails.coinOrBar = true;
                    }
                }
            }
        }
    }

    return collectedReturnCancelDetails;
}

/**
 * Get the current active status from a status map
 * @param {Array} statusMap - Array of status objects
 * @returns {Object|null} - The current status object or null
 */
function getCurrentStatus(statusMap) {
    var currentStatus = null;
    if (statusMap && Array.isArray(statusMap)) {
        for (var i = 0; i < statusMap.length; i++) {
            if (statusMap[i].active) {
                currentStatus = statusMap[i];
            }
        }
    }
    return currentStatus;
}

/**
 * Builds SAP parameter payload JSON internally
 * @param {Object} reqForm Request payload parameter hash wrapper.
 * @param {string} erpCustomerId Internal Customer mapping ID
 * @returns {Object} built target SAP object JSON
 */
function buildSimulationPayload(reqForm, erpCustomerId) {
    return {
        GtCharg: {
            item: [
                {
                    ItemNum: '',
                    HigherLevelItem: '',
                    Charg: reqForm.pid || '',
                    Quantity: reqForm.qty || '',
                    Uom: '',
                    Pieces: '',
                    VendorNum: '',
                    GrossWt: reqForm.grossWt || '',
                    NetWt: reqForm.netWt || '',
                    DueDateType: 'Specific',
                    DueDate: reqForm.dueDate || ''
                }
            ]
        },
        ImKunnr: erpCustomerId
    };
}

Object.assign(base, {
    postOrderUpdate: postOrderUpdate,
    postOrderAdjustmentUpdate: postOrderAdjustmentUpdate,
    getConfirmationDateTime: getConfirmationDateTime,
    getPastMonthDateRange: getPastMonthDateRange,
    combineAndFilterOrders: combineAndFilterOrders,
    filterShowroomDesignOrders: filterShowroomDesignOrders,
    getFailedOrders: getFailedOrders,
    getFilters: getFilters,
    addProductData: addProductData,
    getStoreName: getStoreName,
    splitDeliveryItems: splitDeliveryItems,
    createOrderModels: createOrderModels,
    getOrderSummary: getOrderSummary,
    getOrders: getOrders,
    getOrderDetails: getOrderDetails,
    getGiftCardOrders: getGiftCardOrders,
    getPaperGoldOrders: getPaperGoldOrders,
    getOrderStoneDetails: getOrderStoneDetails,
    trackOrderStatus: trackOrderStatus,
    isDisplayReturnCancel: isDisplayReturnCancel,
    getOrderInvoiceDetails: getOrderInvoiceDetails,
    getAllInvoiceDetails: getAllInvoiceDetails,
    getCurrentStatus: getCurrentStatus,
    buildSimulationPayload: buildSimulationPayload
});

module.exports = base;
