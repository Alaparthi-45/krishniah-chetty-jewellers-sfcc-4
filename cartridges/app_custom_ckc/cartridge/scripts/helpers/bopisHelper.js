'use strict';

var Transaction = require('dw/system/Transaction');
var Logger = require('dw/system/Logger');
var StoreMgr = require('dw/catalog/StoreMgr');
var bopisLogger = Logger.getLogger('bopisHelper', 'bopisHelper');
var COHelpers = require('*/cartridge/scripts/checkout/checkoutHelpers');
var shippingHelpers = require('*/cartridge/scripts/checkout/shippingHelpers');
var UUIDUtils = require('dw/util/UUIDUtils');
var collections = require('*/cartridge/scripts/util/collections');

/**
* Retrieves all store objects from the system.
*
* Uses the Demandware `SystemObjectMgr` to query all objects of type "Store"
* and returns them as an array.
*
* @requires dw/object/SystemObjectMgr
*
* @function getStores
* @returns {dw.object.Store[]} An array of store objects available in the system.
*/
function getStores() {
    var SystemObjectMgr = require('dw/object/SystemObjectMgr');
    var stores = [];

    var storeIter = SystemObjectMgr.querySystemObjects('Store', '', null);

    while (storeIter.hasNext()) {
        var store = storeIter.next();
        // Exclude online stores from being displayed on website
        var isOnlineStore = store.custom && store.custom.isOnlineStore === true;
        if (!isOnlineStore) {
            stores.push(store);
        }
    }
    storeIter.close();

    return stores; // Return stores
}

/**
* Formats the BOPIS date of a product line item as MM/DD/YYYY.
*
* @param {Object} productLineItem - The product line item object containing custom properties.
* @param {Date} productLineItem.custom.bopisDate - The BOPIS date to be formatted.
*
* @returns {string} The formatted date string in "MM/DD/YYYY" format.
*                   Returns an empty string if the BOPIS date is not set.
*/
function formattedDate(productLineItem) {
    var bopisDateObj = productLineItem.custom.bopisDate; // e.g., Sat May 10 2025 00:00:00 GMT-0000

    var formateDate = '';

    if (bopisDateObj) {
        var day = ('0' + bopisDateObj.getDate()).slice(-2);
        var month = ('0' + (bopisDateObj.getMonth() + 1)).slice(-2); // +1 because months are 0-based
        var year = bopisDateObj.getFullYear();

        formateDate = day + '/' + month + '/' + year;
    }
    return formateDate;
}

/**
* Clears the BOPIS selection for a given product line item.
* Also moves the item back to the default shipment and cleans up empty shipments.
 * Sets the preferred shipping address on the default shipment if available.
 *
 * This function resets the following custom properties to null:
 *  - bopisStoreId
 *  - bopisDate
 *  - bopisTimeSlot
 *  - bopis flag
 *
 * The operation is wrapped in a `Transaction` to ensure data consistency.
 * Any errors encountered during the transaction are caught and logged using `Logger.error`.
 *
 * @param {dw.order.ProductLineItem} productLineItem - The product line item whose BOPIS selection will be cleared.
 * @param {dw.order.Basket} basket - The current basket
 * @param {Object} customer - The current customer object (optional)
 *
 * @returns {boolean} true if successful, false otherwise
 */
function clearSelection(productLineItem, basket, customer) {
    var result = false;

    if (!productLineItem || !basket) {
        return false;
    }

    try {
        Transaction.wrap(function () {
            // Clear BOPIS attributes
            productLineItem.custom.bopisStoreId = null;
            productLineItem.custom.bopisDate = null;
            productLineItem.custom.bopisTimeSlot = null;
            productLineItem.custom.bopisStoreName = null;
            productLineItem.custom.bopis = false;

            // Move item back to default shipment if it's in a different shipment
            var currentShipment = productLineItem.shipment;
            var defaultShipment = basket.defaultShipment;

            if (currentShipment && defaultShipment && currentShipment.UUID !== defaultShipment.UUID) {
                productLineItem.setShipment(defaultShipment);

                // Remove the old shipment if it's now empty
                if (currentShipment.productLineItems.length === 0) {
                    basket.removeShipment(currentShipment);
                }
            }

            // Set default shipping address on default shipment
            // Check if customer has a preferred address
            var preferredAddress = customer && customer.addressBook && customer.addressBook.preferredAddress;

            if (preferredAddress) {
                // Apply customer's preferred address to default shipment
                COHelpers.copyCustomerAddressToShipment(preferredAddress, defaultShipment);
            } else if (!defaultShipment.shippingAddress) {
                // If no preferred address and no shipping address exists, create a blank one
                defaultShipment.createShippingAddress();
            }

            // Ensure shipping method is selected
            shippingHelpers.selectShippingMethod(defaultShipment);

            result = true;
        });
    } catch (e) {
        var errorMsg = e.message;
        bopisLogger.error(errorMsg);
    }

    return result;
}

/**
 * Parses a date string in "DD/MM/YYYY" format and returns a JavaScript Date object.
 *
 * @param {string} dateStr - The date string in "DD/MM/YYYY" format (e.g., "13/10/2025").
 * @returns {Date} The corresponding JavaScript Date object.
 */
function parseDateDMY(dateStr) {
    const [day, month, year] = dateStr.split('/').map(Number);
    return new Date(year, month - 1, day); // JS months are 0-based
}

/**
 * Saves BOPIS (Buy Online Pick In Store) selection details to a product line item.
 * Updates the line item with store ID, pickup date, time slot, and BOPIS flag.
 * Creates a dedicated shipment for this BOPIS item and sets the store address.
 *
 * @param {dw.order.ProductLineItem} productLineItem - The product line item to update with BOPIS details
 * @param {Object} selectedStore - The selected store information for pickup
 * @param {string} selectedStore.storeId - The ID of the selected store
 * @param {string} selectedStore.date - The pickup date in DMY format
 * @param {string} selectedStore.slot - The selected time slot for pickup
 * @param {dw.order.Basket} basket - The current basket
 * @returns {boolean} Returns true if the BOPIS selection was saved successfully, false otherwise
 */
function saveSelection(productLineItem, selectedStore, basket) {
    var result = false;

    if (!productLineItem || !selectedStore || !basket) {
        return false;
    }

    try {
        Transaction.wrap(function () {
            // Update BOPIS attributes
            productLineItem.custom.bopisStoreId = selectedStore.storeId;
            productLineItem.custom.bopisDate = parseDateDMY(selectedStore.date);
            productLineItem.custom.bopisTimeSlot = selectedStore.slot;
            productLineItem.custom.bopis = true;

            var store = StoreMgr.getStore(selectedStore.storeId);
            if (store) {
                productLineItem.custom.bopisStoreName = store.name ? store.name : '';
            }

            // Find or create appropriate shipment for this BOPIS item
            var targetShipment = null;
            var currentShipment = productLineItem.shipment;

            // Check if there's already a BOPIS shipment for this store
            collections.forEach(basket.shipments, function (shipment) {
                if (!targetShipment && shipment.UUID !== basket.defaultShipment.UUID) {
                    // Check if this shipment is for the same store
                    var shipmentStoreId = null;
                    var isAllBopis = true;

                    collections.forEach(shipment.productLineItems, function (item) {
                        if (COHelpers.isBopisLineItem(item)) {
                            var itemStoreId = COHelpers.getBopisStoreId(item);
                            if (!shipmentStoreId) {
                                shipmentStoreId = itemStoreId;
                            }
                        } else {
                            isAllBopis = false;
                        }
                    });

                    // Use this shipment if it's for the same store and all items are BOPIS
                    if (isAllBopis && shipmentStoreId === selectedStore.storeId) {
                        targetShipment = shipment;
                    }
                }
            });

            // Create new shipment if no suitable one found
            if (!targetShipment) {
                var uuid = UUIDUtils.createUUID();
                targetShipment = basket.createShipment(uuid);
            }

            // Move line item to target shipment if needed
            if (currentShipment.UUID !== targetShipment.UUID) {
                productLineItem.setShipment(targetShipment);

                // Clean up empty shipment (but not default)
                if (currentShipment.UUID !== basket.defaultShipment.UUID && currentShipment.productLineItems.length === 0) {
                    basket.removeShipment(currentShipment);
                }
            }

            // Set store address on the shipment
            if (store) {
                COHelpers.setShipmentAddressFromStore(targetShipment, store);
            }

            // Select shipping method for the shipment
            shippingHelpers.selectShippingMethod(targetShipment);

            result = true;
        });
    } catch (error) {
        var errorMsg = error.message;
        bopisLogger.error(errorMsg);
        result = false;
    }

    return result;
}

/**
 * Checks whether two dates represent the same calendar day.
 *
 * @param {string} dateStr - Date string in DD/MM/YYYY format
 * @param {Date|string} dateObj - Date object or date string
 * @returns {boolean} True if both dates are the same day, otherwise false
 */
function isSameDate(dateStr, dateObj) {
    const d1 = new Date(dateStr.split('/').reverse().join('-')); // DD/MM/YYYY
    const d2 = new Date(dateObj);

    return (
        d1.getFullYear() === d2.getFullYear()
        && d1.getMonth() === d2.getMonth()
        && d1.getDate() === d2.getDate()
    );
}

module.exports = {
    getStores: getStores,
    formattedDate: formattedDate,
    saveSelection: saveSelection,
    clearSelection: clearSelection,
    isSameDate: isSameDate
};
