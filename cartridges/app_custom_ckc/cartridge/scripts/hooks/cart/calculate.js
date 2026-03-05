/* eslint-disable */
'use strict';

/** @module calculate */
/**
 * This javascript file implements methods (via Common.js exports) that are needed by
 * the new (smaller) CalculateCart.ds script file.  This allows OCAPI calls to reference
 * these tools via the OCAPI 'hook' mechanism
 */

var HashMap = require('dw/util/HashMap');
var PromotionMgr = require('dw/campaign/PromotionMgr');
var ShippingMgr = require('dw/order/ShippingMgr');
var ShippingLocation = require('dw/order/ShippingLocation');
var TaxMgr = require('dw/order/TaxMgr');
var Logger = require('dw/system/Logger');
var Status = require('dw/system/Status');
var HookMgr = require('dw/system/HookMgr');
var collections = require('*/cartridge/scripts/util/collections');
var priceLockHelper = require('*/cartridge/scripts/helpers/priceLockHelper');
var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');

/**
 * Ensure shipments without destination data never show shipping charges.
 * @param {dw.order.Basket} basketArg - Basket
 */
function zeroOutShipmentsMissingDestination(basketArg) {
    collections.forEach(basketArg.getShipments(), function (shipment) {
        var shippingAddress = shipment.getShippingAddress();
        var postalCode = shippingAddress && shippingAddress.getPostalCode && shippingAddress.getPostalCode();

        if (!shippingAddress || !postalCode) {
            collections.forEach(shipment.getShippingLineItems(), function (sli) {
                sli.setPriceValue(0.0);
                sli.setTaxRate(0.00);
                sli.setTaxClassID('GST_0.0');
            });

            // Remove any VCHC surcharge line item if present
            var shipmentSLIs = shipment.getShippingLineItems();
            for (var i = 0; i < shipmentSLIs.length; i += 1) {
                if (shipmentSLIs[i].getID && shipmentSLIs[i].getID() === 'VCHC_CHARGE') {
                    shipment.removeShippingLineItem(shipmentSLIs[i]);
                    break;
                }
            }
        }
    });
}

/**
 * @function calculate
 *
 * calculate is the arching logic for computing the value of a basket.  It makes
 * calls into cart/calculate.js and enables both SG and OCAPI applications to share
 * the same cart calculation logic.
 *
 * @param {object} basket The basket to be calculated
 */
exports.calculate = function (basket) {
    // ===================================================
    // =====   CALCULATE PRODUCT LINE ITEM PRICES    =====
    // ===================================================

    calculateProductPrices(basket);

    // ===================================================
    // =====    CALCULATE GIFT CERTIFICATE PRICES    =====
    // ===================================================

    calculateGiftCertificatePrices(basket);

    // ===================================================
    // =====   Note: Promotions must be applied      =====
    // =====   after the tax calculation for         =====
    // =====   storefronts based on GROSS prices     =====
    // ===================================================

    // ===================================================
    // =====   APPLY PROMOTION DISCOUNTS			 =====
    // =====   Apply product and order promotions.   =====
    // =====   Must be done before shipping 		 =====
    // =====   calculation. 					     =====
    // ===================================================

    PromotionMgr.applyDiscounts(basket);

    // ===================================================
    // =====        CALCULATE SHIPPING COSTS         =====
    // ===================================================

    // apply product specific shipping costs
    // and calculate total shipping costs
    HookMgr.callHook('dw.order.calculateShipping', 'calculateShipping', basket);

    // Safety check: Ensure all shipping line items have valid prices
    collections.forEach(basket.getShipments(), function (shipment) {
        collections.forEach(shipment.getShippingLineItems(), function (sli) {
            if (sli.price.valueOrNull === null) {
                sli.setPriceValue(0.0);
            }
        });
    });

    // ===================================================
    // =====   CALCULATE ESTIMATED DELIVERY DATES    =====
    // ===================================================
    var shipments = basket.getShipments();
    collections.forEach(shipments, function (shipment) {
        // BOPIS-only shipment => customer pickup, no delivery estimate needed.
        if (shipment && !shippingBopisShippingHelper.shipmentHasNonBopisItem(shipment)) {
            return;
        }

        var shippingAddress = shipment.getShippingAddress();
        if (shippingAddress) {
             if (shippingAddress.getCountryCode().value === 'IN') {
                 HookMgr.callHook('app.shipping.updateDeliveryDate.india', 'updateDeliveryDate', shipment);
             } else {
                 HookMgr.callHook('app.shipping.updateDeliveryDate.international', 'updateDeliveryDate', shipment);
             }
        }
    });

    // ===================================================
    // =====   APPLY PROMOTION DISCOUNTS			 =====
    // =====   Apply product and order and 			 =====
    // =====   shipping promotions.                  =====
    // ===================================================

    PromotionMgr.applyDiscounts(basket);

    // ===================================================
    // ==  APPLY CUSTOM product attribute PROMOTIONS  ====
    // ===================================================
    HookMgr.callHook('dw.order.item.customPromotions', 'applyProductAttributePromotions', basket);

    // since we might have bonus product line items, we need to
    // reset product prices
    calculateProductPrices(basket);

    // ===================================================
    // =====         CALCULATE TAX                   =====
    // ===================================================

    HookMgr.callHook('dw.order.calculateTax', 'calculateTax', basket);

    // ===================================================
    // =====         CALCULATE BASKET TOTALS         =====
    // ===================================================

    basket.updateTotals();

    // ===================================================
    // =====            DONE                         =====
    // ===================================================

    return new Status(Status.OK);
};

/**
 * @function calculateProductPrices
 *
 * Calculates product prices based on line item quantities. Set calculates prices
 * on the product line items.  This updates the basket and returns nothing
 *
 * @param {object} basket The basket containing the elements to be computed
 */
function calculateProductPrices (basket) {
    if (priceLockHelper.shouldFreezeProductPrices()) {
        return;
    }
    // get total quantities for all products contained in the basket
    var productQuantities = basket.getProductQuantities();
    var productQuantitiesIt = productQuantities.keySet().iterator();

    // get product prices for the accumulated product quantities
    var productPrices = new HashMap();

    while (productQuantitiesIt.hasNext()) {
        var prod = productQuantitiesIt.next();
        var quantity = productQuantities.get(prod);
       
        
        productPrices.put(prod, prod.priceModel.getPrice(quantity));
    }

    var productLineItems = basket.getAllProductLineItems().iterator();
    // iterate all product line items of the basket and set prices
    while (productLineItems.hasNext()) {
        var productLineItem = productLineItems.next();

        // Skip price calculation for DiamondOnCall products - price is manually set from the external API
        var isDiamondProduct = productLineItem.custom.isDiamondOnCall || 
                               (productLineItem.product && productLineItem.product.custom && productLineItem.product.custom.isDiamondOnCall);
        
        if (isDiamondProduct && ('docPrice' in productLineItem.custom) && productLineItem.custom.docPrice !== null) {
            productLineItem.setPriceValue(productLineItem.custom.docPrice);
            Logger.debug('DiamondOnCall: Applied custom price {0} to line item {1}', productLineItem.custom.docPrice, productLineItem.UUID);
            continue;
        }

        // Warn if DiamondOnCall product is missing price
        if (isDiamondProduct) {
            Logger.error('DiamondOnCall product missing docPrice attribute. ProductID={0}, LineItemUUID={1}', 
                productLineItem.productID, productLineItem.UUID);
        }

        // handle non-catalog products
        if (!productLineItem.catalogProduct) {
            productLineItem.setPriceValue(productLineItem.basePrice.valueOrNull);
            continue;
        }

        var product = productLineItem.product;

        if (productLineItem.custom.customized) {
            productLineItem.setPriceValue(productLineItem.price.value);
            continue;
        }

        // handle option line items
        if (productLineItem.optionProductLineItem) {
            // for bonus option line items, we do not update the price
            // the price is set to 0.0 by the promotion engine
            if (!productLineItem.bonusProductLineItem) {
                productLineItem.updateOptionPrice();
            }
        // handle bundle line items, but only if they're not a bonus
        } else if (productLineItem.bundledProductLineItem) {
            // no price is set for bundled product line items
        // handle bonus line items
        // the promotion engine set the price of a bonus product to 0.0
        // we update this price here to the actual product price just to
        // provide the total customer savings in the storefront
        // we have to update the product price as well as the bonus adjustment
        } else if (productLineItem.bonusProductLineItem && product !== null) {
            var price = product.priceModel.price;
            var adjustedPrice = productLineItem.adjustedPrice;
            productLineItem.setPriceValue(price.valueOrNull);
            // get the product quantity
            var quantity2 = productLineItem.quantity;
            // we assume that a bonus line item has only one price adjustment
            var adjustments = productLineItem.priceAdjustments;
            if (!adjustments.isEmpty()) {
                var adjustment = adjustments.iterator().next();
                var adjustmentPrice = price.multiply(quantity2.value).multiply(-1.0).add(adjustedPrice);
                adjustment.setPriceValue(adjustmentPrice.valueOrNull);
            }


        // set the product price. Updates the 'basePrice' of the product line item,
        // and either the 'netPrice' or the 'grossPrice' based on the current taxation
        // policy

        // handle product line items unrelated to product
        } else if (product === null) {
            productLineItem.setPriceValue(null);
        // handle normal product line items
        } else {
            var adjustedNetPrice = (productLineItem.product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices').multiply(productLineItem.quantity)).value;
            // Set list priceif RPP is applied and Manual adjustment will be create for the product with ERP discount once RPP is applied
            if(!productLineItem.custom.rppApplied) {
                adjustedNetPrice = productPrices.get(product).valueOrNull
            }
            // seting the custom prices instead of netPrice.
            if (productLineItem.custom.isServiceBasedOrder) {
                productLineItem.setPriceValue(productLineItem.price.valueOrNull);
            } else {
                productLineItem.setPriceValue(adjustedNetPrice);
            }
             // productLineItem.setPriceValue(netPrice);
             // productLineItem.setPriceValue(productPrices.get(product).valueOrNull);
            
             /* Start:: Adjust only MyDayDiscount manual price adjustment with Qty */
            var price = product.priceModel.price;
            var adjustedPrice = productLineItem.adjustedPrice;
            var quantity2 = productLineItem.quantity;
            var adjustments = productLineItem.priceAdjustments;
            if (!adjustments.isEmpty()) {
                var adjIter = adjustments.iterator();
                while (adjIter.hasNext()) {
                    var adjustment = adjIter.next();
                    if (adjustment.promotionID === 'MyDayDiscount' || (adjustment.getPromotionID && adjustment.getPromotionID() === 'MyDayDiscount')) {
                        var adjustmentPrice = adjustment.price.multiply(quantity2.value).multiply(-1.0).add(adjustedPrice);
                        adjustmentPrice = adjustmentPrice.multiply(quantity2.value);
                        // adjustment.setPriceValue(adjustmentPrice.valueOrNull);
                    }
                }
            }
            var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
            dw.system.Transaction.wrap(function () {
                if (COHelpers.createRoundOffItemAdjustment) {
                    COHelpers.createRoundOffItemAdjustment(productLineItem);
                }
            });
            /* End:: Adjust only MyDayDiscount manual price adjustment with Qty */
        }
    }
}

/**
 * @function calculateGiftCertificates
 *
 * Function sets either the net or gross price attribute of all gift certificate
 * line items of the basket by using the gift certificate base price. It updates the basket in place.
 *
 * @param {object} basket The basket containing the gift certificates
 */
function calculateGiftCertificatePrices (basket) {
    var giftCertificates = basket.getGiftCertificateLineItems().iterator();
    while (giftCertificates.hasNext()) {
        var giftCertificate = giftCertificates.next();
        giftCertificate.setPriceValue(giftCertificate.basePrice.valueOrNull);
    }
}

exports.calculateShipping = function(basket) {
    var Site = require('dw/system/Site');
    var Transaction = require('dw/system/Transaction');
    var shippingBopisShippingHelper = require('*/cartridge/scripts/helpers/shippingBopisShippingHelper');

    // If basket has no product line items, shipping should be 0.
    // Otherwise previous shipping line item price can persist on the default shipment.
    var allProductLineItems = basket.getAllProductLineItems();
    if (!allProductLineItems || allProductLineItems.empty || allProductLineItems.length === 0) {
        Transaction.wrap(function () {
            collections.forEach(basket.getShipments(), function (shipment) {
                collections.forEach(shipment.getShippingLineItems(), function (sli) {
                    sli.setPriceValue(0.0);
                });
            });
        });
        return new Status(Status.OK);
    }

    // Check if DHL shipping is enabled
    var enableDHLShippingPrices = Site.current.getCustomPreferenceValue('enableDHLShippingPrices');
    var enableBlueDartShippingPrices = Site.current.getCustomPreferenceValue('enableBlueDartShippingPrices');

    // Use DHL only for non-INR currencies
    var basketCurrency = basket.getCurrencyCode();
    var defaultShipment = basket.getDefaultShipment();
    var defaultShipmentCountryCode = defaultShipment.shippingAddress ? defaultShipment.shippingAddress.countryCode.value : null;

    // Shipment-level rule:
    // - If a shipment contains ONLY no-shipping-charge items (BOPIS / PaperGold / PaperSilver / GiftVoucher)
    //   => shipping must be 0 for that shipment.
    // - If a shipment contains any shipping-charge item => shipping may apply for that shipment.
    // If all shipments are no-shipping-charge shipments, skip calling rate logic.
    if (!shippingBopisShippingHelper.basketHasAnyShippingChargeShipment(basket)) {
        Transaction.wrap(function () {
            shippingBopisShippingHelper.zeroOutNoShippingChargeShipments(basket);
            zeroOutShipmentsMissingDestination(basket);
        });
        // return new Status(Status.OK);
    }

    if (enableDHLShippingPrices && basketCurrency !== 'INR' && defaultShipmentCountryCode !== 'IN') {
        // Use DHL shipping hook
        var dhlStatus = HookMgr.callHook('dw.order.calculateDHLShipping', 'calculateDHLShipping', basket);
        Transaction.wrap(function () {
            shippingBopisShippingHelper.zeroOutBopisOnlyShipments(basket);
            shippingBopisShippingHelper.zeroOutNoShippingChargeShipments(basket);
            zeroOutShipmentsMissingDestination(basket);
        });
        return dhlStatus;
    }

    // For INR currency, use zone-based shipping calculation
    if (enableBlueDartShippingPrices) { //  && basketCurrency === 'INR'
        var blueDartStatus = HookMgr.callHook('dw.order.calculateBlueDartShipping', 'calculateBlueDartShipping', basket);
        Transaction.wrap(function () {
            shippingBopisShippingHelper.zeroOutBopisOnlyShipments(basket);
            shippingBopisShippingHelper.zeroOutNoShippingChargeShipments(basket);
            zeroOutShipmentsMissingDestination(basket);
        });
        return blueDartStatus;
    }

    // Default shipping calculation for other currencies
    ShippingMgr.applyShippingCost(basket);
    Transaction.wrap(function () {
        shippingBopisShippingHelper.zeroOutBopisOnlyShipments(basket);
        shippingBopisShippingHelper.zeroOutNoShippingChargeShipments(basket);
        zeroOutShipmentsMissingDestination(basket);
    });
    return new Status(Status.OK);
}

/**
 * @function calculateTax <p>
 *
 * Determines tax rates for all line items of the basket. Uses the shipping addresses
 * associated with the basket shipments to determine the appropriate tax jurisdiction.
 * Uses the tax class assigned to products and shipping methods to lookup tax rates. <p>
 *
 * Sets the tax-related fields of the line items. <p>
 *
 * Handles gift certificates, which aren't taxable. <p>
 *
 * Note that the function implements a fallback to the default tax jurisdiction
 * if no other jurisdiction matches the specified shipping location/shipping address.<p>
 *
 * Note that the function implements a fallback to the default tax class if a
 * product or a shipping method does explicitly define a tax class.
 *
 * @param {dw.order.Basket} basket The basket containing the elements for which taxes need to be calculated
 */
exports.calculateTax = function(basket) {
    var currencyCode = basket.getCurrencyCode();
    var firstShipment = (basket.shipments && basket.shipments.length) ? basket.shipments[0] : null;
    var firstShipmentAddress = firstShipment && firstShipment.shippingAddress ? firstShipment.shippingAddress : null;
    var shippingCountry = firstShipmentAddress && firstShipmentAddress.countryCode ? firstShipmentAddress.countryCode.value : null;

    if (currencyCode !== 'INR' && shippingCountry !== 'IN') {
        collections.forEach(basket.getAllLineItems(), function (lineItem) {
            lineItem.updateTax(0.00);
        });
        basket.updateOrderLevelPriceAdjustmentTax();
        return new Status(Status.OK);
    }

    var allLineItems = basket.productLineItems;
    if (allLineItems.length === 1 && allLineItems[0].custom.customized) {
        allLineItems[0].taxClassID = 'GST_0.0';
    }

    var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');

    var taxes = basketCalculationHelpers.calculateTaxes(basket);

    // convert taxes into hashmap for performance.
    var taxesMap = {};

    taxes.taxes.forEach(function (item) {
        taxesMap[item.uuid] = { value: item.value, amount: item.amount };
    });

    var lineItems = basket.getAllLineItems();

    var totalShippingGrossPrice = 0;
    var totalShippingNetPrice = 0;

    // update taxes for all line items
    collections.forEach(lineItems, function (lineItem) {
        // Skip shipping line items with custom tax rates (COD_CHARGE, VCHC_CHARGE, STANDARD_SHIPPING)
        if (lineItem instanceof dw.order.ShippingLineItem) {
            var preserveShippingTax = lineItem.ID === 'COD_CHARGE' ||
                                     lineItem.ID === 'VCHC_CHARGE' ||
                                     (lineItem.custom && lineItem.custom.itemType === 'SHIPPING_CHARGE');
            
            if (preserveShippingTax) {
                // Preserve existing tax and include in shipping totals
                if (lineItem.tax && lineItem.tax.value > 0) {
                    totalShippingGrossPrice += lineItem.getAdjustedGrossPrice().value;
                    totalShippingNetPrice += lineItem.getAdjustedNetPrice().value;
                }
                return;
            }
        }

        var tax = taxesMap[lineItem.UUID];

        if (tax) {
            if (tax.amount) {
                lineItem.updateTaxAmount(tax.value);
                if (lineItem instanceof dw.order.ShippingLineItem) {
                    totalShippingGrossPrice += lineItem.getAdjustedGrossPrice().value;
                    totalShippingNetPrice += lineItem.getAdjustedNetPrice().value;
                }
            } else {
                lineItem.updateTax(tax.value);
            }
        } else {
            if (lineItem.taxClassID === TaxMgr.customRateTaxClassID) {
                // do not touch tax rate for fix rate items
                lineItem.updateTax(lineItem.taxRate);
            } else {
                // otherwise reset taxes to null
                lineItem.updateTax(0.00);
            }
        }
    });

    // besides shipment line items, we need to calculate tax for possible order-level price adjustments
    // this includes order-level shipping price adjustments
    if (!basket.getPriceAdjustments().empty || !basket.getShippingPriceAdjustments().empty) {
        if (collections.first(basket.getPriceAdjustments(), function (priceAdjustment) {
            return taxesMap[priceAdjustment.UUID] === null;
        }) || collections.first(basket.getShippingPriceAdjustments(), function (shippingPriceAdjustment) {
            return taxesMap[shippingPriceAdjustment.UUID] === null;
        })) {
            basket.updateOrderLevelPriceAdjustmentTax();
        }

        // Zero out tax for RoundOffAdjustment to prevent total drift
        collections.forEach(basket.getPriceAdjustments(), function (pa) {
            if (pa.promotionID === 'RoundOffAdjustment') {
                pa.updateTax(0.00);
            }
        });
    }

    // if hook returned custom properties attach them to the order model
    if (taxes.custom) {
        Object.keys(taxes.custom).forEach(function (key) {
            basket.custom[key] = taxes.custom[key];
        });
    }

    return new Status(Status.OK);
}