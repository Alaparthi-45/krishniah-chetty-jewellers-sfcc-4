'use strict';

/**
 * Helpers for applying shipment-level shipping charge rules.
 *
 * BOPIS Rule (used by checkout address flow):
 * - If a shipment has at least one non-BOPIS product line item => shipping/addresses behave like normal shipment.
 * - If a shipment contains ONLY BOPIS product line items => shipping charges must be 0 for that shipment.
 *
 * No-Shipping-Charge Rule (used by shipping-cost calculation):
 * - If a shipment contains ONLY no-shipping-charge items (BOPIS OR PaperGold OR PaperSilver OR GiftVoucher)
 *   => shipping charges must be 0 for that shipment.
 */

/**
 * @param {dw.order.ProductLineItem} lineItem - Product line item to evaluate.
 * @returns {boolean} True when the line item is marked as BOPIS.
 */
function isBopisLineItem(lineItem) {
    return !!(lineItem && lineItem.custom && lineItem.custom.bopis === true);
}

/**
 * @param {dw.catalog.Product|null} product - Product to evaluate.
 * @returns {boolean} True when product represents prepaid instruments that should not incur shipping charges.
 */
function isNoShippingChargeProduct(product) {
    if (!product || !product.custom) {
        return false;
    }

    return product.custom.paperGold === true
        || product.custom.paperSilver === true
        || product.custom.giftVoucher === true;
}

/**
 * @param {dw.order.ProductLineItem} lineItem - Product line item to evaluate.
 * @returns {boolean} True when the line item should not incur shipping charges.
 */
function isNoShippingChargeLineItem(lineItem) {
    if (!lineItem) {
        return false;
    }

    // Customized products (made-to-order / special handling) should not incur shipping charges.
    if (lineItem.custom && lineItem.custom.customized === true) {
        return true;
    }

    if (isBopisLineItem(lineItem)) {
        return true;
    }

    // Prefer API property access when available.
    var product = lineItem.product || (lineItem.getProduct && lineItem.getProduct());
    return isNoShippingChargeProduct(product);
}

/**
 * @param {dw.order.Shipment} shipment - Shipment to evaluate.
 * @returns {boolean} True when shipment contains at least one non-BOPIS product line item.
 */
function shipmentHasNonBopisItem(shipment) {
    if (!shipment || !shipment.productLineItems || shipment.productLineItems.empty) {
        return false;
    }

    var productLineItemIterator = shipment.productLineItems.iterator();
    while (productLineItemIterator.hasNext()) {
        var productLineItem = productLineItemIterator.next();
        if (!isBopisLineItem(productLineItem)) {
            return true;
        }
    }

    return false;
}

/**
 * @param {dw.order.Shipment} shipment - Shipment to evaluate.
 * @returns {boolean} True when shipment contains at least one line item that should incur shipping charges.
 */
function shipmentHasAnyShippingChargeItem(shipment) {
    if (!shipment || !shipment.productLineItems || shipment.productLineItems.empty) {
        return false;
    }

    var productLineItemIterator = shipment.productLineItems.iterator();
    while (productLineItemIterator.hasNext()) {
        var productLineItem = productLineItemIterator.next();
        if (!isNoShippingChargeLineItem(productLineItem)) {
            return true;
        }
    }

    return false;
}

/**
 * @param {dw.order.Basket} basket - Basket to evaluate.
 * @returns {boolean} True when at least one shipment contains a non-BOPIS product line item.
 */
function basketHasAnyNonBopisShipment(basket) {
    if (!basket || !basket.shipments || basket.shipments.empty) {
        return false;
    }

    var shipmentIterator = basket.shipments.iterator();
    while (shipmentIterator.hasNext()) {
        var shipment = shipmentIterator.next();
        if (shipmentHasNonBopisItem(shipment)) {
            return true;
        }
    }

    return false;
}

/**
 * @param {dw.order.Basket} basket - Basket to evaluate.
 * @returns {boolean} True when at least one shipment contains a line item that should incur shipping charges.
 */
function basketHasAnyShippingChargeShipment(basket) {
    if (!basket || !basket.shipments || basket.shipments.empty) {
        return false;
    }

    var shipmentIterator = basket.shipments.iterator();
    while (shipmentIterator.hasNext()) {
        var shipment = shipmentIterator.next();
        if (shipmentHasAnyShippingChargeItem(shipment)) {
            return true;
        }
    }

    return false;
}

/**
 * Sets the shipment's shipping line item(s) to 0 and removes known surcharge items.
 * NOTE: Call within a Transaction.
 *
 * @param {dw.order.Shipment} shipment - Shipment to update.
 */
function zeroOutShipmentShipping(shipment) {
    if (!shipment) {
        return;
    }

    // Set all shipping line items price to 0
    var shippingLineItemsCollection = shipment.getShippingLineItems();
    var shippingLineItems = shippingLineItemsCollection && shippingLineItemsCollection.toArray
        ? shippingLineItemsCollection.toArray()
        : shippingLineItemsCollection;

    if (!shippingLineItems || shippingLineItems.length === 0) {
        return;
    }

    for (var shippingLineItemIndex = 0; shippingLineItemIndex < shippingLineItems.length; shippingLineItemIndex += 1) {
        var shippingLineItem = shippingLineItems[shippingLineItemIndex];
        if (shippingLineItem && shippingLineItem.setPriceValue && shippingLineItem.getID && shippingLineItem.getID() !== 'COD_CHARGE') {
            // Remove any existing shipping price adjustments (e.g., round-off adjustments) to avoid residual shipping totals.
            if (shippingLineItem.getShippingPriceAdjustments && shippingLineItem.removeShippingPriceAdjustment) {
                var shippingPriceAdjustments = shippingLineItem.getShippingPriceAdjustments();
                var adjustmentsArray = shippingPriceAdjustments && shippingPriceAdjustments.toArray
                    ? shippingPriceAdjustments.toArray()
                    : [];

                for (var a = adjustmentsArray.length - 1; a >= 0; a -= 1) {
                    shippingLineItem.removeShippingPriceAdjustment(adjustmentsArray[a]);
                }
            }

            shippingLineItem.setPriceValue(0);
            shippingLineItem.setTaxRate(0.0);
            shippingLineItem.updateTax(0.0);
            shippingLineItem.setTaxClassID('GST_0.0');
        }
    }

    // Remove known surcharge shipping line items
    for (var shippingLineItemReverseIndex = shippingLineItems.length - 1; shippingLineItemReverseIndex >= 0; shippingLineItemReverseIndex -= 1) {
        var candidateShippingLineItem = shippingLineItems[shippingLineItemReverseIndex];
        if (candidateShippingLineItem && candidateShippingLineItem.getID && candidateShippingLineItem.getID() === 'VCHC_CHARGE') {
            shipment.removeShippingLineItem(candidateShippingLineItem);
        }
    }
}

/**
 * Zeros out shipping charges for BOPIS-only shipments.
 * NOTE: Call within a Transaction.
 *
 * @param {dw.order.Basket} basket - Basket whose BOPIS-only shipments should have shipping charges zeroed.
 */
function zeroOutBopisOnlyShipments(basket) {
    if (!basket || !basket.shipments || basket.shipments.empty) {
        return;
    }

    var shipmentIterator = basket.shipments.iterator();
    while (shipmentIterator.hasNext()) {
        var shipment = shipmentIterator.next();
        if (!shipmentHasNonBopisItem(shipment) && shipment && shipment.productLineItems && !shipment.productLineItems.empty) {
            zeroOutShipmentShipping(shipment);
        }
    }
}

/**
 * Zeros out shipping charges for shipments containing ONLY no-shipping-charge items.
 * NOTE: Call within a Transaction.
 *
 * @param {dw.order.Basket} basket - Basket whose shipments should have shipping charges zeroed.
 */
function zeroOutNoShippingChargeShipments(basket) {
    if (!basket || !basket.shipments || basket.shipments.empty) {
        return;
    }

    var shipmentIterator = basket.shipments.iterator();
    while (shipmentIterator.hasNext()) {
        var shipment = shipmentIterator.next();
        if (!shipmentHasAnyShippingChargeItem(shipment) && shipment && shipment.productLineItems && !shipment.productLineItems.empty) {
            zeroOutShipmentShipping(shipment);
        }
    }
}

module.exports = {
    isBopisLineItem: isBopisLineItem,
    isNoShippingChargeLineItem: isNoShippingChargeLineItem,
    shipmentHasAnyShippingChargeItem: shipmentHasAnyShippingChargeItem,
    shipmentHasNonBopisItem: shipmentHasNonBopisItem,
    basketHasAnyNonBopisShipment: basketHasAnyNonBopisShipment,
    basketHasAnyShippingChargeShipment: basketHasAnyShippingChargeShipment,
    zeroOutShipmentShipping: zeroOutShipmentShipping,
    zeroOutBopisOnlyShipments: zeroOutBopisOnlyShipments,
    zeroOutNoShippingChargeShipments: zeroOutNoShippingChargeShipments
};
