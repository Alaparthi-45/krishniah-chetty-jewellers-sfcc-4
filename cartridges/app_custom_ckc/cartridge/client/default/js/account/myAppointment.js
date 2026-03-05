'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');
var appointmentRescheduledError = $('#appointmentRescheduledError').val();
var appointmentcancel = $('#appointmentcancel').val();
var appointmentrescheduled = $('#appointmentrescheduled').val();
var appointmentreschedulefailed = $('#appointmentreschedulefailed').val();
var appointmentcancelerror = $('#appointmentCancelError').val();
var cancelOrderConfirmation = $('#cancelOrderConfirmation').val();
var CancelOrderTitle = $('#CancelOrderTitle').val();
var cancelOrderFailedMessage = $('#cancelOrderFailedMessage').val();
var cancelorderfailedtitle = $('#cancelorderfailedtitle').val();

/**
 * Initializes and configures the Ear Piercing datepicker for a given input element.
 *
 * - Destroys any existing datepicker instance on the input before reinitializing.
 * - Disables past dates and store-specific holidays.
 * - Supports common holidays and showroom-specific holidays.
 * - Preserves and restores the previously selected date (if provided).
 * - Automatically closes the datepicker on date selection.
 *
 * @function initializeEarPiercingDatepicker
 *
 * @param {string} [storeid]
 *        Optional store ID. If not provided, the currently selected store radio value is used.
 *
 * @param {string} [dateValue]
 *        Optional date string in `dd/mm/yyyy` format. Used to restore the previously selected date.
 *
 * @param {jQuery} $dateInput
 *        jQuery object representing the input element on which the datepicker is initialized.
 *
 * @returns {void}
 *
 *
 * @description
 * The datepicker:
 * - Uses `bootstrap-datepicker`
 * - Disables past dates
 * - Disables holidays based on common and store-specific data
 * - Formats dates as `dd/mm/yyyy`
 * - Highlights today
 * - Closes automatically after date selection
 */
function initializeEarPiercingDatepicker(storeid, dateValue, $dateInput) {
    if (!$dateInput || !$dateInput.length) {
        return;
    }

    var selectedStoreId = storeid || $('input[name="storeOption"]:checked').val();
    var holidaysData = $('#commonandstoreHolidays, #ShowroomHolidays').val();
    var allHolidayData = {};
    try {
        allHolidayData = holidaysData ? JSON.parse(holidaysData) : {};
    } catch (e) {
        toastMessageHelper.showNotification('Error parsing holiday data:', e);
    }

    // Convert holidays array directly to holidaysSet object
    var holidaysSet = {};
    if (allHolidayData && Array.isArray(allHolidayData)) {
        allHolidayData.forEach(function (date) {
            holidaysSet[date] = true;
        });
    }

    /**
    * Get holidays for currently selected store.
    * Combines common holidays with store-specific holidays.
    *  @function getHolidaysForSelectedStore
    * @param {string} [storeID] - Optional store ID. If not provided,
    * the checked `storeOption` radio value will be used.
    * @returns {Object.<string, boolean>} An object where keys are
    * holiday dates in `DD/MM/YYYY` format and values are `true`.
    *
    * @returns {Object} Object with holiday dates as keys (format: DD/MM/YYYY)
    */
    var getHolidaysForSelectedStore = function (storeID) {
        var holidays = [];
        var sID = storeID || $('input[name="storeOption"]:checked').val();
        if (allHolidayData && allHolidayData.commonHolidays && Array.isArray(allHolidayData.commonHolidays)) {
            holidays = holidays.concat(allHolidayData.commonHolidays);
        }

        if (sID && allHolidayData.showroomHolidays && Array.isArray(allHolidayData.showroomHolidays)) {
            var selectedStoreHolidays = allHolidayData.showroomHolidays.find(function (store) {
                return store.storeId === sID;
            });

            if (selectedStoreHolidays && selectedStoreHolidays.holidays && Array.isArray(selectedStoreHolidays.holidays)) {
                holidays = holidays.concat(selectedStoreHolidays.holidays);
            }
        }

        holidaysSet = {};
        holidays.forEach(function (date) {
            holidaysSet[date] = true;
        });

        return holidaysSet;
    };

    $.fn.datepicker.dates.en.daysMin = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    // Store the current value before destroying (use passed dateValue or existing value)
    var currentValue = dateValue || $dateInput.val();
    $dateInput
        .datepicker('destroy')
        .datepicker({
            format: 'dd/mm/yyyy',
            language: 'en',
            autoclose: true,
            todayHighlight: false,
            startDate: '+0d',
            container: '.datepicker-container',
            weekStart: 1,
            maxViewMode: 2,
            beforeShowDay: function (date) {
                // Use getHolidaysForSelectedStore only if holidaysSet is empty
                if (Object.keys(holidaysSet).length === 0) {
                    holidaysSet = getHolidaysForSelectedStore(selectedStoreId);
                }

                var day = ('0' + date.getDate()).slice(-2);
                var month = ('0' + (date.getMonth() + 1)).slice(-2);
                var year = date.getFullYear();
                var dateString = day + '/' + month + '/' + year;

                var isHoliday = holidaysSet[dateString] === true;
                return !isHoliday;
            }
        })
        .on('show', function (e) {
            e.stopPropagation();
            $('.table-condensed .prev').text('');
            $('.table-condensed .next').text('');
        })
        .on('changeDate', function (e) {
            if (e.date) {
                var day = ('0' + e.date.getDate()).slice(-2);
                var month = ('0' + (e.date.getMonth() + 1)).slice(-2);
                var year = e.date.getFullYear();
                var formattedDate = day + '/' + month + '/' + year;
                $(this).val(formattedDate);
            }
        });
    // Set the value after initialization
    if (currentValue) {
        $dateInput.val(currentValue);
        var dateParts = currentValue.split('/');
        if (dateParts.length === 3) {
            var day = parseInt(dateParts[0], 10);
            var month = parseInt(dateParts[1], 10) - 1;
            var year = parseInt(dateParts[2], 10);
            var dateObj = new Date(year, month, day);
            $dateInput.datepicker('setDate', dateObj);
        }
    }

    $dateInput.on('click', function () {
        $('.table-condensed .prev').text('');
        $('.table-condensed .next').text('');
    });
}

$('body').on('click', '.appointment-filter-page .custom-option-value', function (e) {
    e.preventDefault();
    var selectedText = $(this).attr('data-value');
    var dataurl = $('.js-appointment-filter-url').val();
    $.spinner().start();
    $.ajax({
        url: dataurl,
        type: 'GET',
        data: {
            serviceName: selectedText
        },
        success: function (response) {
            if (response) {
                $('.my-appointments-page').html(response);
                $.spinner().stop();
            } else {
                toastMessageHelper.showErrorMessage('Failed to fetch appointments: ' + (response.message || 'Unknown error'));
                $.spinner().stop();
            }
        }
    });
});

// Edit button click handler
$('body').on('click', '.btn-edit-appointment', function (e) {
    e.preventDefault();
    var $button = $(this);
    var $card = $button.closest('.appointment-card');
    var selectedStore = $card.find('#selectedstore').val();
    var selectedStoreName = $card.find('#selectedstore').attr('data-storename');
    var appointmentData = {
        id: $button.data('appointmentid') || $button.data('appointment-id'),
        title: $button.data('appointment-name') || $card.find('.appointment-title').text(),
        date: $button.data('appointment-date') || $card.find('.appointment-date').text().trim(),
        time: $button.data('appointment-start') && $button.data('appointment-end')
            ? $button.data('appointment-start') + ' - ' + $button.data('appointment-end')
            : $card.find('.appointment-time').text().trim(),
        location: $button.data('location') || $card.find('.appointment-location').text().trim(),
        phone: $button.data('customer-phone'),
        email: $button.data('customer-email'),
        customServiceName: $button.data('customservice'),
        serviceType: $button.data('servicetype'),
        astroOnlineURL: $button.data('astro-online-url'),
        vintageURL: $button.data('vintage-url')
    };

    var serviceType = appointmentData.serviceType ? appointmentData.serviceType.toLowerCase() : '';
    var title = appointmentData.title ? appointmentData.title.toLowerCase() : '';

    if (appointmentData.customServiceName === 'VintageCar') {
        localStorage.setItem('vintageCarTimeSlot', appointmentData.vintageURL);
        $('#editAppointmentModal .store-section').hide();
    } else if ((serviceType === 'online') && (title === 'astro' || title === 'astral appointment')) {
        localStorage.setItem('astroOnlineTimeSlot', appointmentData.astroOnlineURL);
        $('#editAppointmentModal .store-section').hide();
    } else {
        $('#editAppointmentModal .store-selected-value').text(selectedStoreName).addClass('active');
        $('#editAppointmentModal .store-section').show();
    }
    $('#editAppointmentModal').data('appointmentId', appointmentData.id);
    $('#editAppointmentModal #edit-appointment-title').text(appointmentData.title);
    $('#editAppointmentModal #ckc-appointment-date').val(appointmentData.date);
    $('#editAppointmentModal .appointment-time-input').text(appointmentData.time);
    $('#editAppointmentModal .piercing-selected-value').text(appointmentData.location);
    $('#editAppointmentModal input[name="title"]').val(appointmentData.location);
    // $('#editAppointmentModal .store-selected-value').text(selectedStoreName).addClass('active');

    var $opts = $('#editAppointmentModal .selected-store-option');
    var $match = $opts.filter('[data-code="' + (selectedStore || '') + '"]').first()
        .add($opts.filter('[data-name="' + (selectedStoreName || '') + '"]').first()).first();

    if ($match && $match.length) {
        $opts.removeClass('selected');
        $match.addClass('selected');
        var code = $match.attr('data-code');
        var name = ($match.attr('data-name') || $match.text() || '').trim();
        $('#editAppointmentModal .store-selected-value').text(name).addClass('active');
        $('#editAppointmentModal #appointmentslotid').text(name).attr('data-code', code).attr('data-store', code);
    } else if (selectedStore || selectedStoreName) {
        $('#editAppointmentModal .store-selected-value').text(selectedStoreName || selectedStore).addClass('active');
        if (selectedStore) {
            $('#editAppointmentModal #appointmentslotid').attr('data-code', selectedStore).attr('data-store', selectedStore);
        }
    }

    var $dateInput = $('#editAppointmentModal #ckc-appointment-date');
    var storeForDatepicker = $('#editAppointmentModal #appointmentslotid').attr('data-code');
    if ($dateInput.data('datepicker')) {
        $dateInput.datepicker('destroy');
    }
    initializeEarPiercingDatepicker(storeForDatepicker, appointmentData.date, $dateInput);

    $('#editAppointmentModal').modal('show');

    var $slotSelectedValueContainer = $('.selected-value.slot-selected-value');
    var slotSelectedValue = $slotSelectedValueContainer.text().trim();
    var altText = $slotSelectedValueContainer.attr('data-alttext');

    if (slotSelectedValue !== '' && slotSelectedValue !== altText) {
        $slotSelectedValueContainer.addClass('timeslot-selected-value');
    }

    $('#editAppointmentModal #confirm-appointment').prop('disabled', true); // Disable confirm button until user selects a store location or new date or time slot
});

$('body').on('click', '#confirm-appointment', function (e) {
    e.preventDefault();
    // var $button = $(this);
    var $modal = $('#editAppointmentModal');
    var appointmentId = $modal.data('appointmentId');
    var newDate = $modal.find('#ckc-appointment-date').val();
    var newTimeSlot = $modal.find('.appointment-time-input').text().trim();
    var storeId = $modal.find('#appointmentslotid').attr('data-store');
    var rescheduleroute = $('#rescheduleroute').val();
    var altText = $('.selected-value.slot-selected-value').attr('data-alttext');

    var hasError = false;

    if (newDate === '') {
        var missingDateMessage = $modal.find('#ckc-appointment-date').data('miss');
        $modal.find('#ckc-appointment-date').addClass('is-invalid');
        $modal.find('.invalid-appointment-date').text(missingDateMessage);
        hasError = true;
    }

    if (newTimeSlot === '' || newTimeSlot === altText) {
        $('#edit-appointment-time').addClass('is-invalid');
        $modal.find('.select-date-picker').removeClass('d-none');
        hasError = true;
    }

    if (hasError) {
        return;
    }

    $modal.find('.select-date-picker').addClass('d-none');

    var requestData = {
        appointmentId: appointmentId,
        newAppointmentDate: newDate,
        newSlot: newTimeSlot,
        newStore: storeId
    };
    $.spinner().start();
    $.ajax({
        url: rescheduleroute,
        type: 'POST',
        data: { requestData: JSON.stringify(requestData) },
        success: function (response) {
            $.spinner().stop();
            if (response.status === 'Success') {
                $modal.modal('hide');
                $('#appointmentStatusModal .status-title').text(appointmentrescheduled);
                $('#appointmentStatusModal .status-message').text(response.message);
                $('#appointmentStatusModal').modal('show');
            } else if (response.status === 'Failed') {
                $modal.modal('hide');
                $('#appointmentStatusModal .status-title').text(appointmentreschedulefailed);
                $('#appointmentStatusModal .status-message').text(response.message);
                $('#appointmentStatusModal').modal('show');
            }
        },
        error: function () {
            $.spinner().stop();
            toastMessageHelper.showNotification(appointmentRescheduledError);
        }
    });
});

$('body').on('click', '#editAppointmentModal .btn-go-back', function (e) {
    e.preventDefault();
    $('#editAppointmentModal').modal('hide');
});

$('body').on('click', '#editAppointmentModal .selected-store-option', function (e) {
    e.preventDefault();
    var $this = $(this);
    var selectedStoreId = $this.attr('data-code');
    var assignSelecetdSlot = $('#appointmentslotid');
    assignSelecetdSlot.attr('data-store', selectedStoreId);
    var selectedStoreText = $this.text().trim();
    var $dateInput = $('#ckc-appointment-date');
    var altText = $('.selected-value.slot-selected-value').attr('data-alttext');
    $('#editAppointmentModal .selected-store-option').removeClass('selected');
    $this.addClass('selected');
    $('#editAppointmentModal .store-selected-value').text(selectedStoreText).addClass('active');
    $('#editAppointmentModal #appointmentslotid').text($this);
    $('#editAppointmentModal #ckc-appointment-date').val('');
    $('#editAppointmentModal .appointment-time-input').text(altText);
    $('#edit-appointment-time .slot-selected-value').removeClass('timeslot-selected-value');
    $('#editAppointmentModal #confirm-appointment').prop('disabled', false); // Enable confirm button when user selects a different store location
    if ($('#editAppointmentModal #ckc-appointment-date').data('datepicker')) {
        $('#editAppointmentModal #ckc-appointment-date').datepicker('destroy');
    }
    initializeEarPiercingDatepicker(selectedStoreId, '', $dateInput);
});

$('body').on('click', '#cancelAppointmentModal .btn-confirm-cancel', function (e) {
    e.preventDefault();
    var $button = $(this);
    var cancelroute = $('#cancelroute').val();
    var $modal = $('#btn-cancelappointment');
    var appointmentId = $modal.data('appointmentid');
    $button.prop('disabled', true).text('CANCELLING...');
    $.ajax({
        url: cancelroute,
        type: 'POST',
        data: {
            appointmentId: appointmentId
        },
        success: function (response) {
            if (response.success) {
                $('#cancelAppointmentModal').modal('hide');
                $('#appointmentStatusModal .status-title').text(appointmentcancel);
                $('#appointmentStatusModal .status-message').text(response.message);
                $('#appointmentStatusModal').modal('show');
                setTimeout(function () {
                    window.location.reload();
                }, 2000);
            } else {
                $('#cancelAppointmentModal').modal('hide');
                $('#appointmentStatusModal .status-title').text(appointmentcancel);
                $('#appointmentStatusModal .status-message').text(response.message);
                $('#appointmentStatusModal').modal('show');
                $button.prop('disabled', false).text('CANCEL');
                setTimeout(function () {
                    window.location.reload();
                }, 2000);
            }
        },
        error: function () {
            toastMessageHelper.showNotification(appointmentcancelerror);
            $button.prop('disabled', false).text('CANCEL');
        }
    });
});

// Go back button in cancel modal
$('body').on('click', '#cancelAppointmentModal, #paymentcancelAppointmentModal .btn-go-back-cancel', function (e) {
    e.preventDefault();
    $('#cancelAppointmentModal, #paymentcancelAppointmentModal').modal('hide');
});

$('body').on('click', '#ckc-appointment-date', function (e) {
    e.preventDefault();
    var $this = $(this).closest('.modal');
    var selectedStore = $this.find('#appointmentslotid').text().trim();
    var $dateInput = $(this);
    var currentDateValue = $dateInput.val();

    if (!$dateInput.data('datepicker')) {
        initializeEarPiercingDatepicker(selectedStore, currentDateValue, $dateInput);
    }
    $dateInput.datepicker('show');
});

$('body').on('click', '.btn-cancel-appointment', function (e) {
    e.preventDefault();
    var $button = $(this);
    var $card = $button.closest('.appointment-card');
    var appointmentId = $button.data('appointment-id');
    var appointmentData = {
        id: appointmentId || $card.find('.appointment-id').text(),
        title: $card.find('.appointment-title').text(),
        date: $card.find('.appointment-date').text().trim(),
        time: $card.find('.appointment-time').text().trim(),
        location: $card.find('.appointment-location').text().trim(),
        customServiceName: $button.attr('data-customservice')
    };
    $('#cancelAppointmentModal').data('appointmentId', appointmentData.id);
    if (appointmentData.customServiceName === 'VintageCar') {
        $('#cancelAppointmentModal #location-default').addClass('vintage-car-location');
    } else {
        $('#cancelAppointmentModal #cancel-appointment-location').text(appointmentData.location);
        $('#cancelAppointmentModal #location-default').removeClass('vintage-car-location');
    }
    $('#cancelAppointmentModal #cancel-appointment-title').text(appointmentData.title);
    $('#cancelAppointmentModal #cancel-appointment-date').text(appointmentData.date);
    $('#cancelAppointmentModal #cancel-appointment-time').text(appointmentData.time);
    $('#cancelAppointmentModal').modal('show');
});

// Close button handlers
$('body').on('click', '.appointment-modal .close-modal', function (e) {
    e.preventDefault();
    $(this).closest('.modal').modal('hide');
});

$('body').on('click', '.appointment-modal .close-icon', function (e) {
    e.preventDefault();
    $(this).closest('.modal').modal('hide');
});

$('body').on('click', '#cancel-order-modal .cancel-order-close', function (e) {
    e.preventDefault();
    $(this).closest('.modal').modal('hide');
});

$('body').on('click', '#edit-appointment-time', function () {
    var $modal = $('#editAppointmentModal');
    var selectedDate = $modal.find('#ckc-appointment-date').val();
    var storeID = $modal.find('#appointmentslotid').attr('data-store');
    var url = $(this).data('url');
    var vintageUrl = localStorage.getItem('vintageCarTimeSlot');
    var customerPhone = $('.customerPhone').val();
    var customerEmail = $('.customerEmail').val();
    var currentTimeSlot = $modal.find('.appointment-time-input').text().trim();
    var selectedslot = $('.appointment-time-input').attr('data-slot');

    var tryatshowroomData = {
        storeID: storeID,
        customerPhone: customerPhone,
        customerEmail: customerEmail,
        selectedDate: selectedDate,
        tasSelectedValue: selectedslot
    };

    $.spinner().start();
    $.ajax({
        url: vintageUrl || url,
        method: 'POST',
        data: tryatshowroomData,
        success: function (data) {
            $.spinner().stop();
            $('#editAppointmentTimeSlots').html(data);
            // Pre-select the current time slot after slots are loaded
            if (currentTimeSlot) {
                $('#editAppointmentTimeSlots .time-slot-value').removeClass('time-slot-value-highlight');
                var $matchingSlot = $('#editAppointmentTimeSlots .time-slot-value').filter(function () {
                    return $(this).text().trim() === currentTimeSlot;
                });
                if ($matchingSlot.length > 0) {
                    $matchingSlot.addClass('time-slot-value-highlight');
                }
            }
        },
        error: function () {
            $.spinner().stop();
            toastMessageHelper.showErrorMessage('Failed to fetch time slots');
        }
    });
});

$('body').on('click', '#editAppointmentTimeSlots .time-slot-value', function (e) {
    e.preventDefault();
    var $this = $(this);
    if ($this.attr('disabled') || $this.hasClass('strick-out')) {
        return;
    }
    var selectedSlot = $this.data('id') || $this.text().trim();
    $('#editAppointmentTimeSlots .time-slot-value').removeClass('time-slot-value-highlight');
    $this.addClass('time-slot-value-highlight');
    $('#editAppointmentModal .appointment-time-input').text(selectedSlot).addClass('timeslot-selected-value active');
    $('#editAppointmentModal .appointment-time-input').attr('data-slot', selectedSlot);
});

$('body').on('click', '.btn-cancel-paymentappointment', function (e) {
    e.preventDefault();
    var $button = $(this);
    var orderId = $button.attr('data-orderId');
    var appointmentid = $button.attr('data-appointmentid');
    $('#paymentCancelModel #cancel-order-modal').attr('orderId', orderId);
    $.spinner().start();
    $.ajax({
        url: $('#cancelmodalurl').val(),
        type: 'GET',
        data: {
            orderid: orderId,
            appointmentid: appointmentid
        },
        success: function (response) {
            $('#paymentCancelModel').html(response);
            $('.modalshow-' + orderId).modal('show');
            $.spinner().stop();
        },
        error: function () {
            toastMessageHelper.showNotification('Failed to fetch cancellation reasons');
            $.spinner().stop();
        }
    });
});

$('body').on('click', '#cancel-order-submit', function (e) {
    e.preventDefault();
    $.spinner().start();
    var selectedReason = $('input[name="cancel-reason"]:checked').val();
    var orderId = $('#paymentCancelModel #cancel-order-modal').attr('data-orderid');
    var appointmentid = $('#paymentCancelModel #cancel-order-modal').attr('data-appointmentid');
    var feedbackDescription = $('#optional-input').val();

    var cancelData = {
        reason: selectedReason,
        description: feedbackDescription || '',
        orderId: orderId,
        appointmentid: appointmentid
    };
    $('#cancelorder-confirmationmodal').attr('cancelData', JSON.stringify(cancelData));
    $('.modalshow-' + orderId).modal('hide');
    setTimeout(function () {
        $('#cancelorder-confirmationmodal').modal('show');
    }, 500);
    $.spinner().stop();
});

$('body').on('change input blur', '#optional-input', function () {
    var feedbackDescription = $(this).val().trim();
    var orderId = $('#paymentCancelModel #cancel-order-modal').attr('data-orderid');
    var $error = $('.modalshow-' + orderId + ' .descriptionoption');
    if (feedbackDescription) {
        $error.addClass('d-none');
    } else {
        $error.removeClass('d-none');
    }
});

$('body').on('click', '#cancel-order-confirm-proceed', function (e) {
    e.preventDefault();
    var $button = $(this);
    var $modal = $('#cancelorder-confirmationmodal');
    var cancelData = $modal.attr('cancelData');
    var cancelOrderUrl = $('#cancelOrderUrl').val();
    // $button.prop('disabled', true).text('PROCESSING...');
    var data = JSON.parse(cancelData);
    var requestPayload = {
        orderID: data.orderId,
        cancelReason: data.reason,
        additionalComments: data.description,
        appointmentid: data.appointmentid
    };
    $.spinner().start();
    $.ajax({
        url: cancelOrderUrl,
        type: 'POST',
        data: requestPayload,
        dataType: 'json',
        success: function (response) {
            if (response.success || response.status === 'success') {
                $modal.modal('hide');
                $('#appointmentStatusModal .status-title').text(CancelOrderTitle);
                $('#appointmentStatusModal .status-message').text(response.message || cancelOrderConfirmation);
                $('#cancelorder-confirmationmodal').modal('hide');
                $('body').removeClass('modal-open');
                $('#appointmentStatusModal').modal('show');
                // $('.status-confirmed' + data.orderId).find('span').text('Cancelled');
                $.spinner().stop();
                // setTimeout(function () { //TODO:This line will be uncommented after the required data is received from the CMR.
                //     window.location.reload();
                // }, 2000);
            } else {
                $('#appointmentStatusModal .status-title').text(cancelorderfailedtitle);
                $('#appointmentStatusModal .status-message').text(response.message || cancelOrderFailedMessage);
                $('#cancelorder-confirmationmodal').modal('hide');
                $('body').removeClass('modal-open');
                $('#appointmentStatusModal').modal('show');
                $.spinner().stop();
                // setTimeout(function () { //TODO:This line will be uncommented after the required data is received from the CMR.
                //     window.location.reload();
                // }, 2000);
                // $button.prop('disabled', false).text('PROCEED');
            }
        },
        error: function () {
            $.spinner().stop();
            toastMessageHelper.showNotification('An error occurred while cancelling the order. Please try again.');
            $button.prop('disabled', false).text('PROCEED');
        }
    });
});

$('body').on('click', '#cancel-order-confirm-goback', function (e) {
    e.preventDefault();
    $('#cancelorder-confirmationmodal').modal('hide');
    $('#cancel-order-modal').modal('show');
    $('body').addClass('modal-open');
});

$('#editAppointmentModal').on('hidden.bs.modal', function () {
    $(this).find('.select-date-picker').addClass('d-none');
    $('#edit-appointment-time').removeClass('is-invalid');
    localStorage.removeItem('vintageCarTimeSlot');
    localStorage.removeItem('astroOnlineTimeSlot');
});

$('body').on('click', '#ckc-appointment-date', function () {
    var $modal = $('#editAppointmentModal');
    var altText = $('.selected-value.slot-selected-value').attr('data-alttext');
    $modal.find('.appointment-time-input').text(altText);
    $('.selected-value.slot-selected-value').removeClass('timeslot-selected-value');
    $('#editAppointmentModal #confirm-appointment').prop('disabled', false); // Enable confirm button when user selects or changes the appointment date
});

/**
 * Handles click event for time slot selection inside Edit Appointment modal.
 * Validates whether a valid time slot is selected.
 * Adds validation error styles and shows error message if no slot is selected,
 * otherwise removes the error state.
 */
$('body').on('click', '#editAppointmentModal .custom-option-values .time-slot-value', function () {
    var $modal = $('#editAppointmentModal');
    var selectedSlot = $modal.find('.appointment-time-input').text().trim();

    if (selectedSlot === 'select your slot' || selectedSlot === '') {
        $('#edit-appointment-time').addClass('is-invalid');
        $modal.find('.select-date-picker').removeClass('d-none');
    } else {
        $('#edit-appointment-time').removeClass('is-invalid');
        $modal.find('.select-date-picker').addClass('d-none');
        $('#editAppointmentModal #confirm-appointment').prop('disabled', false); // Enable confirm button when user selects a valid time slot
    }
});

/**
 * Handles change event for appointment date input.
 * Removes validation error styles and clears the error message
 * when the user selects or updates the appointment date.
 */
$(document).on('change', '#ckc-appointment-date', function () {
    var $modal = $('#editAppointmentModal');
    $modal.find('#ckc-appointment-date').removeClass('is-invalid');
    $modal.find('.invalid-appointment-date').text('');
});

$('#appointmentStatusModal').on('hidden.bs.modal', function () {
    window.location.reload();
});
