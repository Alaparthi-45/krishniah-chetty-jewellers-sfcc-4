'use strict';

var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var pricelockminutes = preferenceHelper.getCustomPreference('pricelockInMinutes') || 0;

var LOCK_WINDOW_MINUTES = pricelockminutes;
var MILLISECONDS_IN_MINUTE = 60 * 1000;

/**
 * Current epoch milliseconds.
 * @returns {number} Epoch millis
 */
function getCurrentEpochMilliseconds() {
    return new Date().getTime();
}

/**
 * Safe parse of milliseconds string.
 * @param {(string|number)} value - Value to parse
 * @returns {number} Parsed milliseconds or 0
 */
function parseEpochMilliseconds(value) {
    var parsedNumber = 0;
    try {
        parsedNumber = parseInt(value, 10);
    } catch (error) {
        parsedNumber = 0;
    }
    if (Number.isNaN(parsedNumber)) {
        parsedNumber = 0;
    }
    return parsedNumber;
}

/**
 * Returns a lightweight fingerprint for the current basket contents.
 * @param {dw.order.Basket} basket - Current basket instance
 * @returns {string} Fingerprint string
 */
function generateBasketFingerprint(basket) {
    if (!basket) {
        return '';
    }

    var hashParts = [];

    try {
        var pliIterator = basket.getAllProductLineItems().iterator();
        while (pliIterator.hasNext()) {
            var pli = pliIterator.next();
            var quantityValue = 0;

            try {
                quantityValue = pli.quantity && pli.quantity.value ? pli.quantity.value : 0;
            } catch (quantityError) {
                quantityValue = 0;
            }

            hashParts.push([
                pli.productID || '',
                quantityValue
            ].join(':'));
        }

        var cliIterator = basket.getCouponLineItems().iterator();
        while (cliIterator.hasNext()) {
            var cli = cliIterator.next();
            hashParts.push('coupon:' + cli.couponCode);
        }
    } catch (pliError) {
        return '';
    }

    hashParts.sort();

    return hashParts.join('|');
}

/**
 * Detects if current request targets Cart-Show.
 * @returns {boolean} true if Cart-Show request
 */
function isCartPage() {
    try {
        var requestPath = request && request.httpPath ? request.httpPath : '';
        var requestUrlString = request && request.httpURL.toString() ? request.httpURL.toString() : '';
        return (requestPath.indexOf('Cart-Show') > -1) || (requestUrlString.indexOf('Cart-Show') > -1) || (requestUrlString.indexOf('RateProtection-') > -1);
    } catch (error) {
        return false;
    }
}

/**
 * Detects if current request is a Buy Now flow.
 * @returns {boolean} true if Buy Now request
 */
function isBuyNowRequest() {
    try {
        var currentBasket = dw.order.BasketMgr.getCurrentBasket();
        if (currentBasket && currentBasket.custom.isBuyNowOrder === true) {
            return true;
        }
        return false;
    } catch (error) {
        return false;
    }
}

/**
 * Detects if current request is on Checkout page.
 * @returns {boolean} true if Checkout page request
 */
function isCheckoutPage() {
    try {
        var requestPath = request && request.httpPath ? request.httpPath : '';
        var requestUrlString = request && request.httpURL.toString() ? request.httpURL.toString() : '';
        return (requestPath.indexOf('Checkout-') > -1) || (requestUrlString.indexOf('Checkout-') > -1);
    } catch (error) {
        return false;
    }
}

/**
 * Check whether the price lock window is currently active in this session.
 * @returns {boolean} True if within the 30-minute lock window
 */
function isLockActive() {
    var lockStartMilliseconds = parseEpochMilliseconds(session.privacy.priceLockStartMillis);
    var lastRefreshMilliseconds = parseEpochMilliseconds(session.privacy.priceLockLastRefreshMillis);
    if (!lockStartMilliseconds || !lastRefreshMilliseconds) {
        return false;
    }
    var elapsedMilliseconds = getCurrentEpochMilliseconds() - lockStartMilliseconds;
    return elapsedMilliseconds < (LOCK_WINDOW_MINUTES * MILLISECONDS_IN_MINUTE);
}

/**
 * Checks whether the basket-level expiry is in the past.
 *
 * We store the timer end timestamp on the basket (`basket.custom.priceLockTimerMilliseconds`).
 * When that timestamp is <= now, the UI shows 00:00 and we must start a fresh lock window
 * on the next Checkout load.
 *
 * @param {dw.order.Basket|null} basket - Current basket
 * @returns {boolean} true if basket expiry exists and is expired
 */
function isBasketLockExpired(basket) {
    if (!basket || !basket.custom || !basket.custom.priceLockTimerMilliseconds) {
        return false;
    }

    var expiryMilliseconds = parseEpochMilliseconds(basket.custom.priceLockTimerMilliseconds);
    if (!expiryMilliseconds) {
        return false;
    }

    return expiryMilliseconds <= getCurrentEpochMilliseconds();
}

/**
 * Checks whether the basket-level lock is currently active.
 * @param {dw.order.Basket|null} basket - Current basket
 * @returns {boolean} true if basket expiry exists and is still in the future
 */
function isBasketLockActive(basket) {
    if (!basket || !basket.custom || !basket.custom.priceLockTimerMilliseconds) {
        return false;
    }

    var expiryMilliseconds = parseEpochMilliseconds(basket.custom.priceLockTimerMilliseconds);
    if (!expiryMilliseconds) {
        return false;
    }

    return expiryMilliseconds > getCurrentEpochMilliseconds();
}

/**
 * Starts (or resets) a new price-lock window for the current session and optionally updates the
 * basket's custom price-lock timer.
 *
 * If the configured lock window is disabled (LOCK_WINDOW_MINUTES <= 0), this clears the session
 * price-lock timestamps and optionally updates the stored basket fingerprint, then returns.
 *
 * @function startNewLock
 * @param {dw.order.Basket|null|undefined} basket
 *  Optional basket to apply the lock to. If omitted/falsy, the current basket is retrieved via
 *  {@link dw.order.BasketMgr.getCurrentBasket}.
 * @param {string} [basketFingerprint]
 *  Optional fingerprint identifying the basket state to associate with the lock.
 * @returns {void}
 */
function startNewLock(basket, basketFingerprint) {
    if (LOCK_WINDOW_MINUTES <= 0) {
        session.privacy.priceLockStartMillis = null;
        session.privacy.priceLockLastRefreshMillis = null;
        if (typeof basketFingerprint !== 'undefined') {
            session.privacy.priceLockBasketFingerprint = basketFingerprint;
        }
        return;
    }

    var currentBasket = basket || dw.order.BasketMgr.getCurrentBasket();
    var currentMilliseconds = getCurrentEpochMilliseconds();
    session.privacy.priceLockStartMillis = currentMilliseconds;
    session.privacy.priceLockLastRefreshMillis = currentMilliseconds;
    if (typeof basketFingerprint !== 'undefined') {
        session.privacy.priceLockBasketFingerprint = basketFingerprint;
    }
    if (currentBasket) {
        dw.system.Transaction.wrap(function () {
            currentBasket.custom.priceLockTimerMilliseconds = currentMilliseconds + (LOCK_WINDOW_MINUTES * MILLISECONDS_IN_MINUTE);
        });
    }
}

// Lock extension handled via fingerprint detection logic in shouldFreezeProductPrices().

/**
 * Decide whether to skip product price calculation for this request.
 * @returns {boolean} True if product prices should be frozen
 */
function shouldFreezeProductPrices() {
    var currentBasket = null;
    try {
        currentBasket = dw.order.BasketMgr.getCurrentBasket();
    } catch (basketError) {
        currentBasket = null;
    }

    var basketFingerprint = generateBasketFingerprint(currentBasket);
    var storedFingerprint = session.privacy.priceLockBasketFingerprint || '';
    var hasFingerprint = typeof basketFingerprint === 'string' && basketFingerprint.length > 0;
    var basketChanged = hasFingerprint && basketFingerprint !== storedFingerprint;

    // We only want to start the lock timer if we are in the Checkout flow.
    // If we are just shopping (Cart/PDP), updating the cart should NOT start the timer,
    // but we MUST update the fingerprint so the system knows the basket state is fresh.
    var isCheckoutPageVisit = isCheckoutPage();

    if (basketChanged) {
        if (isCheckoutPageVisit) {
            startNewLock(currentBasket, basketFingerprint);
        } else {
            // Update fingerprint but CLEAR the timer
            session.privacy.priceLockStartMillis = null;
            session.privacy.priceLockLastRefreshMillis = null;
            session.privacy.priceLockBasketFingerprint = basketFingerprint;
            if (currentBasket) {
                dw.system.Transaction.wrap(function () {
                    currentBasket.custom.priceLockTimerMilliseconds = null;
                });
            }
        }
        return false;
    }

    var isCartPageVisit = isCartPage();
    var isBuyNowFlow = isBuyNowRequest();
    var isLockWindowActive = isBasketLockActive(currentBasket) || isLockActive();
    var isExpiredForBasket = isBasketLockExpired(currentBasket);

    if (isBuyNowFlow && !isCheckoutPageVisit) {
        if (isLockWindowActive && !isExpiredForBasket) {
            return true;
        }
        startNewLock(currentBasket, basketFingerprint || storedFingerprint);
        return false;
    }

    if (isBuyNowFlow && isCheckoutPageVisit) {
        if (isLockWindowActive && !isExpiredForBasket) {
            return true;
        }

        startNewLock(currentBasket, basketFingerprint || storedFingerprint);
        return false;
    }

    if (!storedFingerprint && typeof basketFingerprint === 'string') {
        session.privacy.priceLockBasketFingerprint = basketFingerprint;
    }

    if (isCartPageVisit) {
        // If visiting the cart page, invalidate any existing price lock so that
        // the next visit to checkout starts a fresh timer.
        session.privacy.priceLockStartMillis = null;
        session.privacy.priceLockLastRefreshMillis = null;
        if (currentBasket) {
            dw.system.Transaction.wrap(function () {
                currentBasket.custom.priceLockTimerMilliseconds = null;
            });
        }
        return false;
    }

    // Checkout behaviour:
    // - If the lock is active and the cart didn't change, resume freezing prices.
    // - If the lock is inactive/expired (00:00), start a new lock window so the timer restarts
    //   from the configured duration even when the cart has not changed.
    if (isCheckoutPageVisit) {
        if (isLockWindowActive && !isExpiredForBasket) {
            return true;
        }

        startNewLock(currentBasket, basketFingerprint || storedFingerprint);
        return false;
    }

    return isLockWindowActive;
}

module.exports = {
    shouldFreezeProductPrices: shouldFreezeProductPrices
};
