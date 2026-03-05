'use strict';

const Site = require('dw/system/Site');

/**
 * Get Site name
 * @returns {string} sitename
 */
function getSiteName() {
    return Site.current.getName() || '';
}

/**
 * Get Site id
 * @returns {string} siteid
 */
function getSiteID() {
    return Site.current.getID() || '';
}

/**
 * @param {Date} date - date that needs to be formatted
 * @returns {string} formattedDate- formatted date
 */
function formatDate(date) {
    const Calendar = require('dw/util/Calendar');
    const StringUtils = require('dw/util/StringUtils');
    const calendarToFormat = new Calendar(date);
    let formattedDate = StringUtils.formatCalendar(calendarToFormat, 'yyyy-MM-dd hh:mm:ss.SSS');
    return formattedDate;
}

/**
 * @param {Date} date - date
 * @param {string} hours - hours
 * @returns {Date} date - date
 */
function subtractHours(date, hours) {
    date.setHours(date.getHours() - Number(hours));
    return date;
}

/**
 * @param {string} minutes - minutes
 * @returns {Date} date - date
 */
function subtractMinutes(minutes) {
    return (new Date(new Date() - 1000 * (Number(minutes) * 60)));
}

/**
 * @param {string} days - days
 * @returns {Date} date - date
 */
function datesFrom(days) {
    let date = new Date();
    date.setDate(date.getDate() - Number(days));
    return date;
}

module.exports = {
    getSiteName: getSiteName,
    formatDate: formatDate,
    subtractHours: subtractHours,
    getSiteID: getSiteID,
    subtractMinutes: subtractMinutes,
    datesFrom: datesFrom
};
