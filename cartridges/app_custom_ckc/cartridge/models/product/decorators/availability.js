'use strict';

var base = module.superModule;

module.exports = function (object, quantity, minOrderQuantity, availabilityModel) {
    // Call base decorator to set all standard availability properties
    base(object, quantity, minOrderQuantity, availabilityModel);
    var inventoryRecord = availabilityModel.inventoryRecord;
    if (object.availability) {
        if (inventoryRecord && inventoryRecord.ATS) {
            object.availability.ATS = inventoryRecord.ATS.value;
        } else {
            object.availability.ATS = null;
        }
    }
};
