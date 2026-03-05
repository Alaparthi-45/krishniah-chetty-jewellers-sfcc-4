'use strict';

var base = module.superModule;

var Resource = require('dw/web/Resource');

var cancelReason = [
    { value: 'Order Created by Mistake', label: Resource.msg('label.order.cancel.reason.created.by.mistake', 'order', null) },
    { value: 'Item Price Too High', label: Resource.msg('label.order.cancel.reason.item.price.too.high', 'order', null) },
    { value: 'Found Cheaper Somewhere Else/Price Too High', label: Resource.msg('label.order.cancel.reason.found.cheaper.elsewhere', 'order', null) },
    { value: 'Need to Change Shipping Address', label: Resource.msg('label.order.cancel.reason.change.shipping.address', 'order', null) },
    { value: 'Need to Change Billing Address', label: Resource.msg('label.order.cancel.reason.change.billing.address', 'order', null) },
    { value: 'Need to Change Payment Method', label: Resource.msg('label.order.cancel.reason.change.payment.method', 'order', null) },
    { value: 'Change of Mind', label: Resource.msg('label.order.cancel.reason.change.of.mind', 'order', null) },
    { value: 'Want to Change Design', label: Resource.msg('label.order.cancel.reason.change.design', 'order', null) },
    { value: 'Delivery Time Too Long', label: Resource.msg('label.order.cancel.reason.delivery.time.too.long', 'order', null) },
    { value: 'Product No Longer Needed', label: Resource.msg('label.order.cancel.reason.no.longer.needed', 'order', null) },
    { value: 'Duplicate Order', label: Resource.msg('label.order.cancel.reason.duplicate.order', 'order', null) },
    { value: 'Financial Constraints', label: Resource.msg('label.order.cancel.reason.financial.constraints', 'order', null) },
    { value: 'Change in Requirements', label: Resource.msg('label.order.cancel.reason.change.requirements', 'order', null) },
    { value: 'Better Alternative Found', label: Resource.msg('label.order.cancel.reason.better.alternative', 'order', null) },
    { value: 'Other', label: Resource.msg('label.order.cancel.reason.other', 'order', null) }
];
var returnReason = [
    { value: 'Received a Damaged or Defective Item', label: Resource.msg('label.order.return.reason.damaged.or.defective.item', 'order', null) },
    { value: 'Received the Wrong Product', label: Resource.msg('label.order.return.reason.wrong.product', 'order', null) },
    { value: "Item Doesn't Match Description or Images", label: Resource.msg('label.order.return.reason.not.match.description.images', 'order', null) },
    { value: 'Received Incomplete Order (Missing Items)', label: Resource.msg('label.order.return.reason.incomplete.order.missing.items', 'order', null) },
    { value: 'Changed My Mind / No Longer Needed', label: Resource.msg('label.order.return.reason.changed.mind.no.longer.needed', 'order', null) },
    { value: 'Size / Fit / Design Issue', label: Resource.msg('label.order.return.reason.size.fit.design.issue', 'order', null) },
    { value: 'Packaging Was Tampered / Not Sealed Properly', label: Resource.msg('label.order.return.reason.packaging.tampered.not.sealed', 'order', null) },
    { value: 'Change of Mind', label: Resource.msg('label.order.return.reason.change.of.mind', 'order', null) },
    { value: 'Damaged', label: 'label.order.return.reason.Damaged' },
    { value: 'Defective', label: 'label.order.return.reason.Defective' },
    { value: 'Not Satisfied', label: 'label.order.return.reason.NotSatisfied' },
    { value: 'Unknown', label: 'label.order.return.reason.Unknown' },
    { value: 'Other', label: 'label.order.return.reason.Other' }
];

base.statusShipping = 'Shipping';
base.cancelReason = cancelReason;
base.returnReason = returnReason;
module.exports = base;
