'use strict';

var base = module.superModule;

/**
 * @constructor
 * @classdesc Model that represents shipping information
 *
 * @param {dw.order.Shipment} shipment - the default shipment of the current basket
 * @param {Object} address - the address to use to filter the shipping method list
 * @param {Object} customer - the current customer model
 * @param {string} containerView - the view of the product line items (order or basket)
 */
function ShippingModel(shipment, address, customer, containerView) {
    base.call(this, shipment, address, customer, containerView);

    if (shipment) {
        var shippingLineItem = shipment.getStandardShippingLineItem();
        if (shippingLineItem) {
            try {
                this.estimatedDeliveryDate = 'estimatedDeliveryDate' in shippingLineItem.custom ? shippingLineItem.custom.estimatedDeliveryDate : null;
            } catch (e) {
                // Attributes might not be defined in metadata yet
                this.estimatedDeliveryDate = null;
            }
        }
    }
}

module.exports = ShippingModel;
