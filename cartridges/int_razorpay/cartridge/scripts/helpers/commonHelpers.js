'use strict';

var Logger = require('dw/system/Logger');
const Transaction = require('dw/system/Transaction');

/**
 * This function is used to make chunks of the string based on string length
 * @param {string} str string to split
 * @param {string} len length to split
 * @returns {string} return max number
 */
function chunkString(str, len) {
    const size = Math.ceil(str.length / len);
    const r = Array(size);
    let offset = 0;

    for (let i = 0; i < size; i += 1) {
        r[i] = str.substr(offset, len);
        offset += len;
    }
    return r;
}

/**
 * This function is used add order notes for each transactions
 * @param {Object} order the order to be processing
 * @param {string} noteSubject subject of the order note
 * @param {Object} noteText content of the order note
 */
function addOrderNotes(order, noteSubject, noteText) {
    var logger = Logger.getLogger('transactions', 'order');
    var noteContent;
    try {
        if (order) {
            noteContent = noteText.toString();
            if (noteContent.length > 4000) {
                var noteContentArray = chunkString(noteContent, 4000);
                noteContentArray.forEach(noteContentVal => {
                    Transaction.wrap(function () {
                        order.addNote(noteSubject, noteContentVal);
                    });
                });
            } else {
                Transaction.wrap(function () {
                    order.addNote(noteSubject, noteContent);
                });
            }
            logger.error('Order ID: ' + order.getOrderNo() + ' - ' + noteSubject + '\n' + noteContent);
        } else {
            logger.error('Order object not available to create the order notes');
        }
    } catch (error) {
        logger.error('Exception Occured while adding order notes: \n' + error);
    }
}

/** Generates user initials from the current customer's profile.
 * @param {Object} req - The request object containing the current customer's profile information.
 * @returns {string} The initials of the user's first and last name.
 */
function profileContext(req) {
    var firstName = req.currentCustomer.profile && req.currentCustomer.profile.firstName ? req.currentCustomer.profile.firstName : '';
    var lastName = req.currentCustomer.profile && req.currentCustomer.profile.lastName ? req.currentCustomer.profile.lastName : '';
    var userNameInitials = '';
    userNameInitials = firstName ? firstName.charAt(0) : '';
    userNameInitials += lastName ? lastName.charAt(0) : '';
    return userNameInitials;
}

module.exports = {
    addOrderNotes: addOrderNotes,
    profileContext: profileContext
};
