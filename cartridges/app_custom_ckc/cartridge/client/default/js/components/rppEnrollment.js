'use strict';

var validation = require('./globalValidation');
var billingHelper = require('int_razorpay/razorpayButtons/billingHelper');
var toastMessageHelper = require('../utils/toastMessageHelper');

/**
 * Read a localized message from a hidden input.
 * @param {string} inputId - DOM id of the hidden input
 * @returns {string} message text (empty string if missing)
 */
function getRppMessage(inputId) {
    var value = ($('#' + inputId).val() || '').trim();
    return value;
}

/**
 * Simple placeholder formatter that replaces {0}, {1}, ... tokens.
 * @param {string} template - message template containing {n} tokens
 * @param {Array<string|number>} values - replacement values
 * @returns {string} formatted message
 */
function formatMessage(template, values) {
    var text = String(template || '');
    if (!values || !values.length) {
        return text;
    }
    return text.replace(/\{(\d+)\}/g, function (match, idx) {
        var index = parseInt(idx, 10);
        return (index >= 0 && index < values.length) ? String(values[index]) : match;
    });
}

/**
 * Reads nominee relationship codes from hidden input populated from site preference.
 * Expected shape: [{ name: 'mother', code: 'Z1' }, ...]
 * @returns {Array<{name: string, code: string}>} mapping array
 */
function getNomineeRelationshipCodes() {
    var raw = ($('#nomineeRelationshipCodes').val() || '').trim();
    if (!raw) {
        return [];
    }

    try {
        var parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

/**
 * Converts nominee relationship value to SAP code (Z*).
 * If already a code or no mapping is found, returns the original value.
 * @param {string} relationship - relationship name/code
 * @returns {string} SAP relationship code
 */
function mapNomineeRelationshipToCode(relationship) {
    var raw = (relationship || '').trim();
    if (!raw) {
        return '';
    }

    if (/^Z\d+$/i.test(raw)) {
        return raw.toUpperCase();
    }

    var normalized = raw.toLowerCase();
    var mapping = getNomineeRelationshipCodes();
    for (var i = 0; i < mapping.length; i++) {
        var item = mapping[i];
        if (item) {
            var name = (item.name || '').toLowerCase();
            if (name && name === normalized && item.code) {
                return String(item.code).toUpperCase();
            }
        }
    }

    return raw;
}

/**
 * Renders nominee cards into the nominee section.
 * @param {Array<Object>} nominees - Nominees returned from backend.
 */
function showNominees(nominees) {
    var $sectionThree = $('.section-three');
    var $wrapper = $sectionThree.find('.nominee-card-wrapper');
    $wrapper.empty();

    var nomineeCardTitleTemplate = getRppMessage('rppMsgNomineeCardTitle');
    var nomineeNameLabel = getRppMessage('rppMsgNomineeNameLabel');
    var nomineeRelationshipLabel = getRppMessage('rppMsgNomineeRelationshipLabel');
    var nomineeDobLabel = getRppMessage('rppMsgNomineeDobLabel');

    // Single wrapper for all nominee cards
    if ($wrapper.length === 0) {
        $wrapper = $('<div class="nominee-card-wrapper d-flex justify-content-start"></div>');
        $sectionThree.append($wrapper);
    }

    $wrapper.empty();

    if (!Array.isArray(nominees) || !nominees.length) {
        return;
    }

    nominees.sort(function (a, b) {
        return Number(a.parnr) - Number(b.parnr);
    });

    nominees.forEach(function (nominee, index) {
        var nomineeName = nominee.name1;
        var relationship = nominee.vtext;
        var dob = nominee.gbdat;
        var nomineeId = nominee.parnr || '';

        var id = 'nominee-radio-' + index;
        var $label = $('<label class="nominee-card" for="' + id + '"></label>');

        var $nameCheckWrapper = $('<div class="name-check-wrapper d-flex justify-content-between"></div>');
        var $cardName = $('<div class="card-name"></div>')
            .text(formatMessage(nomineeCardTitleTemplate, [index + 1]));

        var $cardRadio = $('<div class="card-radio"></div>');
        var $radio = $('<input class="form-check-input" type="radio" name="nominee" />')
            .attr('id', id)
            .val(index)
            .attr('data-nominee-id', nomineeId)
            .attr('data-nominee-name', nomineeName)
            .attr('data-nominee-relation', relationship)
            .attr('data-nominee-dob', dob);

        if (index === nominees.length - 1) {
            $radio.prop('checked', true);
        }

        var $customRadio = $('<span class="custom-radio"></span>');

        $cardRadio.append($radio).append($customRadio);
        $nameCheckWrapper.append($cardName).append($cardRadio);

        var $nomineeName = $('<div class="nominee-name"></div>')
            .text(nomineeNameLabel + ' ' + nomineeName);

        var $nomineeRelationship = $('<div class="nominee-relationship"></div>')
            .text(nomineeRelationshipLabel + ' ' + relationship);

        var $nomineeDob = $('<div class="nominee-dob"></div>')
            .text(nomineeDobLabel + ' ' + dob);

        $label.append($nameCheckWrapper)
            .append($nomineeName)
            .append($nomineeRelationship)
            .append($nomineeDob);

        $wrapper.append($label);
    });
}

/**
 * Fetches nominees for the current logged-in customer via AJAX.
 * Populates UI via showNominees when done.
 */
function fetchNominees() {
    $.ajax({
        url: $('#getNomineesURL').val(),
        method: 'GET',
        data: {
            planType: ($('#planId').val() || '').trim()
        },
        dataType: 'json',
        success: function (response) {
            if (response && response.ok && response.nominees.length > 0) {
                showNominees(response.nominees || []);
                $('#nominee-selected').val('true');
                $.spinner().stop();
            } else {
                $('.no-nominee-section').removeClass('d-none').addClass('d-flex');
                $('.button-wrapper .add-nominee, .add-nominee-m').addClass('d-none');
                $('.section-three .section-title').removeClass('d-lg-block');
                $('#nominee-selected').val('false');
                $.spinner().stop();
            }
        },
        error: function () {
            $('.no-nominee-section').removeClass('d-none').addClass('d-flex');
            $('.button-wrapper .add-nominee, .add-nominee-m').addClass('d-none');
            $('.section-three .section-title').removeClass('d-lg-block');
            $('#nominee-selected').val('false');
            $.spinner().stop();
        }
    });
}

/**
 * Validates a custom dropdown wrapper.
 * @param {jQuery} $wrapper - Dropdown wrapper element.
 * @returns {boolean} Whether selection is valid.
 */
function dropdownValidation($wrapper) {
    var isValid = true;
    $wrapper.removeClass('validation-error');

    // read selected plan from hidden input maintained by the custom dropdown
    var selectedPlan = ($wrapper.find('.selected-value.active').text() || '').trim();
    if (selectedPlan === '' || selectedPlan === $wrapper.data('placeholder')) {
        isValid = false;
        $wrapper.addClass('validation-error');
    }

    return isValid;
}

/**
 * Validates the plan selection section.
 * @returns {boolean} Whether section is valid.
 */
function sectionOneValidation() {
    $('#rppStageOneCheckbox').addClass('d-none');
    var errorAmount = false;
    var errorTerms = false;
    var plan = dropdownValidation($('.plan-wrapper'));
    var period = dropdownValidation($('.period-wrapper'));
    var duration = dropdownValidation($('.duration-wrapper'));

    errorAmount = validation.inputValidation($('#rppPlanAmount'));
    var minAmount = Number($('#minimumPlanAmount').val());
    const amount = Number($('#rppPlanAmount').val());
    if (amount < minAmount) {
        $('#rppPlanAmount').closest('.form-group').find('.custom-feedback').text($('#rppPlanAmount').data('minimum-amount-error'));
        errorAmount = true;
    }

    errorTerms = validation.inputValidation($('#rppStageOneCheckbox'));
    if (errorTerms) $('#rppStageOneCheckbox').siblings('.custom-feedback').removeClass('d-none');

    if (!plan || !period || !duration || errorAmount || errorTerms) {
        return false;
    }
    return true;
}

/**
 * Builds enrollment payload for RPP payment.
 * @returns {Object} Enrollment payload (SAP shape).
 */
function enrollmentPayload() {
    var $selectedRadio = $('input[name="nominee"]:checked');
    var nomineeId = '';
    var nomineeName = '';
    var nomineeDob = '';
    var nomineeRelation = '';
    if ($selectedRadio.length > 0) {
        nomineeId = $selectedRadio.data('nominee-id') || '';
        nomineeName = $selectedRadio.data('nominee-name') || '';
        nomineeDob = $selectedRadio.data('nominee-dob') || '';
        nomineeRelation = $selectedRadio.data('nominee-relation') || '';
    }

    nomineeRelation = mapNomineeRelationshipToCode(nomineeRelation);

    var payload = {
        IsContactpersonDetails: {
            NomineeName: nomineeName,
            BirthDate: nomineeDob,
            Relation: nomineeRelation
        },
        IsGstdDetails: {
            Kunnr: '',
            StartDate: '',
            EndDate: '',
            GstdPlan: ($('#rpp-selected-duration').val() || '').trim(),
            Periodicity: ($('#selected-rpp-period').val() || '').trim(),
            Amount: ($('#rppPlanAmount').val() || '').trim(),
            Vbeln: '',
            ContactPerson: nomineeId ? String(nomineeId) : ''
        }
    };

    return payload;
}

/**
 * Resets the plan duration dropdown to its initial state
 */
function resetPlanDurationDropdown() {
    $('#rpp-selected-duration').val('');
    var $wrapper = $('.duration-wrapper');
    $wrapper.find('.selected-value').removeClass('active').text($wrapper.data('placeholder'));
    $wrapper.find('.custom-options .custom-option-value').removeClass('selected');
}

/**
 * Resets the Add Nominee form to its default state.
 *
 * This function:
 * - Clears validation error messages.
 * - Hides custom feedback messages.
 * - Resets salutation dropdown to the first available option.
 * - Removes selected classes from salutation and relation dropdowns.
 * - Clears hidden input values.
 * - Resets nominee date of birth field and datepicker.
 */
function resetAddNomineeForm() {
    // Clear input validation messages
    $('#addNomineeForm input').siblings('.custom-feedback').text('');

    // Hide date and relation validation messages
    $('.date-wrapper .custom-feedback').addClass('d-none');
    $('.relation-wrapper .custom-feedback').addClass('d-none');

    // Reset salutation dropdown
    var $salutationWrapper = $('.salutation-wrapper');
    var firstOptionText = $salutationWrapper.find('.custom-option-value').first().text().trim();

    $salutationWrapper.find('.selected-value.active').removeClass('active');
    $salutationWrapper.find('.selected-value').text(firstOptionText);
    $salutationWrapper.find('.custom-option-value.selected').removeClass('selected');
    $salutationWrapper.find('#selected-rpp-salutation').val('');

    // Reset relation dropdown
    $('.relation-wrapper .custom-option-value.selected').removeClass('selected');
    $('#selected-nominee-relation').val('');

    // Reset Date of Birth field and datepicker
    $('#nomineeDob').val('');
    if ($('#nomineeDob').data('datepicker')) {
        $('#nomineeDob').datepicker('update', '');
    }
}

$(document).ready(function () {
    $('#rppPanFlag').val('true');

    /**
     * Convert a date string from dd/mm/yyyy to yyyy-mm-dd.
     * Returns empty string if input is empty, or null if invalid.
     * @param {string} input - date in dd/mm/yyyy
        * @returns {string|null} ISO date (yyyy-mm-dd), empty string, or null if invalid.
     */
    function toIsoDateFromDdMmYyyy(input) {
        var raw = (input || '').trim();
        if (!raw) {
            return '';
        }

        var match = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (!match) {
            return null;
        }

        var day = Number(match[1]);
        var month = Number(match[2]);
        var year = Number(match[3]);

        if (!year || month < 1 || month > 12 || day < 1 || day > 31) {
            return null;
        }

        var dateObj = new Date(year, month - 1, day);
        if (dateObj.getFullYear() !== year || dateObj.getMonth() !== (month - 1) || dateObj.getDate() !== day) {
            return null;
        }

        var mm = String(month).padStart(2, '0');
        var dd = String(day).padStart(2, '0');
        return String(year) + '-' + mm + '-' + dd;
    }

    setTimeout(() => {
        const planId = $('#planId').val();
        if (planId) {
            $('.custom-option-value[data-plan-code="' + planId + '"]').trigger('click');
        }
    }, 100);

    // If user must login (guest click -> landed here), trigger login modal
    var requireLogin = $('#rpp-require-login').val() === '1';
    if (requireLogin) {
        $('#ckc-login-modal').modal('show');
    }

    $(window).on('resize', function () {
        var $container = $('.progress-container');
        var stage = $container.data('stage');
        if (stage === 'nominee') {
            if ($(window).width() > 768) {
                if ($('#nominee-selected').val() === 'true') {
                    $('.add-nominee').removeClass('d-none');
                }
            } else {
                $('.add-nominee').addClass('d-none');
            }
        }
    });

    $('.plan-dropdown .custom-option-value').on('click', function () {
        $('#planId').val($(this).data('plan-code') || '');
        setTimeout(() => {
            dropdownValidation($('.plan-wrapper'));
        }, 20);
    });

    $('.next-stage').on('click', function () {
        var $container = $('.progress-container');
        var stage = $container.data('stage');

        if (stage === 'plan') {
            var ok = sectionOneValidation();
            if (ok) {
                $('.section-one').addClass('d-none');
                $('.section-two').removeClass('d-none');
                $container.data('stage', 'address');
                $container.find('.icon.two, .step-line.two').addClass('activated');
                $('html, body').scrollTop($('.rpp-header').offset().top - 300);
            }
        } else if (stage === 'address') {
            if ($('#noAddress').val() === 'true') {
                var addressRequiredMsg = ($('#rppAddressRequiredMsg').val() || '').trim();
                toastMessageHelper.showNotification(addressRequiredMsg);
            } else {
                $('.section-two').addClass('d-none');
                $('.section-three').removeClass('d-none');
                if ($(window).width() > 768) $('.add-nominee').removeClass('d-none');
                $container.data('stage', 'nominee');
                $container.find('.icon.three, .step-line.three').addClass('activated');
                $('.section-three').find('.nominee-card-wrapper').empty();
                $('.no-nominee-section').addClass('d-none').removeClass('d-flex');
                $('html, body').scrollTop($('.rpp-header').offset().top - 300);
                $.spinner().start();
                fetchNominees();
            }
        } else if (stage === 'nominee') {
            if ($('#nominee-selected').val() === 'false') {
                var nomineeRequiredMsg = ($('#rppNomineeRequiredMsg').val());
                toastMessageHelper.showNotification(nomineeRequiredMsg);
                return;
            }
            $('.section-three, .next-stage, .add-nominee').addClass('d-none');
            $('.section-four').removeClass('d-none');
            $container.data('stage', 'payment');
            $container.find('.icon.four').addClass('activated');
            if (Number($('#minAmountForPan').val()) < Number($('#rppPlanAmount').val())) {
                $('#pan-n-form60-verificarion-form').removeClass('d-none');
            } else {
                $('#pan-n-form60-verificarion-form').addClass('d-none');
            }
            $('.btn-rpp-payment').text('PAY \u20B9 ' + ($('#rppPlanAmount').val()));
            $('html, body').scrollTop($('.rpp-header').offset().top - 300);
        }
    });

    $('.prev-stage').on('click', function () {
        var $container = $('.progress-container');
        var stage = $container.data('stage');
        $('html, body').scrollTop($('.rpp-header').offset().top - 300);

        if (stage === 'plan') {
            // do nothing, already at first stage
        } else if (stage === 'address') {
            $('.section-two').addClass('d-none');
            $('.section-one').removeClass('d-none');
            $container.data('stage', 'plan');
            $container.find('.icon.two, .step-line.two').removeClass('activated');
        } else if (stage === 'nominee') {
            $('.section-three, .add-nominee').addClass('d-none');
            $('.section-two').removeClass('d-none');
            $container.data('stage', 'address');
            $container.find('.icon.three, .step-line.three').removeClass('activated');
        } else if (stage === 'payment') {
            $('.section-four').addClass('d-none');
            $('.section-three, .next-stage').removeClass('d-none');
            if ($(window).width() > 768) $('.add-nominee').removeClass('d-none');
            $container.data('stage', 'nominee');
            $container.find('.icon.four').removeClass('activated');
        }
    });

    $('body').on('click', '#nomineeDob', function (e) {
        e.preventDefault();

        var $dateInput = $('#nomineeDob');
        var $modal = $('#addNomineeModal');

        if (!$dateInput.data('datepicker')) {
            $.fn.datepicker.dates.en.daysMin = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

            $dateInput.datepicker({
                format: 'dd/mm/yyyy',
                language: 'en',
                autoclose: true,
                todayHighlight: false,
                endDate: new Date(),
                weekStart: 1,
                container: $modal.length ? $modal : undefined,
                maxViewMode: 2
            });

            $dateInput.on('changeDate', function (event) {
                var selected = event.format('dd/mm/yyyy');
                $(this).val(selected).trigger('input');
                $(this).parent().siblings('.custom-feedback').addClass('d-none');
            });

            var existingValue = $dateInput.val();
            if (existingValue) {
                $dateInput.datepicker('update', existingValue);
            }

            // Remove prev/next button text
            $dateInput.on('show', function (ev) {
                if (ev && ev.stopPropagation) {
                    ev.stopPropagation();
                }
                $('.table-condensed .prev').text('');
                $('.table-condensed .next').text('');
            });
        }

        $dateInput.datepicker('show');
    });

    // Submit new nominee to backend
    $('#add-new-nominee').on('click', function (e) {
        e.preventDefault();
        var fnameError = validation.inputValidation($('#new-nominee-fname'));
        var lnameError = validation.inputValidation($('#new-nominee-lname'));

        var dobDisplay = $('#nomineeDob').val();
        var dobIso = toIsoDateFromDdMmYyyy(dobDisplay);
        if (dobIso === '') {
            $('#nomineeDob').parent().siblings('.custom-feedback').removeClass('d-none');
        }
        var relationError = dropdownValidation($('.relation-wrapper'));

        if (!relationError) {
            $('.relation-wrapper .custom-feedback').removeClass('d-none');
        }

        if (fnameError || lnameError || !relationError || dobIso === '') {
            return;
        }
        var data = {
            planType: ($('#planId').val() || '').trim(),
            name: ($('#addNomineeForm .salutation-dropdown .selected-value').text().trim() + ' ' + $('#new-nominee-fname').val() || '').trim() + ' ' + ($('#new-nominee-lname').val() || '').trim(),
            relationship: mapNomineeRelationshipToCode(($('#selected-nominee-relation').val() || '').trim()),
            dob: dobIso
        };

        $.ajax({
            url: $('#createNomineeURL').val(),
            method: 'POST',
            contentType: 'application/json',
            dataType: 'json',
            data: JSON.stringify(data),
            success: function (response) {
                if (response && response.ok) {
                    // After successful creation, go back to list and refresh nominees
                    $('#nominee-synced').val('false');
                    toastMessageHelper.showNotification(getRppMessage('rppMsgNomineeAddedSuccess'));
                    fetchNominees();
                } else {
                    toastMessageHelper.showNotification(getRppMessage('rppMsgGenericError'));
                }
                resetAddNomineeForm();
                $('#addNomineeModal').modal('hide');
            },
            error: function () {
                toastMessageHelper.showNotification(getRppMessage('rppMsgGenericError'));
                resetAddNomineeForm();
                $('#addNomineeModal').modal('hide');
            }
        });
    });

    $('.rpp-checkbox-one').on('click', function (e) {
        e.preventDefault();
        if ($('#rppStageOneCheckbox').prop('checked')) {
            $('#rppStageOneCheckbox').prop('checked', false);
        } else {
            $('#terms-modal.rpp-terms-one').modal('show');
        }
    });

    $('.period-dropdown .custom-option-value').on('click', function () {
        $('#selected-rpp-period').val($(this).data('period-id') || '');
        setTimeout(() => {
            dropdownValidation($('.period-wrapper'));
        }, 20);

        if ($(this).data('period-id').toLowerCase() === 'z6') {
            $('.duration-dropdown .custom-option-values .custom-options .custom-option-value').addClass('disabled').removeClass('active');
            $('.duration-dropdown .custom-option-values .custom-options .custom-option-value[data-duration-code="60"]').trigger('click').removeClass('disabled');
        } else {
            $('.duration-dropdown .custom-option-values .custom-options .custom-option-value').removeClass('disabled');
        }

        // Reset plan duration selection first
        resetPlanDurationDropdown();
    });

    $('body').on('click', '.custom-option-value', function () {
        $(this).closest('.custom-option-values').siblings('.custom-drop-down').find('.selected-value')
            .addClass('active');
    });

    $('.duration-dropdown .custom-option-value').on('click', function () {
        $('#rpp-selected-duration').val($(this).data('duration-code') || '');
        setTimeout(() => {
            dropdownValidation($('.duration-wrapper'));
        }, 20);
    });

    $('body').on('click', '.rpp-terms-one-agree', function () {
        $('#terms-modal.rpp-terms-one').modal('hide');
        $('#rppStageOneCheckbox').prop('checked', true);
        $('#rppStageOneCheckbox').siblings('.custom-feedback').addClass('d-none');
    });

    $('.rpp-checkbox-two').on('click', function (e) {
        e.preventDefault();
        if ($('#rppStageTwoCheckbox').prop('checked')) {
            $('#rppStageTwoCheckbox').prop('checked', false);
        } else {
            $('#terms-modal.rpp-terms-two').modal('show');
        }
    });

    $('body').on('click', '.rpp-terms-two-agree', function () {
        $('#terms-modal.rpp-terms-two').modal('hide');
        $('#rppStageTwoCheckbox').prop('checked', true);
        $('#rppStageTwoCheckbox').siblings('.custom-feedback').addClass('d-none');
    });

    $('#cancel-new-nominee').on('click', function (e) {
        e.preventDefault();
        $('#addNomineeModal').modal('hide');
    });

    $('#rppPlanAmount').on('input', function () {
        validation.inputValidation($('#rppPlanAmount'));
        var minAmount = Number($('#minimumPlanAmount').val());
        const amount = Number($('#rppPlanAmount').val());
        if (amount < minAmount) {
            $('#rppPlanAmount').closest('.form-group').find('.custom-feedback').text($('#rppPlanAmount').data('minimum-amount-error'));
        }
    });

    $('#rppPlanAmount').on('input', function () {
        $(this).val(this.value.replace(/\D/g, ''));
    });

    // RPP payment: create RPP order then open Razorpay popup
    $('.btn-rpp-payment').on('click', function (e) {
        e.preventDefault();
        $.spinner().start();

        // basic terms validation before payment
        var hasError = validation.inputValidation($('#rppStageTwoCheckbox'));
        if (hasError) {
            $('#rppStageTwoCheckbox').siblings('.custom-feedback').removeClass('d-none');
            $.spinner().stop();
            return;
        }

        var razorpayurl = $('#rppPaymentURL').val();
        var razorpayredirecturl = $('.redirectCheckout').attr('data-url');
        var razorpaycancelurl = $('.cancelurl').attr('data-url');
        var callbackurl = $('.handlecallback').attr('data-url');

        var enrollmentData = enrollmentPayload();
        var rppPlanAmount = Number($('#rppPlanAmount').val() || 0);
        var planData = {
            enrollmentData: enrollmentData,
            rppPlanAmount: rppPlanAmount,
            rppType: $('#planId').val()
        };

        $.ajax({
            url: razorpayurl,
            method: 'POST',
            contentType: 'application/json',
            dataType: 'json',
            data: JSON.stringify(planData),
            success: function (data) {
                if (data && data.panError) {
                    toastMessageHelper.showNotification(data.error);
                    $.spinner().stop();
                    return;
                }

                if (data && data.callbackUrl) {
                    callbackurl = data.callbackUrl;
                }

                if (!data || data.error) {
                    var msg = (data && (data.errorMessage || data.error)) || getRppMessage('rppMsgUnableStartPayment');
                    toastMessageHelper.showNotification(msg);
                    $.spinner().stop();
                    return;
                }

                if (typeof Razorpay === 'undefined') {
                    toastMessageHelper.showNotification(getRppMessage('rppMsgRazorpaySdkNotLoaded'));
                    $.spinner().stop();
                    return;
                }

                var razorPayObject = null;
                try {
                    if (typeof data.razorPayOptionObject === 'string') {
                        razorPayObject = JSON.parse(data.razorPayOptionObject);
                    } else {
                        razorPayObject = data.razorPayOptionObject;
                    }
                } catch (parseErr) {
                    toastMessageHelper.showNotification(getRppMessage('rppMsgUnableStartPayment'));
                    $.spinner().stop();
                    return;
                }

                if (!razorPayObject || !razorPayObject.id) {
                    toastMessageHelper.showNotification(getRppMessage('rppMsgRazorpayOrderInvalid'));
                    $.spinner().stop();
                    return;
                }

                var options = billingHelper.createRazorPayOptions(callbackurl, razorpaycancelurl, data, razorpayredirecturl);
                // eslint-disable-next-line no-undef
                var rzp1 = new Razorpay(options);
                $.spinner().stop();
                rzp1.open();
            },
            error: function () {
                toastMessageHelper.showNotification(getRppMessage('rppMsgUnableStartPayment'));
                $.spinner().stop();
            }
        });
    });

    $('.add-nominee, .btn-no-nominee, .add-nominee-m').on('click', function (e) {
        e.preventDefault();
        $('#addNomineeModal').modal('show');
        $('#new-nominee-fname').val('');
        $('#new-nominee-lname').val('');
        $('#addNomineeModal .nominee-dob').val('');
        $('.relation-dropdown .selected-value').text($('.relation-wrapper').data('placeholder')).removeClass('active');
    });

    $('.relation-dropdown .custom-option-value').on('click', function () {
        $('#selected-nominee-relation').val($(this).data('relation-code') || '');
        $('.relation-wrapper .custom-feedback').addClass('d-none');
    });

    $('.salutation-dropdown .custom-option-value').on('click', function () {
        $(this).closest('.custom-option-values').siblings('.custom-drop-down').find('.selected-value')
            .text($(this).text());
        $('#selected-rpp-salutation').val($(this).data('id') || '');
    });

    $('.btn-view-plans').on('click', function () {
        window.location.href = $(this).data('url');
    });

    $('.btn-no-address').on('click', function () {
        window.location.href = $(this).data('url');
    });

    $('body').on('input', '#addNomineeForm input', function () {
        $(this).siblings('.custom-feedback').text('');
    });

    $('#addNomineeModal').on('hidden.bs.modal', function () {
        resetAddNomineeForm();
    });
});
