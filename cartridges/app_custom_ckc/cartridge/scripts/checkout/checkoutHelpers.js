'use strict';

var base = module.superModule;

var BasketMgr = require('dw/order/BasketMgr');
var OrderMgr = require('dw/order/OrderMgr');
var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');

/**
 * Copies information from the shipping form to the associated shipping address
 * @param {Object} shippingData - the shipping data
 * @param {dw.order.Shipment} [shipmentOrNull] - the target Shipment
 */
function copyShippingAddressToShipment(shippingData, shipmentOrNull) {
    var ShippingHelper = require('*/cartridge/scripts/checkout/shippingHelpers');
    var currentBasket = BasketMgr.getCurrentBasket();
    var shipment = shipmentOrNull || currentBasket.defaultShipment;

    var shippingAddress = shipment.shippingAddress;

    Transaction.wrap(function () {
        if (shippingAddress === null) {
            shippingAddress = shipment.createShippingAddress();
        }

        shippingAddress.setFirstName(shippingData.address.firstName);
        shippingAddress.setLastName(shippingData.address.lastName);
        shippingAddress.setAddress1(shippingData.address.address1);
        shippingAddress.setAddress2(shippingData.address.address2);
        shippingAddress.setCity(shippingData.address.city);
        shippingAddress.setPostalCode(shippingData.address.postalCode);
        shippingAddress.setStateCode(shippingData.address.stateCode);
        var countryCode = shippingData.address.countryCode.value ? shippingData.address.countryCode.value : shippingData.address.countryCode;
        shippingAddress.setCountryCode(countryCode);
        shippingAddress.setPhone(shippingData.address.phone);

        shippingAddress.custom.email = shippingData.address.email;
        shippingAddress.custom.mobileDialingCode = shippingData.address.mobileDialingCode;
        shippingAddress.custom.selectedAddressID = shippingData.address.selectedAddressID ? shippingData.address.selectedAddressID : '';
        shippingAddress.custom.customerTitle = shippingData.address.customerTitle ? shippingData.address.customerTitle : '';

        ShippingHelper.selectShippingMethod(shipment, shippingData.shippingMethod);
    });
}

/**
 * Copies a raw address object to the baasket billing address
 * @param {Object} address - an address-similar Object (firstName, ...)
 * @param {Object} currentBasket - the current shopping basket
 */
function copyBillingAddressToBasket(address, currentBasket) {
    var billingAddress = currentBasket.billingAddress;

    Transaction.wrap(function () {
        if (!billingAddress) {
            billingAddress = currentBasket.createBillingAddress();
        }

        billingAddress.setFirstName(address.firstName);
        billingAddress.setLastName(address.lastName);
        billingAddress.setAddress1(address.address1);
        billingAddress.setAddress2(address.address2);
        billingAddress.setCity(address.city);
        billingAddress.setPostalCode(address.postalCode);
        billingAddress.setStateCode(address.stateCode);
        var countryCode = address.countryCode.value ? address.countryCode.value : address.countryCode;
        billingAddress.setCountryCode(countryCode);
        billingAddress.custom.email = address.custom ? address.custom.email : address.email;
        billingAddress.setPhone(address.phone);
        billingAddress.custom.mobileDialingCode = address.custom ? address.custom.mobileDialingCode : address.mobileDialingCode;
        var customerTitle = address.custom ? address.custom.customerTitle : address.customerTitle;
        billingAddress.custom.customerTitle = customerTitle;
        var selectedAddressID = address.custom ? address.custom.selectedAddressID : address.selectedAddressID;
        billingAddress.custom.selectedAddressID = selectedAddressID || '';
    });
}

/**
 * Copies a CustomerAddress to a Shipment as its Shipping Address
 * @param {dw.customer.CustomerAddress} address - The customer address
 * @param {dw.order.Shipment} [shipmentOrNull] - The target shipment
 */
function copyCustomerAddressToShipment(address, shipmentOrNull) {
    var currentBasket = BasketMgr.getCurrentBasket();
    var shipment = shipmentOrNull || currentBasket.defaultShipment;
    var shippingAddress = shipment.shippingAddress;

    Transaction.wrap(function () {
        if (shippingAddress === null) {
            shippingAddress = shipment.createShippingAddress();
        }

        shippingAddress.setFirstName(address.firstName);
        shippingAddress.setLastName(address.lastName);
        shippingAddress.setAddress1(address.address1);
        shippingAddress.setAddress2(address.address2);
        shippingAddress.setCity(address.city);
        shippingAddress.setPostalCode(address.postalCode);
        shippingAddress.setStateCode(address.stateCode);
        var countryCode = address.countryCode.value ? address.countryCode.value : address.countryCode;
        shippingAddress.setCountryCode(countryCode);
        shippingAddress.setPhone(address.phone);
        shippingAddress.custom.email = address.raw ? address.raw.custom.email : '';
        shippingAddress.custom.mobileDialingCode = address.raw ? address.raw.custom.mobileDialingCode : '';
        shippingAddress.custom.customerTitle = address.raw ? address.raw.custom.customerTitle.value : '';
        shippingAddress.custom.selectedAddressID = address.ID;
    });
}

/**
 * Copies a CustomerAddress to a Basket as its Billing Address
 * @param {dw.customer.CustomerAddress} address - The customer address
 */
function copyCustomerAddressToBilling(address) {
    var currentBasket = BasketMgr.getCurrentBasket();
    var billingAddress = currentBasket.billingAddress;

    Transaction.wrap(function () {
        if (!billingAddress) {
            billingAddress = currentBasket.createBillingAddress();
        }

        billingAddress.setFirstName(address.firstName);
        billingAddress.setLastName(address.lastName);
        billingAddress.setAddress1(address.address1);
        billingAddress.setAddress2(address.address2);
        billingAddress.setCity(address.city);
        billingAddress.setPostalCode(address.postalCode);
        billingAddress.setStateCode(address.stateCode);
        var countryCode = address.countryCode.value ? address.countryCode.value : address.countryCode;
        billingAddress.setCountryCode(countryCode);
        if (!billingAddress.phone) {
            billingAddress.setPhone(address.phone);
        }
        billingAddress.custom.email = address.raw ? address.raw.custom.email : '';
        billingAddress.custom.mobileDialingCode = address.raw ? address.raw.custom.mobileDialingCode : '';
        billingAddress.custom.customerTitle = address.raw ? address.raw.custom.customerTitle.value : '';
        billingAddress.custom.selectedAddressID = address.ID;
    });
}

/**
 * Checks whether the given product line item is marked as BOPIS.
 *
 * @param {dw.order.ProductLineItem} lineItem - The product line item to check.
 * @returns {boolean} True when the line item is marked as BOPIS.
 */
function isBopisLineItem(lineItem) {
    return !!(lineItem && lineItem.custom && lineItem.custom.bopis === true);
}

/**
 * Returns the BOPIS store ID from the product line item custom attributes.
 *
 * @param {dw.order.ProductLineItem} lineItem - The product line item.
 * @returns {string|null} The store ID if present; otherwise null.
 */
function getBopisStoreId(lineItem) {
    if (!lineItem || !lineItem.custom) {
        return null;
    }

    return lineItem.custom.bopisStoreId ? lineItem.custom.bopisStoreId : null;
}

/**
 * Resolves the store associated with the given product line item.
 * Looks up the store using the BOPIS store ID first; if not present, falls back to
 * the product-level store ID (if available).
 *
 * @param {dw.order.ProductLineItem} lineItem - The product line item.
 * @returns {dw.catalog.Store|null} The resolved store; otherwise null.
 */
function getStoreForLineItem(lineItem) {
    var StoreMgr = require('dw/catalog/StoreMgr');

    var storeId = getBopisStoreId(lineItem);
    if (!storeId && lineItem && lineItem.product && lineItem.product.custom && lineItem.product.custom.storeId) {
        storeId = lineItem.product.custom.storeId;
    }

    return storeId ? StoreMgr.getStore(storeId) : null;
}

/**
 * Sets the shipment shipping address fields based on the given store address.
 * Preserves customer information (email, mobile dialing code, customer title) from customer profile or billing address.
 *
 * @param {dw.order.Shipment} shipment - The shipment to update.
 * @param {dw.catalog.Store} store - The store whose address should be applied.
 */
function setShipmentAddressFromStore(shipment, store) {
    if (!shipment || !store) {
        return;
    }

    var shippingAddress = shipment.shippingAddress;

    Transaction.wrap(function () {
        if (shippingAddress === null) {
            shippingAddress = shipment.createShippingAddress();
        }

        var storeCountryCode = store.countryCode && store.countryCode.value ? store.countryCode.value : store.countryCode;
        var storeStateCode = store.stateCode && store.stateCode.value ? store.stateCode.value : store.stateCode;

        shippingAddress.setFirstName(store.name ? store.name : '');
        shippingAddress.setLastName('');
        shippingAddress.setAddress1(store.address1 ? store.address1 : '');
        shippingAddress.setAddress2(store.address2 ? store.address2 : '');
        shippingAddress.setCity(store.city ? store.city : '');
        shippingAddress.setPostalCode(store.postalCode ? store.postalCode : '');
        shippingAddress.setStateCode(storeStateCode || '');
        shippingAddress.setCountryCode(storeCountryCode || '');
        shippingAddress.setPhone(store.phone ? store.phone : '');

        // Use store's mobileDialingCode if available, otherwise use customer's mobileDialingCode
        // var storeMobileDialingCode = (store.custom && store.custom.mobileDialingCode) ? store.custom.mobileDialingCode : '';

        shippingAddress.custom.email = store.email ? store.email : '';
        shippingAddress.custom.mobileDialingCode = '';
        shippingAddress.custom.selectedAddressID = '';
        shippingAddress.custom.customerTitle = '';
    });
}

/**
 * Applies the store address to the given shipment when it is a BOPIS-only shipment.
 * For safety, the shipment address is only overwritten when ALL product line items in the
 * shipment are marked as BOPIS.
 *
 * @param {dw.order.Shipment} shipment - The shipment to update.
 */
function applyBopisAddressForShipment(shipment) {
    if (!shipment || !shipment.productLineItems || shipment.productLineItems.empty) {
        return;
    }

    var productLineItemIterator = shipment.productLineItems.iterator();
    var firstBopisProductLineItem = null;

    while (productLineItemIterator.hasNext()) {
        var productLineItem = productLineItemIterator.next();
        if (!isBopisLineItem(productLineItem)) {
            return;
        }
        if (!firstBopisProductLineItem) {
            firstBopisProductLineItem = productLineItem;
        }
    }

    if (!firstBopisProductLineItem) {
        return;
    }

    var store = getStoreForLineItem(firstBopisProductLineItem);
    if (store) {
        setShipmentAddressFromStore(shipment, store);
    }
}

/**
 * Checks if multi-shipping contains shipments to different countries.
 * BOPIS-only shipments are ignored (they use store address).
 *
 * @param {dw.order.Basket} basket - The basket to check
 * @returns {boolean} True when multiple destination countries are found
 */
function isMultiShippingToDifferentCountries(basket) {
    if (!basket || !basket.shipments || basket.shipments.empty) {
        return false;
    }

    var shipmentCount = basket.shipments.getLength ? basket.shipments.getLength() : basket.shipments.length;
    if (shipmentCount < 2) {
        return false;
    }

    var countries = {};
    var countryCount = 0;

    var shipmentIterator = basket.shipments.iterator();
    while (shipmentIterator.hasNext()) {
        var shipment = shipmentIterator.next();
        if (shipment && shipment.productLineItems && !shipment.productLineItems.empty) {
            // Ignore BOPIS-only shipments
            var hasNonBopisItem = false;
            var shipmentProductLineItemIterator = shipment.productLineItems.iterator();
            while (shipmentProductLineItemIterator.hasNext()) {
                var productLineItem = shipmentProductLineItemIterator.next();
                if (!isBopisLineItem(productLineItem)) {
                    hasNonBopisItem = true;
                    break;
                }
            }

            if (hasNonBopisItem) {
                var shippingAddress = shipment.shippingAddress;
                if (shippingAddress && shippingAddress.countryCode) {
                    var countryCode = shippingAddress.countryCode.value ? shippingAddress.countryCode.value : shippingAddress.countryCode;
                    if (countryCode && !countries[countryCode]) {
                        countries[countryCode] = true;
                        countryCount += 1;
                        if (countryCount > 1) {
                            return true;
                        }
                    }
                }
            }
        }
    }

    return false;
}

/**
 * Checks if the basket contains any unavailable products.
 *
 * Rules:
 * - Customized product line items (`pli.custom.customized === true`) are ignored even if the underlying product is sold out/out of stock.
 * - Only non-customized line items can make this return `true`.
 * - Uses the same source as `lineItem.availabilityStatusValue` (product.custom.availabilityStatus.value).
 *
 * availabilityStatus: '1' = in stock, '0' = sold out, '2' = out of stock
 *
 * @param {dw.order.Basket} basket - The basket to check
 * @returns {boolean} True when any product is unavailable
 */
function hasUnavailableProducts(basket) {
    if (!basket || !basket.shipments) {
        return false;
    }

    var shipmentsIterator = basket.shipments.iterator();
    while (shipmentsIterator.hasNext()) {
        var shipment = shipmentsIterator.next();
        if (shipment && shipment.productLineItems && shipment.productLineItems.length !== 0) {
            var plisIterator = shipment.productLineItems.iterator();
            while (plisIterator.hasNext()) {
                var pli = plisIterator.next();
                var isCustomized = pli && pli.custom && pli.custom.customized;
                if (!isCustomized) {
                    if (!pli || !pli.product || !pli.product.custom || !pli.product.custom.availabilityStatus) {
                        return true;
                    }

                    var statusValue = pli.product.custom.availabilityStatus.value;
                    if (String(statusValue) !== '1') {
                        return true;
                    }
                }
            }
        }
    }

    return false;
}

/**
 * Create roundoff adjustment
 * @param {dw.order.Basket} basket - the current basket
 */
function createRoundOffAdjustment(basket) {
    var Money = require('dw/value/Money');
    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

    // Remove existing RoundOffAdjustment
    var adjustments = basket.getPriceAdjustments();
    var iter = adjustments.iterator();
    while (iter.hasNext()) {
        var adj = iter.next();
        if (adj.promotionID === 'RoundOffAdjustment') {
            basket.removePriceAdjustment(adj);
        }
    }

    // Recalculate to get clean total
    basketCalculationHelpers.calculateTotals(basket);

    var totalGrossPrice = basket.totalGrossPrice;

    // Calculate round off
    var roundedMoney = productPriceHelpers.roundToNearest10(totalGrossPrice);
    var targetValue = roundedMoney.value;
    var totalValue = totalGrossPrice.value;

    var adjustmentValue = targetValue - totalValue;

    if (adjustmentValue !== 0) {
        var adjustmentAmount = new Money(adjustmentValue, totalGrossPrice.currencyCode);
        var pa = basket.createPriceAdjustment('RoundOffAdjustment');
        pa.setPriceValue(adjustmentAmount.value);
        pa.setLineItemText('Round Off Adjustment');
        try {
            pa.custom.isManual = true;
            pa.custom.externalId = 'RoundOffAdjustment';
            pa.custom.adjustmentType = 'RoundOffAdjustment';
        } catch (e) {
            // Ignore if attributes don't exist
        }

        // Recalculate totals again to include the new adjustment
        basketCalculationHelpers.calculateTotals(basket);

        // Force tax to 0 on the adjustment line item to avoid tax recalculation affecting the gross total
        // This ensures the round off value is applied exactly as calculated on the total
        pa.updateTax(0.00);
        basket.updateTotals();
    }
}

/**
 * Create roundoff adjustment
 * @param {dw.order.Basket} item - the current basket
 */
function createRoundOffItemAdjustment(item) {
    var Money = require('dw/value/Money');
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

    // Remove existing RoundOffAdjustment and create new one inside a transaction
    Transaction.wrap(function () {
        var adjustments = item.getPriceAdjustments();
        var iterRem = adjustments.iterator();
        while (iterRem.hasNext()) {
            var adjRem = iterRem.next();
            if (adjRem.promotionID === 'ProductRoundOffAdjustment') {
                item.removePriceAdjustment(adjRem);
            }
        }

        if (item instanceof dw.order.ProductLineItem) {
            var proratedItemBasePrice = item.proratedPrice.available ? item.proratedPrice : item.adjustedNetPrice;
            var adjustedTax = item.adjustedTax;
            var totalAdjustedGrossPrice = proratedItemBasePrice.add(adjustedTax);

            // Calculate round off
            var roundedShippingMoney = productPriceHelpers.roundToNearest10(totalAdjustedGrossPrice);
            var targetValue = roundedShippingMoney.value;
            var adjustmentValue = targetValue - totalAdjustedGrossPrice.value;
            if (adjustmentValue !== 0) {
                var pa = item.createPriceAdjustment('ProductRoundOffAdjustment');
                var adjustmentAmount = new Money(adjustmentValue, totalAdjustedGrossPrice.currencyCode);
                pa.setPriceValue(adjustmentAmount.value);
                pa.setLineItemText('Product RoundOff Adjustment');
                try {
                    pa.custom.externalAdjustmentId = 'ProductRoundOffAdjustment';
                    pa.custom.adjustmentType = 'ProductRoundOffAdjustment';
                    pa.setManual(true);
                    pa.setTaxRate(0);
                    pa.setTaxClassID('GST_0.0');
                } catch (e) {
                    Logger.getLogger('item-roundoff-log', 'item-roundoff-log').error('A Error in ProductRoundOffAdjustment: {0}', e);
                }
            }
        }
    });
}

/**
 * Create roundoff adjustment
 * @param {dw.order.Basket} item - the current basket
 * @param {string} adjustmentType - promotion/adjustment ID to apply
 */
function createShippingRoundOffAdjustment(item, adjustmentType) {
    var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

    // Remove existing RoundOffAdjustment and create new one inside a transaction
    Transaction.wrap(function () {
        var adjustments = item.getShippingPriceAdjustments();
        var iterRem = adjustments.iterator();
        while (iterRem.hasNext()) {
            var adjRem = iterRem.next();
            if (adjRem.promotionID === adjustmentType) {
                item.removeShippingPriceAdjustment(adjRem);
            }
        }

        if (item instanceof dw.order.ShippingLineItem) {
            try {
                var adjustedPriceShippingPrice = item.adjustedPrice;
                var adjustedShippingTax = item.adjustedTax;
                var totalAdjustedShippingGrossPrice = adjustedPriceShippingPrice.add(adjustedShippingTax);
                // Calculate round off
                var roundedMoney = productPriceHelpers.roundToNearest10(totalAdjustedShippingGrossPrice);
                var targetValue = roundedMoney.value;
                var adjustmentValue = targetValue - totalAdjustedShippingGrossPrice.value;
                if (adjustmentValue !== 0) {
                    var pa = item.createShippingPriceAdjustment(adjustmentType);
                    var adjustmentAmount = new dw.value.Money(adjustmentValue, totalAdjustedShippingGrossPrice.currencyCode);
                    pa.setPriceValue(adjustmentAmount.value);
                    pa.setLineItemText(adjustmentType);
                    pa.custom.externalAdjustmentId = adjustmentType;
                    pa.custom.adjustmentType = adjustmentType;
                    pa.setManual(true);
                    pa.setTaxRate(0);
                    pa.setTaxClassID('GST_0.0');
                }
            } catch (e) {
                Logger.getLogger('item-roundoff-log', 'item-roundoff-log').error('A Error in createRoundOffItemAdjustment: {0}', e);
            }
        }
    });
}

/**
 * Attempts to create an order from the current basket
 * @param {dw.order.Basket} currentBasket - The current basket
 * @returns {dw.order.Order} The order object created from the current basket
 */
function createOrder(currentBasket) {
    var order;

    try {
        order = Transaction.wrap(function () {
            return OrderMgr.createOrder(currentBasket);
        });
    } catch (error) {
        var hooksHelper = require('*/cartridge/scripts/helpers/hooks');
        var validateBasket = require('*/cartridge/scripts/hooks/validateBasket').validateBasket;
        var validateResult = hooksHelper('app.validate.basket', 'validateBasket', currentBasket, false, validateBasket);

        Logger.getLogger('order-creation-error', 'checkoutHelpers').error('A Error in createOrder: {0}. Validation Result: {1}', error, JSON.stringify(validateResult));
        if (validateResult && validateResult.error) {
            return validateResult;
        }
        return error;
    }
    return order;
}

/**
 * Sends a confirmation email to the current user
 * @param {dw.order.Order} order - The current user's order
 * @returns {void}
 */
function sendConfirmationEmail(order) {
    try {
        var orderEmailHelper = require('*/cartridge/scripts/helpers/orderEmailHelper');
        orderEmailHelper.sendOrderConfirmationEmail(order);
        Logger.info('Order confirmation email sent for order: {0}', order.orderNo);
    } catch (e) {
        Logger.error('Error sending order confirmation email for order {0}: {1}', order.orderNo, e.message);
    }
}

/**
 * Sends a payment failure email to the customer
 * @param {dw.order.Order} order - The order object
 * @returns {void}
 */
function sendPaymentFailureEmail(order) {
    try {
        var orderEmailHelper = require('*/cartridge/scripts/helpers/orderEmailHelper');
        orderEmailHelper.sendPaymentFailureEmail(order);
        Logger.info('Payment failure email sent for order: {0}', order.orderNo);
    } catch (e) {
        Logger.error('Error sending payment failure email for order {0}: {1}', order.orderNo, e.message);
    }
}

/**
 * Validate that all items in the basket are serviceable (have an estimated delivery date)
 * @param {dw.order.Basket} currentBasket - The current basket
 * @returns {boolean} true if there are non-serviceable items
 */
function validateServiceability(currentBasket) {
    var hasNonServiceableItems = false;
    if (currentBasket.shipments) {
        var shipmentIterator = currentBasket.shipments.iterator();
        while (shipmentIterator.hasNext()) {
            var shipment = shipmentIterator.next();
            var shippingAddress = shipment.shippingAddress;

            // Skip check if no address or postal code
            if (shippingAddress && shippingAddress.postalCode && !(shipment.custom && shipment.custom.fromStoreId)) {
                var isBopisShipment = false;
                if (shipment.productLineItems) {
                    var pliIterator = shipment.productLineItems.iterator();
                    while (pliIterator.hasNext()) {
                        var pli = pliIterator.next();
                        if (isBopisLineItem(pli)) {
                            isBopisShipment = true;
                            break;
                        }
                    }
                }

                if (!isBopisShipment) {
                    var hasEstimatedDate = false;
                    // Check shipping line items for estimatedDeliveryDate
                    if (shipment.shippingLineItems && !shipment.shippingLineItems.empty) {
                        var sliIterator = shipment.shippingLineItems.iterator();
                        while (sliIterator.hasNext()) {
                            var sli = sliIterator.next();
                            if (sli.custom && sli.custom.estimatedDeliveryDate) {
                                hasEstimatedDate = true;
                                break;
                            }
                        }
                    }

                    if (!hasEstimatedDate) {
                        hasNonServiceableItems = true;
                        break;
                    }
                }
            }
        }
    }
    return hasNonServiceableItems;
}

Object.assign(base, {
    createOrder: createOrder,
    sendConfirmationEmail: sendConfirmationEmail,
    sendPaymentFailureEmail: sendPaymentFailureEmail,
    validateServiceability: validateServiceability,
    copyShippingAddressToShipment: copyShippingAddressToShipment,
    copyBillingAddressToBasket: copyBillingAddressToBasket,
    copyCustomerAddressToShipment: copyCustomerAddressToShipment,
    copyCustomerAddressToBilling: copyCustomerAddressToBilling,
    isBopisLineItem: isBopisLineItem,
    getBopisStoreId: getBopisStoreId,
    getStoreForLineItem: getStoreForLineItem,
    setShipmentAddressFromStore: setShipmentAddressFromStore,
    applyBopisAddressForShipment: applyBopisAddressForShipment,
    isMultiShippingToDifferentCountries: isMultiShippingToDifferentCountries,
    hasUnavailableProducts: hasUnavailableProducts,
    createRoundOffAdjustment: createRoundOffAdjustment,
    createRoundOffItemAdjustment: createRoundOffItemAdjustment,
    createShippingRoundOffAdjustment: createShippingRoundOffAdjustment
});

module.exports = base;
