'use strict';

var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var ProductMgr = require('dw/catalog/ProductMgr');

/**
 * Updates product inventory and status after order confirmation
 * @param {Object} viewData - The view data object containing order info
 */
function postOrderInventoryUpdate(viewData) {
    var availabilityResponse = [];
    var postOrderSFCCInventoryUpdate = preferenceHelper.getCustomPreference('postOrderSFCCInventoryUpdate');
    var postOrderOCIInventoryUpdate = preferenceHelper.getCustomPreference('postOrderOCIInventoryUpdate');
    var enablePostOrderStatusUpdate = preferenceHelper.getCustomPreference('enablePostOrderStatusUpdate');
    var OrderMgr = require('dw/order/OrderMgr');
    var orderNo = viewData.order && viewData.order.orderNumber ? viewData.order.orderNumber : null;
    var order = orderNo ? OrderMgr.getOrder(orderNo) : null;

    if (enablePostOrderStatusUpdate && order) {
        if (order.productLineItems && order.productLineItems.length > 0) {
            var productOrderQtyMap = {};
            var iterator = order.productLineItems.iterator();
            while (iterator.hasNext()) {
                var item = iterator.next();
                if (!item.custom.customized && item.product && item.product.custom.articleType !== 'ZFAC'
                    && !item.product.custom.paperSilver && !item.product.custom.paperGold
                    && !item.product.custom.giftVoucher && !item.product.custom.isDiamondOnCall
                    && !item.product.custom.isServiceBasedOrder) {
                    var productID = item.productID;
                    if (productID) {
                        if (!productOrderQtyMap[productID]) {
                            productOrderQtyMap[productID] = 0;
                        }
                        productOrderQtyMap[productID] += item.quantityValue;
                    }
                }
            }
            var productIDs = Object.keys(productOrderQtyMap);

            productIDs.forEach(function (getProductID) {
                var product = ProductMgr.getProduct(getProductID);
                if (!product) {
                    return;
                }
                var ats = 0;
                var status;
                // var menge = 0;
                var responseObj = {};

                // Fetch ATS for the product safely
                if (product.getAvailabilityModel && product.getAvailabilityModel().getInventoryRecord) {
                    var inventoryRecord = product.getAvailabilityModel().getInventoryRecord();
                    if (inventoryRecord && inventoryRecord.getATS) {
                        ats = Number(inventoryRecord.getATS().getValue()) || 0;
                    }
                }
                var orderedQty = Number(productOrderQtyMap[getProductID]) || 0;
                var remainingQty = ats - orderedQty;
                // if (product.custom.articleType && product.custom.articleType === 'ZFAC') {
                //     menge = remainingQty > 0 ? remainingQty : 0;
                //     responseObj = {
                //         menge: menge,
                //         site: product.custom.storeId ? product.custom.storeId : 'J101' // Default store ID if not set
                //     };
                // } else {
                // }
                status = remainingQty > 0 ? '1' : '0';
                if (product.custom.articleType === 'ZFAC' && status === '0') {
                    status = '2'; // Set OOS when article type is ZFAC
                }
                responseObj = { status: status };
                availabilityResponse.push(responseObj);

                if (postOrderSFCCInventoryUpdate) {
                    productHelpers.syncSFCCProductStatus(availabilityResponse, product);
                }
                if (postOrderOCIInventoryUpdate) { // Do not make OCI calls for ZFAC, papergold, paper silver and gift vouchers
                    productHelpers.syncOCIInventoryStatus(availabilityResponse, product);
                }
            });
        }
    }
}

module.exports = {
    postOrderInventoryUpdate: postOrderInventoryUpdate
};
