'use strict';

var OrderItems = require('*/cartridge/models/somOrderItems');
var Resource = require('dw/web/Resource');

/**
 * Create a SOM fulfillment order model
 * @constructor
 * @classdesc class that represents a Fulfillment Order object
 *
 * @param  {Object} fulfillmentDetails - details to create somFulfillmentOrder model
 * @property {string} fulfillmentDetails.Id - fulfillmentOrder ID or null if the details is not from a fulfillment
 * @property {string} fulfillmentDetails.orderSummaryId - orderSummary ID
 * @property {string} fulfillmentDetails.fulfillmentStatus - the status of the fulfillmentOrder: Ordered, Inprogress, or Shipped
 * @property {Array} fulfillmentDetails.orderLineItems - an Array of order items for the fulfillment
 */
function SomCancelFulfillmentOrder(fulfillmentDetails) {
    this.id = null;
    this.orderSummaryId = null;
    this.status = '-';
    this.statusDisplayLabel = Resource.msg('label.ordercancel.status.canceled', 'account', null);
    this.orderItems = null;
    this.a11yViewOrderDetailsText = '';

    if (fulfillmentDetails) {
        this.id = fulfillmentDetails.id ? fulfillmentDetails.id : '';
        this.orderSummaryId = fulfillmentDetails.orderSummaryId;
        this.status = fulfillmentDetails.cancelItemStatus;
        this.orderItems = new OrderItems(fulfillmentDetails.orderLineItems);
        this.fulfilledToAddress = fulfillmentDetails.fulfilledToAddress;
        this.shipments = fulfillmentDetails.shipments;
        this.cancelStatusDates = fulfillmentDetails.cancelDates;

        if (fulfillmentDetails.somApiOrderAccount) {
            this.fulfilledToAddress.firstName = fulfillmentDetails.somApiOrderAccount.FirstName;
            this.fulfilledToAddress.lastName = fulfillmentDetails.somApiOrderAccount.LastName;
        }
    }
}

module.exports = SomCancelFulfillmentOrder;
