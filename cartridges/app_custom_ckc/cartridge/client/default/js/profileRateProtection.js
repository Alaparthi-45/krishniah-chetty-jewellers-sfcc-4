'use strict';

var toastMessageHelper = require('./utils/toastMessageHelper');

/**
 * Converts a date string from `yyyy-mm-dd` to `dd/mm/yyyy`.
 * Returns the original value if it doesn't match the expected format.
 *
 * @param {string} dateString - Date string in `yyyy-mm-dd` format.
 * @returns {string} Converted date string in `dd/mm/yyyy` format.
 */
function formatDateToDDMMYYYY(dateString) {
    if (!dateString) return '';

    var match = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(dateString);

    var year = match[1];
    var month = match[2];
    var day = match[3];

    return day + '/' + month + '/' + year;
}

/**
 * Renders a static SVG progress graph into the provided container element.
 *
 * @param {HTMLElement} container - Element that will receive the SVG.
 * @param {Array<{label: string, y: number}>} trendData - Points for the yellow trend line.
 * @param {Array<{label: string, y: number, status: string}>} baselineData - Points for the green baseline markers.
 * @returns {void}
 */
function renderProgressGraph(container, trendData, baselineData) {
    if (!container) return;
    if (!Array.isArray(trendData) || !Array.isArray(baselineData)) return;
    if (trendData.length === 0 || trendData.length !== baselineData.length) return;

    var svgNS = 'http://www.w3.org/2000/svg';

    var width = 800;
    var chartHeight = 200;
    var labelHeight = 40;
    var height = chartHeight + labelHeight;

    /**
     * Formats a month label to its first three uppercase letters.
     *
     * @param {string} label - The month label to format.
     * @returns {string} The formatted month label.
     */
    function formatMonth(label) {
        return label.toString().slice(0, 3).toUpperCase();
    }

    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('width', '100%');

    var defs = document.createElementNS(svgNS, 'defs');
    var gradient = document.createElementNS(svgNS, 'linearGradient');
    gradient.setAttribute('id', 'bgGradient');
    gradient.setAttribute('x1', '0');
    gradient.setAttribute('y1', '0');
    gradient.setAttribute('x2', '0');
    gradient.setAttribute('y2', '1');

    [
        ['0%', '#1b1f1c'],
        ['55%', '#0f3b27'],
        ['100%', '#071a12']
    ].forEach(function (s) {
        var stop = document.createElementNS(svgNS, 'stop');
        stop.setAttribute('offset', s[0]);
        stop.setAttribute('stop-color', s[1]);
        gradient.appendChild(stop);
    });

    defs.appendChild(gradient);
    svg.appendChild(defs);

    /* ================= BACKGROUNDS ================= */
    var chartBg = document.createElementNS(svgNS, 'rect');
    chartBg.setAttribute('width', width);
    chartBg.setAttribute('height', chartHeight);
    chartBg.setAttribute('fill', 'url(#bgGradient)');
    svg.appendChild(chartBg);

    var labelBg = document.createElementNS(svgNS, 'rect');
    labelBg.setAttribute('y', chartHeight);
    labelBg.setAttribute('width', width);
    labelBg.setAttribute('height', labelHeight);
    labelBg.setAttribute('fill', '#2b2b2b');
    svg.appendChild(labelBg);

    /* ================= X POSITIONS ================= */
    var leftPadding = 80;
    var rightPadding = 80;
    var usableWidth = width - leftPadding - rightPadding;
    var step = usableWidth / (trendData.length - 1 || 1);

    var trendPoints = [];
    var basePoints = [];

    trendData.forEach(function (d, i) {
        trendPoints.push({
            x: leftPadding + step * i,
            y: d.y
        });
    });

    baselineData.forEach(function (d, i) {
        basePoints.push({
            x: leftPadding + step * i,
            y: d.y,
            label: d.label,
            status: d.status,
            installmentNo: d.installmentNo
        });
    });

    /* ================= YELLOW TREND LINE ================= */
    var trendLine = document.createElementNS(svgNS, 'polyline');
    var trendStr = '0,' + trendPoints[0].y + ' ';

    trendPoints.forEach(function (p) {
        trendStr += p.x + ',' + p.y + ' ';
    });

    trendStr += width + ',' + trendPoints[trendPoints.length - 1].y;

    trendLine.setAttribute('points', trendStr.trim());
    trendLine.setAttribute('fill', 'none');
    trendLine.setAttribute('stroke', '#ffda08');
    trendLine.setAttribute('stroke-width', '2');
    svg.appendChild(trendLine);

    /* ================= GREEN BASELINE ================= */
    var baseLine = document.createElementNS(svgNS, 'polyline');
    var baseStr = '0,' + basePoints[0].y + ' ';

    basePoints.forEach(function (p) {
        baseStr += p.x + ',' + p.y + ' ';
    });

    baseStr += width + ',' + basePoints[basePoints.length - 1].y;

    baseLine.setAttribute('points', baseStr.trim());
    baseLine.setAttribute('fill', 'none');
    baseLine.setAttribute('stroke', '#00c04b');
    baseLine.setAttribute('stroke-width', '2');
    svg.appendChild(baseLine);

    /* ================= MARKERS + LABELS ================= */
    basePoints.forEach(function (p, index) {
        var markerGroup = document.createElementNS(svgNS, 'g');
        markerGroup.classList.add('progress-marker');

        var safeLabel = p.label.toLowerCase().replace(/[^a-z0-9]/g, '');
        markerGroup.classList.add('progress-marker-' + safeLabel);

        markerGroup.dataset.index = index;
        markerGroup.dataset.label = p.label;
        markerGroup.dataset.status = p.status;
        markerGroup.dataset.installment = p.installmentNo;

        if (p.status === 'fail') {
            var failLine = document.createElementNS(svgNS, 'line');
            failLine.setAttribute('x1', p.x);
            failLine.setAttribute('y1', p.y);
            failLine.setAttribute('x2', p.x);
            failLine.setAttribute('y2', chartHeight);
            failLine.setAttribute('stroke', '#ffffff');
            failLine.setAttribute('stroke-dasharray', '4 4');
            failLine.setAttribute('opacity', '0.6');
            markerGroup.appendChild(failLine);
        }

        var circle = document.createElementNS(svgNS, 'circle');
        circle.setAttribute('cx', p.x);
        circle.setAttribute('cy', p.y);
        circle.setAttribute('r', 10);
        circle.setAttribute(
            'fill',
            p.status === 'fail' ? '#c50101' : '#00c04b'
        );
        markerGroup.appendChild(circle);

        var icon = document.createElementNS(svgNS, 'text');
        icon.setAttribute('x', p.x);
        icon.setAttribute('y', p.y + 4);
        icon.setAttribute('text-anchor', 'middle');
        icon.setAttribute('font-size', '12');
        icon.setAttribute('fill', '#fff');
        icon.textContent = p.status === 'fail' ? '✕' : '✓';
        markerGroup.appendChild(icon);

        svg.appendChild(markerGroup);

        var month = document.createElementNS(svgNS, 'text');
        month.setAttribute('x', p.x);
        month.setAttribute('y', chartHeight + 26);
        month.setAttribute('text-anchor', 'middle');
        month.setAttribute('font-size', '12');
        month.setAttribute('fill', '#bfc7c2');

        month.dataset.installment = p.installmentNo;
        month.dataset.label = p.label;

        month.textContent = formatMonth(p.label);
        svg.appendChild(month);
    });

    container.innerHTML = '';
    container.appendChild(svg);
}

/**
 * Animates any `.progress-bar` elements by applying their `data-progress` value
 * as a CSS width percentage.
 *
 * @returns {void}
 */
function animateProgressBars() {
    var progressBars = document.querySelectorAll('.progress-bar');
    progressBars.forEach(function (bar) {
        var progress = bar.getAttribute('data-progress');
        bar.style.width = progress + '%';
    });
}

/**
 * Processes raw graph data into trend and baseline datasets.
 * @param {Array<Object>} rawData - Raw data array from the server.
 * @returns {Object} An object containing trendData and baselineData arrays.
 */
function processGraphData(rawData) {
    if (!Array.isArray(rawData)) return { trendData: [], baselineData: [] };

    var trendData = [];
    var baselineData = [];

    rawData.forEach(function (item) {
        // Trend line uses goldValue
        trendData.push({
            y: item.goldValue
        });

        // Baseline uses installmentValue
        baselineData.push({
            y: item.installmentValue,
            label: item.month,
            status: item.status === 'pass' ? 'pass' : 'fail',
            installmentNo: item.installmentNo
        });
    });

    return { trendData, baselineData };
}

/**
 * Scales trend and baseline data proportionally to fit within a specified height.
 * @param {Array<{label: string, y: number}>} trendData - Points for the yellow trend line.
 * @param {Array<{label: string, y: number}>} baselineData - Points for the green baseline markers.
 * @param {number} height - The maximum height for scaling.
 * @returns {Object} An object containing scaled trendData and baselineData arrays.
 */
function scaleProportionally(trendData, baselineData, height) {
    var maxHeight = height || 200;
    var allValues = [];

    trendData.forEach(function (d) { allValues.push(d.y); });
    baselineData.forEach(function (d) { allValues.push(d.y); });

    var referenceMax = Math.max.apply(null, allValues);

    /**
     * Scales a value proportionally within the maxHeight.
     *
     * @param {number} value - The value to scale.
     * @returns {number} The scaled value.
     */
    function scale(value) {
        return maxHeight - (value / referenceMax) * maxHeight;
    }

    return {
        trendData: trendData.map(function (d) {
            return Object.assign({}, d, { y: scale(d.y) });
        }),
        baselineData: baselineData.map(function (d) {
            return Object.assign({}, d, { y: scale(d.y) });
        })
    };
}

/** Extracts the month name from a date string.
 * @param {string} dateStr - The date string in 'YYYY-MM-DD' format.
 * @returns {string} The month name.
 */
function getMonthFromDate(dateStr) {
    var date = new Date(dateStr);
    return date.toLocaleString('default', { month: 'long' });
}

/** Checks if a date plus 10 days is in the past compared to today.
 * @param {string} dateStr - The base date string in 'YYYY-MM-DD' format.
 * @returns {boolean} True if the date plus 10 days is in the past, false otherwise.
 */
function isPastDate(dateStr) {
    if (!dateStr) return false;

    var baseDate = new Date(dateStr);
    if (Number.isNaN(baseDate)) return false;
    baseDate.setDate(baseDate.getDate() + 10);

    var today = new Date();
    today.setHours(0, 0, 0, 0);
    return baseDate < today;
}

/** Creates and appends a payment card to the payment modal.
 * @param {Object} data - Installment data object.
 * @param {number} index - Index of the installment for checkbox identification.
 * @returns {void}
 */
function getPaymentCard(data, index) {
    var $paymentCard = $('<div>', {
        class: 'payment-card',
        'data-installment-no': data.installment,
        'data-month': getMonthFromDate(data.afdat),
        'data-duedate': data.afdat
    });

    /* ---------- Header ---------- */
    var $cardsHeader = $('<div>', { class: 'cards-header d-flex justify-content-between' });

    var $leftSection = $('<div>', { class: 'left-section d-flex' });

    var $checkboxWrapper = $('<div>', { class: 'form-check ckc-checkbox' });
    var $checkbox = $('<input>', {
        class: 'form-check-input',
        type: 'checkbox',
        checked: index === 0,
        id: 'payment-card-' + index
    });
    var $checkboxLabel = $('<label>', {
        class: 'form-check-label',
        for: 'payment-card-' + index,
        id: 'payment-card-label-' + index
    });

    $checkboxWrapper.append($checkbox, $checkboxLabel);
    var month = getMonthFromDate(data.afdat);

    var $installmentWrapper = $('<div>', { class: 'wrapper' });
    var $installmentMonth = $('<div>', { class: 'installment-month' }).text(month + ' Installment');
    var $installmentDate = $('<div>', { class: 'installment-date' }).text(formatDateToDDMMYYYY(data.afdat));

    $installmentWrapper.append($installmentMonth, $installmentDate);
    $leftSection.append($checkboxWrapper, $installmentWrapper);

    /* ---------- Right Section ---------- */
    var $rightSection = $('<div>', { class: 'right-section d-flex flex-column align-items-end' });
    var $minAmountMandatory = $('<div>', { class: 'min-amt-mandatory' });

    if (isPastDate(data.afdat)) {
        var $delayedBadge = $('<div>', { class: 'delayed-badge d-inline' }).text('Delayed');
        $rightSection.append($delayedBadge);
    }

    $rightSection.append($minAmountMandatory);

    $cardsHeader.append($leftSection, $rightSection);

    /* ---------- Body ---------- */
    var $cardsBody = $('<div>', { class: 'cards-body' });

    var $amountWrapper = $('<div>', { class: 'amount-wrapper d-flex justify-content-between' });
    var $minAmountLabel = $('<span>').text('Min Amount');
    var enrolledAmount = $('#payment-modal').data('enrolled-amount') || $('#plan-min-amount').val();
    var minAmount = Number(enrolledAmount).toFixed(0);
    var $minAmountValue = $('<span>', { class: 'payment-min-amount' }).text('\u20B9' + minAmount);

    $amountWrapper.append($minAmountLabel, $minAmountValue);

    var amountNoteMsg = $('.js-rpp-payment-amount-note').val();
    var missingAmountMsg = $('.js-rpp-payment-amount-missing-msg').val();
    var invalidAmountMsg = $('.js-rpp-payment-amount-invalid-msg').val();
    var $amountNote = $('<div>', { class: 'amount-note' }).text(amountNoteMsg);

    var $formGroup = $('<div>', { class: 'form-group d-flex flex-column' });
    var $inputWrapper = $('<span>', { class: 'd-flex' });

    var $currencySymbol = $('<span>').text('\u20B9');
    var $amountInput = $('<input>', {
        type: 'text',
        class: 'form-control installmentAmount',
        value: minAmount
    });

    $inputWrapper.append($currencySymbol, $amountInput);

    var $missingFeedback = $('<div>', { class: 'invalid-feedback missing' }).text(missingAmountMsg);
    var $invalidFeedback = $('<div>', { class: 'invalid-feedback valid' }).text(invalidAmountMsg + ' \u20B9' + minAmount);

    $formGroup.append($inputWrapper, $missingFeedback, $invalidFeedback);

    $cardsBody.append($amountWrapper, $amountNote, $formGroup);

    /* ---------- Assemble Card ---------- */
    $paymentCard.append($cardsHeader, $cardsBody);

    /* ---------- Append to any element ---------- */
    $('#payment-modal .modal-body').append($paymentCard);
}

/** Gathers all checked installment objects from the payment modal.
 *  @return {Array<Object>} Array of installment objects with installment_no, month, and amount.
 */
function getCheckedInstallmentObjects() {
    const result = [];

    $('#payment-modal .payment-card').each(function () {
        const $card = $(this);
        const $checkbox = $card.find('.form-check-input');

        if ($checkbox.prop('checked')) {
            const installmentNo = parseInt($card.data('installment-no'), 10);
            const amount = parseFloat($card.find('.installmentAmount').val());
            const month = $card.data('month');
            const installmentDueDate = $card.data('duedate');

            result.push({
                installment_no: installmentNo,
                month: month,
                amount: Number.isNaN(amount) ? 0 : amount,
                due_date: installmentDueDate
            });
        }
    });

    return result;
}

/** Populates the payment modal with payment cards based on the provided receipts.
 *
 * @param {Array<Object>} receipts - Array of receipt objects from the server.
 * @returns {void}
 */
function getPaymentDetails(receipts) {
    if (!receipts) return;
    $('#payment-modal .modal-body').empty();

    // Store enrolled amount (first installment's fakwr) for validation
    if (receipts.length > 0 && receipts[0].fakwr) {
        var enrolledAmount = String(receipts[0].fakwr).replace(/,/g, '');
        $('#payment-modal').data('enrolled-amount', enrolledAmount);
    }

    var addMonth = true;
    var index = 0;
    receipts.forEach(element => {
        if (element.status !== 'Payment Completed' && addMonth) {
            getPaymentCard(element, index);
            var pastDate = isPastDate(element.afdat);
            if (!pastDate && element.status !== 'Payment Completed') addMonth = false;
            index += 1;
        }
    });
}

$('body').on('change', '#payment-modal .payment-card .form-check-input', function () {
    const $checkbox = $(this);
    const $card = $checkbox.closest('.payment-card');

    const current = parseInt($card.data('installment-no'), 10);
    const prev = current - 1;
    const next = current + 1;

    const isChecked = $checkbox.prop('checked');

    // ---- RULE 1: can't check unless previous is checked ----
    if (isChecked && prev >= 1) {
        const $prevCheckbox = $('#payment-modal .payment-card[data-installment-no="' + prev + '"]')
            .find('.form-check-input');

        if (!$prevCheckbox.prop('checked')) {
            $checkbox.prop('checked', false); // revert
            return;
        }
    }

    // ---- RULE 2: can't uncheck if next is checked ----
    if (!isChecked) {
        const $nextCheckbox = $('#payment-modal .payment-card[data-installment-no="' + next + '"]')
            .find('.form-check-input');

        if ($nextCheckbox.length && $nextCheckbox.prop('checked')) {
            $checkbox.prop('checked', true); // revert
        }
    }
});

/** Validates that all checked installments have valid amounts.
 *
 * @returns {boolean} True if all checked installments are valid, false otherwise.
 */
function installmentValidation() {
    let isValid = true;
    var enrolledAmount = $('#payment-modal').data('enrolled-amount') || $('#plan-min-amount').val();

    $('#payment-modal .payment-card').each(function () {
        const $card = $(this);
        const $checkbox = $card.find('.form-check-input');

        if ($checkbox.prop('checked')) {
            const $amountInput = $card.find('.installmentAmount');

            if (!$amountInput.val().trim()) {
                $amountInput.parent().siblings('.invalid-feedback.missing').addClass('d-block');
                isValid = false;
            } else if (Number($amountInput.val().trim()) < Number(enrolledAmount)) {
                $amountInput.parent().siblings('.invalid-feedback.valid').addClass('d-block');
                isValid = false;
            }
        }
    });

    return isValid;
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
    var selectedPlan = ($wrapper.find('.selected-value').text() || '').trim();
    if (selectedPlan === '' || selectedPlan === $wrapper.data('placeholder')) {
        isValid = false;
        $wrapper.addClass('validation-error');
        $wrapper.find('.custom-drop-down').addClass('is-invalid');
        $wrapper.find('.custom-feedback').removeClass('d-none');
    }

    return isValid;
}

/**
 * Wires up DOM handlers for RPP plan details page.
 *
 * @returns {void}
 */
$(document).ready(function () {
    animateProgressBars();

    /**
     * Renders the payment history progress graph for a given plan container.
     *
     * @param {jQuery} $planContainer - Plan container element.
     * @returns {void}
     */
    function renderHistoryGraphForPlan($planContainer) {
        var $historySection = $planContainer.find('.history-section');
        if (!$historySection.length) return;

        var $graphContainer = $historySection.find('.progress-graph');
        var graphDataInput = $historySection.find('.graph-data').val();
        if (!$graphContainer.length || !graphDataInput) return;

        try {
            var processed = processGraphData(JSON.parse(graphDataInput));
            var visualData = scaleProportionally(
                processed.trendData,
                processed.baselineData,
                200
            );

            renderProgressGraph(
                $graphContainer[0],
                visualData.trendData,
                visualData.baselineData
            );
        } catch (e) {
            // no-op
        }
    }

    $('.plan-container').each(function () {
        var $planContainer = $(this);
        var $historySection = $planContainer.find('.history-section');
        if ($historySection.length && !$historySection.hasClass('d-none')) {
            renderHistoryGraphForPlan($planContainer);
        }
    });

    // When a user clicks on a duration option inside extension-duration-wrapper,
    // remove the validation error state and hide the error message.
    $('body').on('click', '.extension-duration-wrapper .ext-plan-duration-options .custom-option-value', function () {
        var $wrapper = $(this).closest('.extension-duration-wrapper');
        $wrapper.find('.custom-drop-down').removeClass('is-invalid');
        $wrapper.find('.custom-feedback').addClass('d-none');
    });

    // When the plan extension modal is closed,
    // reset dropdown text to placeholder,
    // remove validation error state,
    // hide error message,
    // and clear selected duration option.
    $(document).on('hidden.bs.modal', '#plan-extension-details-modal', function () {
        var $wrapper = $(this).find('.extension-duration-wrapper');
        var dataPlaceholder = $wrapper.data('placeholder');

        $('.selected-value.plan-ext-sel-val').text(dataPlaceholder);
        $wrapper.find('.custom-drop-down').removeClass('is-invalid');
        $wrapper.find('.custom-feedback').addClass('d-none');
        $wrapper.find('.ext-plan-duration-options .custom-option-value.selected').removeClass('selected');
    });

    $('body').on('click', '.make-payment-button', function (e) {
        e.preventDefault();
        $.spinner().start();
        $('.isGAAPOrder').val($(this).data('isgaapplan'));

        var url = $(this).data('url');
        var dataObj = {
            orderNo: $(this).data('orderno'),
            isGaapPlan: $(this).data('isgaapplan')
        };

        $.ajax({
            url: url,
            type: 'post',
            dataType: 'json',
            data: dataObj,
            success: function (data) {
                if (data && data.success && data.receipts.length > 0) {
                    getPaymentDetails(data.receipts);
                    let delay = false;

                    for (let i = 0; i < data.receipts.length; i++) {
                        const element = data.receipts[i];

                        // If payment completed, check only the next receipt
                        if (element.status === 'payment completed') {
                            const next = data.receipts[i + 1];
                            if (next) {
                                const date = new Date(next.afdat);
                                date.setDate(date.getDate() + 10);
                                delay = date < new Date();
                            }
                            break; // ignore the rest
                        }

                        // Normal delay check
                        const date = new Date(element.afdat);
                        date.setDate(date.getDate() + 10);

                        if (date < new Date()) {
                            delay = true;
                            break;
                        }
                    }

                    if (!delay) {
                        $('#payment-modal .modal-header .subtitle').addClass('d-none');
                    }

                    $('#payment-modal').modal('show');
                    var enrolledAmount = $('#payment-modal').data('enrolled-amount') || $('#plan-min-amount').val();
                    var minAmount = Number(enrolledAmount).toFixed(0);
                    $('.form-control.installmentAmount').eq(0).val(minAmount);
                } else {
                    var genericErrorMsg = $('.js-rpp-generic-error-msg').val();
                    toastMessageHelper.showNotification(String(genericErrorMsg));
                }
                $.spinner().stop();
            },
            error: function () {
                $.spinner().stop();
            }
        });

        $('.installmentDueDateVal').text($(this).data('duedate'));
        $('.planInstallmentubmitPaymentForm-btn').data('orderno', $(this).data('orderno'));
        $('.isGAAPOrder').val('').val($(this).data('isgaapplan'));
        $('.isExtensionPlan').val($(this).data('extensionplan'));
        $('.closedPlanExtensionModal').val('false');
        var enrolledAmount = $('#payment-modal').data('enrolled-amount') || $('#plan-min-amount').val();
        $('.payment-min-amount').text('\u20B9' + Number(enrolledAmount).toFixed(0));
        $('#selected-plan-period').val($(this).data('current-plan-period'));
    });

    $('body').on('click', '.view-details-button', function (e) {
        e.preventDefault();
        var modal = $('#view-details-modal');
        var data = $(this).data('view-details');
        if (!data) return;
        modal.find('.modal-title .values').text(data.month);
        modal.find('.reciept-no .values').text(data.recieptNo);
        modal.find('.due-date .values').text(formatDateToDDMMYYYY(data.dueDate));
        modal.find('.paid-date .values').text(formatDateToDDMMYYYY(data.paidDate));
        var enrolledAmount = $('#payment-modal').data('enrolled-amount') || $('#plan-min-amount').val();
        modal.find('.min-amount .values').text('₹' + Number(enrolledAmount).toFixed(0));
        modal.find('.paid-amount .values').text('₹' + data.paidAmount);

        modal.find('.metal-weight.gold18 .values').text(Number($(this).data('gld18wt')).toFixed(3));
        modal.find('.metal-weight.gold22 .values').text(Number($(this).data('gld22wt')).toFixed(3));
        modal.find('.metal-weight.silver .values').text(Number($(this).data('slvwt')).toFixed(3));
        modal.find('.metal-weight.platinum .values').text(Number($(this).data('pltwt')).toFixed(3));

        modal.find('.metal-rate.gold18 .values').text($(this).data('gld18rate'));
        modal.find('.metal-rate.gold22 .values').text($(this).data('gld22rate'));
        modal.find('.metal-rate.silver .values').text($(this).data('slvrate'));
        modal.find('.metal-rate.platinum .values').text($(this).data('pltrate'));
        $('#view-details-modal').modal('show');
    });

    $('body').on('input', '.payment-card .installmentAmount', function () {
        $(this).val($(this).val().replace(/\D/g, ''));
    });

    /**
     * Calculates the total amount from all checked payment cards.
     *
     * @returns {number} The total checked amount.
     */
    function getTotalCheckedAmount() {
        let total = 0;

        $('#payment-modal .payment-card').each(function () {
            const $card = $(this);
            const isChecked = $card.find('.form-check-input').prop('checked');

            if (isChecked) {
                const amount = parseFloat(
                    $card.find('.installmentAmount').val()
                );

                if (!Number.isNaN(amount)) {
                    total += amount;
                }
            }
        });

        return total;
    }

    $('body').on('click', '.planInstallmentubmitPaymentForm-btn', function (e) {
        e.preventDefault();
        var $this = $(this);
        var url = $this.data('url');
        var amount = getTotalCheckedAmount();
        $('#payment-modal .payment-card').find('.invalid-feedback.missing, .invalid-feedback.valid').removeClass('d-block');
        if (!installmentValidation()) {
            return;
        }

        // Validate installment amounts against enrolled amount (first installment amount)
        var installmentDetails = getCheckedInstallmentObjects();
        var enrolledAmount = Number($('#payment-modal').data('enrolled-amount')) || 0;

        // Check if any selected installment is less than enrolled amount
        if (enrolledAmount > 0) {
            for (var i = 0; i < installmentDetails.length; i++) {
                if (installmentDetails[i].amount < enrolledAmount) {
                    var errorMsgTemplate = $('.js-rpp-enrolled-amount-error-msg').val();
                    var errorMsg = errorMsgTemplate.replace('{0}', enrolledAmount.toFixed(0));
                    toastMessageHelper.showNotification(errorMsg);
                    return;
                }
            }
        }

        var dataObj = {
            installmentDetails: JSON.stringify(installmentDetails),
            installmentAmount: amount,
            orderNo: $('.planInstallmentubmitPaymentForm-btn').data('orderno'),
            isGAAPOrder: $('.isGAAPOrder').val(),
            isExtensionPlan: $('.isExtensionPlan').val()
        };
        if (($('.isExtensionPlan').val() === 'true') && $('.closedPlanExtensionModal').val() === 'false') {
            $('#payment-modal').modal('hide');
            $('#plan-extension-modal').modal('show');
            return;
        }
        $.spinner().start();
        $.ajax({
            url: url,
            type: 'post',
            dataType: 'json',
            data: dataObj,
            success: function (data) {
                $.spinner().stop();
                if (data && data.success) {
                    $('body').trigger('checkout:razorpaycheckout');
                } else if (data && data.message) {
                    toastMessageHelper.showNotification(data.message);
                }
            },
            error: function () {
                $.spinner().stop();
            }
        });
    });

    $('.toggle-history').on('click', function () {
        var containerId = $(this).closest('.plan-container').find('.history-section .progress-graph');
        var graphDataInput = $(this).closest('.plan-container').find('.history-section .graph-data').val();

        var processed = processGraphData(JSON.parse(graphDataInput));
        var visualData = scaleProportionally(
            processed.trendData,
            processed.baselineData,
            200
        );

        renderProgressGraph(
            containerId[0],
            visualData.trendData,
            visualData.baselineData
        );

        $(this).closest('.plan-container').find('.history-section').removeClass('d-none');
        $(this).siblings('.toggle-summary').removeClass('active');
        $(this).addClass('active');
    });

    $('.toggle-summary').on('click', function () {
        $(this).closest('.plan-container').find('.history-section').addClass('d-none');
        $(this).siblings('.toggle-history').removeClass('active');
        $(this).addClass('active');
    });

    $('body').on('click', '.plan-extension-yes-button', function (e) {
        e.preventDefault();
        $('#plan-extension-modal').modal('hide');
        $('#plan-extension-details-modal').modal('show');
        $('#plan-extension-details-modal .months').text($('#selected-plan-period').val() + ' Months');
    });

    $('.plan-extension-next-button').on('click', function (e) {
        e.preventDefault();
        var $this = $(this);
        var url = $this.data('url');
        const ul = document.querySelector('.ext-plan-duration-options');
        const selectedLI = ul.querySelector('li.selected');

        if (!dropdownValidation($('.extension-duration-wrapper'))) {
            return;
        }

        var dataObj = {
            orderNo: $('.planInstallmentubmitPaymentForm-btn').data('orderno'),
            extendedMonths: selectedLI ? selectedLI.getAttribute('value') : null,
            isGAAPOrder: $('.isGAAPOrder').val() === 'true'
        };
        $.spinner().start();
        $.ajax({
            url: url,
            type: 'post',
            dataType: 'json',
            data: dataObj,
            success: function (data) {
                $.spinner().stop();
                if (data && data.success) {
                    $('#plan-extension-details-modal').modal('hide');
                    $('#plan-extension-success-modal').modal('show');
                } else {
                    $('#plan-extension-details-modal').modal('hide');
                    $('#plan-extension-modal').modal('show');
                    var extendFailedMsg = $('.js-rpp-extension-failed-msg').val();
                    toastMessageHelper.showNotification(String(extendFailedMsg));
                }
            },
            error: function () {
                $.spinner().stop();
            }
        });
    });

    $('.plan-extension-proceed-button, .plan-extension-no-button').on('click', function (e) {
        e.preventDefault();
        $('.closedPlanExtensionModal').val('true');
        $('#plan-extension-success-modal').modal('hide');
        $('#plan-extension-modal').modal('hide');
        $('.planInstallmentubmitPaymentForm-btn').trigger('click');
    });

    /** Updates the installment receipt popup content based on the provided input element.
    * @param {jQuery} $input - jQuery object representing the input element with data attributes.
    */
    function updatePopupContent($input) {
        const $popup = $('#installment-reciept-popup');

        $popup.find('.installment-no').text($input.data('installment'));
        $popup.find('.due-date').text(formatDateToDDMMYYYY($input.data('duedate')));
        $popup.find('.paid-date').text(formatDateToDDMMYYYY($input.data('paiddate')));
        $popup.find('.minimum-amount-due').text($input.attr('data-min-amount'));
        $popup.find('.amount-paid').text('₹' + $input.data('paidamount'));
        $popup.find('.receipt-no').text($input.data('recieptno'));
        $popup.find('#download-invoice-btn').attr('data-recieptno', ($input.data('recieptno')));
        $popup.find('.additional-benefit').text($input.data('additional'));
        $popup.find('.delayed-payment').text($input.data('delayed') === 'true' ? 'Yes' : 'No');
    }

    /**
     * Checks if the viewport width is desktop size or larger.
     *
     * @returns {boolean} True if viewport is desktop size or larger, false otherwise.
     */
    function isDesktop() {
        return window.matchMedia('(min-width: 992px)').matches;
    }

    const $popup = $('#installment-reciept-popup');
    $('body').on('mouseenter', '.progress-marker, #installment-reciept-popup', function () {
        $popup.data('hide', false).removeClass('d-none');

        if ($(this).hasClass('progress-marker')) {
            $popup.data('active-container', $(this).closest('.history-section'));
        }

        var $history = $(this).closest('.history-section');
        var planId = $history.attr('data-plan-id');
        var installmentNo = this.getAttribute('data-installment');

        if (!planId || !installmentNo) return;

        var $input = $(
            '.bill-plan[data-plan-id="' + planId + '"][data-installment="' + installmentNo + '"]'
        );

        if ($input.length) {
            updatePopupContent($input);
        }
    });

    $('body').on('mouseleave', '.progress-marker, #installment-reciept-popup', function () {
        if (!isDesktop()) return;

        $popup.data('hide', true);

        setTimeout(() => {
            if ($popup.data('hide')) {
                $popup.addClass('d-none');
            }
        }, 300);
    });

    $('body').on('mousemove', '.progress-marker', function (e) {
        if (!isDesktop()) return;

        $popup.css({
            left: e.clientX - $popup.outerWidth() / 2,
            top: e.clientY - $popup.outerHeight() - 10
        });
    });

    $('body').on('click', '#installment-reciept-popup .close', function () {
        $('#installment-reciept-popup').addClass('d-none');
    });

    $('body').on('click', function (e) {
        if (!$(e.target).closest('#installment-reciept-popup').length && !$(e.target).closest('.progress-marker').length) {
            $('#installment-reciept-popup').addClass('d-none');
        }
    });

    $(window).on('scroll', function () {
        if (!isDesktop() && !$('#installment-reciept-popup').hasClass('d-none')) {
            var $activeContainer = $('#installment-reciept-popup').data('active-container');
            if ($activeContainer && $activeContainer.length) {
                var rect = $activeContainer[0].getBoundingClientRect();
                if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
                    $('#installment-reciept-popup').addClass('d-none');
                }
            }
        }
    });

    $(window).on('resize', function () {
        if (!isDesktop()) {
            $popup.css({
                top: '',
                left: ''
            });
        }
    });

    $('.plan-details-overview-section').on('click', '.history-section .buttons-section button', function () {
        $(this).closest('.buttons-wrapper').find('button').removeClass('active');
        $(this).addClass('active');
        if ($(this).hasClass('gold-graph')) {
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .gld-savedvalue').removeClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .slv-savedvalue').addClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .plt-savedvalue').addClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .saved-per-metal').val($(this).siblings('#goldsaved').val());
        } else if ($(this).hasClass('silver-graph')) {
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .gld-savedvalue').addClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .slv-savedvalue').removeClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .plt-savedvalue').addClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .saved-per-metal').val($(this).siblings('#silversaved').val());
        } else if ($(this).hasClass('platinum-graph')) {
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .gld-savedvalue').addClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .slv-savedvalue').addClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .material-price-percent .plt-savedvalue').removeClass('d-none');
            $(this).closest('.inner-container').find('.total-stats .saved-per-metal').val($(this).siblings('#platinumsaved').val());
        }
    });

    /**
     * Initializes the Slick carousel for enrollment cards on mobile devices.
     * @returns {void}
     */
    function initslick() {
        $(document).ready(function () {
            setTimeout(() => {
                $('.enrollment-card-carousel').slick({
                    dots: false,
                    arrows: false,
                    slidesToShow: 2,
                    slidesToScroll: 1,
                    adaptiveHeight: false,
                    infinite: false,

                    responsive: [
                        {
                            breakpoint: 768,
                            settings: {
                                dots: true,
                                arrows: false,
                                slidesToShow: 1.2,
                                slidesToScroll: 1,
                                adaptiveHeight: true,
                                infinite: false
                            }
                        }
                    ]
                });
            }, 500);
        });
    }

    $('#profile-tab').on('click', function () {
        if ($(window).width() < 768 && !$('.enrollment-card-carousel').hasClass('slick-initialized')) {
            initslick();
        }
    });

    $(window).on('resize', function () {
        if ($(window).width() < 768 && !$('.enrollment-card-carousel').hasClass('slick-initialized') && $('.enrollment-card-carousel').is(':visible')) {
            initslick();
        }
    });
});
