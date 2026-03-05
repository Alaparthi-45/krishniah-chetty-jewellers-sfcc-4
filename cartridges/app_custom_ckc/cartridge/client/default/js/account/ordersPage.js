'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

var activeInput = 'start';

/**
 * Resets common UI elements (charts, transaction counts) before updating tab content.
 */
function removeAllTxnCount() {
    $('.dashboard-charts-wrapper').remove();
    $('.transactions-count').removeClass('d-flex');
}

/**
 * Resets the "My Orders" start/end date inputs and updates the attached datepicker UI.
 * Clears the input values, updates the datepicker widgets (if available), and removes
 * the active state from the calendar icon.
 *
 * @returns {void}
 */
function resetDatePickers() {
    var $inputs = $('#myOrdersStartDate, #myOrdersEndDate');

    $inputs.val('');

    // If datepicker plugin is available, reset both
    if ($.fn.datepicker) {
        $inputs.datepicker('update', '');
    }

    $('.calendar-icon').removeClass('active');
}

/**
 * Resets the "My Orders" start/end date inputs and updates the attached datepicker UI.
 * Clears the input values, updates the datepicker widgets (if available), and removes
 * the active state from the calendar icon.
 *
 * @returns {void}
 */
function resetDatePickersUI() {
    if ($('.calendar-icon').hasClass('active')) return;
    var $wrapper = $('.my-orders-datepicker-popup');

    // clear selected/active days in calendar
    $wrapper.find('table td.selected, table td.active')
        .removeClass('selected active');

    // move active state from End -> Start
    $wrapper.find('.btn-date-end').removeClass('active');
    $wrapper.find('.btn-date-start').addClass('active');

    activeInput = 'start';
}

/**
 * Formats a given date into an ISO-like date string (YYYY-MM-DD).
 * Note: Uses the Date object's local timezone when extracting year/month/day.
 *
 * @param {Date|string|number} date - A Date object or a value accepted by `new Date(...)`
 * (e.g., timestamp, ISO string).
 * @returns {string} Date formatted as "YYYY-MM-DD".
 */
function formatDateISO(date) {
    var d = new Date(date);
    var month = '' + (d.getMonth() + 1);
    var day = '' + d.getDate();
    var year = d.getFullYear();

    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;

    return [year, month, day].join('-');
}

// ORDERS GLOBAL - S

// Reset things on tab change
$('body').on('click', '.my-orders-tabs-header .nav-link', function () {
    // Reset Datepicker
    resetDatePickers();
    if ($(this).hasClass('showroom-orders')) {
        $('.my-orders-type-filter').removeClass('d-none');
    } else {
        $('.my-orders-type-filter').addClass('d-none');
    }
});

var $dpHost = $('.date-range-wrapper');

$dpHost.on('changeMonth', function () {
    resetDatePickersUI();
});

$dpHost.on('changeYear', function () {
    resetDatePickersUI();
});

$('body').on('click', '.calendar-icon', function () {
    resetDatePickersUI();
});

// ORDERS GLOBAL - E

// ONLINE ORDERS - S

/**
 * Initializes the "Load More" functionality for orders.
 * Hides orders beyond the initial limit and adds a button to reveal more.
 */
function initOrderPagination() {
    var $activeContainer = $('.tab-pane.active');
    var $scope = $activeContainer.length ? $activeContainer : $(document);
    var $cards = $scope.find('.main-order-card');
    var itemsToShow = 10;

    if ($cards.length > itemsToShow) {
        $cards.slice(itemsToShow).hide();
    } else {
        $cards.show();
        $('#loadMoreOrdersBtn').parent().remove();
        return;
    }

    if ($('#loadMoreOrdersBtn').length === 0) {
        var $btnContainer = $('<div class="text-center"><button id="loadMoreOrdersBtn" class="btn ckc-button-secondary ckc-button seemore-button col-12 col-sm-4">Load More</button></div>');
        $cards.last().after($btnContainer);
    } else {
        $('#loadMoreOrdersBtn').show();
        $('#loadMoreOrdersBtn').parent().show();
        if ($cards.length > 0) {
            var $lastCard = $cards.last();
            $('#loadMoreOrdersBtn').parent().insertAfter($lastCard);
        }
    }

    $(document).off('click', '#loadMoreOrdersBtn').on('click', '#loadMoreOrdersBtn', function (e) {
        e.preventDefault();
        var $currentCards = $scope.find('.main-order-card');
        var $hiddenCards = $currentCards.filter(':hidden');
        $hiddenCards.slice(0, 10).removeClass('d-none').fadeIn();

        var remainingHidden = $currentCards.filter(':hidden').length;
        if (remainingHidden === 0) {
            $(this).parent().hide();
        }
    });
}

/**
 * Updates the "transactions count" text for Online Orders tab.
 * Counts direct children <ul> or <li> inside .order-list-container:not(.bulk-order)
 */
function updateOnlineOrdersCount() {
    $('.bulk-order').filter(function () {
        return $(this).children().length === 0;
    }).remove();

    $('.bulk-order').each(function () {
        var $wrapper = $(this);
        var $cards = $wrapper.children('.main-order-card');

        if ($cards.length === 1) {
            $wrapper.replaceWith($wrapper.children());
        }
    });

    var count = $('.order-list-container:not(.bulk-order)').children('.main-order-card').length;
    var $countEl = $('.my-orders-tabs-header .online-orders').find('.transactions-count');

    $countEl.addClass('d-flex').text(count || 0);

    $('.bulk-order').each(function () {
        $(this).find('.order-id:gt(0)').remove();
        $(this).find('.main-order-card').removeClass('main-order-card');
    });
    // $('.order-list-container:not(.bulk-order) > .order-id').remove();
    // $('.bulk-order').each(function () {
    //     $(this).find('.order-invoice-options-trigger:gt(0)').remove();
    // });

    initOrderPagination();
}

$(document).ready(function () {
    updateOnlineOrdersCount();
});
var $onlineOrdersTarget = $('#online-orders');

/**
 * Loads the Online Orders tab content via AJAX
 * @param {Date} [fromDate] Start date
 * @param {Date} [toDate] End date
 */
function loadOnlineOrders(fromDate, toDate) {
    if (!$onlineOrdersTarget.length) {
        $onlineOrdersTarget = $('#online-orders');
    }

    var url = $('.online-orders').data('action-url');
    if (!url) return;

    var params = [];
    if (fromDate && toDate) {
        params.push('fromDate=' + formatDateISO(fromDate));
        params.push('toDate=' + formatDateISO(toDate));
    }

    if (params.length > 0) {
        var sep = url.indexOf('?') > -1 ? '&' : '?';
        url = url + sep + params.join('&');
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'GET',
        success: function (data) {
            $onlineOrdersTarget.empty();
            removeAllTxnCount();
            $onlineOrdersTarget.html(data);
            updateOnlineOrdersCount();
            $.spinner().stop();
        },
        error: function (err) {
            if (err.responseJSON && err.responseJSON.redirectUrl) {
                window.location.href = err.responseJSON.redirectUrl;
            }
            $.spinner().stop();
        }
    });
}

/**
 * Checks whether the currently active filter matches the given filter key AND if the tab itself is active.
 *
 * @param {string} filterKey - Filter value to compare against (ex: 'last-3-months').
 * @param {JQuery} $tab - The tab element that was clicked.
 * @param {JQuery} [$scope] - Optional scope/root element to search within.
 * @returns {boolean} True if the tab is already active and the filter matches `filterKey`.
 */
function isActiveFilter(filterKey, $tab, $scope) {
    if ($tab && !$tab.hasClass('active')) {
        return false;
    }
    var $root = $scope && $scope.length ? $scope : $(document);
    var $activeFilter = $root.find('#collapseOne .my-orders-filter-option.active');

    return !!($activeFilter.length && $activeFilter.data('filter') === filterKey);
}

$('body').on('click', '.online-orders', function () {
    if (isActiveFilter('last-3-months', $(this))) {
        return;
    }

    var $thisMonth = $('.my-orders-filter-option').filter(function () {
        return $(this).data('filter') === 'last-3-months';
    });

    if ($thisMonth.length) {
        $thisMonth.trigger('click', ['.online-orders']);
    } else {
        loadOnlineOrders();
    }
});
// ONLINE ORDERS - E

// PAST TRANSACTIONS - S
var $targetContent = $('#past-transactions');

/**
 * Loads the Past Transactions tab content via AJAX, optionally filtered by a date range.
 * If both dates are provided, appends `fromDate` and `toDate` as query params (YYYY-MM-DD).
 * If no dates are provided, it avoids reloading when content already exists and isn't marked
 * as filtered.
 *
 * @param {Date|string|number} [fromDate] Start date (value accepted by `new Date(...)`).
 * @param {Date|string|number} [toDate] End date (value accepted by `new Date(...)`).
 * @returns {void}
 */
function loadPastTransactions(fromDate, toDate) {
    var $btn = $('.past-transactions');
    var url = $btn.data('url');

    if (fromDate && toDate) {
        var sep = url.indexOf('?') > -1 ? '&' : '?';
        url = url + sep + 'fromDate=' + formatDateISO(fromDate) + '&toDate=' + formatDateISO(toDate);
        $targetContent.data('filtered', true);
    } else if ($targetContent.children().length > 0 && !$targetContent.data('filtered')) {
        // If simply clicking the tab and we already have content (and it wasn't a search result), skip
        return;
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'GET',
        success: function (data) {
            $targetContent.empty();
            removeAllTxnCount();
            $targetContent.html(data);
            var $charts = $targetContent.find('.dashboard-charts-wrapper').first().detach();
            var $intro = $('section.my-orders-intro').first();

            if ($charts.length && $intro.length) {
                // place it after the description (or just append if not found)
                $intro.find('.dashboard-charts-wrapper').remove();
                var $desc = $intro.find('.my-orders-description').last();
                if ($desc.length) {
                    $charts.insertAfter($desc);
                } else {
                    $intro.append($charts);
                }
            }

            var count = $('#past-transactions').find('li.bill-card').length;
            var $countEl = $('.my-orders-tabs-header .past-transactions').find('.transactions-count');
            $countEl.addClass('d-flex').text(count);

            $.spinner().stop();
        },
        error: function () {
            var errorMsg = $targetContent.data('error');
            if (errorMsg) {
                toastMessageHelper.showNotification(errorMsg);
            }
            $.spinner().stop();
        }
    });
}

// initiate filter on tab click
$('body').on('click', '.past-transactions', function () {
    if (isActiveFilter('last-3-months', $(this))) {
        return;
    }
    // On tab click, load default "This Month" filter if empty
    var $thisMonth = $('.my-orders-filter-option').filter(function () {
        return $(this).data('filter') === 'last-3-months';
    });

    if ($thisMonth.length) {
        $thisMonth.trigger('click', ['.past-transactions']);
    } else {
        loadPastTransactions();
    }
});

// PAST TRANSACTIONS - E

// SHOWROOM ORDERS - S
var $showroomTarget = $('#showroom-orders');

/**
 * Loads the Showroom Orders tab content via AJAX
 * @param {Date} [fromDate] Start date
 * @param {Date} [toDate] End date
 */
function loadShowroomOrders(fromDate, toDate) {
    var $btn = $('.showroom-orders');
    var url = $btn.data('url');

    // Get filter type
    var filterType = $('.my-orders-type-filter .my-orders-filter-option.active').data('filter');
    var designOrders = (filterType === 'design-orders');

    var params = [];
    if (fromDate && toDate) {
        params.push('startDate=' + formatDateISO(fromDate));
        params.push('endDate=' + formatDateISO(toDate));
    }

    if (designOrders) {
        params.push('designOrders=true');
    }

    if (params.length > 0) {
        var sep = url.indexOf('?') > -1 ? '&' : '?';
        url = url + sep + params.join('&');
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'GET',
        success: function (data) {
            $showroomTarget.empty();
            removeAllTxnCount();
            $showroomTarget.html(data);

            var count = $('#showroom-orders').find('li.bill-card').length;
            var $countEl = $('.my-orders-tabs-header .showroom-orders').find('.transactions-count');
            $countEl.addClass('d-flex').text(count);

            $.spinner().stop();
        },
        error: function () {
            $.spinner().stop();
        }
    });
}

$('body').on('click', '.showroom-orders', function () {
    if (isActiveFilter('last-3-months', $(this))) {
        return;
    }
    var $thisMonth = $('.my-orders-filter-option').filter(function () {
        return $(this).data('filter') === 'last-3-months';
    });
    if ($thisMonth.length) {
        $thisMonth.trigger('click', ['.showroom-orders']);
    } else {
        loadShowroomOrders();
    }
});
// SHOWROOM ORDERS - E

// PREPAID GIFT VOUCHERS - S
var $prepaidGiftVouchersTarget = $('#prepaid-gift-vouchers');

/**
 * Loads the Prepaid Gift Vouchers tab content via AJAX
 * @param {Date} [fromDate] Start date
 * @param {Date} [toDate] End date
 */
function loadPrepaidGiftVouchers(fromDate, toDate) {
    var $btn = $('.prepaid-gift-vouchers');
    var url = $btn.data('url');

    var params = [];
    if (fromDate && toDate) {
        params.push('fromDate=' + formatDateISO(fromDate));
        params.push('toDate=' + formatDateISO(toDate));
    }

    if (params.length > 0) {
        var sep = url.indexOf('?') > -1 ? '&' : '?';
        url = url + sep + params.join('&');
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'GET',
        success: function (data) {
            $prepaidGiftVouchersTarget.empty();
            // Remove any existing dashboard charts if they are redrawn or managed globally
            removeAllTxnCount();

            $prepaidGiftVouchersTarget.html(data);

            var count = $('#prepaid-gift-vouchers').find('li.bill-card').length;
            var $countEl = $('.my-orders-tabs-header .prepaid-gift-vouchers').find('.transactions-count');
            $countEl.addClass('d-flex').text(count);

            $.spinner().stop();
        },
        error: function () {
            $.spinner().stop();
        }
    });
}

$('body').on('click', '.prepaid-gift-vouchers', function () {
    if (isActiveFilter('last-3-months', $(this))) {
        return;
    }
    var $thisMonth = $('.my-orders-filter-option').filter(function () {
        return $(this).data('filter') === 'last-3-months';
    });
    if ($thisMonth.length) {
        $thisMonth.trigger('click', ['.prepaid-gift-vouchers']);
    } else {
        loadPrepaidGiftVouchers();
    }
});
// PREPAID GIFT VOUCHERS - E

// PAPER ORDERS - S
var $paperGoldTarget = $('#paper-gold');
var $paperSilverTarget = $('#paper-silver');

/**
 * Loads Paper Orders tab content via AJAX
 * @param {string} orderType - 'paper-gold' or 'paper-silver'
 * @param {Date} [fromDate] Start date
 * @param {Date} [toDate] End date
 */
function loadPaperOrders(orderType, fromDate, toDate) {
    if (!$paperGoldTarget.length) {
        $paperGoldTarget = $('#paper-gold');
        $paperSilverTarget = $('#paper-silver');
    }

    var $target = (orderType === 'paper-gold') ? $paperGoldTarget : $paperSilverTarget;
    var $btn = $('.' + orderType);
    var url = $btn.data('url');

    var params = [];
    if (fromDate && toDate) {
        params.push('startDate=' + formatDateISO(fromDate));
        params.push('endDate=' + formatDateISO(toDate));
    }

    if (params.length > 0) {
        var sep = url.indexOf('?') > -1 ? '&' : '?';
        url = url + sep + params.join('&');
    }

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'GET',
        success: function (data) {
            $target.empty();
            removeAllTxnCount();

            $target.html(data);

            var count = $target.find('li.bill-card').length;
            var $countEl = $('.my-orders-tabs-header .' + orderType).find('.transactions-count');
            $countEl.addClass('d-flex').text(count);

            $.spinner().stop();
        },
        error: function () {
            $.spinner().stop();
        }
    });
}

$('body').on('click', '.paper-gold', function () {
    if (isActiveFilter('last-3-months', $(this))) {
        return;
    }
    var $thisMonth = $('.my-orders-filter-option').filter(function () {
        return $(this).data('filter') === 'last-3-months';
    });
    if ($thisMonth.length) {
        $thisMonth.trigger('click', ['.paper-gold']);
    } else {
        loadPaperOrders('paper-gold');
    }
});

$('body').on('click', '.paper-silver', function () {
    if (isActiveFilter('last-3-months', $(this))) {
        return;
    }
    var $thisMonth = $('.my-orders-filter-option').filter(function () {
        return $(this).data('filter') === 'last-3-months';
    });
    if ($thisMonth.length) {
        $thisMonth.trigger('click', ['.paper-silver']);
    } else {
        loadPaperOrders('paper-silver');
    }
});
// PAPER ORDERS - E

// Date Picker - S
/**
 * Initializes the "My Orders" date range picker behavior.
 *
 * Attaches a single Bootstrap Datepicker instance to the `.date-range-wrapper` and
 * uses two inputs (`#myOrdersStartDate`, `#myOrdersEndDate`) as the range fields.
 * Provides UI controls to switch between selecting "start" and "end" dates, moves the
 * `.date-range-display` controls into the visible datepicker popup, enforces valid ranges
 * (end cannot be before start, start cannot be after end), and hides the picker after
 * the end date is selected.
 *
 * Dependencies:
 * - jQuery
 * - Bootstrap Datepicker (or compatible `$.fn.datepicker`)
 * - Markup expects `.date-range-wrapper`, `#myOrdersStartDate`, `#myOrdersEndDate`,
 *   `.calendar-icon[data-toggle="datepicker"]`, `.btn-date-start`, `.btn-date-end`,
 *   and `.date-range-display`.
 *
 * @returns {void}
 */
function initMyOrdersDatePicker() {
    var $wrapper = $('.date-range-wrapper');
    var $startDate = $('#myOrdersStartDate');
    var $endDate = $('#myOrdersEndDate');
    var $calendarIcon = $('.calendar-icon[data-toggle="datepicker"]');
    var $btnStartDate = $('.btn-date-start');
    var $btnEndDate = $('.btn-date-end');

    if (!$wrapper.length || !$startDate.length || !$endDate.length) return;

    var today = new Date();

    // If you really want custom day labels globally:
    $.fn.datepicker.dates.en.daysMin = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

    // ONE datepicker init (range mode)
    $wrapper.datepicker({
        format: 'dd/mm/yyyy',
        autoclose: false,
        todayHighlight: true,
        endDate: today,
        container: '.my-orders-filters',
        orientation: 'bottom left',
        weekStart: 1
    });

    /**
     * Moves the custom date range display buttons/labels into the Bootstrap Datepicker popup.
     * It ensures the display is prepended to the popup content and visible.
     */
    function moveDisplayIntoPicker() {
        $('.table-condensed .prev').text('');
        $('.table-condensed .next').text('');

        var $display = $('.date-range-display');
        var $dp = $('.datepicker.datepicker-dropdown:visible').last();
        if (!$dp.length || !$display.length) return;

        if (!$display.parent().is($dp)) {
            $display
                .addClass('d-flex')
                .removeClass('d-none')
                .detach()
                .prependTo($dp);
            $dp.addClass('my-orders-datepicker-popup');
        } else {
            $display.addClass('d-flex').removeClass('d-none');
        }
    }

    // Since both inputs share ONE popup, one handler is enough
    $startDate.add($endDate).on('show', moveDisplayIntoPicker);

    /**
     * Shows the datepicker popup for the specified input ('start' or 'end').
     * Updates active state of buttons and triggers focus on the correct input.
     * @param {string} which - 'start' or 'end'
     */
    function showPicker(which) {
        activeInput = which;

        if (which === 'start') {
            $btnStartDate.addClass('active');
            $btnEndDate.removeClass('active');

            $startDate.trigger('focus');
            $wrapper.datepicker('show'); // show the shared picker
        } else {
            $btnEndDate.addClass('active');
            $btnStartDate.removeClass('active');

            $endDate.trigger('focus');
            $wrapper.datepicker('show');
        }
    }

    // Icon click -> open the active input (still same popup)
    $calendarIcon.on('click', function (e) {
        e.preventDefault();
        showPicker(activeInput);
    });

    $btnStartDate.on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        showPicker('start');
    });

    $btnEndDate.on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        showPicker('end');
    });

    var suppressEndChange = false;

    $startDate.on('changeDate', function (e) {
        if (activeInput !== 'start') return;

        // prevent end < start
        $endDate.datepicker('setStartDate', e.date);

        setTimeout(function () {
            // If end was empty (fresh journey) OR plugin copied start -> end, clear it
            if (!$endDate.val()) {
                $endDate.datepicker('update', e.date);
            }

            showPicker('end'); // move user to pick end
        }, 0);
    });

    $endDate.on('changeDate', function (e) {
        if (suppressEndChange) return;
        if (activeInput !== 'end') return;

        // var endStr = e.format('dd/mm/yyyy');

        // prevent start > end
        $startDate.datepicker('setEndDate', e.date);

        setTimeout(function () {
            $wrapper.datepicker('hide');
        }, 0);
    });
}

initMyOrdersDatePicker();

$(document).on('mousedown touchstart', function (e) {
    var $dp = $('.my-orders-datepicker-popup.datepicker.datepicker-dropdown:visible');
    if (!$dp.length) return;

    var $target = $(e.target);

    var clickedInsidePicker = $target.closest('.datepicker').length > 0;
    var clickedOnInputsOrIcon = $target.closest('#myOrdersStartDate, #myOrdersEndDate, .calendar-icon, .date-range-wrapper').length > 0;

    if (!clickedInsidePicker && !clickedOnInputsOrIcon) {
        $(document).trigger('myorders:datepicker:outsideclick');
    }
});

// example listener
$(document).on('myorders:datepicker:outsideclick', function () {
    $('.calendar-icon').removeClass('active');
    var startDateStr = $('#myOrdersStartDate').val();
    var endDateStr = $('#myOrdersEndDate').val();

    if (startDateStr !== '' && endDateStr !== '') {
        $('.calendar-icon').addClass('active');
        // Make call here
        var partsStart = startDateStr.split('/');
        var partsEnd = endDateStr.split('/');

        if (partsStart.length === 3 && partsEnd.length === 3) {
            var fromDate = new Date(partsStart[2], partsStart[1] - 1, partsStart[0]);
            var toDate = new Date(partsEnd[2], partsEnd[1] - 1, partsEnd[0]);
            toDate.setHours(23, 59, 59, 999);

            // Check if dates have changed since last load
            var lastFromDate = $(document).data('lastLoadFromDate');
            var lastToDate = $(document).data('lastLoadToDate');

            var datesChanged = !lastFromDate || !lastToDate || fromDate.getTime() !== lastFromDate.getTime() || toDate.getTime() !== lastToDate.getTime();

            if (!datesChanged) {
                return;
            }

            // Store the current dates for next comparison
            $(document).data('lastLoadFromDate', fromDate);
            $(document).data('lastLoadToDate', toDate);

            if (startDateStr === endDateStr) {
                return;
            }

            // Override Time Filter UI
            $('.my-orders-date-filter .my-orders-filter-option').removeClass('active');
            $('.my-orders-date-filter-btn').removeClass('active');
            $('.my-orders-date-filter-btn .my-orders-filter-label').html('Custom Range');

            if ($('.showroom-orders').hasClass('active')) {
                loadShowroomOrders(fromDate, toDate);
            } else if ($('.past-transactions').hasClass('active')) {
                loadPastTransactions(fromDate, toDate);
            } else if ($('.prepaid-gift-vouchers').hasClass('active')) {
                loadPrepaidGiftVouchers(fromDate, toDate);
            } else if ($('.paper-gold').hasClass('active')) {
                loadPaperOrders('paper-gold', fromDate, toDate);
            } else if ($('.paper-silver').hasClass('active')) {
                loadPaperOrders('paper-silver', fromDate, toDate);
            } else if ($('.online-orders').hasClass('active')) {
                loadOnlineOrders(fromDate, toDate);
            }
        }
    }
});

// DATE PICKER - E

// FILTERS - S

$(document).on('click', function (e) {
    var $target = $(e.target);
    $('.my-orders-filter-dropdown').each(function () {
        var $dropdown = $(this);
        var dropdownId = '#' + $dropdown.attr('id');
        var isOutside = !$target.closest(dropdownId).length && !$target.closest('[data-target="' + dropdownId + '"]').length;
        if (isOutside) {
            $dropdown.collapse('hide');
        }
    });
});

// apply filter on option drop down option click
$('body').on('click', '.my-orders-date-filter .my-orders-filter-option', function (e, forcedTab) {
    resetDatePickers();
    var $this = $(this);

    // Add active class
    $this.closest('.my-orders-filter-dropdown').find('.my-orders-filter-option').removeClass('active');
    $this.addClass('active');
    $('.my-orders-date-filter-btn').addClass('active');

    var filterId = $this.data('filter');

    var from = new Date();
    var to = new Date();
    from.setHours(0, 0, 0, 0);
    to.setHours(23, 59, 59, 999);

    if (filterId === 'this-month') {
        from.setDate(1);
    } else if (filterId === 'last-month') {
        from.setDate(1);
        from.setMonth(from.getMonth() - 1);

        to = new Date(from.getFullYear(), from.getMonth() + 1, 0);
        to.setHours(23, 59, 59, 999);
    } else if (filterId === 'last-3-months') {
        from.setMonth(from.getMonth() - 3);
    } else if (filterId === 'last-6-months') {
        from.setMonth(from.getMonth() - 6);
    } else if (filterId === 'this-year') {
        from.setMonth(0, 1);
    } else if (filterId === 'last-year') {
        from.setFullYear(from.getFullYear() - 1);
        from.setMonth(0, 1);

        to.setFullYear(to.getFullYear() - 1);
        to.setMonth(11, 31);
        to.setHours(23, 59, 59, 999);
    }

    // Update button label
    $('.my-orders-date-filter-btn .my-orders-filter-label').html($this.text());
    $(this).closest('.my-orders-filter-dropdown').collapse('hide');

    if (forcedTab === '.showroom-orders' || (!forcedTab && $('.showroom-orders').hasClass('active'))) {
        loadShowroomOrders(from, to);
    } else if (forcedTab === '.past-transactions' || (!forcedTab && $('.past-transactions').hasClass('active'))) {
        loadPastTransactions(from, to);
    } else if (forcedTab === '.prepaid-gift-vouchers' || (!forcedTab && $('.prepaid-gift-vouchers').hasClass('active'))) {
        loadPrepaidGiftVouchers(from, to);
    } else if (forcedTab === '.paper-gold' || (!forcedTab && $('.paper-gold').hasClass('active'))) {
        loadPaperOrders('paper-gold', from, to);
    } else if (forcedTab === '.paper-silver' || (!forcedTab && $('.paper-silver').hasClass('active'))) {
        loadPaperOrders('paper-silver', from, to);
    } else if (forcedTab === '.online-orders' || (!forcedTab && $('.online-orders').hasClass('active'))) {
        loadOnlineOrders(from, to);
    }
});

// Check URL parameter and trigger past-transactions tab on page load
var urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('past-transactions') === 'true') {
    // Remove the parameter from URL to prevent re-triggering on refresh
    urlParams.delete('past-transactions');
    var newUrl = window.location.pathname;
    if (urlParams.toString()) {
        newUrl += '?' + urlParams.toString();
    }
    window.history.replaceState({}, '', newUrl);

    // Activate the past-transactions tab
    $('.nav-pills .nav-link').removeClass('active');

    // Show the past-transactions content
    $('.tab-pane').removeClass('show active');
    $('#past-transactions').addClass('show active');

    // Trigger click to load data
    $('.nav-pills .past-transactions').trigger('click');
} else if (urlParams.get('orderID') && urlParams.get('orderToken')) {
    urlParams.delete('orderID');
    urlParams.delete('orderToken');
    var updateUrl = window.location.pathname;
    if (urlParams.toString()) {
        updateUrl += '?' + urlParams.toString();
    }
    window.history.replaceState({}, '', updateUrl);
    $('.nav-pills .nav-link').removeClass('active');
    $('.nav-pills .showroom-orders').addClass('active');

    // Show filter for showroom orders which is normally handled by tab click
    $('.my-orders-type-filter').removeClass('d-none');

    $('.tab-pane').removeClass('show active');
    $('#showroom-orders').addClass('show active');

    loadShowroomOrders();
}

$('body').on('click', '.my-orders-type-filter .my-orders-filter-option', function () {
    var $this = $(this);

    // Add active class
    $this.closest('.my-orders-filter-dropdown').find('.my-orders-filter-option').removeClass('active');
    $this.addClass('active');

    // Update button label
    $('.my-orders-type-filter-btn .my-orders-filter-label').html($this.text());

    // Trigger update based on current date context
    if ($('.calendar-icon').hasClass('active')) {
        $(document).trigger('myorders:datepicker:outsideclick');
    } else {
        // use whatever date filter is active (default is This Month)
        var $activeDate = $('.my-orders-date-filter .my-orders-filter-option.active');
        if ($activeDate.length) {
            $activeDate.trigger('click');
        } else {
            // Fallback
            loadShowroomOrders();
        }
    }
});

// FILTERS - E

// ORDER TRACKING - S

/**
 * Update the width of the order status timeline connectors
 */
function updateTimelineConnectors() {
    $('.order-status-timeline').each(function () {
        var $items = $(this).find('.order-status-item');

        $items.each(function (index) {
            if (index === $items.length - 1) return; // Skip last item

            var $currentItem = $(this);
            var $nextItem = $items.eq(index + 1);

            var $currentSpan = $currentItem.find('.success, .to-be-executed, .inprogress');
            var $nextSpan = $nextItem.find('.success, .to-be-executed, .inprogress');

            if ($currentSpan.length && $nextSpan.length) {
                // Determine the distance between the right edge of the current icon
                // and the left edge of the next icon using screen coordinates.
                var currentSpanRight = $currentSpan.offset().left + $currentSpan.outerWidth();
                var nextSpanLeft = $nextSpan.offset().left;

                var width = nextSpanLeft - currentSpanRight;

                // Ensure non-negative width
                if (width < 0) width = 0;

                $currentSpan[0].style.setProperty('--line-width', width + 'px');
            }
        });
    });
}

/**
 * Loads order details into the main content area
 * @param {string} url - The URL to fetch order details from
 * @param {function} [callback] - Function to run after details load
 */
function loadOrderDetails(url, callback) {
    var $targetContainer = $('.account-main-content');

    $targetContainer.data('current-order-url', url);

    $.spinner().start();
    $.ajax({
        url: url,
        method: 'GET',
        success: function (response) {
            var $newContent = $('<div>').append($.parseHTML(response));
            var $mainContent = $newContent.find('#maincontent');

            $targetContainer.children().remove();

            if ($mainContent.length) {
                $targetContainer.append($mainContent.html());
            } else {
                $targetContainer.append(response);
            }

            updateTimelineConnectors();

            // $('.order-tracking-wrapper .order-invoice-options-trigger:gt(0)').remove();

            var params = new URLSearchParams(window.location.search);
            var trackingNumber = params.get('trackingNumber');
            var scrollToTargetCard = false;

            if (trackingNumber) {
                $('.bill-card').each(function () {
                    var $card = $(this);
                    var $trackingElements = $card.find('.tracking-number');
                    var found = false;

                    $trackingElements.each(function () {
                        if ($(this).text().trim() === trackingNumber) {
                            found = true;
                            return false;
                        }
                        return true;
                    });

                    if (found) {
                        var headerHeight = $('.header').outerHeight();
                        $('html, body').animate({
                            scrollTop: $card.offset().top - headerHeight
                        }, 500);
                        scrollToTargetCard = true;
                        return false;
                    }
                    return true;
                });
            }

            if (!scrollToTargetCard) {
                window.scrollTo(0, 0);
            }

            $.spinner().stop();
            if (callback) callback();
        },
        error: function () {
            $.spinner().stop();
        }
    });
}
window.loadOrderDetails = loadOrderDetails;

$(document).on('click', '.track-order', function (e) {
    e.preventDefault();
    $('.my-orders-section .modal.invoice-options-modal').remove();
    var url = $(this).attr('href');
    loadOrderDetails(url);
});

$(document).on('click', '.track-order-card', function (e) {
    if ($(e.target).closest('a, button, input, .stone-details-wrapper').length) {
        return;
    }
    if (window.getSelection().toString().length > 0) {
        return;
    }

    e.preventDefault();
    var url = $(this).data('href');
    if (url) {
        loadOrderDetails(url);
    }
});

// Check for tracking URL and trigger order details load
if (urlParams.get('trackingUrl')) {
    loadOrderDetails(urlParams.get('trackingUrl'));
}

$(window).on('resize', updateTimelineConnectors);

$(document).on('click', '.order-header-bar', function (e) {
    e.preventDefault();
    $.spinner().start();
    window.location.reload();
});

// ORDER TRACKING - E

// Reason selection

// Show Modal
$(document).on('show.bs.modal', '#returnOrderModal', function (event) {
    var button = $(event.relatedTarget);
    var modal = $(this);
    var confirmBtn = modal.find('.return-confirm-btn');

    // Copy data
    var dataAttrs = ['order-id', 'order-summary-id', 'product-id', 'line-item-id', 'quantity', 'price', 'currency-code', 'return-url'];
    dataAttrs.forEach(function (attr) {
        confirmBtn.data(attr, button.data(attr));
        confirmBtn.attr('data-' + attr, button.data(attr));
    });

    // Reset
    modal.find('.return-reason-radio').prop('checked', false);
    modal.find('.additional-comments').val('');
});

// Confirm Button (in Reason Modal)
$(document).on('click', '.return-confirm-btn', function (e) {
    e.preventDefault();
    var selectedReason = $('.return-reason-radio:checked').val();
    var additionalComments = $('.additional-comments').val() || '';
    var $btn = $(this);
    if (!selectedReason) {
        toastMessageHelper.showNotification($btn.data('reason-required-msg'));
        return;
    }

    $('#returnOrderModal').modal('hide');
    $('#returnOrderModal').one('hidden.bs.modal', function () {
        // Persist data to the final submit button
        var confirmModalBtn = $('.submit-return-request-btn');

        var dataAttrs = ['order-id', 'order-summary-id', 'product-id', 'line-item-id', 'quantity', 'price', 'currency-code', 'return-url'];
        dataAttrs.forEach(function (attr) {
            confirmModalBtn.data(attr, $btn.data(attr));
        });
        confirmModalBtn.data('reason', selectedReason);
        confirmModalBtn.data('comments', additionalComments);

        $('#returnConfirmModal').modal('show');
    });
});

// Submit Return Request (Final "YES")
$(document).on('click', '.submit-return-request-btn', function (e) {
    e.preventDefault();
    var $btn = $(this);
    var reason = $btn.data('reason');

    var returnData = {
        orderId: $btn.data('order-id'),
        currencyCode: $btn.data('currency-code'),
        summaryId: $btn.data('order-summary-id'),
        lineItems: [{
            id: $btn.data('line-item-id'),
            sfccProductId: $btn.data('product-id'),
            comments: $btn.data('comments') || '',
            quantity: $btn.data('quantity') || 1,
            reason: reason,
            qMax: $btn.data('quantity') || 1,
            price: $btn.data('price')
        }]
    };

    var url = $btn.data('return-url');

    $.spinner().start();

    $.ajax({
        url: url,
        type: 'POST',
        data: { returnData: JSON.stringify(returnData) },
        success: function (res) {
            $.spinner().stop();
            $('#returnConfirmModal').modal('hide');
            if (res.success) {
                var detailsUrl = null;
                var containerUrl = $('.account-main-content').data('current-order-url');

                if (containerUrl && containerUrl.indexOf(returnData.summaryId) > -1) {
                    detailsUrl = containerUrl;
                }

                if (detailsUrl) {
                    loadOrderDetails(detailsUrl, function () {
                        $('#returnSuccessModal').modal('show');
                    });
                }
            } else {
                toastMessageHelper.showNotification(res.errorMessage);
            }
        },
        error: function (err) {
            $.spinner().stop();
            $('#returnConfirmModal').modal('hide');
            toastMessageHelper.showNotification(err.responseJSON.errorMessage);
        }
    });
});

$(document).ready(function () {
    initOrderPagination();
});
