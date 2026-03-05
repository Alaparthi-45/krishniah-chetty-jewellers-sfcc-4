'use strict';

var customerHelpers = require('base/checkout/customer');
var addressHelpers = require('base/checkout/address');
var shippingHelpers = require('./shipping');
var billingHelpers = require('./billing');
var summaryHelpers = require('base/checkout/summary');
var formHelpers = require('base/checkout/formErrors');
var scrollAnimate = require('base/components/scrollAnimate');
var location = window.location;
var history = window.history;
var addressUtils = require('../utils/addressUtils');

var toastMessageHelper = require('../utils/toastMessageHelper');

/**
 * Hide components that should not appear in checkout page
 * Add class names to this array to hide them in checkout
 */
var checkoutHiddenComponents = [
    'tab-container',
    'customer-details',
    'cart-select-items-heading',
    'select-item-checkbox',
    'remove-line-item',
    'loyalty-section',
    'cart-item-actions',
    'cart-recommendation-wrapper',
    'rate-protection-plan-section-wrapper',
    'cart-voucher',
    'checkout-continue',
    'wishlist-container',
    'checkbox-label'
];

// Debounce timer to avoid too many API calls
var pincodeTimer = null;

/**
 * Hide components that should not appear in checkout page
 */
function hideCheckoutComponents() {
    var cartScope = document.querySelector('.tab-content, .cartcontainer, #maincontent');
    if (!cartScope) {
        cartScope = document.body;
    }
    checkoutHiddenComponents.forEach(function (className) {
        var elements = cartScope.querySelectorAll('.' + className);
        elements.forEach(function (element) {
            element.classList.add('d-none');
            element.style.setProperty('display', 'none', 'important');
        });
    });
}

$(document).ready(function () {
    hideCheckoutComponents();

    $(document).on('razorpay:select', function () {
        if ($('.payment-form').length && $('#razorpayOption').length) {
            $('#razorpayOption').prop('checked', true).trigger('click').trigger('change');
        }
    });
});

/**
 * Loads and displays the billing-address modal by fetching markup asynchronously.
 * @param {string} addressFormUrl - Endpoint that returns the billing address form fragment.
 */
function openBillingAddressModal(addressFormUrl) {
    $('#addressModal').html('');

    $.spinner().start();

    $.ajax({
        url: addressFormUrl,
        method: 'GET',
        success: function (data) {
            $('#addressModal').html(data);
            $('#addressModal').modal('show');
            $.spinner().stop();
        }
    });
}

/**
 * Initializes and runs the price-lock countdown timer.
 *
 * - Reads the expiry timestamp from `window.PRICE_LOCK_EXPIRY`.
 * - Updates the `.price-lock-countdown` element every second.
 * - Redirects to the cart page when the timer reaches zero.
 */
var carturl = $('#carturl').val();
(function () {
    const expiry = Number(window.PRICE_LOCK_EXPIRY);
    const serverNow = Number(window.PRICE_LOCK_SERVER_NOW);
    const $displayEl = $('.price-lock-countdown');

    if ($displayEl.length === 0 || Number.isNaN(expiry) || expiry <= 0) {
        return;
    }

    const clockOffset = Number.isNaN(serverNow) ? 0 : serverNow - Date.now();
    let timer;

    /**
     * Returns the current timestamp adjusted by the locally calculated clock offset.
     *
     * Uses `Date.now()` as the base time source and applies `clockOffset` (in milliseconds)
     * to account for client/server time differences.
     *
     * @returns {number} The adjusted current time in milliseconds since the Unix epoch.
     */
    function getAdjustedNow() {
        return Date.now() + clockOffset;
    }

    /**
     * Updates the countdown timer on the page.
     * - Calculates remaining time.
     * - Formats minutes & seconds as MM:SS.
     * - Redirects to cart when expired.
     *
     * @function updateTimer
     * @returns {void}
     */
    function updateTimer() {
        const now = getAdjustedNow();
        const diff = expiry - now;

        if (Number.isNaN(diff)) {
            clearInterval(timer);
            return;
        }

        if (diff <= 0) {
            $displayEl.text('00m : 00s');
            clearInterval(timer);
            window.location.href = carturl;
            return;
        }

        const secondsRemaining = Math.max(Math.ceil(diff / 1000) - 1, 0);
        const minutes = Math.floor(secondsRemaining / 60);
        const seconds = secondsRemaining % 60;

        $displayEl.text(
            `${String(minutes).padStart(2, '0')}m : ${String(seconds).padStart(2, '0')}s`
        );
    }

    timer = setInterval(updateTimer, 1000);
    updateTimer();
}());

/**
 * Create the jQuery Checkout Plugin.
 *
 * This jQuery plugin will be registered on the dom element in checkout.isml with the
 * id of "checkout-main".
 *
 * The checkout plugin will handle the different state the user interface is in as the user
 * progresses through the varying forms such as shipping and payment.
 *
 * Billing info and payment info are used a bit synonymously in this code.
 *
 */
(function ($) {
    $.fn.checkout = function () { // eslint-disable-line
        var plugin = this;

        //
        // Collect form data from user input
        //
        var formData = {
            // Customer Data
            customer: {},

            // Shipping Address
            shipping: {},

            // Billing Address
            billing: {},

            // Payment
            payment: {},

            // Gift Codes
            giftCode: {}
        };

        //
        // The different states/stages of checkout
        //
        var checkoutStages = [
            'shipping',
            'payment',
            'placeOrder',
            'submitted'
        ];

        /**
         * Updates the URL to determine stage
         * @param {number} currentStage - The current stage the user is currently on in the checkout
         */
        function updateUrl(currentStage) {
            var stage = checkoutStages[currentStage];
            var newUrl = location.pathname + '?stage=' + stage + '#' + stage;

            // If this is the FIRST stage (shipping) and URL has no stage yet
            if (stage === 'shipping' && !location.search.includes('stage=')) {
                // Replace Checkout-Begin in history
                history.replaceState(stage, document.title, newUrl);
            } else {
                // For payment / later stages
                history.pushState(stage, document.title, newUrl);
            }
        }

        //
        // Local member methods of the Checkout plugin
        //
        var members = {

            // initialize the currentStage variable for the first time
            currentStage: 0,

            /**
             * Set or update the checkout stage (AKA the shipping, billing, payment, etc... steps)
             * @returns {Object} a promise
             */
            updateStage: function () {
                var stage = checkoutStages[members.currentStage];
                var defer = $.Deferred(); // eslint-disable-line

                if (stage === 'shipping') {
                    // disable the next:Payment button here
                    $.spinner().start();
                    // in case the multi ship form is already submitted
                    var url = $('#checkout-main').attr('data-checkout-get-url');
                    $.ajax({
                        url: url,
                        method: 'GET',
                        success: function (data) {
                            // enable the next:Payment button here
                            $.spinner().stop();
                            if (!data.error) {
                                $('body').trigger(
                                    'checkout:updateCheckoutView',
                                    { order: data.order, customer: data.customer }
                                );
                                defer.resolve();
                            } else if (data.message) {
                                toastMessageHelper.showNotification(data.message);
                                defer.reject();
                            } else if (data.redirectUrl) {
                                window.location.href = data.redirectUrl;
                            }
                        },
                        error: function () {
                            // enable the next:Payment button here
                            $.spinner().stop();
                            // Server error submitting form
                            defer.reject();
                        }
                    });
                    return defer;
                } if (stage === 'payment') {
                    //
                    // Submit the Billing Address Form
                    //

                    formHelpers.clearPreviousErrors('.payment-form');

                    var billingAddressForm = $('#dwfrm_billing .billing-address-block :input').serialize();

                    $('body').trigger('checkout:serializeBilling', {
                        form: $('#dwfrm_billing .billing-address-block'),
                        data: billingAddressForm,
                        callback: function (data) {
                            if (data) {
                                billingAddressForm = data;
                            }
                        }
                    });

                    var contactInfoForm = $('#dwfrm_billing .contact-info-block :input').serialize();

                    $('body').trigger('checkout:serializeBilling', {
                        form: $('#dwfrm_billing .contact-info-block'),
                        data: contactInfoForm,
                        callback: function (data) {
                            if (data) {
                                contactInfoForm = data;
                            }
                        }
                    });

                    var activeTabId = $('.tab-pane.active').attr('id');
                    var paymentInfoSelector = '#dwfrm_billing .' + activeTabId + ' .payment-form-fields :input';
                    var paymentInfoForm = $(paymentInfoSelector).serialize();

                    $('body').trigger('checkout:serializeBilling', {
                        form: $(paymentInfoSelector),
                        data: paymentInfoForm,
                        callback: function (data) {
                            if (data) {
                                paymentInfoForm = data;
                            }
                        }
                    });

                    // var paymentForm = billingAddressForm + '&' + contactInfoForm + '&' + paymentInfoForm;

                    if ($('.data-checkout-stage').data('customer-type') === 'registered') {
                        // if payment method is credit card
                        if ($('.payment-information').data('payment-method-id') === 'CREDIT_CARD') {
                            if (!($('.payment-information').data('is-new-payment'))) {
                                var cvvCode = $('.saved-payment-instrument.'
                                    + 'selected-payment .saved-payment-security-code').val();

                                if (cvvCode === '') {
                                    var cvvElement = $('.saved-payment-instrument.'
                                        + 'selected-payment '
                                        + '.form-control');
                                    cvvElement.addClass('is-invalid');
                                    scrollAnimate(cvvElement);
                                    defer.reject();
                                    return defer;
                                }

                                // var $savedPaymentInstrument = $('.saved-payment-instrument'
                                //     + '.selected-payment');

                                // paymentForm += '&storedPaymentUUID='
                                //     + $savedPaymentInstrument.data('uuid');

                                // paymentForm += '&securityCode=' + cvvCode;
                            }
                        }
                    }
                    // disable the next:Place Order button here
                    // $('body').trigger('checkout:disableButton', '.next-step-button button');

                    // $.ajax({
                    //     url: $('#dwfrm_billing').attr('action'),
                    //     method: 'POST',
                    //     data: paymentForm,
                    //     success: function (data) {
                    //         // enable the next:Place Order button here
                    //         $('body').trigger('checkout:enableButton', '.next-step-button button');
                    //         // look for field validation errors
                    //         if (data.error) {
                    //             if (data.fieldErrors.length) {
                    //                 data.fieldErrors.forEach(function (error) {
                    //                     if (Object.keys(error).length) {
                    //                         formHelpers.loadFormErrors('.payment-form', error);
                    //                     }
                    //                 });
                    //             }

                    //             if (data.serverErrors.length) {
                    //                 data.serverErrors.forEach(function (error) {
                    //                     $('.error-message').show();
                    //                     $('.error-message-text').text(error);
                    //                     scrollAnimate($('.error-message'));
                    //                 });
                    //             }

                    //             if (data.cartError) {
                    //                 window.location.href = data.redirectUrl;
                    //             }

                    //             defer.reject();
                    //         } else {
                    //             //
                    //             // Populate the Address Summary
                    //             //
                    //             $('body').trigger(
                    //                 'checkout:updateCheckoutView',
                    //                 { order: data.order, customer: data.customer }
                    //             );

                    //             if (data.renderedPaymentInstruments) {
                    //                 $('.stored-payments').empty().html(
                    //                     data.renderedPaymentInstruments
                    //                 );
                    //             }

                    //             if (data.customer.registeredUser
                    //                 && data.customer.customerPaymentInstruments.length
                    //             ) {
                    //                 $('.cancel-new-payment').removeClass('checkout-hidden');
                    //             }

                    //             scrollAnimate();
                    //             defer.resolve(data);
                    //         }
                    //     },
                    //     error: function (err) {
                    //         // enable the next:Place Order button here
                    //         $('body').trigger('checkout:enableButton', '.next-step-button button');
                    //         if (err.responseJSON && err.responseJSON.redirectUrl) {
                    //             window.location.href = err.responseJSON.redirectUrl;
                    //         }
                    //     }
                    // });

                    return defer;
                } if (stage === 'placeOrder') {
                    // disable the placeOrder button here
                    $.spinner().start();
                    $.ajax({
                        url: $('.place-order').data('action'),
                        method: 'POST',
                        success: function (data) {
                            // enable the placeOrder button here
                            $.spinner().stop();
                            if (data.error) {
                                if (data.cartError) {
                                    window.location.href = data.redirectUrl;
                                    defer.reject();
                                } else {
                                    // go to appropriate stage and display error message
                                    defer.reject(data);
                                }
                            } else {
                                var redirect = $('<form>')
                                    .appendTo(document.body)
                                    .attr({
                                        method: 'POST',
                                        action: data.continueUrl
                                    });

                                $('<input>')
                                    .appendTo(redirect)
                                    .attr({
                                        name: 'orderID',
                                        value: data.orderID
                                    });

                                $('<input>')
                                    .appendTo(redirect)
                                    .attr({
                                        name: 'orderToken',
                                        value: data.orderToken
                                    });

                                redirect.submit();
                                defer.resolve(data);
                            }
                        },
                        error: function () {
                            // enable the placeOrder button here
                            $.spinner().stop();
                        }
                    });

                    return defer;
                }
                var p = $('<div>').promise(); // eslint-disable-line
                setTimeout(function () {
                    p.done(); // eslint-disable-line
                }, 500);
                return p; // eslint-disable-line
            },

            /**
             * Initialize the checkout stage.
             *
             * TODO: update this to allow stage to be set from server?
             */
            initialize: function () {
                // set the initial state of checkout
                members.currentStage = checkoutStages
                    .indexOf($('.data-checkout-stage').data('checkout-stage'));
                $(plugin).attr('data-checkout-stage', checkoutStages[members.currentStage]);

                $('body').on('click', '.submit-customer-login', function (e) {
                    e.preventDefault();
                    members.nextStage();
                });

                $('body').on('click', '.submit-customer', function (e) {
                    e.preventDefault();
                    members.nextStage();
                });

                //
                // Handle Payment option selection
                //
                $('input[name$="paymentMethod"]', plugin).on('change', function () {
                    $('.credit-card-form').toggle($(this).val() === 'CREDIT_CARD');
                });

                //
                // Handle Next State button click
                //
                $(plugin).on('click', '.next-step-button button', function () {
                    members.nextStage();
                });

                //
                // Handle Edit buttons on shipping and payment summary cards
                //
                $('.customer-summary .edit-button', plugin).on('click', function () {
                    members.gotoStage('customer');
                });

                $('.shipping-summary .edit-button', plugin).on('click', function () {
                    if (!$('#checkout-main').hasClass('multi-ship')) {
                        $('body').trigger('shipping:selectSingleShipping');
                    }

                    members.gotoStage('shipping');
                });

                $('.payment-summary .edit-button', plugin).on('click', function () {
                    members.gotoStage('payment');
                });

                //
                // remember stage (e.g. shipping)
                //
                updateUrl(members.currentStage);

                //
                // Listen for foward/back button press and move to correct checkout-stage
                //
                $(window).on('popstate', function (e) {
                    //
                    // Back button when event state less than current state in ordered
                    // checkoutStages array.
                    //
                    if (e.state === null
                        || checkoutStages.indexOf(e.state) < members.currentStage) {
                        members.handlePrevStage(false);
                    } else if (checkoutStages.indexOf(e.state) > members.currentStage) {
                        // Forward button  pressed
                        members.handleNextStage(false);
                    }
                });

                //
                // Set the form data
                //
                plugin.data('formData', formData);
            },

            /**
             * The next checkout state step updates the css for showing correct buttons etc...
             */
            nextStage: function () {
                var promise = members.updateStage();

                promise.done(function () {
                    // Update UI with new stage
                    $('.error-message').hide();

                    // Check if OTP validation is required before moving to payment
                    if (checkoutStages[members.currentStage] === 'shipping') {
                        var isOtpRequired = $('#otp-urls').data('otp-required');
                        var isOtpValidated = $('.submit-shipping').data('otp-validated');

                        if (isOtpRequired && !isOtpValidated) {
                            // Trigger OTP validation instead of moving to next stage
                            $('body').trigger('checkout:shippingValidated');
                            return;
                        }
                    }

                    members.handleNextStage(true);
                });

                promise.fail(function (data) {
                    // show errors
                    if (data) {
                        if (data.errorStage) {
                            members.gotoStage(data.errorStage.stage);

                            if (data.errorStage.step === 'billingAddress') {
                                var $billingAddressSameAsShipping = $(
                                    'input[name$="_shippingAddressUseAsBillingAddress"]'
                                );
                                if ($billingAddressSameAsShipping.is(':checked')) {
                                    $billingAddressSameAsShipping.prop('checked', false);
                                }
                            }
                        }

                        if (data.errorMessage) {
                            $('.error-message').show();
                            $('.error-message-text').text(data.errorMessage);
                        }
                    }
                });
            },

            /**
             * The next checkout state step updates the css for showing correct buttons etc...
             *
             * @param {boolean} bPushState - boolean when true pushes state using the history api.
             */
            handleNextStage: function (bPushState) {
                if (members.currentStage < checkoutStages.length - 1) {
                    // move stage forward
                    members.currentStage++;

                    //
                    // show new stage in url (e.g.payment)
                    //
                    if (bPushState) {
                        updateUrl(members.currentStage);
                    }
                }

                // Set the next stage on the DOM
                $(plugin).attr('data-checkout-stage', checkoutStages[members.currentStage]);
                if (checkoutStages[members.currentStage] === 'payment') {
                    var newStep = 3;
                    $('.step-count').text(function (_, oldText) {
                        return oldText.replace(/\d+(?=\/)/, newStep);// replaces the number just before the "/""
                    });

                    $('.checkout-step-title').addClass('d-none');
                    $('.payment-step-title').removeClass('d-none');
                }
            },

            /**
             * Previous State
             */
            handlePrevStage: function () {
                if (members.currentStage > 0) {
                    // move state back
                    members.currentStage--;
                    updateUrl(members.currentStage);
                }

                if (checkoutStages[members.currentStage] === 'shipping') {
                    $(document).trigger('razorpay:select');
                    var newStep = 2;
                    $('.step-count').text(function (_, oldText) {
                        return oldText.replace(/\d+(?=\/)/, newStep);
                    });
                    $('.checkout-step-title').removeClass('d-none');
                    $('.payment-step-title').addClass('d-none');
                }

                $(plugin).attr('data-checkout-stage', checkoutStages[members.currentStage]);
            },

            /**
             * Use window history to go to a checkout stage
             * @param {string} stageName - the checkout state to goto
             */
            gotoStage: function (stageName) {
                members.currentStage = checkoutStages.indexOf(stageName);
                updateUrl(members.currentStage);
                $(plugin).attr('data-checkout-stage', checkoutStages[members.currentStage]);
            }
        };

        //
        // Initialize the checkout
        //
        members.initialize();

        return this;
    };
}(jQuery));

var exports = {
    initialize: function () {
        $('#checkout-main').checkout();
    },

    updateCheckoutView: function () {
        $('body').on('checkout:updateCheckoutView', function (e, data) {
            if (data.csrfToken) {
                $("input[name*='csrf_token']").val(data.csrfToken);
            }
            // customerHelpers.methods.updateCustomerInformation(data.customer, data.order);
            shippingHelpers.methods.updateMultiShipInformation(data.order);
            summaryHelpers.updateTotals(data.order.totals);
            $('.price-locker .price').text(data.order.totals.grandTotal);
            data.order.shipping.forEach(function (shipping) {
                shippingHelpers.methods.updateShippingInformation(
                    shipping,
                    data.order,
                    data.customer,
                    data.options
                );
            });
            billingHelpers.methods.updateBillingInformation(
                data.order,
                data.customer,
                data.options
            );
            billingHelpers.methods.updatePaymentInformation(data.order, data.options);
            // summaryHelpers.updateOrderProductSummaryInformation(data.order, data.options);

            // Update checkout order summary
            $('#maincontent').trigger('cart:refreshCartSummary');

            if (data.customer) {
                var $panContainer = $('#pan-n-form60-verificarion-form');
                var $gstnContainer = $('#gstn-form');
                var $codAvailableLabel = $('#cod-available-label');
                var $codNotAvailableLabel = $('#cod-not-available-label');
                var $codInput = $('input[type="radio"][value="COD"]');
                var $codTab = $('.cod-tab');
                $panContainer.toggleClass('d-none', !data.customer.showPanForm);
                $gstnContainer.toggleClass('d-none', !data.customer.showGstnForm);
                $codTab.toggleClass('d-none', !data.customer.showCOD);
                $codInput.prop('disabled', !data.customer.enableCOD);
                $codAvailableLabel.toggleClass('d-none', !data.customer.enableCOD);
                $codNotAvailableLabel.toggleClass('d-none', data.customer.enableCOD);
            }

            $('.form60-file-preview').addClass('d-none');
            $('.form60-file-upload').removeClass('d-none');

            var $radio = $('input[name="panOption"][value= "PAN"]');
            if ($radio.length) {
                $radio.prop('checked', true).trigger('change');
            }
        });
    }

};

[customerHelpers, billingHelpers, shippingHelpers, addressHelpers].forEach(function (library) {
    Object.keys(library).forEach(function (item) {
        if (typeof library[item] === 'object') {
            exports[item] = $.extend({}, exports[item], library[item]);
        } else {
            exports[item] = library[item];
        }
    });
});

// Open single shipping address modal
$('body').on('click', '.shipping-address-section .add-single-shipping-address', function () {
    $('#addressModal').html('');
    var addressFormUrl = $(this).data('address-form-url');

    $.spinner().start();
    $.ajax({
        url: addressFormUrl,
        method: 'GET',
        success: function (data) {
            $('#addressModal').html(data);
            $('#addressModal').modal('show');
            $.spinner().stop();
        }
    });
});

// Open/Edit billing address modal
$('body').on('click', '.billing-address-section .add-billing-address, .billing-address-section .edit-billing-address', function () {
    var addressFormUrl = $(this).data('address-form-url');
    openBillingAddressModal(addressFormUrl);
});

$('body').on('click', '#edit-single-shipping-add', function () {
    $('#addressModal').html('');
    var shipmentUUID = $(this).attr('data-shipment-uuid');
    var addressFormUrl = $(this).attr('data-url');
    $.spinner().start();

    $.ajax({
        url: addressFormUrl,
        method: 'GET',
        data: { shipmentUUID: shipmentUUID },
        success: function (data) {
            $('#addressModal').html(data);
            $('#addressModal').find('input[name="shipmentUUID"]').val(shipmentUUID);
            $('#addressModal').modal('show');
            $.spinner().stop();
        }
    });
});

$('body').on('click', '.multi-shipping  .edit-pli-shipping-add', function () {
    $('#addressModal').html('');
    var tileId = $(this).data('tile-id');
    var $tile = $('#' + tileId);

    var addressFormUrl = $(this).attr('data-url');
    var shipmentUUID = $tile.attr('data-shipment-uuid');
    var pliUUID = $tile.attr('data-pli-uuid');
    var originalShipmentUUID = $tile.attr('data-original-shipment-uuid');

    $.spinner().start();

    $.ajax({
        url: addressFormUrl,
        method: 'GET',
        data: { shipmentUUID: shipmentUUID },
        success: function (data) {
            // Load modal content
            $('#addressModal').html(data);
            $('#addressModal').modal('show');

            $('#addressModal').find('input[name="productLineItemUUID"]').val(pliUUID);
            $('#addressModal').find('input[name="shipmentUUID"]').val(shipmentUUID);
            $('#addressModal').find('input[name="originalShipmentUUID"]').val(originalShipmentUUID);

            $.spinner().stop();
        }
    });
});

$('body').on('click', '#addNewPLIAdd, #addNewAddress', function () {
    $('#addressModal').html('');

    var tileId = $(this).data('tile-id');
    var $tile = $('#' + tileId);

    var addressFormUrl = $(this).data('address-form-url');
    var shipmentUUID = $tile.attr('data-shipment-uuid');
    var pliUUID = $tile.attr('data-pli-uuid');
    var originalShipmentUUID = $tile.attr('data-original-shipment-uuid');

    $.spinner().start();

    $.ajax({
        url: addressFormUrl,
        method: 'GET',
        success: function (data) {
            // Load modal content
            $('#addressModal').html(data);
            $('#addressModal').modal('show');

            $('#addressModal').find('input[name="productLineItemUUID"]').val(pliUUID);
            $('#addressModal').find('input[name="shipmentUUID"]').val(shipmentUUID);
            $('#addressModal').find('input[name="originalShipmentUUID"]').val(originalShipmentUUID);

            $.spinner().stop();
        }
    });
});

// Submit shipping address form
$('body').on('submit', '#shippingAddressForm', function (e) {
    e.preventDefault();
    var allValid = true;

    $(this).find('input').each(function () {
        if (!(addressUtils.validateField($(this)))) {
            allValid = false;
        }
    });

    if (allValid) {
        var isChecked = $('#sameAsShippingAddress').is(':checked');
        $('input[name="billingSameAsShipping"]')
            .val(isChecked ? 'true' : 'false');

        var formData = $(this).serialize();

        var url = $(this).data('action-url');
        $.spinner().start();
        $.ajax({
            url: url,
            method: 'POST',
            data: formData,
            success: function (data) {
                if (data.success) {
                    $('#addressModal').modal('hide');
                    $('body').trigger(
                        'checkout:updateCheckoutView',
                        { order: data.order, customer: data.customer }
                    );
                }
                $.spinner().stop();
            }
        });
    }
});

// Submit billing address form
$('body').on('submit', '#billingAddressForm', function (e) {
    e.preventDefault();
    var allValid = true;

    $(this).find('input').each(function () {
        if (!(addressUtils.validateField($(this)))) {
            allValid = false;
        }
    });

    if (allValid) {
        var formData = $(this).serialize();

        var url = $(this).data('action-url');
        $.spinner().start();
        $.ajax({
            url: url,
            method: 'POST',
            data: formData,
            success: function (data) {
                if (data.success) {
                    $('#addressModal').modal('hide');
                    $('body').trigger(
                        'checkout:updateCheckoutView',
                        { order: data.order, customer: data.customer }
                    );
                }
                $.spinner().stop();
            }
        });
    }
});

// Submit shipping address from address book
$('body').on('submit', '#addressFormFromAddressBook', function (e) {
    e.preventDefault();

    var url = $(this).attr('data-action-url');
    var formData = $(this).serialize();

    const selected = $('input[name="addressId"]:checked').length > 0;

    if (!selected) {
        toastMessageHelper.showNotification('Please select an address to proceed.');
        return;
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'POST',
        data: formData,
        success: function (data) {
            if (data.success) {
                $('#addressModal').modal('hide');
                $('body').trigger(
                    'checkout:updateCheckoutView',
                    { order: data.order, customer: data.customer }
                );
            }
            $.spinner().stop();
        }
    });
});

// Validate on input change
$('body').on('input change blur', '#shippingAddressForm input, #shippingAddressForm select, #billingAddressForm input, #billingAddressForm select', function () {
    addressUtils.validateField($(this));
});

// Fetch city and state based on pincode
$('body').on('input', '#regShippingPincode, #regBillingPincode', function () {
    var pincode = $(this).val().trim();

    // Read extra attributes
    var group = $(this).data('group');
    var prefix = $(this).data('prefix');

    // Build dynamic ID path
    var idPrefix = `${group}${prefix.charAt(0).toUpperCase() + prefix.slice(1)}`;

    var country = $(`#${idPrefix}Country`).attr('data-countryname');

    if (pincode.length < 4) {
        $(`#${idPrefix}City`).val('');
        $(`#${idPrefix}State`).val('');
        return;
    }

    clearTimeout(pincodeTimer);
    pincodeTimer = setTimeout(function () {
        addressUtils.fetchPlace(idPrefix, pincode, country);
    }, 400);
});

$('body').on('click', '#addressModal .custom-drop-down-section .country-value', function () {
    var country = $(this).attr('data-id');
    var prevCountry = $('#addressModal .country-code').val();
    var phoneInput = $('#addressModal .phone-input-wrapper .phone-input');

    var hasStates = $(this).attr('data-hasstates') === 'true';
    var hasPostal = $(this).attr('data-haspostal') === 'true';

    if (country === prevCountry) {
        return;
    }
    var phoneRegExp = $(this).attr('data-regexp');
    var countryName = $(this).attr('data-countryname');
    var dialCode = $(this).attr('data-countrycode');
    var phoneMaxLength = $(this).attr('data-phonelength');

    $('#addressModal .country-code').val(country);
    $('#addressModal .country-code').attr('data-countryname', countryName);
    $('#addressModal .phone-input-wrapper .mobile-dialing-code').val(dialCode);
    phoneInput.attr('maxlength', phoneMaxLength);
    phoneInput.attr('data-phonelength', phoneMaxLength);
    phoneInput.attr('pattern', phoneRegExp);
    phoneInput.attr('data-countrycode', dialCode);

    $('#addressModal .city-section').val('');
    $('#addressModal .state-section').val('');
    $('#addressModal .pincode-section').val('');
    $('#addressModal .address-section').val('');
    phoneInput.val('');

    var stateInput = $('#addressModal .state-section');
    var stateGroup = stateInput.closest('.form-group');

    if (!hasStates) {
        stateGroup.addClass('d-none').removeClass('required');
        stateInput.val('');
    } else {
        stateGroup.removeClass('d-none').addClass('required');
    }

    var postalInput = $('#addressModal .pincode-section');
    var postalGroup = postalInput.closest('.form-group');

    if (!hasPostal) {
        postalGroup.addClass('d-none').removeClass('required');
        postalInput.val('');
    } else {
        postalGroup.removeClass('d-none').addClass('required');
    }
});

$('body').on('click', '.address-book-container .edit-address', function () {
    var addressFormUrl = $(this).data('action-url');

    var productLineItemUUID = $('#addressModal').find('input[name="productLineItemUUID"]').val();
    var shipmentUUID = $('#addressModal').find('input[name="shipmentUUID"]').val();
    var originalShipmentUUID = $('#addressModal').find('input[name="originalShipmentUUID"]').val();

    $('#addressModal').html('');

    $.spinner().start();

    $.ajax({
        url: addressFormUrl,
        method: 'GET',
        success: function (data) {
            $('#addressModal').html(data);
            $('#addressModal').find('input[name="productLineItemUUID"]').val(productLineItemUUID);
            $('#addressModal').find('input[name="shipmentUUID"]').val(shipmentUUID);
            $('#addressModal').find('input[name="originalShipmentUUID"]').val(originalShipmentUUID);
            $('#addressModal').modal('show');
            $.spinner().stop();
        }
    });
});

$('body').on('click', '#addressModal .custom-drop-down-section .title-code-option', function () {
    var code = $(this).attr('data-code');
    $('#addressModal .title-code').val(code);
});

var isAnimating = false;
$(document).on('click', '.see-order-summarybtn', function () {
    if (isAnimating) return;
    const target = $('.cart-order-summary');
    const targetTop = target.offset().top - 150;
    const currentScroll = $(window).scrollTop();
    if (Math.abs(currentScroll - targetTop) > 30) {
        isAnimating = true;
        $('html, body').animate(
            { scrollTop: targetTop },
            300,
            function () {
                isAnimating = false;
            }
        );
    }
});

$(window).on('wheel touchmove', function () {
    if (isAnimating) {
        $('html, body').stop();
        isAnimating = false;
    }
});

module.exports = exports;
