'use strict';

/**
 * Builds a store-wise holiday array for ISML consumption.
 *
 * - Merges common holidays and showroom-specific holidays.
 * - Removes duplicate holiday dates per store.
 * - Stringifies holidays array to safely pass into ISML/hidden inputs.
 *
 * @function getStoreHolidayArrayForISML
 * @param {Object} response - Service response containing showroom holiday data.
 * @param {Array} response.showroomHolidays - List of showroom holiday objects.
 * @returns {Array<Object>} Array of objects with storeId and holidays JSON string.
 *
 * @example
 * [
 *   {
 *     storeId: "123",
 *     holidays: "[\"2026-01-01\",\"2026-01-14\"]"
 *   }
 * ]
 */
function getStoreHolidayArrayForISML(response) {
    var storeHolidayArray = [];

    if (!response || !response.showroomHolidays) {
        return storeHolidayArray;
    }

    for (var i = 0; i < response.showroomHolidays.length; i++) {
        var showroom = response.showroomHolidays[i];
        var storeId = showroom.showroomId;
        var holidays = [];
        var holidayMap = {};

        // Common Holidays
        if (showroom.holidayData && showroom.holidayData.commonHolidays) {
            for (var c = 0; c < showroom.holidayData.commonHolidays.length; c++) {
                var commonDate = showroom.holidayData.commonHolidays[c];
                if (!holidayMap[commonDate]) {
                    holidayMap[commonDate] = true;
                    holidays.push(commonDate);
                }
            }
        }

        // Showroom Specific Holidays
        if (showroom.holidayData && showroom.holidayData.showroomHolidays) {
            for (var s = 0; s < showroom.holidayData.showroomHolidays.length; s++) {
                var storeHoliday = showroom.holidayData.showroomHolidays[s];
                if (storeHoliday.storeId === storeId && storeHoliday.holidays) {
                    for (var h = 0; h < storeHoliday.holidays.length; h++) {
                        var storeDate = storeHoliday.holidays[h];
                        if (!holidayMap[storeDate]) {
                            holidayMap[storeDate] = true;
                            holidays.push(storeDate);
                        }
                    }
                }
            }
        }

        storeHolidayArray.push({
            storeId: storeId,
            holidays: JSON.stringify(holidays)
        });
    }

    return storeHolidayArray;
}

module.exports = {
    getStoreHolidayArrayForISML: getStoreHolidayArrayForISML
};
