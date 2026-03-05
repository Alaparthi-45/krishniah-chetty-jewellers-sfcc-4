'use strict';

var $ckcRegister = '.ckc-register-form-content';
var $ckcCorporate = '.ckc-corporate-register-form-content';
var otpCountdown = null;
var toastMessageHelper = require('./utils/toastMessageHelper');
var amountFormatHelper = require('./utils/amountFormatHelper');
var wishlistmsg = $('#wishlistMessage').val();
var wishlistTitle = $('#wishlistTile').val();
var inventoryFailedMessage = $('#inventoryFailedMessage').val() || 'Inventory Failed';

/**
 * Saves user credentials to localStorage for Remember Me functionality
 * @param {string} email - User's email address
 * @param {string} password - User's password (will be base64 encoded)
 * @returns {void}
 */
function saveRememberMeCredentials(email, password) {
    localStorage.setItem('rememberMeEmail', email);
    localStorage.setItem('rememberMePassword', btoa(password));
    localStorage.setItem('rememberMeEnabled', 'true');
}

/**
 * Clears saved Remember Me credentials from localStorage
 * @returns {void}
 */
function clearRememberMeCredentials() {
    localStorage.removeItem('rememberMeEmail');
    localStorage.removeItem('rememberMePassword');
    localStorage.removeItem('rememberMeEnabled');
}

/**
 * Loads saved Remember Me credentials from localStorage and prefills login form
 * @returns {void}
 */
function loadRememberMeCredentials() {
    var rememberMeEnabled = localStorage.getItem('rememberMeEnabled') === 'true';
    var savedEmail = localStorage.getItem('rememberMeEmail');
    var savedPassword = localStorage.getItem('rememberMePassword');
    if (rememberMeEnabled && savedEmail && savedPassword) {
        $('#login-email').val(savedEmail);
        $('#login-email-password').val(atob(savedPassword));
        $('#rememberMe').prop('checked', true);
    }
}

$(document).ready(function () {
    // Load credentials when password form becomes visible
    if ($('.email-password-form-content').is(':visible')) {
        loadRememberMeCredentials();
    }
    // Clear credentials when remember me checkbox is manually unchecked
    $(document).on('change', '#rememberMe', function () {
        if (!$(this).is(':checked')) {
            clearRememberMeCredentials();
        }
    });
    // Handle OTP paste - using event delegation for dynamically loaded content
    $(document).on('paste', '.otp-input', function (e) {
        e.preventDefault();
        var $currentInput = $(this);
        var $container = $currentInput.closest('.login-modal-field, .otp-verification-form, .profile-verification-modal-content');
        var $inputs = $container.find('.otp-input');
        var currentIndex = $inputs.index($currentInput);

        var clipboardData = e.originalEvent.clipboardData || window.clipboardData;
        var pasteData = clipboardData.getData('text').replace(/\D/g, '');

        if (pasteData.length > 0) {
            // Fill OTP inputs starting from current input position
            pasteData.split('').forEach(function (char, i) {
                var targetIndex = currentIndex + i;
                if ($inputs[targetIndex]) {
                    $($inputs[targetIndex]).val(char);
                }
            });

            // Focus on the last filled input or the next empty one
            var lastFilledIndex = Math.min(currentIndex + pasteData.length - 1, $inputs.length - 1);
            $($inputs[lastFilledIndex]).focus();

            // Clear any OTP error messages
            $('.error-otp-message, .otp-missing-error').addClass('d-none');
            $('.otp-input-class').removeClass('is-invalid');
        }
    });

    const mergedLineItemProducts = JSON.parse(localStorage.getItem('mergedLineItemProducts') || '[]');
    const mergedListItemProducts = JSON.parse(localStorage.getItem('mergedListItemProducts') || '[]');

    const hasMergedLineItems = Array.isArray(mergedLineItemProducts) && mergedLineItemProducts.length > 0;
    const hasMergedListItems = Array.isArray(mergedListItemProducts) && mergedListItemProducts.length > 0;
    var cartMergeSuccessResponse = $('.cart-merge-success-response').val();
    if (hasMergedLineItems || hasMergedListItems) {
        toastMessageHelper.productAddRemoveNotification(cartMergeSuccessResponse);
    }
    localStorage.removeItem('mergedLineItemProducts');
    localStorage.removeItem('mergedListItemProducts');
    var $input = $('#loginInput');
    $input.on('input', function () {
        var inputValue = $input.val();
        var cleanValue = $(this).val().replace(/[^a-zA-Z0-9@.]/g, '');
        $('.login-modal-result, .login-modal-missing-error, .login-modal-customer-exists-error, .login-mobile-country-miss-match-error').addClass('d-none');
        $('#loginInput').removeClass('is-invalid');
        $(this).val(cleanValue);
        if (inputValue.length >= 4) {
            if (/\D/.test(inputValue)) {
                $input.attr('name', 'email');
                $('.password-validation-link').removeClass('d-none');
                $('.country-select-wrap').addClass('d-none');
                $input.addClass('w-100 input-auto-section border-left border-1').removeClass('country-code-field');
            } else {
                $input.attr('name', 'phone');
                $('.password-validation-link').addClass('d-none');
                $('.country-select-wrap').removeClass('d-none');
                $input.removeClass('w-100 input-auto-section border-left border-1').addClass('w-75 country-code-field');
            }
        } else {
            $('.password-validation-link, .country-select-wrap').addClass('d-none');
            $input.addClass('w-100 border-left border-1').removeClass('country-code-field');
        }
    });

    // eslint-disable-next-line consistent-return
    $('body').on('click', '.proceed-to-checkout-btn', function (e) {
        e.preventDefault();
        if ($('#isAuthenticated').val() !== 'true') {
            var url = $(this).data('action-url');
            $('.proceed-to-checkout').val(true);
            $.ajax({
                url: url,
                type: 'GET',
                success: function (response) {
                    $('.login-modal-result, .login-modal-missing-error, .login-modal-customer-exists-error, .login-mobile-country-miss-match-error, .guest-login-modal-subtitle').addClass('d-none');
                    $('.continue-as-guest-section').removeClass('d-none');
                    $('#guestLoginInput').val('');
                    $('#guestLoginInput').addClass('w-100');
                    $('.guest-continue-button').removeAttr('enabled');
                    $('.guest-country-select-wrap').addClass('d-none');
                    var $guestWrap = $('.ckc-guest-login-countrycode-drop-down');
                    $guestWrap.find('.custom-option-value.active, .custom-option-value.selected').removeClass('active selected');
                    var $guestDefaultOption = $guestWrap.find('.custom-option-value[data-id="+91"]');
                    $guestDefaultOption.addClass('active selected');
                    $guestWrap.find('.custom-drop-down-login .selected-value').text($guestDefaultOption.data('id')).addClass('active');
                    if (response.guestLoginMessage) {
                        var $guestSubtitle = $('.guest-login-modal-subtitle');
                        var subtitleTemplate = $guestSubtitle.data('template');

                        if (!subtitleTemplate) {
                            subtitleTemplate = $guestSubtitle.text();
                            $guestSubtitle.data('template', subtitleTemplate);
                        }

                        if (subtitleTemplate && response && response.amount !== null && response.amount !== undefined) {
                            var formattedAmount = amountFormatHelper.formatGuestThresholdAmount(response.amount);
                            $guestSubtitle.text(subtitleTemplate.replace(/\{0\}/g, formattedAmount));
                        }

                        $guestSubtitle.removeClass('d-none');
                        $('.guest-continue-button').attr('disabled', true);
                        $('.continue-as-guest-section').addClass('d-none');
                    }
                    $('#ckc-guest-login-modal').modal('show');
                    $('#cartVouchersModelSection').modal('hide');
                }
            });
            return false;
        }
        if ($(this).attr('href')) {
            // eslint-disable-next-line
            return window.location.href = $(this).attr('href');
        }
    });

    /**
     * Sets the active state on the selected OTP input.
     * Removes the active class from all OTP inputs and wrappers.
     * Adds the active class to the specified input and its parent wrapper.
     *
     * @param {jQuery} $otpInput - The OTP input element to set as active.
     */
    function setActive($otpInput) {
        $('.otp-input').removeClass('active');
        $('.otp-input-class').removeClass('active');

        // Add active to current input and its wrapper
        $otpInput.addClass('active');
        $otpInput.closest('.otp-input-class').addClass('active');
    }

    // When user clicks on any OTP box → activate it
    $('.otp-input').on('focus click', function () {
        setActive($(this));
    });

    // When typing → move next & also set active
    $('.otp-input').on('input', function () {
        $('.error-otp-message, .otp-missing-error').addClass('d-none');
        $('.otp-input-class').removeClass('is-invalid');
        var currentInput = $(this);
        var val = currentInput.val();

        setActive(currentInput); // Apply active on input

        if (/^[0-9]$/.test(val)) {
            currentInput.closest('.otp-input-class')
                .next()
                .find('.otp-input')
                .focus();
        } else {
            currentInput.val('');
        }
    });

    // On backspace → move back & set active
    $('.otp-input').on('keydown', function (e) {
        var currentInput = $(this);

        if (e.key === 'Backspace' && currentInput.val() === '') {
            var prevWrapper = currentInput.closest('.otp-input-class').prev();
            var prevInput = prevWrapper.find('.otp-input');

            if (prevInput.length) {
                prevInput.focus();
                setActive(prevInput);
            } else {
                setActive(currentInput);
            }
        }
    });

    $(document).on('click', function (e) {
        if (!$(e.target).closest('.otp-input-class').length) {
            $('.otp-input').removeClass('active');
            $('.otp-input-class').removeClass('active');
        }
    });

    /**
     * Attaches an input event handler to elements within a specified container.
     * On each input, the function replaces characters in the input value
     * that match a given regular expression pattern.
     *
     * @param {string} containerClass - The parent container selector (e.g., '.form-container').
     * @param {string} inputSelector - The selector for input elements inside the container (e.g., 'input[type="text"]').
     * @param {RegExp} regexPattern - The regular expression pattern used to match characters to replace.
     * @param {string} [replaceWith=''] - The replacement string (default is an empty string).
     * @param {string} error1 - removing errorrs on input
     * @param {string} error2 - removing errorrs on input
     * @param {string} error3 - removing errorrs on input
     *
    */
    function handleInput(containerClass, inputSelector, regexPattern, replaceWith, error1, error2, error3) {
        $(containerClass).on('input', inputSelector, function () {
            const isValid = this.value.length > 0 && !regexPattern.test(this.value);
            if (isValid) {
                if (error1) $(error1).addClass('d-none');
                if (error2) $(error2).addClass('d-none');
                if (error3) $(error3).addClass('d-none');

                if (inputSelector === '#ckc-registration-form-fname') {
                    $('.ckc-reg-first-name-group').removeClass('error-msg');
                } else if (inputSelector === '#ckc-corporate-registration-form-fname') {
                    $('.ckc-corporate-reg-first-name-group').removeClass('error-msg');
                }

                $(inputSelector).removeClass('is-invalid');

                if ($(inputSelector).is('#ckc-registration-form-phone, #ckc-corporate-registration-form-phone')) {
                    $('.phone-input-wrapper').removeClass('is-invalid');
                }

                if ($(inputSelector).is('#ckc-registration-form-fname, #ckc-corporate-registration-form-fname')) {
                    $('.ckc-customer-title-wrapper .custom-drop-down-section').removeClass('is-invalid');
                }
            }
            this.value = this.value.replace(regexPattern, replaceWith);
            if (inputSelector === '#ckc-corporate-registration-form-gstnnumber') {
                this.value = this.value.toUpperCase();
            }
        });
    }
    const regExpEmail = /[^a-zA-Z0-9@._-]/g;
    const regExpPhone = /\D/g;
    const nameRegExp = /^[\s]+|[^A-Za-z\s]/g;
    const companyRegExp = /^\s+/g;
    const gstRegExp = /[^a-zA-Z0-9]/g;
    const passwordRegExp = /[^A-Za-z0-9!@#$%^&*(),.?":{}|<>]/g;
    handleInput($ckcRegister, '#ckc-registration-form-email', regExpEmail, '', '.register-missing-email', '.individual-register-form-email-error', '.ckc-register-customer-exists-email');
    handleInput($ckcCorporate, '#ckc-corporation-registration-form-email', regExpEmail, '', '.corporate-register-missing-email', '.corporate-register-form-email-error', '.corporate-register-customer-exists-email');
    handleInput($ckcRegister, '#ckc-registration-form-phone', regExpPhone, '', '.register-missing-phone', '.invalid-individual-phone-number', '.ckc-register-customer-exists-phone');
    handleInput($ckcCorporate, '#ckc-corporate-registration-form-phone', regExpPhone, '', '.corporate-register-missing-phone', '.corporate-register-invalid-phone', '.corporate-register-customer-exists-phone');
    handleInput($ckcRegister, '#ckc-registration-form-fname', nameRegExp, '', '.register-missing-fname');
    handleInput($ckcCorporate, '#ckc-corporate-registration-form-fname', nameRegExp, '', '.corporate-register-missing-fname');
    handleInput($ckcRegister, '#ckc-registration-form-lname', nameRegExp, '', '.register-missing-lname');
    handleInput($ckcCorporate, '#ckc-corporate-registration-form-lname', nameRegExp, '', '.corporate-register-missing-lname');
    handleInput($ckcCorporate, '#ckc-corporate-registration-form-companyname', companyRegExp, '', '.corporate-register-missing-companyname');
    handleInput($ckcCorporate, '#ckc-corporate-registration-form-gstnnumber', gstRegExp, '', '.corporate-register-gstn-failed', '.corporate-register-missing-gstnumber');
    handleInput('.ckc-reset-login-password', '#resetPasswordEmail', regExpEmail, '', '.reset-customer-doesnot-exists-error', '.reset-email-format-error', '.reset-missing-email-error');
    handleInput('.ckc-password-register-content', '#ckc-registration-form-password', passwordRegExp, '', '.register-password-missing', '.register-password-constrains');
    handleInput('.ckc-password-register-content', '#ckc-registration-form-password-confirm', passwordRegExp, '', '.register-confirm-password-missing', '.register-confirm-password-match-check', '.register-confirm-password-constrains');
    handleInput('.email-password-form-content', '#login-email-password', passwordRegExp, '', '.login-password-error');
    handleInput('.ckc-reset-login-email-password', '#ckc-reset-form-password', passwordRegExp, '', '.reset-password-missing', '.reset-password-constrains');
    handleInput('.ckc-reset-login-email-password', '#ckc-reset-form-password-confirm', passwordRegExp, '', '.reset-confirm-password-missing', '.reset-password-constrains', '.reset-password-match-check');

    $('.email-password-form-content').on('input', '#login-email-password', function () {
        $('#login-email-password').removeClass('is-invalid');
    });

    $($ckcRegister).on('keydown', '#ckc-registration-form-dob', function (e) {
        e.preventDefault();
    });

    $('#login-email').on('input', function () {
        $(this).val(this.value.replace(regExpEmail, ''));
        const isValid = this.value.length > 0 && !regExpEmail.test(this.value);
        if (isValid) {
            $('.login-email-error, .login-email-pattern-match-error').addClass('d-none');
            $('#login-email').removeClass('is-invalid');
        }
    });

    $('body').on('blur', '#ckc-registeration-form .phone-input, #ckc-corporate-registeration-form .phone-input', function () {
        var input = $(this);
        var value = input.val().trim();
        if (!value) {
            $('.ckc-register-customer-exists-phone').addClass('d-none');
            $('.corporate-register-customer-exists-phone').addClass('d-none');
        }
        $('.register-missing-phone, .corporate-register-missing-phone ').removeClass('d-none');
        if (value.length < 10) {
            $('.phone-input-wrapper').addClass('is-invalid');
        } else {
            $('.phone-input-wrapper').removeClass('is-invalid');
            $('.register-missing-phone, .corporate-register-missing-phone ').addClass('d-none');
        }
    });

    $('body').on('blur', '#ckc-corporation-registration-form-email, #ckc-registration-form-email', function () {
        var input = $(this);
        var value = input.val().trim();
        if (!value) {
            $('.ckc-register-customer-exists-email, .corporate-register-customer-exists-email').addClass('d-none');
            $('.register-missing-email, .corporate-register-missing-email').removeClass('d-none');
            $('#ckc-registration-form-email, #ckc-corporation-registration-form-email').removeClass('is-invalid');
        } else {
            $('#ckc-registration-form-email, #ckc-corporation-registration-form-email').removeClass('is-invalid');
            $('.register-missing-email, .corporate-register-missing-email').addClass('d-none');
        }
    });

    $('body').on('click', '#private-category', function (e) {
        if ($('#isAuthenticated').val() !== 'true') {
            e.preventDefault();

            var targetUrl = $(this).attr('href');

            // store for after login
            sessionStorage.setItem('postLoginRedirect', targetUrl);

            $('#ckc-login-modal').modal('show');
        }
    });

    $('#ckc-login-modal').on('shown.bs.modal', function () {
        $('#loginInput').focus();
    });
});

/**
 * Handles buy-now flow after login/registration by adding product to cart and redirecting to checkout
 * @param {string} fallbackUrl - URL to redirect to if buy-now flow fails
 * @returns {boolean} - True if buy-now flow was handled, false otherwise
 */
function handleBuyNowFlow(fallbackUrl) {
    var buyNowProductId = sessionStorage.getItem('buyNowProductId');
    if (buyNowProductId) {
        $.spinner().start();
        $.ajax({
            url: $('.add-to-cart').first().data('url') || '/on/demandware.store/Sites-CKC-Site/en_IN/Cart-AddProduct',
            method: 'POST',
            data: {
                pid: buyNowProductId,
                quantity: 1,
                isBuyNowJourney: true
            },
            success: function (response) {
                sessionStorage.removeItem('buyNowProductId');
                sessionStorage.removeItem('buyNowPageUrl');
                if (response.redirectUrl) {
                    window.location.href = response.redirectUrl;
                } else {
                    window.location.href = '/checkout';
                }
            },
            error: function () {
                $.spinner().stop();
                sessionStorage.removeItem('buyNowProductId');
                sessionStorage.removeItem('buyNowPageUrl');
                window.location.href = fallbackUrl;
            }
        });
        return true;
    }
    return false;
}

/**
 * Redirect to wishlist in SAME window after login/registration
 * @returns {boolean} - True if redirect occurred, false otherwise.
 */
function handleWishlistRedirect() {
    var wishlistPid = window.localStorage.getItem('wishlistPid');

    if (!wishlistPid) return false;

    var wishlistUrl = $('.wishlist-cta').data('wishlist-url')
        || $('.wishlist-cta').attr('href');

    window.localStorage.removeItem('wishlistPid');

    window.location.href = wishlistUrl;
    return true;
}

/**
 * Initiates the "Buy Now" process by simulating a click on the 'Buy Now' button if the current page is a product page.
 *
 * @returns {void}
 */
function continuebuynow() {
    const pageDOM = $('.page');
    if ((pageDOM && pageDOM.length && pageDOM.data('action') === 'Product-Show') || (pageDOM && pageDOM.length && pageDOM.data('action') === 'Search-Show') || (pageDOM && pageDOM.length && pageDOM.data('action') === 'Cart-Show')) {
        // Get the specific product ID that was stored when buy now was clicked
        const targetProductId = sessionStorage.getItem('buyNowProductId');
        let buynowBtn;
        if (targetProductId) {
            // Try multiple selectors to find the specific product's add-to-cart button
            buynowBtn = $('button.add-to-cart.buy-now[data-pid="' + targetProductId + '"]');
        }
        // Fallback to first button if specific product not found (for PDP)
        if (!buynowBtn || !buynowBtn.length) {
            buynowBtn = $('button.add-to-cart').first();
        }
        if (buynowBtn && buynowBtn.length) {
            $(buynowBtn).addClass('proceed-checkout').data('authcustomer', true);
            $('body').trigger('product:beforeAddToCart', buynowBtn[0]);
            $(buynowBtn).trigger('click');
            sessionStorage.removeItem('buyNowProductId');
        }
    }
}

/**
 * Starts the OTP resend countdown timer.
 * Displays a timer for 4 minutes 59 seconds and replaces it
 * with a "Resend OTP" link once the countdown reaches zero.
 * Clicking the link restarts the timer.
 *
 * @function startOtpTimer
 * @param {string | JQuery} param - A selector string or jQuery element representing
 * @param {string | JQuery} timer - A selector string or jQuery element representing the timer display element where the countdown text
 * @param {timeWrapper} timeWrapper - A selector string wrapper
 * @returns {void}
 */
function startOtpTimer(param, timer, timeWrapper) {
    var defaultDuration = 4 * 60 + 59; // 4 minutes 59 seconds
    var timerDisplay = $(timer);
    var configuredDurationRaw = parseInt(timerDisplay.data('otp-timer'), 10); // otptimelimit (ms)
    var configuredDurationSeconds = null;
    if (configuredDurationRaw > 0) {
        configuredDurationSeconds = configuredDurationRaw;
        if (configuredDurationRaw >= 1000) {
            configuredDurationSeconds = Math.floor(configuredDurationRaw / 1000);
        }
    }
    var duration = (configuredDurationSeconds && configuredDurationSeconds > 0) ? configuredDurationSeconds : defaultDuration;

    // Stop any existing timer first
    if (otpCountdown) {
        clearInterval(otpCountdown);
        otpCountdown = null;
    }

    $(timeWrapper).removeClass('d-none');
    $(timer).removeClass('d-none');
    $(param).addClass('d-none');

    var endTime = Date.now() + duration * 1000;

    /**
     * Updates the countdown display every second.
     * Hides the timer and shows the resend link when countdown ends.
     */
    function updateDisplay() {
        var remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        var min = Math.floor(remaining / 60);
        var sec = remaining % 60;
        timerDisplay.text(
            +(min < 10 ? '0' + min : min)
                + ':'
                + (sec < 10 ? '0' + sec : sec)
        );

        if (remaining <= 0) {
            clearInterval(otpCountdown);
            otpCountdown = null;

            $(timeWrapper).addClass('d-none');
            $(timer).addClass('d-none');
            $(param).removeClass('d-none');

            $(param).off('click').on('click', function () {
                startOtpTimer(param, timer, timeWrapper);
            });
        }
    }

    updateDisplay();
    otpCountdown = setInterval(updateDisplay, 1000);
}

/**
 * Updates country selection, sets phone input maxlength, updates country code display, and clears the phone input.
 *
 * @param {string} countryText - The selected country name.
 * @param {string} phoneInputId - Selector for the phone input field.
 * @param {string} countryHiddenId - Selector for the hidden input storing country.
 * @param {string} countryCodeSelector - Selector for the element containing the country code.
 * @param {string} phoneWrapperSelector - Selector for the wrapper that displays the country code.
 * @param {number} phoneLength - Maximum allowed length for the phone input.
 * @param {error1} error1 - Adding d-none to first error message.
 * @param {error2} error2 - Adding d-none to second error message.
 * @param {error3} error3 - Adding d-none to third error message.
 */
function updateCountrySelection(countryText, phoneInputId, countryHiddenId, countryCodeSelector, phoneWrapperSelector, phoneLength, error1, error2, error3) {
    $(countryHiddenId).val(countryText);
    $(phoneInputId).attr('maxlength', phoneLength);
    $(phoneWrapperSelector).find('.selected-value').text($(countryCodeSelector).data('countrycode'));
    $(phoneInputId).val('');
    $('#countryCodeForRegister').val($(countryCodeSelector).data('countrycode'));
    $(error1).addClass('d-none');
    $(error2).addClass('d-none');
    $(error3).addClass('d-none');
    $('.phone-input-wrapper').removeClass('is-invalid');
}

/**
 * Resets the customer title dropdown to a specified value or defaults to the first option.
 *
 * - If a valid `customerTitle` is available, the matching option is selected.
 * - If no title is provided or no match is found, the first dropdown option is selected.
 * - Updates the visible selected value and the hidden input field accordingly.
 * - Safely exits if required DOM elements are missing.
 *
 * @function resetCustomerTitle
 * @returns {void}
 */
function resetCustomerTitle() {
    var customerTitle = '';
    var $nameSection = $('.ckc-customer-title-wrapper');
    if (!$nameSection.length) return;

    var $dropdown = $nameSection.find('.custom-drop-down-section');
    if (!$dropdown.length) return;

    var $options = $dropdown.find('.custom-option-value');
    if (!$options.length) return;

    var $display = $dropdown.find('.selected-value').first();
    var $hiddenInput = $nameSection.find('input[name="customerTitle"]');

    var $targetOption;

    // If customerTitle is passed → select matching option
    if (customerTitle) {
        $targetOption = $options.filter(function () {
            var title = $(this).attr('data-title') || $(this).text().trim();
            return title === customerTitle;
        }).first();
    }

    // If NOT passed or not found → select FIRST <li>
    if (!$targetOption || !$targetOption.length) {
        $targetOption = $options.first();
    }

    var nextTitle = $targetOption.attr('data-title') || $targetOption.text().trim();
    var nextCode = $targetOption.attr('data-code');

    // Reset selection
    $options.removeClass('selected');
    $targetOption.addClass('selected');

    // Update visible text
    if ($display.length) {
        $display.text(nextTitle);
    }

    // Update hidden field
    if ($hiddenInput.length && nextCode) {
        $hiddenInput.val(nextCode);
    }
}

$('body').on('click', '#ckc-registeration-form .title-code-option', function () {
    var code = $(this).attr('data-code');
    $('#ckc-registeration-form .title-code').val(code);
});

$('body').on('click', '#ckc-corporate-registeration-form .title-code-option', function () {
    var code = $(this).attr('data-code');
    $('#ckc-corporate-registeration-form .title-code').val(code);
});

$('body').on('click', '.individual-country-value', function () {
    updateCountrySelection($(this).text(), '#ckc-registration-form-phone', '#individualCountry', $(this), '.phone-input-wrapper', $(this).data('phonelength'), '.register-missing-phone', '.invalid-individual-phone-number', '.ckc-register-customer-exists-phone');
});

$('body').on('click', '.corporate-country-value', function () {
    updateCountrySelection($(this).text(), '#ckc-corporate-registration-form-phone', '#corporateCountry', $(this), '.phone-input-wrapper', $(this).data('phonelength'), '.corporate-register-missing-phone', '.corporate-register-invalid-phone', '.corporate-register-customer-exists-phone');
});

$('body').on('click', '.gender-dropdown-value', function () {
    $('#individual-gender-selected').val($(this).text());
    $('#gender-selected-options').addClass('isvalid');
    $('.register-missing-gender').addClass('d-none');
    $('.individual-drop-styles').removeClass('is-invalid');
});

$('body').on('click', '.corporate-gender-value', function () {
    $('#corporateGenders').val(($(this).text()));
    $('#corporateGender').addClass('isvalid');
    $('.corporate-missing-gender').addClass('d-none');
    $('.co-reg-gender-dropdown').removeClass('is-invalid');
});

$($ckcRegister).on('change', '#ckc-registration-form-dob', function () {
    const dobValue = $(this).val();
    if (dobValue) {
        $('.dob-missing-error-individual').addClass('d-none');
        $('.login-date-picker-wrapper').removeClass('is-invalid');
    }
});

$('.ckc-login-countrycode-drop-down').on('click', '.custom-option-value', function () {
    var $active = $('.custom-option-value.active');
    // remove active from old and add to new
    $active.removeClass('active');
    $(this).addClass('active');
    $('.country-select-wrap').addClass('d-none');
    $('#loginInput').addClass('w-100');
    $('#loginInput').val('');
    $('#loginInput').addClass('w-100 border-left border-1').removeClass('country-code-field');
});

/**
 * appends params to a url
 * @param {string} uri - Original url
 * @param {string} key - Parameters to append
 * @param {string} value - Parameters to append
 * @returns {string} result url with appended parameters
 */
function appendToUrl(uri, key, value) {
    // Create a regex pattern to find the key in the URI
    var re = new RegExp('([?&])' + key + '=.*?(&|$)', 'i');
    var separator = uri.indexOf('?') !== -1 ? '&' : '?';
    // If the key exists, replace its value; otherwise, append the key-value pair
    if (uri.match(re)) {
        return uri.replace(re, '$1' + key + '=' + value + '$2');
    }
    return uri + separator + key + '=' + value;
}

$(document).ready(function () {
    // Open the modal when login trigger is clicked
    $('.loginModalTrigger').on('click', function (e) {
        var $profileModal = $('#profile-menu-modal');

        if ($profileModal.hasClass('show')) {
            $profileModal.modal('hide');
        }

        var $wrap = $('.ckc-login-countrycode-drop-down');
        $wrap.find('.custom-option-value.active, .custom-option-value.selected').removeClass('active selected');
        var $defaultOption = $wrap.find('.custom-option-value[data-id="+91"]');
        $defaultOption.addClass('active selected');
        $wrap.find('.custom-drop-down-login .selected-value').text($defaultOption.data('id')).addClass('active');
        $('#loginInput').addClass('w-100 border-left border-1').removeClass('country-code-field');

        e.preventDefault();
        $('.country-select-wrap').addClass('d-none');
        $('#loginInput').addClass('w-100');
        $('.login-modal-missing-error, .login-modal-customer-exists-error, .login-modal-result, .login-mobile-country-miss-match-error, #register-form-modal, .ckc-password-register-content, .ckc-register-form-content').addClass('d-none');
        $('#loginInput').removeClass('is-invalid');
        window.localStorage.setItem('wishlistPid', '');
    });

    $('#ckc-login-modal').on('hidden.bs.modal', function (e) {
        if (e.target.id !== 'ckc-login-modal') return;
        $('.login-modal-content').removeClass('d-none');
        $('.otp-input-class, #login-email, #login-email-password, #resetPasswordEmail').removeClass('is-invalid');
        $('.verification-modal-content, .email-password-form-content, .login-password-error, .login-email-error, .password-validation-link, .ckc-corporate-register-form-content, .error-otp-message, .invalid-details, .ckc-reset-login-password, .ckc-reset-login-email-password, .ckc-reset-login-password-otp, .ckc-reset-otp-missing-error, .otp-missing-error').addClass('d-none');
        $('#loginInput, .otp-input, .checout-guest-login').val('');
        $('.text-danger').remove();
        $('#loginFormRegisterationSubmit', '#resetPasswordOtp, #ckc-guest-login-checkout, #checkRegisterOrReset').val('');
        const url = new URL(window.location);
        url.searchParams.delete('buynow'); // remove query param
        window.history.replaceState({}, '', url.pathname + url.search);
        localStorage.removeItem('pendingCid');
        localStorage.removeItem('rpplandingpage');
        localStorage.removeItem('getLoyaltyEnrolmentStatus');
        localStorage.removeItem('dyojPdpUrl');
    });

    $('#ckc-guest-login-modal').on('hidden.bs.modal', function () {
        $('.guest-password-validation-link').addClass('d-none');
        $('.proceed-to-checkout').val('');
        $('#guestLoginInput').addClass('w-100').removeClass('country-code-field');
        $('#guestLoginInput').removeClass('is-invalid');
    });

    $('#ckc-login-modal').on('shown.bs.modal', function () {
        const otpInput = $('#otpInput1');

        const tryFocus = () => {
            if (otpInput.is(':visible')) {
                otpInput.focus();
            }
        };

        // If modal has a fade animation, wait for it to finish
        $('#ckc-login-modal .modal-dialog').one('transitionend', tryFocus);
        tryFocus();
        // Load saved credentials if password form is visible
        if ($('.email-password-form-content').is(':visible')) {
            loadRememberMeCredentials();
        }
    });
});

$('#login-modal-form').on('submit', function (e) {
    e.preventDefault();
    $('.login-modal-result, .login-modal-missing-error, .login-modal-customer-exists-error, .login-mobile-country-miss-match-error').addClass('d-none');
    $('#loginInput').removeClass('is-invalid');
    var countryCode = $('.country-select-wrap .selected-value.active').text();
    $('.country-selector-for-individual .selected-value').text().trim();
    $('#selected-country-code').val(countryCode);
    var formData = $(this).serialize();
    var inputValue = $('#loginInput').val();
    var isEmail = /\D/.test(inputValue);
    var isValid = false;
    if (isEmail) {
        isValid = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(inputValue);
    }
    if (!isValid && isEmail) {
        $('.login-modal-result').removeClass('d-none');
        $('.login-modal-missing-error, .login-modal-customer-exists-error').addClass('d-none');
        $('#loginInput').addClass('is-invalid');
        return;
    } if (inputValue.length < 4) {
        $('.login-modal-result, .login-modal-customer-exists-error').addClass('d-none');
        $('.login-modal-missing-error').removeClass('d-none');
        $('#loginInput').addClass('is-invalid');
        return;
    }
    $.ajax({
        url: $(this).attr('action'),
        type: 'POST',
        data: formData,
        success: function (response) {
            if (!response.error) {
                if (response.redirectUrl) {
                    toastMessageHelper.productAddRemoveNotification(response.message);
                    return;
                }
                $('.login-modal-content, .otp-timer').addClass('d-none');
                $('.verification-modal-content, #resend-otp-container').removeClass('d-none');
                startOtpTimer('#resend-otp-container', '.timer', '#otpTimer');
                $('#otpInput1').focus();

                if (isEmail) {
                    $('#formCheck').val(inputValue).attr('name', 'email');
                } else {
                    $('#formCheck').val(inputValue).attr('name', 'phone');
                }
            } else if ((response.email || response.phone) && response.register) {
                $('.login-modal-content').addClass('d-none');
                $('.register-form-content').removeClass('d-none');
                $('.individual-btn').addClass('checked');
                $('.corporate-btn').removeClass('checked');
                $('#loginFormRegisterationSubmit').val(true);
                $('#guestLoginFormRegisterationSubmit').val('');
            } else {
                $('.login-mobile-country-miss-match-error').removeClass('d-none');
                $('#loginInput').addClass('is-invalid');
            }
        }
    });
});

$('.password-validation-link').on('click', function (e) {
    e.preventDefault();
    $('.login-modal-content').addClass('d-none');
    $('.email-password-form-content').removeClass('d-none');
    $('#rememberMe').prop('checked', false);
    $('.login-password').attr('type', 'password');
    $('.toggle-password').find('use').attr('xlink:href', '#password-non-visible-symbol');
    var enteredEmail = $('#loginInput').val();
    var isValid = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(enteredEmail);
    if (isValid) {
        $('#login-email').val(enteredEmail);
        // Only load remembered credentials if the entered email matches the saved one
        var savedEmail = localStorage.getItem('rememberMeEmail');
        if (savedEmail && savedEmail === enteredEmail) {
            loadRememberMeCredentials();
        } else {
            // Clear password field for different email
            $('#login-email-password').val('');
        }
    } else {
        $('#login-email').val('');
        $('#login-email-password').val('');
    }
});

$('#otp-verification-form, #email-password-login-form').on('submit', function (e) {
    e.preventDefault();
    var formId = $(this).attr('id');
    var wishlistpid = window.localStorage.getItem('wishlistPid');
    if (formId === 'email-password-login-form') {
        $('.login-email-error, .login-password-error, .invalid-details, .login-email-pattern-match-error').addClass('d-none');
        $('#login-email, #login-email-password').removeClass('is-invalid');
        var email = $('#login-email').val();
        var password = $('#login-email-password').val();
        var validEmail = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(email);
        if (!email && !password) {
            $('.login-email-error, .login-password-error').removeClass('d-none');
            $('#login-email, #login-email-password').addClass('is-invalid');
            return;
        } if (!email && password) {
            $('.login-email-error').removeClass('d-none');
            $('#login-email').addClass('is-invalid');
            return;
        } if ((!password && email) || (password && email)) {
            if (!validEmail && !password) {
                $('.login-email-pattern-match-error, .login-password-error').removeClass('d-none');
                $('#login-email, #login-email-password').addClass('is-invalid');
                return;
            } if (!password) {
                $('.login-password-error').removeClass('d-none');
                $('#login-email-password').addClass('is-invalid');
                return;
            }
        }
    } else {
        $('.otp-missing-error').addClass('d-none');
        $('.otp-input-class').removeClass('is-invalid');
        let otp = '';
        for (let i = 1; i <= 6; i += 1) {
            otp += $('#otpInput' + i).val();
        }
        $('#otpHidden').val(otp);
        if (!otp) {
            $('.otp-missing-error').removeClass('d-none');
            $('.otp-input-class').addClass('is-invalid');
            return;
        }
    }
    var form = $(this);
    var url = form.attr('action');
    // var isBuynow = $(this).hasClass('buy-now') || $($this).hasClass('add-buy-now');
    var currentUrlParams = new URLSearchParams(window.location.search);
    var buyNowFlow = currentUrlParams.get('buynow') || false;
    var cid = window.localStorage.getItem('pendingCid');
    var rrplanding = window.localStorage.getItem('rpplandingpage');
    var getLoyaltyEnrolmentStatus = window.localStorage.getItem('getLoyaltyEnrolmentStatus');
    var formData = form.serialize();
    formData = rrplanding ? form.serialize() + '&rrplanding=' + encodeURIComponent(rrplanding) : form.serialize();
    formData = getLoyaltyEnrolmentStatus ? form.serialize() + '&getLoyaltyEnrolmentStatus=' + encodeURIComponent(getLoyaltyEnrolmentStatus) : form.serialize();
    if (wishlistpid) {
        formData += '&wishlistpid=' + encodeURIComponent(wishlistpid);
    }
    if (cid) {
        formData += '&cid=' + encodeURIComponent(cid);
    }
    if (rrplanding) {
        formData += '&rrplanding=' + encodeURIComponent(rrplanding);
    }
    if (getLoyaltyEnrolmentStatus) {
        formData += '&getLoyaltyEnrolmentStatus=' + encodeURIComponent(getLoyaltyEnrolmentStatus);
    }
    $.spinner().start();
    $('form.login').trigger('login:submit', e);
    $.ajax({
        url: url,
        type: 'post',
        dataType: 'json',
        data: formData + '&buynow=' + buyNowFlow,
        success: function (data) {
            $.spinner().stop();
            if (data.isImportedCustomer) {
                $('.email-password-login-content .invalid-details').text(data.error).removeClass('d-none');
            } else {
                $('.email-password-login-content .invalid-details').text('Invalid email or password. Please try again');
                if ((data.loginValidationForPhone && !data.loginValidationForPhone.success) || (data.loginValidationForEmail && !data.loginValidationForEmail.success) || (data.error && data.error.length > 0)) {
                    $('.error-otp-message, .invalid-details').removeClass('d-none');
                    $('.otp-input-class').addClass('is-invalid');
                } else {
                    // Save or clear credentials based on remember me checkbox
                    var rememberMeChecked = $('#rememberMe').is(':checked');
                    if (rememberMeChecked) {
                        saveRememberMeCredentials($('#login-email').val(), $('#login-email-password').val());
                    } else {
                        clearRememberMeCredentials();
                    }
                    if (data && data.resJson && data.resJson.mergedProducts) {
                        if (data.cid) {
                            window.open(data.cid, '_blank');
                            localStorage.removeItem('pendingCid');
                            let loginUrl = new URL(window.location.href);
                            loginUrl.searchParams.set('ckcLogin', true);
                            window.location.href = loginUrl.toString();
                            window.onload();
                            return;
                        }
                        if (data.rpp) {
                            window.location.href = data.rpp;
                            localStorage.removeItem('rpplandingpage');
                            return;
                        }
                        if (data.getLoyaltyEnrolmentStatus) {
                            if (data.isLoyaltyProgramEnrolled) {
                                localStorage.removeItem('getLoyaltyEnrolmentStatus');

                                var targetUrl = window.location.href;
                                var urlObj = new URL(targetUrl, window.location.origin);
                                urlObj.searchParams.set('loyaltyLogin', true);
                                window.location.href = urlObj.toString();
                            } else {
                                localStorage.removeItem('getLoyaltyEnrolmentStatus');
                                window.location.href = getLoyaltyEnrolmentStatus;
                            }
                            return;
                        }
                        if (localStorage.getItem('dyojPdpUrl')) {
                            var dyojPdpUrl = localStorage.getItem('dyojPdpUrl');
                            localStorage.removeItem('dyojPdpUrl');
                            window.open(dyojPdpUrl, '_blank');
                            window.location.reload();
                        }
                        // This handles private category access after login
                        var privateRedirectUrl = sessionStorage.getItem('postLoginRedirect');
                        if (privateRedirectUrl) {
                            sessionStorage.removeItem('postLoginRedirect');
                            window.location.href = privateRedirectUrl;
                            return;
                        }

                        if (data.resJson.mergedProducts.mergedLineItemProducts && data.resJson.mergedProducts.mergedLineItemProducts.length > 0) {
                            localStorage.setItem(
                                'mergedLineItemProducts',
                                JSON.stringify(data.resJson.mergedProducts.mergedLineItemProducts || [])
                            );
                        }
                        if (data.resJson.mergedProducts.mergedListItemProducts && data.resJson.mergedProducts.mergedListItemProducts.length > 0) {
                            localStorage.setItem(
                                'mergedListItemProducts',
                                JSON.stringify(data.resJson.mergedProducts.mergedListItemProducts || [])
                            );
                        }
                    }
                    // Check for redirect URL from wishlist click
                    var redirectUrl = $('#ckc-login-modal form').attr('data-redirect');
                    if (redirectUrl) {
                        $('#ckc-login-modal form').removeAttr('data-redirect');
                        window.location.href = redirectUrl;
                        return;
                    }

                    // Handle wishlist redirect
                    if (handleWishlistRedirect()) {
                        return;
                    }

                    let loginUrl = new URL(window.location.href);
                    loginUrl.searchParams.set('ckcLogin', true);
                    if ($('#ckc-login-modal').hasClass('login-from-track-order')) {
                        loginUrl.searchParams.set('ckcTrackOrder', true);
                    }
                    // Handle buy-now flow
                    if (handleBuyNowFlow(loginUrl.toString())) {
                        return;
                    }
                    if ($('.checout-guest-login').val()) {
                        window.location.href = data.redirectUrl;
                    } else {
                        window.location.href = loginUrl.toString();
                    }
                    $('.success-modal-otp').removeClass('d-none');
                }
            }
        },
        error: function (data) {
            if (data && data.responseJSON && data.responseJSON.redirectUrl) {
                window.location.href = data.responseJSON.redirectUrl;
            } else {
                $('form.login').trigger('login:error', data);
                $.spinner().stop();
            }
        }
    });
});

window.onload = function () {
    var params = new URLSearchParams(window.location.search);
    if (params.get('ckcLogin')) {
        if (params.get('ckcTrackOrder')) {
            $('.track-order-footer').first().trigger('click');
            params.delete('ckcTrackOrder');
        } else {
            $('#ckc-success-modal').modal('show');
        }
        if (window.localStorage.getItem('wishlistPid')) {
            toastMessageHelper.showNotification(wishlistTitle, wishlistmsg, 'wishlistfilledredicon');
            window.localStorage.removeItem('wishlistPid');
        }
        var customerFirstName = $('.customerFirstname').val();
        var customerLastName = $('.customerLastName').val() + '!';
        $('.success-verification-title').text('Hello, ' + customerFirstName + ' ' + customerLastName);

        params.delete('ckcLogin');
        var newUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
        window.history.pushState({}, document.title, newUrl);
    } else if (params.get('ckcRegister')) {
        $('#ckc-registeration-success-modal').modal('show');
        if (window.localStorage.getItem('wishlistPid')) {
            toastMessageHelper.showNotification(wishlistTitle, wishlistmsg, 'wishlistfilledredicon');
            window.localStorage.removeItem('wishlistPid');
        }
        params.delete('ckcRegister');
        var finalUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
        window.history.pushState({}, document.title, finalUrl);
    } else if (params.get('buynow')) {
        continuebuynow();
        params.delete('buynow');
        var url = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
        window.history.pushState({}, document.title, url);
    } else if (params.get('isRegister')) {
        params.delete('isRegister');
        $('#ckc-login-modal').modal('show');
        var isNotAutheticated = $('#nonRegisteredText').val();
        if (params.get('isNotAutheticated')) {
            toastMessageHelper.showNotification(isNotAutheticated);
        }
        params.delete('isNotAutheticated');
        var loginUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
        window.history.pushState({}, document.title, loginUrl);
    }

    if (params.get('inventoryCheckFailed')) {
        toastMessageHelper.showNotification(inventoryFailedMessage);
        params.delete('inventoryCheckFailed');
        var inventoryFailedUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
        window.history.pushState({}, document.title, inventoryFailedUrl);
    }
};

/**
 * Resends OTP to the same contact (email/phone) that was used initially
 */
function resendOTP() {
    var formCheck = $('#formCheck');
    var fieldName = formCheck.attr('name');
    var fieldValue = formCheck.val();

    if (!fieldValue) {
        return;
    }

    var resendData = {
        csrf_token: $('#ckc-csrf-token-login-signup').val()
    };

    if (fieldName === 'email') {
        resendData.email = fieldValue;
    } else if (fieldName === 'phone') {
        resendData.phone = fieldValue;
        resendData.countryCode = $('#selected-country-code').val() || $('.country-select-wrap .selected-value.active').text();
    }
    $.ajax({
        url: $('#login-modal-form').attr('action'),
        type: 'POST',
        data: resendData,
        success: function (response) {
            if (!response.error) {
                startOtpTimer('#resend-otp-container', '.timer', '#otpTimer');
                $('.otp-input').val('');
                $('.error-otp-message, .login-mobile-country-miss-match-error').addClass('d-none');
                $('.otp-input-class').removeClass('is-invalid');
            } else {
                $('.login-mobile-country-miss-match-error').removeClass('d-none');
            }
        },
        error: function () {
            $('.login-mobile-country-miss-match-error').removeClass('d-none');
        }
    });
}

$('#ckc-login-modal').on('click', '#resend-otp-container', function (e) {
    e.preventDefault();
    resendOTP();
});

$('.toggle-password').on('click', function (e) {
    e.preventDefault();
    if ($('.login-password').attr('type') === 'password') {
        $('.login-password').attr('type', 'string');
        $(this).find('use').attr('xlink:href', '#password-visible-icon');
    } else {
        $('.login-password').attr('type', 'password');
        $(this).find('use').attr('xlink:href', '#password-non-visible-symbol');
    }
});

$('.login-modal-register-links').on('click', function (e) {
    e.preventDefault();
    $('.login-modal-content').addClass('d-none');
    $('.register-form-content').removeClass('d-none');
    $('.individual-btn').addClass('checked', true);
    $('.corporate-btn').removeClass('checked', false);
    $('#loginFormRegisterationSubmit, #guestLoginFormRegisterationSubmit').val('');
});

/** Handles registration by validating email or assigning phone/country fields.
 * @param {Object} p - Params with element IDs/classes.
 * @param {string} p.emailFieldId, p.phoneFieldId, p.countryWrapperClass, p.countryDropSectionClass, p.countryInputId
 * @returns {void}
 */
function handleRegistration({
    loginInputValue, submitBtn, inputWrapper, emailFieldId, phoneFieldId, countryWrapperClass, countryDropSectionClass, countryInputId
}) {
    const loginValue = $(loginInputValue).val();
    const validEmail = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(loginValue);
    const isSubmitClicked = $(submitBtn).val();

    if (validEmail && isSubmitClicked) {
        $(`#${emailFieldId}`).val(loginValue);
    } else if (isSubmitClicked) {
        const selectedCountry = $(inputWrapper).find('.custom-drop-down-login .selected-value.active').text().trim();
        $(`.${countryWrapperClass}`).find('.selected-value.active').text(selectedCountry);

        const $selectedOption = $(`.${countryDropSectionClass} .custom-option-value[data-countrycode="${selectedCountry}"]`);
        const country = $selectedOption.data('id');
        const mobileMaxLength = $selectedOption.data('phonelength');

        $(`.${countryDropSectionClass}`).closest(`.${countryDropSectionClass}`).find('.selected-value').text(country);
        $(`.${countryDropSectionClass} .custom-option-value`).removeClass('selected');
        $selectedOption.addClass('selected');

        $(`#${phoneFieldId}`).val(loginValue).attr('maxlength', mobileMaxLength);
        $(`#${countryInputId}`).val(country);
    }
}

$('.register-form-next').on('click', function (e) {
    e.preventDefault();
    var selected = $('.individual-btn').hasClass('checked');
    if (selected) {
        $.ajax({
            url: $(this).data('individual'),
            type: 'GET',
            success: function (response) {
                $($ckcRegister).html(response);
                $('.register-form-content').addClass('d-none');
                $($ckcRegister).removeClass('d-none');
                if ($('#guestLoginFormRegisterationSubmit').val()) {
                    handleRegistration({
                        loginInputValue: '#guestLoginInput', submitBtn: '#guestLoginFormRegisterationSubmit', inputWrapper: '.guest-login-input-wrapper', emailFieldId: 'ckc-registration-form-email', phoneFieldId: 'ckc-registration-form-phone', countryWrapperClass: 'ckc-individual-country-select-wrapper', countryDropSectionClass: 'ckc-individual-country-drop-section', countryInputId: 'individualCountry'
                    });
                } else {
                    handleRegistration({
                        loginInputValue: '#loginInput', submitBtn: '#loginFormRegisterationSubmit', inputWrapper: '.login-modal-field', emailFieldId: 'ckc-registration-form-email', phoneFieldId: 'ckc-registration-form-phone', countryWrapperClass: 'ckc-individual-country-select-wrapper', countryDropSectionClass: 'ckc-individual-country-drop-section', countryInputId: 'individualCountry'
                    });
                }
            }
        });
    } else {
        $.ajax({
            url: $(this).data('corporate'),
            type: 'GET',
            success: function (response) {
                $('.register-form-content').addClass('d-none');
                $($ckcCorporate).removeClass('d-none').html(response);
            }
        });
    }
});

/**
 * Validates registration form fields for both individual and corporate users.
 * Displays or hides error messages based on validation results.
 *
 * @param {string} registerFormFname - The entered first name value from the registration form.
 * @param {string} missingfname - Selector for the "missing first name" error message element.
 * @param {string} registerFormlname - The entered last name value from the registration form.
 * @param {string} missinglname - Selector for the "missing last name" error message element.
 * @param {string} registerFormEmail - The entered email address value from the registration form.
 * @param {string} missingEmail - Selector for the "missing email" error message element.
 * @param {string} emailFormat - Selector for the "invalid email format" error message element.
 * @param {string} registerFormPhone - The entered phone number value from the registration form.
 * @param {string} missingPhone - Selector for the "missing phone number" error message element.
 * @param {string} invalidPhone - Selector for the "invalid phone number" error message element.
 * @param {string} phnMaxlength - Selector for the phone number input element (used to compare length with maxlength attribute).
 * @param {string|HTMLElement|jQuery} gendererrormessage - Selector or element for the gender error message.
 * @param {string|null} genderOptions - Selected gender value (null/empty if not chosen).
 * @returns {boolean} Returns `true` if validation fails (form is invalid), otherwise `false`.
 *
 * */
function validationCheck(registerFormFname, missingfname, registerFormlname, missinglname, registerFormEmail, missingEmail, emailFormat, registerFormPhone, missingPhone, invalidPhone, phnMaxlength, gendererrormessage, genderOptions) {
    var isInvalid = false;
    $('.ckc-register-customer-exists-email, .invalid-individual-phone-number, .ckc-register-customer-exists-phone, .individual-register-form-email-error').addClass('d-none');
    $('.corporate-register-form-email-error, .ckc-register-customer-exists-phone, .corporate-register-gstn-failed, .corporate-register-customer-exists-email, .corporate-register-invalid-phone').addClass('d-none');
    if (registerFormFname === '') {
        $(missingfname).removeClass('d-none');
        $('.ckc-reg-first-name-group, .ckc-corporate-reg-first-name-group').addClass('error-msg');
        isInvalid = true;
    } else {
        $(missingfname).addClass('d-none');
        $('.ckc-customer-title-wrapper .custom-drop-down-section').removeClass('is-invalid');
    }
    if (registerFormlname === '') {
        $(missinglname).removeClass('d-none');
        $('#ckc-registration-form-lname, #ckc-corporate-registration-form-lname').addClass('is-invalid');
        isInvalid = true;
    } else {
        $(missinglname).addClass('d-none');
    }
    if (registerFormEmail === '') {
        $(missingEmail).removeClass('d-none');
        $('#ckc-registration-form-email, #ckc-corporation-registration-form-email').addClass('is-invalid');
        isInvalid = true;
    } else {
        const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
        $(missingEmail).addClass('d-none');
        if (!emailRegex.test(registerFormEmail)) {
            $(emailFormat).removeClass('d-none');
            $('#ckc-registration-form-email, #ckc-corporation-registration-form-email').addClass('is-invalid');
            isInvalid = true;
        } else {
            $(emailFormat).addClass('d-none');
        }
    }
    if (registerFormPhone === '') {
        $(missingPhone).removeClass('d-none');
        $('.phone-input-wrapper').addClass('is-invalid');
        isInvalid = true;
    } else {
        if (parseInt($(phnMaxlength).attr('maxlength'), 10) !== registerFormPhone.length) {
            $(invalidPhone).removeClass('d-none');
            $('.phone-input-wrapper').addClass('is-invalid');
            isInvalid = true;
        } else {
            $(invalidPhone).addClass('d-none');
        }
        $(missingPhone).addClass('d-none');
    }
    if (!genderOptions) {
        $(gendererrormessage).removeClass('d-none');
        $('.individual-drop-styles, .co-reg-gender-dropdown').addClass('is-invalid');
        isInvalid = true;
    } else {
        $(gendererrormessage).addClass('d-none');
    }

    if (isInvalid) {
        return true;
    }

    return false;
}
/**
 * Form Validation for regestration corporate gst
 * removing d-none to show errors.
 *
 * @returns {Object} Returns registerationFormValidations Object
*/
function validateGstandCompany() {
    const registerFormCompany = $('#ckc-corporate-registration-form-companyname').val();
    const gstNumber = $('#ckc-corporate-registration-form-gstnnumber').val();
    var isInvalid = false;
    if (!gstNumber) {
        $('.corporate-register-missing-gstnumber').removeClass('d-none');
        $('#ckc-corporate-registration-form-gstnnumber').addClass('is-invalid');
        isInvalid = true;
    } else {
        $('.corporate-register-missing-gstnumber').addClass('d-none');
    }
    if (!registerFormCompany) {
        $('.corporate-register-missing-companyname').removeClass('d-none');
        $('#ckc-corporate-registration-form-companyname').addClass('is-invalid');
        isInvalid = true;
    } else {
        $('.corporate-register-missing-companyname').addClass('d-none');
    }

    if (isInvalid) {
        return true;
    }
    return false;
}

/**
 * Validates whether the date of birth field is filled.
 * Displays an error message if the DOB input is empty.
 * @returns {boolean} True if validation fails, otherwise false.
 */
function validationDob() {
    if (!$('#ckc-registration-form-dob').val()) {
        $('.dob-missing-error-individual').removeClass('d-none');
        $('.login-date-picker-wrapper').addClass('is-invalid');
        return true;
    }
    return false;
}

$($ckcRegister).on('submit', '#ckc-registeration-form', function (e) {
    e.preventDefault();
    const registerFormFname = $('#ckc-registration-form-fname').val();
    const registerFormlname = $('#ckc-registration-form-lname').val();
    const registerFormEmail = $('#ckc-registration-form-email').val();
    const registerFormPhone = $('#ckc-registration-form-phone').val();
    const genderOptions = $('#gender-selected-options').hasClass('isvalid');
    const missingfname = '.register-missing-fname';
    const missinglname = '.register-missing-lname';
    const missingEmail = '.register-missing-email';
    const emailFormat = '.individual-register-form-email-error';
    const missingPhone = '.register-missing-phone';
    const invalidPhone = '.invalid-individual-phone-number';
    const phnMaxlength = '#ckc-registration-form-phone';
    const gendererrormessage = '.register-missing-gender';
    var wishlistpid = window.localStorage.getItem('wishlistPid');
    var form = $(this);
    var registerFormValidCheck = validationCheck(registerFormFname, missingfname, registerFormlname, missinglname, registerFormEmail, missingEmail, emailFormat, registerFormPhone, missingPhone, invalidPhone, phnMaxlength, gendererrormessage, genderOptions);
    var checkDob = validationDob();
    var formdata = wishlistpid ? form.serialize() + '&wishlistPid=' + encodeURIComponent(wishlistpid) : form.serialize();
    if (!registerFormValidCheck && !checkDob) {
        var csrf = $('#ckc-csrf-token-login-signup').val();
        $('#ckc-register-form').val(csrf);
        var actionURL = $(this).attr('action');
        var formData = formdata;
        $.ajax({
            url: actionURL,
            type: 'post',
            data: formData,
            success: function (response) {
                if (response && response.error) {
                    if (response.email && response.phone) {
                        $('.ckc-register-customer-exists-email, .ckc-register-customer-exists-phone').removeClass('d-none');
                        $('#ckc-registration-form-email, .phone-input-wrapper').addClass('is-invalid');
                    } else if (response.email) {
                        $('.ckc-register-customer-exists-email').removeClass('d-none');
                        $('#ckc-registration-form-email').addClass('is-invalid');
                    } else {
                        $('.ckc-register-customer-exists-phone').removeClass('d-none');
                        $('.phone-input-wrapper').addClass('is-invalid');
                    }
                } else {
                    $($ckcRegister).addClass('d-none');
                    $('.ckc-password-register-content').removeClass('d-none').html(response);
                }
            },
            error: function (error) {
                window.location.href = error.responseJSON.redirectUrl;
            }
        });
    }
});

/**
 * Validates password and confirm password fields.
 * Checks for empty fields, mismatch, and password strength (8–15 chars, upper, lower, digit, special char).
 * Toggles related error message elements based on validation results.
 * @returns {boolean} True if invalid, otherwise false.
 */
function passwordValidation() {
    const password = $('#ckc-registration-form-password').val();
    const confirmPassword = $('#ckc-registration-form-password-confirm').val();
    const checkBox = $('#terms-checkbox').prop('checked');
    $('.register-password-missing, .register-confirm-password-missing, .register-confirm-password-match-check, .register-password-constrains, .register-password-check-box, .register-confirm-password-constrains').addClass('d-none');
    var isInvalid = false;

    if (!password) {
        $('.register-password-missing').removeClass('d-none');
        $('#ckc-registration-form-password').addClass('is-invalid');
        isInvalid = true;
    }

    if (!confirmPassword) {
        $('.register-confirm-password-missing').removeClass('d-none');
        $('#ckc-registration-form-password-confirm').addClass('is-invalid');
        isInvalid = true;
    }

    if (password && confirmPassword && password !== confirmPassword) {
        $('.register-confirm-password-match-check').removeClass('d-none');
        isInvalid = true;
        return isInvalid;
    }

    if (password && confirmPassword && password === confirmPassword) {
        var regExp = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{8,15}$/;
        if (!regExp.test(password)) {
            $('.register-password-constrains').removeClass('d-none');
            $('.register-confirm-password-constrains').removeClass('d-none');
            isInvalid = true;
            return isInvalid;
        }
    }

    if (!checkBox) {
        $('.register-password-check-box').removeClass('d-none');
        isInvalid = true;
    }
    return isInvalid;
}

$('.ckc-password-register-content').on('submit', '#ckc-registeration-password-form', function (e) {
    e.preventDefault();
    var passwordValidationCheck = passwordValidation();
    var countryCode;
    if (!passwordValidationCheck) {
        $('.ckc-password-register-content').addClass('d-none');
        $('.ckc-reset-login-password-otp').removeClass('d-none');
        startOtpTimer('#reset-otp-container', '.reset-password-timer', '#otpTimerReset');
        $('#resetOtpInput1').focus();
        $('#ckc-password-update').val($('#ckc-registration-form-password').val());
        $('#resetPasswordOtp').val(true);
        let mobileCode = '#countryCodeForRegister';
        let customerTitleInput = '#customerTitleForRegister';
        var titleValue;
        if ($('.corporate-btn').hasClass('checked')) {
            countryCode = $('#ckc-corporate-registration-form-phone').closest('.phone-input-wrapper').find('.selected-value.active').text();
            $(mobileCode).val(countryCode);
            var $corporateTitle = $('#ckc-corporate-registeration-form .title-code');
            titleValue = $corporateTitle.val();
        } else {
            countryCode = $('#ckc-registration-form-phone').closest('.phone-input-wrapper').find('.selected-value.active').text();
            $(mobileCode).val(countryCode);
            var $individualTitle = $('#ckc-registeration-form .title-code');
            titleValue = $individualTitle.val();
        }
        $(customerTitleInput).val(titleValue);
        var csrf = $('#ckc-csrf-token-login-signup').val();
        $('#csrf-password-token').val(csrf);
        resetCustomerTitle();
    }
});

$($ckcCorporate).on('submit', '#ckc-corporate-registeration-form', function (e) {
    e.preventDefault();
    const registerFormFname = $('#ckc-corporate-registration-form-fname').val();
    const registerFormlname = $('#ckc-corporate-registration-form-lname').val();
    const registerFormEmail = $('#ckc-corporation-registration-form-email').val();
    const registerFormPhone = $('#ckc-corporate-registration-form-phone').val();
    const genderOptions = $('#corporateGender').hasClass('isvalid');
    const missingfname = '.corporate-register-missing-fname';
    const missinglname = '.corporate-register-missing-lname';
    const missingEmail = '.corporate-register-missing-email';
    const emailFormat = '.corporate-register-form-email-error';
    const missingPhone = '.corporate-register-missing-phone';
    const invalidPhone = '.corporate-register-invalid-phone';
    const phnMaxlength = '#ckc-corporate-registration-form-phone';
    const gendererrormessage = '.corporate-missing-gender';
    var registerFormValidCheck = validationCheck(registerFormFname, missingfname, registerFormlname, missinglname, registerFormEmail, missingEmail, emailFormat, registerFormPhone, missingPhone, invalidPhone, phnMaxlength, gendererrormessage, genderOptions);
    var gstCheck = validateGstandCompany();
    var form = $(this);
    var wishlistpid = window.localStorage.getItem('wishlistPid');
    var formdata = wishlistpid ? form.serialize() + '&wishlistpid=' + encodeURIComponent(wishlistpid) : form.serialize();
    if (!registerFormValidCheck && !gstCheck) {
        let customerExistError = '.corporate-register-customer-exists-email';
        let phoneExistError = '.corporate-register-customer-exists-phone';
        var csrf = $('#ckc-csrf-token-login-signup').val();
        $('#csrf-corporate-token').val(csrf);
        var actionURL = $(this).attr('action');
        var formData = formdata;
        $.ajax({
            url: actionURL,
            type: 'post',
            data: formData,
            success: function (response) {
                if (response && response.error) {
                    if (response.email && response.phone) {
                        $(customerExistError).removeClass('d-none');
                        $(phoneExistError).removeClass('d-none');
                        $('#ckc-corporation-registration-form-email, #phone-input-wrapper').addClass('is-invalid');
                    } else if (response.email) {
                        $(customerExistError).removeClass('d-none');
                        $('#ckc-corporation-registration-form-email').addClass('is-invalid');
                    } else if (response.phone) {
                        $(phoneExistError).removeClass('d-none');
                        $('#phone-input-wrapper').addClass('is-invalid');
                    } else {
                        $('.corporate-register-gstn-failed').removeClass('d-none');
                        $('#ckc-corporate-registration-form-gstnnumber').addClass('is-invalid');
                    }
                } else {
                    $($ckcCorporate).addClass('d-none');
                    $('.ckc-password-register-content').removeClass('d-none').html(response);
                }
            },
            error: function () {
                // console.log(error, '----------on reg fail');
            }
        });
    }
});

$('.individual-btn').on('click', function () {
    $('.individual-btn').addClass('checked', true);
    $('.corporate-btn').removeClass('checked', false);
});

$('.corporate-btn').on('click', function () {
    $('.corporate-btn').addClass('checked');
    $('.individual-btn').removeClass('checked');
});

$('.ckc-password-register-content').on('click', '.ckc-form-registration-back-button', function () {
    $('.ckc-password-register-content').addClass('d-none');
    if ($('.individual-btn').hasClass('checked')) {
        $($ckcRegister).removeClass('d-none');
    } else {
        $($ckcCorporate).removeClass('d-none');
    }
});

$('.ckc-sign-in').on('click', function (e) {
    e.preventDefault();
    $('.register-form-content, .country-select-wrap, .login-mobile-country-miss-match-error, .login-modal-customer-exists-error, .login-modal-missing-error').addClass('d-none');
    $('.login-modal-content').removeClass('d-none');
    $('.password-validation-link').addClass('d-none');
    $('#loginInput').val('');
    var $input = $('#loginInput');
    $input.addClass('w-100').removeClass('country-code-field');
});

$('.skip-for-now').on('click', function () {
    $('#ckc-login-modal').modal('hide');
});

$('.ckc-corporate-register-form-content, .ckc-register-form-content').on('click', '.go-back-a-btn', function (e) {
    e.preventDefault();
    if ($('.individual-btn').hasClass('checked')) {
        $($ckcRegister).addClass('d-none');
    } else {
        $($ckcCorporate).addClass('d-none');
    }
    $('.register-form-content').removeClass('d-none');
});

$('.ckc-password-register-content').on('click', '.confirm-password-toggle', function () {
    if ($('#ckc-registration-form-password-confirm').attr('type') === 'password') {
        $('#ckc-registration-form-password-confirm').attr('type', 'string');
        $(this).find('use').attr('xlink:href', '#password-visible-icon');
    } else {
        $('#ckc-registration-form-password-confirm').attr('type', 'password');
        $(this).find('use').attr('xlink:href', '#password-non-visible-symbol');
    }
});

$($ckcRegister).on('click', '#ckc-registration-form-dob, .date-picker-icon', function (e) {
    e.preventDefault();
    var $dateInput = $('.register-form-date-input');

    if ($dateInput.length && !$dateInput.data('datepicker')) { // initialize once
        $.fn.datepicker.dates.en.daysMin = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        $dateInput.datepicker({
            format: 'dd/mm/yyyy',
            language: 'en',
            autoclose: true,
            todayHighlight: false,
            endDate: new Date(),
            weekStart: 1,
            container: '.date-picker-dob',
            maxViewMode: 2
        });

        $dateInput.on('show', function () {
            $('.table-condensed .prev').text('');
            $('.table-condensed .next').text('');
        });
    }

    $dateInput.datepicker('show');
});

$('.ckc-password-register-content').on('input', '#ckc-registration-form-password', function () {
    var password = $(this).val();
    var rules = {
        length: password.length >= 8 && password.length <= 15,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /[0-9]/.test(password),
        special: /[!@#$%^&*(),.?":{}|<>]/.test(password)
    };

    $.each(rules, function (key, isValid) {
        var $criteria = $('.password-criteria[data-criteria="' + key + '"]');
        var $icon = $criteria.find('use');

        if (isValid) {
            $icon.attr('xlink:href', '#success-svg-icon');
            $criteria.addClass('valid').removeClass('invalid');
        } else {
            $icon.attr('xlink:href', '#error-svg-icon');
            $criteria.addClass('invalid').removeClass('valid');
        }
    });
});

$('.ckc-password-register-content').on('click', '.ckc-password-toggle', function () {
    if ($('#ckc-registration-form-password').attr('type') === 'password') {
        $('#ckc-registration-form-password').attr('type', 'string');
        $(this).find('use').attr('xlink:href', '#password-visible-icon');
    } else {
        $('#ckc-registration-form-password').attr('type', 'password');
        $(this).find('use').attr('xlink:href', '#password-non-visible-symbol');
    }
});

$('.email-forgot-password').on('click', function (e) {
    e.preventDefault();
    $('.email-password-form-content').addClass('d-none');
    $('.ckc-reset-login-password').removeClass('d-none');
    $('.login-modal-missing-email-error, .login-modal-customer-doesnot-exists-error').addClass('d-none');
    var isValid = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test($('#login-email').val());
    if (isValid) {
        $('#resetPasswordEmail').val($('#login-email').val());
    } else {
        $('#resetPasswordEmail').val('');
    }
});

$('#reset-email-modal-form').on('submit', function (e) {
    e.preventDefault();
    var actionURL = $(this).attr('action');
    var formData = $(this).serialize();
    const email = $('#resetPasswordEmail').val();
    $('.reset-email-format-error, .reset-missing-email-error, .reset-customer-doesnot-exists-error').addClass('d-none');
    $('#resetPasswordEmail').removeClass('is-invalid');
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (emailRegex.test(email)) {
        $.ajax({
            url: actionURL,
            type: 'post',
            data: formData,
            success: function (response) {
                if (response.error) {
                    $('.reset-customer-doesnot-exists-error').removeClass('d-none');
                    $('#resetPasswordEmail').addClass('is-invalid');
                } else {
                    $('.ckc-reset-login-password, .reset-error-otp-message').addClass('d-none');
                    $('.ckc-reset-login-password-otp').removeClass('d-none');
                    startOtpTimer('#reset-otp-container', '.reset-password-timer', '#otpTimerReset');
                    $('#resetOtpInput1').focus();
                    $('#checkRegisterOrReset').val(true);
                }
            }
        });
    } else if (!email) {
        $('.reset-missing-email-error').removeClass('d-none');
        $('#resetPasswordEmail').addClass('is-invalid');
    } else {
        $('.reset-email-format-error').removeClass('d-none');
        $('#resetPasswordEmail').addClass('is-invalid');
    }
});

$('#reset-password-otp-verification-form').on('submit', function (e) {
    e.preventDefault();
    $('.ckc-reset-otp-missing-error, .reset-error-otp-message').addClass('d-none');
    var actionURL = $(this).attr('action');
    let otp = '';
    for (let i = 1; i <= 6; i += 1) {
        otp += $('#resetOtpInput' + i).val();
    }
    if (!otp) {
        $('.ckc-reset-otp-missing-error').removeClass('d-none');
        return;
    }
    var formData;
    $('#resetOtpHidden').val(otp);
    if ($('#resetPasswordOtp').val()) {
        var selected = $('.individual-btn').hasClass('checked');
        if (selected) {
            actionURL = $('.register-check-individual-corporate').data('individual-action');
        } else {
            actionURL = $('.register-check-individual-corporate').data('corporate-action');
        }
        var currentUrlParams = new URLSearchParams(window.location.search);
        var buyNowFlow = currentUrlParams.get('buynow') || false;
        formData = $(this).serialize();
        var wishlistpid = window.localStorage.getItem('wishlistPid');
        formData = wishlistpid ? $(this).serialize() + '&wishlistpid=' + encodeURIComponent(wishlistpid) : $(this).serialize();
        var cid = window.localStorage.getItem('pendingCid');
        if (cid) {
            formData += '&cid=' + encodeURIComponent(cid);
        }
        $.ajax({
            url: actionURL,
            type: 'post',
            data: formData + '&buynow=' + buyNowFlow,
            success: function (response) {
                if (!response.error) {
                    // Check for redirect URL from wishlist click
                    var redirectUrl = $('#ckc-login-modal form').attr('data-redirect');
                    if (redirectUrl) {
                        $('#ckc-login-modal form').removeAttr('data-redirect');
                        window.location.href = redirectUrl;
                        return;
                    }

                    // Handle wishlist redirect
                    if (handleWishlistRedirect()) {
                        return;
                    }
                    // This handles private category access after registration
                    var privateRedirectUrl = sessionStorage.getItem('postLoginRedirect');
                    if (privateRedirectUrl) {
                        sessionStorage.removeItem('postLoginRedirect');
                        window.location.href = privateRedirectUrl;
                        return;
                    }

                    let loginUrl = new URL(window.location.href);
                    loginUrl.searchParams.set('ckcRegister', true);
                    // Handle buy-now flow
                    if (handleBuyNowFlow(loginUrl.toString())) {
                        return;
                    }
                    if ($('.checout-guest-login').val()) {
                        window.location.href = response.redirectUrl;
                    } else {
                        window.location.href = loginUrl.toString();
                    }
                    if (response.cid) {
                        window.open(response.cid, '_blank');
                        localStorage.removeItem('pendingCid');
                        loginUrl.searchParams.set('ckcLogin', true);
                        window.location.href = loginUrl.toString();
                        window.onload();
                        return;
                    }
                    if (localStorage.getItem('dyojPdpUrl')) {
                        var dyojPdpUrl = localStorage.getItem('dyojPdpUrl');
                        localStorage.removeItem('dyojPdpUrl');
                        window.open(dyojPdpUrl, '_blank');
                        window.location.reload();
                    }
                    $('.success-modal-otp').removeClass('d-none');
                } else {
                    $('.reset-error-otp-message').removeClass('d-none');
                }
            },
            error: function (error) {
                if (error.responseJSON.redirectUrl) {
                    window.location.href = error.responseJSON.redirectUrl;
                }
            }
        });
    } else {
        $('#email-for-reset').val($('#resetPasswordEmail').val());
        formData = $(this).serialize();
        $.ajax({
            url: actionURL,
            type: 'post',
            data: formData,
            success: function (response) {
                if (response.error) {
                    $('.reset-error-otp-message').removeClass('d-none');
                } else {
                    $('.ckc-reset-login-password-otp').addClass('d-none');
                    $('.ckc-reset-login-email-password').removeClass('d-none').html(response.html);
                }
            }
        });
    }
});

$('.ckc-reset-login-email-password').on('input', '#ckc-reset-form-password', function () {
    var password = $(this).val();
    var rules = {
        length: password.length >= 8 && password.length <= 15,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /[0-9]/.test(password),
        special: /[!@#$%^&*(),.?":{}|<>]/.test(password)
    };

    $.each(rules, function (key, isValid) {
        var $criteria = $('.reset-password-criteria[data-criteria="' + key + '"]');
        var $icon = $criteria.find('use');

        if (isValid) {
            $icon.attr('xlink:href', '#success-svg-icon');
            $criteria.addClass('valid').removeClass('invalid');
        } else {
            $icon.attr('xlink:href', '#error-svg-icon');
            $criteria.addClass('invalid').removeClass('valid');
        }
    });
});

/**
 * Validates the "Forgot Password" form fields.
 * Checks for empty, mismatched, or weak passwords and shows corresponding errors.
 * @function passwordValidationForgot
 * @returns {boolean} True if validation fails, otherwise false.
 */
function passwordValidationForgot() {
    const password = $('#ckc-reset-form-password').val();
    const confirmPassword = $('#ckc-reset-form-password-confirm').val();
    $('.reset-password-missing, .reset-confirm-password-missing, .reset-password-constrains, .reset-password-match-check').addClass('d-none');
    var isInvalid = false;

    if (!password) {
        $('.reset-password-missing').removeClass('d-none');
        isInvalid = true;
    }

    if (!confirmPassword) {
        $('.reset-confirm-password-missing').removeClass('d-none');
        isInvalid = true;
    }

    if (password && confirmPassword && password !== confirmPassword) {
        $('.reset-password-match-check').removeClass('d-none');
        isInvalid = true;
        return isInvalid;
    }

    if (password && confirmPassword) {
        var regExp = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{8,15}$/;
        if (!regExp.test(password)) {
            $('.reset-password-constrains').removeClass('d-none');
            isInvalid = true;
            return isInvalid;
        }
    }
    return isInvalid;
}

$('.ckc-reset-login-email-password').on('submit', '#ckc-reset-password-form', function (e) {
    e.preventDefault();
    var validation = passwordValidationForgot();
    if (!validation) {
        var actionURL = $(this).attr('action');
        $('#passwordResetEmail').val($('#email-for-reset').val());
        var formData = $(this).serialize();
        $.ajax({
            url: actionURL,
            type: 'post',
            data: formData,
            success: function (response) {
                if (response.error) {
                    $('.reset-password-failed').removeClass('d-none');
                } else {
                    $('#ckc-login-modal').modal('hide');
                    $('#ckc-reset-password-success-modal').modal('show');
                }
            }
        });
    }
});

$('.ckc-reset-login-email-password').on('click', '.ckc-password-toggle', function () {
    if ($('#ckc-reset-form-password').attr('type') === 'password') {
        $('#ckc-reset-form-password').attr('type', 'string');
        $(this).find('use').attr('xlink:href', '#password-visible-icon');
    } else {
        $('#ckc-reset-form-password').attr('type', 'password');
        $(this).find('use').attr('xlink:href', '#password-non-visible-symbol');
    }
});

$('.ckc-reset-login-email-password').on('click', '.ckc-confirm-password-toggle', function () {
    if ($('#ckc-reset-form-password-confirm').attr('type') === 'password') {
        $('#ckc-reset-form-password-confirm').attr('type', 'string');
        $(this).find('use').attr('xlink:href', '#password-visible-icon');
    } else {
        $('#ckc-reset-form-password-confirm').attr('type', 'password');
        $(this).find('use').attr('xlink:href', '#password-non-visible-symbol');
    }
});

$('.login-sucess-reset-login-button').on('click', function (e) {
    e.preventDefault();
    $('#ckc-reset-password-success-modal').modal('hide');
    $('#ckc-login-modal').modal('show');
});

$('.promo-btn-signup').on('click', function (e) {
    e.preventDefault();
    $('#ckc-login-modal').modal('show');
    $('.login-modal-content, .ckc-register-form-content, .register-form-content, .ckc-password-register-content, .ckc-corporate-register-form-content, .ckc-reset-login-password, .ckc-reset-login-password-otp, .ckc-reset-login-email-password').addClass('d-none');
    $('.register-form-content').removeClass('d-none');
    $('.individual-btn').addClass('checked');
    $('.corporate-btn').removeClass('checked');
});

$('#guestLoginInput').on('input', function () {
    var $guestInput = $('#guestLoginInput');
    var inputValue = $guestInput.val();
    var cleanValue = $(this).val().replace(/[^a-zA-Z0-9@.]/g, '');
    $('.login-modal-result, .login-modal-missing-error, .login-modal-customer-exists-error, .login-mobile-country-miss-match-error').addClass('d-none');
    $('#guestLoginInput').removeClass('is-invalid');
    $(this).val(cleanValue);
    if (inputValue.length >= 4) {
        if (/\D/.test(inputValue)) {
            $guestInput.attr('name', 'email');
            $('.guest-country-select-wrap').addClass('d-none');
            $guestInput.addClass('w-100');
            $guestInput.removeClass('country-code-field');
            $('.guest-password-validation-link').removeClass('d-none');
        } else {
            $guestInput.attr('name', 'phone');
            $('.password-validation-link').addClass('d-none');
            $('.guest-country-select-wrap').removeClass('d-none');
            $guestInput.removeClass('w-100');
            $guestInput.addClass('country-code-field');
            $guestInput.addClass('w-75');
        }
    } else {
        $guestInput.addClass('w-100');
        $('.guest-country-select-wrap, .guest-password-validation-link').addClass('d-none');
        $guestInput.removeClass('country-code-field');
    }
});

$('#guest-login-form').on('submit', function (e) {
    e.preventDefault();
    $('.login-modal-result, .login-modal-missing-error, .login-modal-customer-exists-error, .login-mobile-country-miss-match-error').addClass('d-none');
    $('#guestLoginInput').removeClass('is-invalid');
    var guestCountryCode = $('.guest-country-select-wrap .selected-value.active').text();
    $('#guest-selected-country-code').val(guestCountryCode);
    var guestLoginData = $(this).serialize();
    var guestInputValue = $('#guestLoginInput').val();
    var guestEmail = /\D/.test(guestInputValue);
    var guestEmailValid = false;
    if (guestEmail) {
        guestEmailValid = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(guestInputValue);
    }
    if (!guestEmailValid && guestEmail) {
        $('.login-modal-result').removeClass('d-none');
        $('.login-modal-missing-error, .login-modal-customer-exists-error').addClass('d-none');
        $('#guestLoginInput').addClass('is-invalid');
        return;
    } if (guestInputValue.length < 4) {
        $('.login-modal-result, .login-modal-customer-exists-error').addClass('d-none');
        $('.login-modal-missing-error').removeClass('d-none');
        $('#guestLoginInput').addClass('is-invalid');
        return;
    }
    $.ajax({
        url: $(this).attr('action'),
        type: 'POST',
        data: guestLoginData,
        success: function (response) {
            if (!response.error) {
                if (!$('.proceed-to-checkout').val()) {
                    const appendedUrl = appendToUrl(window.location.href, 'buynow', true);
                    window.history.pushState({ segmentVal: '#buynow' }, '', appendedUrl);
                } else {
                    $('.checout-guest-login').val(true);
                }
                $('#ckc-guest-login-modal').modal('hide');
                $('#ckc-login-modal').modal('show');
                $('#ckc-guest-login-checkout').val(true);
                $('.login-modal-content, .ckc-register-form-content, .register-form-content, .ckc-password-register-content, .ckc-corporate-register-form-content, .ckc-reset-login-password, .ckc-reset-login-password-otp, .ckc-reset-login-email-password').addClass('d-none');
                $('.login-modal-content, .otp-timer').addClass('d-none');
                $('.verification-modal-content, #resend-otp-container').removeClass('d-none');
                startOtpTimer('#resend-otp-container', '.timer', '#otpTimer');

                // Store contact info for resend functionality - use what user actually entered
                if (guestEmail) {
                    $('#formCheck').val(guestInputValue).attr('name', 'email');
                } else {
                    $('#formCheck').val(guestInputValue).attr('name', 'phone');
                }
            } else if ((response.email || response.phone) && response.register) {
                if (!$('.proceed-to-checkout').val()) {
                    const appendedUrl = appendToUrl(window.location.href, 'buynow', true);
                    window.history.pushState({ segmentVal: '#buynow' }, '', appendedUrl);
                } else {
                    $('.checout-guest-login').val(true);
                }
                $('#ckc-guest-login-modal').modal('hide');
                $('#ckc-login-modal').modal('show');
                $('#ckc-guest-login-checkout').val(true);
                $('.login-modal-content, .ckc-register-form-content, .register-form-content, .ckc-password-register-content, .ckc-corporate-register-form-content, .ckc-reset-login-password, .ckc-reset-login-password-otp, .ckc-reset-login-email-password').addClass('d-none');
                $('.login-modal-content').addClass('d-none');
                $('.register-form-content').removeClass('d-none');
                $('.individual-btn').addClass('checked');
                $('.corporate-btn').removeClass('checked');
                $('#guestLoginFormRegisterationSubmit').val(true);
            } else {
                $('.login-mobile-country-miss-match-error').removeClass('d-none');
            }
        }
    });
});

$('.ckc-guest-login-countrycode-drop-down').on('click', '.custom-option-value', function () {
    var $active = $('.custom-option-value.active');
    if ($active.is(this)) return;
    $('.guest-country-select-wrap').addClass('d-none');
    $('#guestLoginInput').addClass('w-100');
    $('#guestLoginInput').val('');
});

$('.promo-btn-login').on('click', function (e) {
    e.preventDefault();
    var $wrap = $('.ckc-login-countrycode-drop-down');
    $wrap.find('.custom-option-value.active, .custom-option-value.selected').removeClass('active selected');
    var $defaultOption = $wrap.find('.custom-option-value[data-id="+91"]');
    $defaultOption.addClass('active selected');
    $wrap.find('.custom-drop-down-login .selected-value').text($defaultOption.data('id')).addClass('active');
    $('.country-select-wrap').addClass('d-none');
    $('#loginInput').addClass('w-100');
    $('.login-modal-missing-error, .login-modal-customer-exists-error, .login-modal-result, .login-mobile-country-miss-match-error, #register-form-modal, .ckc-password-register-content, .ckc-register-form-content').addClass('d-none');
    $('#ckc-login-modal').modal('show');
    $('.ckc-register-form-content, .register-form-content, .ckc-password-register-content, .ckc-corporate-register-form-content, .ckc-reset-login-password, .ckc-reset-login-password-otp, .ckc-reset-login-email-password').addClass('d-none');
});

$('.ckc-hover-change-btn').on('mouseleave', function () {
    $(this).blur();
});

$('body').on('input', '.phone-input', function () {
    var $phoneInputEl = $(this);
    var $phoneWrapper = $phoneInputEl.closest('.phone-input-wrapper');
    var selectedCountryCode = '';

    if ($phoneWrapper && $phoneWrapper.length) {
        selectedCountryCode = $phoneWrapper.find('.selected-value.active').text().trim();
        if (!selectedCountryCode) {
            selectedCountryCode = $phoneWrapper.find('.selected-value').text().trim();
        }
    }

    if (selectedCountryCode === '+91') {
        var value = $phoneInputEl.val();

        value = value.replace(/\D/g, '');

        if (value.length > 0 && !/^[6-9]/.test(value.charAt(0))) {
            value = value.substring(1);
        }

        if (value.length > 10) {
            value = value.substring(0, 10);
        }

        $phoneInputEl.val(value);
    }
});
// Term and Conditions Model

$('body').on('click', '.reset-terms-and-conditions', function (e) {
    e.preventDefault();
    if (!$('#terms-checkbox').is(':checked')) {
        $('#reset-terms-modal').modal('show');
        $('#reset-terms-modal').addClass('reset-terms-visible');
        $('.modal-backdrop').last().addClass('reset-terms-backdrop');
    } else {
        $('#terms-checkbox').prop('checked', false);
    }
});

$('body').on('click', '#reset-agree-btn', function () {
    $('#terms-checkbox').prop('checked', true);
    $('#reset-terms-modal').modal('hide');
    $('.register-password-check-box').addClass('d-none');
});

$('body').on('click', '.reset-close', function () {
    $('#terms-checkbox').prop('checked', false);
    $('#reset-terms-modal').modal('hide');
});

$('.guest-password-validation-link').on('click', function (e) {
    e.preventDefault();
    $('#ckc-guest-login-modal').modal('hide');
    $('#ckc-login-modal').modal('show');
    $('.login-modal-content').addClass('d-none');
    $('.email-password-form-content').removeClass('d-none');
    $('#rememberMe').prop('checked', false);
    $('.login-password').attr('type', 'password');
    $('.toggle-password').find('use').attr('xlink:href', '#password-non-visible-symbol');
    var isValid = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test($('#guestLoginInput').val());
    if (isValid) {
        $('#login-email').val($('#guestLoginInput').val());
    } else {
        $('#login-email').val('');
    }
    $('#login-email-password').val('');
    $('#ckc-guest-login-checkout').val(true);
    // Load saved credentials if remember me was checked
    loadRememberMeCredentials();
    if (!$('.proceed-to-checkout').val()) {
        const appendedUrl = appendToUrl(window.location.href, 'buynow', true);
        window.history.pushState({ segmentVal: '#buynow' }, '', appendedUrl);
    } else {
        $('.checout-guest-login').val(true);
    }
});

/**
 * Handles click events for elements with the 'checklogin' class.
 * Checks if customer is authenticated before allowing the action.
 * If logged in, navigates to the href URL directly.
 * If not logged in, shows the login modal and stores the href to redirect after login.
 *
 * @function checklogin
 * @returns {boolean} false if customer is not authenticated
 */
$('body').on('click', '.checklogin', function (e) {
    e.preventDefault();
    var isAuthenticated = $('#isAuthenticated').val();
    var $this = $(this);
    if ($this.data('auth-checked')) {
        $this.removeData('auth-checked');
        return;
    }
    e.stopPropagation();
    var href = $this.attr('href');
    if (href) {
        localStorage.setItem('pendingCid', href);
    }
    if (isAuthenticated === 'true') {
        window.open(href, '_blank');
    } else {
        $('#ckc-login-modal').modal('show');

        var $wrap = $('.ckc-login-countrycode-drop-down');
        $wrap.find('.custom-option-value.active, .custom-option-value.selected').removeClass('active selected');
        var $defaultOption = $wrap.find('.custom-option-value[data-id="+91"]');
        $defaultOption.addClass('active selected');
        $wrap.find('.custom-drop-down-login .selected-value').text($defaultOption.data('id')).addClass('active');
        $('#loginInput').addClass('w-100 border-left border-1').removeClass('country-code-field');

        $('.country-select-wrap').addClass('d-none');
        $('#loginInput').addClass('w-100');
        $('.login-modal-missing-error, .login-modal-customer-exists-error, .login-modal-result, .login-mobile-country-miss-match-error, #register-form-modal, .ckc-password-register-content, .ckc-register-form-content').addClass('d-none');
    }
});
