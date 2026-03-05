'use strict';

var Address = require('*/cartridge/models/somAddress');
var Payment = require('*/cartridge/models/somPayment');

/**
 * Create a SOM billing model
 * @param  {Object} somApiOrderSummary - OrderSummaryObject from SOM API in JSON format
 * @param  {Object} somOrderToOrderPaymentSummariesMap - the map of SOM somOrderToOrderPaymentSummariesMap to OrderItemsSummaries
 */
function SomBilling(somApiOrderSummary, somOrderToOrderPaymentSummariesMap) {
    var Account = somApiOrderSummary.Account;
    this.payment = new Payment(somOrderToOrderPaymentSummariesMap, somApiOrderSummary.Id, somApiOrderSummary.OrderPaymentSummaries.records[0].PaymentMethodId);
    var cardHolderName = this.payment && this.payment.CardHolderName ? String(this.payment.CardHolderName) : '';

    if (cardHolderName && cardHolderName !== '-') {
        var separator = cardHolderName.indexOf(' ');
        if (separator !== -1) {
            Account.FirstName = cardHolderName.slice(0, separator);
            Account.LastName = cardHolderName.slice(separator + 1);
        }
    }
    if (somApiOrderSummary.BillingPhoneNumber) {
        Account.Phone = somApiOrderSummary.BillingPhoneNumber;
    }
    if (somApiOrderSummary.BillingEmailAddress) {
        Account.PersonEmail = somApiOrderSummary.BillingEmailAddress;
    }

    this.address = new Address(somApiOrderSummary, somApiOrderSummary.BillingAddress, Account);
}

module.exports = SomBilling;
