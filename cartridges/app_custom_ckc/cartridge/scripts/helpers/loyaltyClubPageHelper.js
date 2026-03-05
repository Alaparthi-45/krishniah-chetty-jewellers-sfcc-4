'use strict';

var Logger = require('dw/system/Logger').getLogger('loyaltyClubPage', 'loyaltyClubPageHelper');
var sapHelper = require('*/cartridge/scripts/services/sapHelper');

/**
 * Get loyalty club data from CKCJ service only
 * @param {string} erpCustomerId - The erpCustomerId of the customer
 * @returns {Object} CKCJ loyalty data or null
 */
function getLoyaltyData(erpCustomerId) {
    try {
        if (!erpCustomerId) {
            Logger.warn('No erpCustomerId provided for getLoyaltyData');
            return null;
        }

        Logger.debug('Fetching loyalty data for customerId: {0}', erpCustomerId);

        var ckcjResult = sapHelper.getLoyaltyPointsCKCJ({ customerId: erpCustomerId });

        if (ckcjResult && ckcjResult.ok && ckcjResult.object && ckcjResult.object[0]) {
            Logger.debug('Successfully retrieved CKCJ loyalty data for customerId: {0}', erpCustomerId);
            return ckcjResult.object[0];
        }

        Logger.error(
            'Failed to retrieve CKCJ loyalty data for customerId: {0}, Error: {1}',
            erpCustomerId,
            ckcjResult ? ckcjResult.errorMessage : 'No result returned'
        );
        return null;
    } catch (e) {
        Logger.error('Exception in getLoyaltyData for customerId: {0}, Error: {1}', erpCustomerId, e.toString());
        return null;
    }
}

/**
 * Get myDay data for current customer
 * @param {string} erpCustomerId - The erpCustomerId of the customer
 * @returns {Object} myDay data or null
 */
function getMyDayData(erpCustomerId) {
    try {
        if (!erpCustomerId) {
            Logger.warn('No erpCustomerId provided for getMyDayData');
            return null;
        }

        Logger.debug('Fetching myDay data for customerId: {0}', erpCustomerId);

        var myDayData = sapHelper.getMyDayData({ customerId: erpCustomerId });
        if (myDayData && myDayData.ok && myDayData.object) {
            myDayData = myDayData.object[0];
            Logger.debug('Successfully retrieved myDay data for customerId: {0}', erpCustomerId);
            return myDayData;
        }

        Logger.error(
            'Failed to retrieve myDay data for customerId: {0}, Error: {1}',
            erpCustomerId,
            myDayData ? myDayData.errorMessage : 'No result returned'
        );
        return null;
    } catch (e) {
        Logger.error('Exception in getMyDayData for customerId: {0}, Error: {1}', erpCustomerId, e.toString());
        return null;
    }
}

/**
 * Format number with comma separators (Indian numbering format)
 * @param {number|string} value - The value to format
 * @returns {string} Formatted number with commas
 */
function formatNumber(value) {
    var num = parseFloat(value);
    if (Number.isNaN(num)) return String(value);

    var numStr = num % 1 === 0 ? Math.floor(num).toString() : num.toFixed(2);
    var parts = numStr.split('.');
    var integerPart = parts[0];
    var decimalPart = parts[1];

    var lastThree = integerPart.substring(integerPart.length - 3);
    var otherNumbers = integerPart.substring(0, integerPart.length - 3);

    if (otherNumbers !== '') {
        lastThree = ',' + lastThree;
    }

    var formattedInteger = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;
    return decimalPart ? formattedInteger + '.' + decimalPart : formattedInteger;
}

/**
 * Format date to DD/MM/YYYY
 * @param {string} dateStr - Date string in YYYY-MM-DD or DD.MM.YYYY format
 * @returns {string} Formatted date in DD/MM/YYYY format
 */
function formatDate(dateStr) {
    if (!dateStr || dateStr === 'N/A') return dateStr;

    if (dateStr.indexOf('.') > -1) {
        return dateStr.replace(/\./g, '/');
    }

    var parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    var day = parts[2].length === 1 ? '0' + parts[2] : parts[2];
    var month = parts[1].length === 1 ? '0' + parts[1] : parts[1];
    return day + '/' + month + '/' + parts[0];
}

/**
 * Get all loyalty club data in one unified object
 * @param {string} erpCustomerId - The erpCustomerId of the customer
 * @param {dw.order.Basket} currentBasket - Optional current basket to calculate redeemable amount
 * @returns {Object} Formatted loyalty club data with all information
 */
function getLoyaltyClubData(erpCustomerId, currentBasket) {
    try {
        if (!erpCustomerId) {
            Logger.error('No erpCustomerId provided for getLoyaltyClubData');
            return null;
        }

        Logger.info('Processing loyalty club data for customerId: {0}', erpCustomerId);

        var ckcjData = getLoyaltyData(erpCustomerId);
        var myDayData = getMyDayData(erpCustomerId);

        Logger.info('CKCJ Response: {0}', JSON.stringify(ckcjData));
        Logger.info('MyDay Response: {0}', JSON.stringify(myDayData));
        var formattedData = {};

        if (ckcjData) {
            var currentTierRaw = ckcjData.lvCurrentTier || 'N/A';
            var nextTierRaw = ckcjData.lvNextTier || 'N/A';
            formattedData.currentTier = currentTierRaw !== 'N/A' ? currentTierRaw.charAt(0).toUpperCase() + currentTierRaw.slice(1).toLowerCase() : 'N/A';
            formattedData.nextTier = nextTierRaw !== 'N/A' ? nextTierRaw.charAt(0).toUpperCase() + nextTierRaw.slice(1).toLowerCase() : 'N/A';

            var tierSinceRaw = ckcjData.lvCurrentTierDateCkcj || 'N/A';
            formattedData.tierSince = formatDate(tierSinceRaw);
            formattedData.ckcsTotalPoints = ckcjData && ckcjData.esResultCkcs && ckcjData.esResultCkcs.ptsAvailable ? ckcjData.esResultCkcs.ptsAvailable : '';
            formattedData.ckcjTotalPoints = ckcjData && ckcjData.esResultCkcj && ckcjData.esResultCkcj.ptsAvailable ? ckcjData.esResultCkcj.ptsAvailable : '';

            var amountPurchasedRaw = ckcjData.lvAmt || ckcjData.lvMsg || 'N/A';
            formattedData.amountPurchasedRaw = amountPurchasedRaw !== 'N/A' ? amountPurchasedRaw.trim() : 'N/A';
            formattedData.amountPurchased = amountPurchasedRaw !== 'N/A' ? formatNumber(amountPurchasedRaw.trim()) : 'N/A';

            var currentTier = formattedData.currentTier;
            var amountRequired = parseFloat(formattedData.amountPurchasedRaw) || 0;
            var tierProgress = 0;

            var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
            var tierRangesConfig = preferenceHelper.getCustomPreference('loyaltyTierRanges');
            var tierRanges = null;

            if (tierRangesConfig) {
                try {
                    tierRanges = JSON.parse(tierRangesConfig);
                    if (tierRanges && typeof tierRanges === 'object') {
                        Logger.debug('Using tier ranges from site preference: {0}', JSON.stringify(tierRanges));
                    } else {
                        Logger.error('Invalid loyaltyTierRanges configuration - not an object');
                        tierRanges = null;
                    }
                } catch (error) {
                    Logger.error('Failed to parse loyaltyTierRanges preference. Error: {0}', error ? error.toString() : 'Unknown error');
                    tierRanges = null;
                }
            } else {
                Logger.error('loyaltyTierRanges site preference not configured');
            }

            if (currentTier && currentTier !== 'N/A' && tierRanges && Object.prototype.hasOwnProperty.call(tierRanges, currentTier)) {
                var tierRange = tierRanges[currentTier];
                if (currentTier === 'Diamond') {
                    tierProgress = 100;
                } else if (tierRange > 0) {
                    var amountSpentInTier = tierRange - amountRequired;
                    tierProgress = (amountSpentInTier / tierRange) * 100;
                    tierProgress = Math.max(0, Math.min(100, tierProgress));
                }
            }

            formattedData.tierUpgradeProgress = Math.round(tierProgress * 100) / 100;
            Logger.debug(
                'Tier data processed - Current: {0}, Next: {1}, Progress: {2}%',
                formattedData.currentTier,
                formattedData.nextTier,
                formattedData.tierUpgradeProgress
            );

            var allCards = [];
            if (ckcjData && ckcjData.etCardStatement) {
                allCards = ckcjData.etCardStatement;
            }

            if (allCards.length > 0) {
                var today = new Date();
                var ckcjNearestData = {};
                var ckcsNearestData = {};
                var totalStarClubPoints = 0;
                var totalListOfStarClubPoints = 0;

                for (var i = 0; i < allCards.length; i++) {
                    var card = allCards[i];
                    if (card.serverName && card.serverName.toUpperCase() === 'CKCS') {
                        totalStarClubPoints += card.points;
                    } else {
                        totalListOfStarClubPoints += card.points;
                    }
                    if (card.serverName && card.validTill && card.points) {
                        var serverName = card.serverName;
                        var validTill = card.validTill;
                        var points = parseInt(card.points, 10) || 0;
                        var dateParts = validTill.split('-');
                        if (dateParts.length === 3) {
                            var expiryDate = new Date(
                                dateParts[0],
                                dateParts[1] - 1,
                                dateParts[2]
                            );
                            if (expiryDate >= today) {
                                var targetData = serverName === 'CKCJ' ? ckcjNearestData : ckcsNearestData;
                                if (!targetData.date || expiryDate < targetData.date) {
                                    targetData.date = expiryDate;
                                    targetData.validTill = validTill;
                                    targetData.points = points;
                                } else if (expiryDate.getTime() === targetData.date.getTime()) {
                                    targetData.points += points;
                                }
                            }
                        }
                    }
                }

                formattedData.ckcjNearestExpiry = {
                    points: ckcjNearestData.points ? formatNumber(ckcjNearestData.points) : 'N/A',
                    expiryDate: formatDate(ckcjNearestData.validTill || 'N/A')
                };
                formattedData.ckcsNearestExpiry = {
                    points: ckcsNearestData.points ? formatNumber(ckcsNearestData.points) : 'N/A',
                    expiryDate: formatDate(ckcsNearestData.validTill || 'N/A')
                };
                formattedData.totalStarClubPoints = totalStarClubPoints ? formatNumber(totalStarClubPoints) : 'N/A';
                formattedData.totalListOfStarClubPoints = totalListOfStarClubPoints ? formatNumber(totalListOfStarClubPoints) : 'N/A';
                Logger.debug(
                    'Points expiry data - CKCJ: {0} (expires: {1}), CKCS: {2} (expires: {3})',
                    formattedData.ckcjNearestExpiry.points,
                    formattedData.ckcjNearestExpiry.expiryDate,
                    formattedData.ckcsNearestExpiry.points,
                    formattedData.ckcsNearestExpiry.expiryDate
                );
            } else {
                Logger.warn('No points card data available for customerId: {0}', erpCustomerId);
                formattedData.ckcjNearestExpiry = { points: 'N/A', expiryDate: 'N/A' };
                formattedData.ckcsNearestExpiry = { points: 'N/A', expiryDate: 'N/A' };
            }

            if (currentBasket && currentBasket.productLineItems && currentBasket.productLineItems.length > 0) {
                var basketTotal = currentBasket.getAdjustedMerchandizeTotalPrice(true);
                var discountPercentage = (myDayData && parseFloat(myDayData.discountPercentage)) || 0;

                if (basketTotal && basketTotal.available && discountPercentage > 0) {
                    var redeemableValue = (basketTotal.getValue() * discountPercentage) / 100;
                    formattedData.redeemableAmount = '₹ ' + formatNumber(redeemableValue.toFixed(2));
                    formattedData.redeemableAmountValue = redeemableValue.toFixed(2);
                    Logger.debug(
                        'Calculated redeemable amount from basket - Total: {0}, Discount: {1}%, Redeemable: {2}',
                        basketTotal.getValue(),
                        discountPercentage,
                        formattedData.redeemableAmount
                    );
                } else {
                    formattedData.redeemableAmount = '₹0';
                    Logger.debug(
                        'No redeemable amount calculated - basketTotal: {0}, discount: {1}%',
                        basketTotal ? basketTotal.getValue() : 'N/A',
                        discountPercentage
                    );
                }
            } else {
                formattedData.redeemableAmount = 'N/A';
                Logger.warn('No basket or redeemable amount available for customerId: {0}', erpCustomerId);
            }
        } else {
            Logger.error('No loyalty data available for customerId: {0}', erpCustomerId);
            formattedData.currentTier = 'N/A';
            formattedData.nextTier = 'N/A';
            formattedData.amountPurchased = 'N/A';
            formattedData.tierUpgradeProgress = 'N/A';
            formattedData.ckcjNearestExpiry = { points: 'N/A', expiryDate: 'N/A' };
            formattedData.ckcsNearestExpiry = { points: 'N/A', expiryDate: 'N/A' };
            formattedData.redeemableAmount = 'N/A';
        }

        if (myDayData) {
            var StoreMgr = require('dw/catalog/StoreMgr');
            var lastUsedStoreId = myDayData.lastUsedStoreId || 'N/A';
            var lastUsedStoreName = 'N/A';
            if (lastUsedStoreId !== 'N/A') {
                var lastUsedStore = StoreMgr.getStore(lastUsedStoreId);
                lastUsedStoreName = (lastUsedStore && lastUsedStore.name) || lastUsedStoreId;
            }
            formattedData.lastUsedStoreId = lastUsedStoreId;
            formattedData.lastUsedStoreName = lastUsedStoreName;
            formattedData.lastUsedDate = formatDate(myDayData.lastUsedDate || 'N/A');

            var enrichedStores = [];
            if (myDayData.eligibleStores && myDayData.eligibleStores.length > 0) {
                for (var k = 0; k < myDayData.eligibleStores.length; k++) {
                    var storeEntry = myDayData.eligibleStores[k];
                    if (storeEntry && storeEntry.store) {
                        var store = StoreMgr.getStore(storeEntry.store);
                        if (store) {
                            enrichedStores.push({
                                store: storeEntry.store,
                                validTillDate: storeEntry.validTillDate || 'N/A',
                                name: store.name || 'N/A',
                                address1: store.address1 || 'N/A',
                                phone: store.phone || 'N/A',
                                image: store.image || 'N/A'
                            });
                        }
                    }
                }
                Logger.debug('Processed {0} eligible stores for myDay', enrichedStores.length);
            }

            formattedData.eligibleStores = enrichedStores;
            formattedData.nextEligibleDate = formatDate((enrichedStores[0] && enrichedStores[0].validTillDate) || 'N/A');
            formattedData.eligible = myDayData.eligible === 'True';
            formattedData.discountPercentage = myDayData.discountPercentage || 'N/A';
        } else {
            Logger.warn('No myDay data available for customerId: {0}', erpCustomerId);
            formattedData.lastUsedStoreId = 'N/A';
            formattedData.lastUsedStoreName = 'N/A';
            formattedData.lastUsedDate = 'N/A';
            formattedData.nextEligibleDate = 'N/A';
            formattedData.eligibleStores = [];
            formattedData.eligible = false;
            formattedData.discountPercentage = 'N/A';
        }

        Logger.info('Successfully processed loyalty club data for customerId: {0}', erpCustomerId);
        Logger.info('Final formatted data being sent to ISML: {0}', JSON.stringify(formattedData));
        return formattedData;
    } catch (e) {
        Logger.error('Exception in getLoyaltyClubData for customerId: {0}, Error: {1}', erpCustomerId, e.toString());
        return null;
    }
}

module.exports = {
    getLoyaltyClubData: getLoyaltyClubData
};
