'use strict';

/**
 * Format date from ISO format to short numeric format (e.g., "11/02/2026")
 * @param {string} dateStr - Date string in ISO format
 * @returns {string} Formatted date string
 */
function formatDeliveryDateShort(dateStr) {
    if (!dateStr) return '';

    var date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';

    var day = date.getUTCDate();
    var month = date.getUTCMonth() + 1;
    var year = date.getUTCFullYear();

    var dayStr = day < 10 ? '0' + day : '' + day;
    var monthStr = month < 10 ? '0' + month : '' + month;

    return dayStr + '/' + monthStr + '/' + year;
}

/**
 * Create a SOM shipment model
 * @constructor
 * @classdesc class that represents a shipment object
 *
 * @param {Object} somApiShipment - Shipment from SOM API in JSON format
 */
function SomShipment(somApiShipment) {
    this.id = somApiShipment.Id;
    this.fulfillmentOrderId = somApiShipment.FulfillmentOrderId;
    this.shipToName = somApiShipment.ShipToName;
    this.status = somApiShipment.Status;
    this.Order_Status__c = somApiShipment.Order_Status__c;
    this.trackingNumber = somApiShipment.TrackingNumber;
    this.trackingURL = somApiShipment.TrackingUrl;
    this.shipmentNumber = somApiShipment.ShipmentNumber;
    this.EstimatedDeliveryDate = formatDeliveryDateShort(somApiShipment.ExpectedDeliveryDate);
    this.LastModifiedDate = somApiShipment.LastModifiedDate;
}
module.exports = SomShipment;
