'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');
var $rateProtectionPlanModal = $('#rateProtectionPlanModal');

$(document).ready(function () {
    $('body').on('click', '.benefit-box', function () {
        $(this).siblings('.benefit-box').removeClass('selected');
        $(this).addClass('selected');
        var benefitType = $(this).data('value');
        var $redeemBtn = $(this).closest('.plan-card').find('.redeem-btn, .open-status-redeem-btn');
        $redeemBtn.attr('data-benefit-type', benefitType);
        $redeemBtn.prop('disabled', false);
    });

    $('body').on('click', '.see-benefits, .close-benefits', function () {
        var $card = $(this).closest('.plan-card');
        var $benefits = $card.find('.benefits');
        var $see = $card.find('.see-benefits');
        var $close = $card.find('.close-benefits');
        var $planFooter = $card.find('.plan-footer');

        $benefits.toggleClass('d-none');
        $see.toggleClass('d-none');
        $close.toggleClass('d-none');
        if (!$benefits.hasClass('d-none')) {
            $benefits.addClass('d-flex');
            $planFooter.removeClass('close-benefits-section');
        } else {
            $benefits.removeClass('d-flex');
            $planFooter.addClass('close-benefits-section');
        }
    });
});
$('body').on('click', '.open-status-redeem-btn', function () {
    var planData = $(this).data('plan');
    var url = $(this).data('url');
    var benefitType = $(this).data('benefit-type');
    var planId = $(this).data('plan-id');

    $('#rateProtectionPlanModal').modal('hide');
    var modal = $('#openStatusRedeemModal');
    modal.modal('show');
    var $redeemBtn = modal.find('.redeem-btn');
    $redeemBtn.attr('data-plan', JSON.stringify(planData));
    $redeemBtn.attr('data-url', url);
    $redeemBtn.attr('data-benefit-type', benefitType);
    $redeemBtn.attr('data-plan-id', planId);
    $redeemBtn.prop('disabled', false);
});
$('body').on('click', '#openStatusRedeemModal .close-modal', function () {
    $('#openStatusRedeemModal').modal('hide');
    $('#rateProtectionPlanModal').modal('show');
});
// Use delegation to bind future elements
$('body').on('click', '#rateProtectionPlanModal .tab-btn', function () {
    $('#rateProtectionPlanModal .tab-btn').removeClass('active');
    $(this).addClass('active');

    var target = $(this).data('target');

    $('#rateProtectionPlanModal .plans-section').addClass('d-none');
    $('#rateProtectionPlanModal ' + target).removeClass('d-none');
});
module.exports = function () {
    $('body').on('click', '.rate-protection-plan-section, .rate-protection', function () {
        var $rppCta = $(this).find('.rate-protection-btn');
        var url = $rppCta.data('url');
        var rateErrorMsg = $rppCta.data('rate-error-msg');
        if (!url) return;

        $.spinner().start();
        $.ajax({
            url: url,
            method: 'GET',
            dataType: 'html',
            success: function (html) {
                $('body').append(html);
                $('#rateProtectionPlanModal').modal('show');
                $.spinner().stop();
            },
            error: function () {
                $.spinner().stop();
                toastMessageHelper.showNotification(null, rateErrorMsg, 'rateProtectionPlan');
            }
        });
    });

    /**
     * Update cart line-item totals and discount UI.
     *
     * Iterates provided items and updates the DOM for each line item:
     * - Writes adjusted/non-adjusted gross prices
     * - Shows/hides strike-through based on `nonAdjustedGrossPrice`
     * - Controls percentage badge visibility based on ERP override and RPP redemption
     *
     * Visibility rules:
     * - Hide percentage when `item.hidePercentageAfterRPP` is true
     * - Hide percentage when `item.hasErpOverride` is true
     * - Show percentage when `total.percentage` is a positive number and neither of above applies
     *
     * @param {Array<Object>} items - Array of cart items from `basketModel.items`.
     * @param {string} items[].UUID - Unique identifier of the line item used to locate DOM container.
     * @param {Object} items[].priceTotal - Totals object for the item.
     * @param {string} [items[].priceTotal.adjustedGrossPrice] - Formatted adjusted gross price HTML.
     * @param {string} [items[].priceTotal.nonAdjustedGrossPrice] - Formatted original gross price HTML for strike-through.
     * @param {number|string} [items[].priceTotal.percentage] - Numeric percentage discount (e.g., 4.86) used for badge.
     * @param {boolean} [items[].hasErpOverride] - True when ERP discount override exists for the item.
     * @param {boolean} [items[].hidePercentageAfterRPP] - True to suppress percentage display after RPP redemption.
     */
    function rppDiscountAmountApplied(items) {
        if (!items || !items.length) return;
        items.forEach(function (item) {
            if (!item || !item.UUID || !item.priceTotal) return;
            var $container = $('.line-item-total-' + item.UUID);
            if (!$container.length) return;

            var total = item.priceTotal;
            var $totalPrice = $container.find('.total-price');
            var $strike = $container.find('.strike-through');
            var $discount = $container.find('.discount-price');
            var $offText = $discount.find('.off-text');
            var hidePercentageAfterRPP = item && item.hidePercentageAfterRPP === true;

            if (total.adjustedGrossPrice) {
                $totalPrice.empty().append(total.adjustedGrossPrice);
            }
            if (total.nonAdjustedGrossPrice) {
                $('.erp-testing-rpp').removeClass('d-none');
            } else {
                $('.erp-testing-rpp').addClass('d-none');
            }
            if ($strike.length) {
                if (total.nonAdjustedGrossPrice) {
                    $strike.empty();
                    $totalPrice.empty().append(total.nonAdjustedGrossPrice);
                } else {
                    $strike.empty();
                }
            }

            var showPercent = !hidePercentageAfterRPP && !item.hasErpOverride && total.percentage && Number(total.percentage) > 0;
            if ($offText.length) {
                var offTextValue = '';
                if (!hidePercentageAfterRPP && showPercent) {
                    offTextValue = (total.percentage + '% OFF');
                }
                $offText.text(offTextValue);
            }
            $discount.toggleClass('d-inline-flex', showPercent).toggleClass('d-none', !showPercent || hidePercentageAfterRPP);
            // window.location.reload();
        });
    }

    /**
     * Updates the display of pricing information for cart line items after RPP (Rate Protection Plan) discount is removed.
     * This function iterates through cart items and updates their price display elements including total price,
     * strike-through price, and discount percentage.
     *
     * @param {Array<Object>} items - Array of cart line items to update
     * @param {string} items[].UUID - Unique identifier for the line item
     * @param {Object} items[].priceTotal - Price information object for the item
     * @param {string} items[].priceTotal.adjustedGrossPrice - Formatted adjusted gross price
     * @param {string} items[].priceTotal.nonAdjustedGrossPrice - Formatted non-adjusted gross price
     * @param {string} items[].priceTotal.percentage - Discount percentage value
     * @param {boolean} [items[].hidePercentageAfterRPP] - Flag to hide percentage after RPP is applied
     * @param {boolean} [items[].hasErpOverride] - Flag indicating if item has ERP override
     * @returns {void}
     */
    function rppDiscuntAmountRemoved(items) {
        if (!items || !items.length) return;
        items.forEach(function (item) {
            if (!item || !item.UUID || !item.priceTotal) return;
            var $container = $('.line-item-total-' + item.UUID);
            if (!$container.length) return;

            var total = item.priceTotal;
            var $totalPrice = $container.find('.total-price');
            var $strike = $container.find('.strike-through');
            var $discount = $container.find('.discount-price');
            var $offText = $discount.find('.off-text');
            var hidePercentageAfterRPP = item && item.hidePercentageAfterRPP === true;

            if (total.nonAdjustedGrossPrice) {
                $('.erp-testing-rpp').removeClass('d-none');
            } else {
                $('.erp-testing-rpp').addClass('d-none');
            }

            if (total.adjustedGrossPrice) {
                $totalPrice.empty().append(total.adjustedGrossPrice);
            }
            if ($strike.length) {
                $strike.append(total.nonAdjustedGrossPrice);
            }

            var showPercent = hidePercentageAfterRPP && item.hasErpOverride && total.percentage && Number(total.percentage) > 0;
            if ($offText.length) {
                var offTextValue = '';
                if (!hidePercentageAfterRPP && !showPercent) {
                    offTextValue = (total.percentage + '% OFF');
                }
                $offText.text(offTextValue);
            }
            $discount.toggleClass('d-inline-flex', !showPercent).toggleClass('d-none', !showPercent || !hidePercentageAfterRPP);
            // window.location.reload();
        });
    }

    $('body').on('click', '.redeem-btn', function () {
        var $this = $(this);
        var url = $this.data('url');
        var plan = $this.attr('data-plan');
        var benefitType = $this.attr('data-benefit-type');
        var genericErrorMsg = $this.data('generic-error-msg');
        var planId = $this.attr('data-plan-id');
        var gaapId = JSON.parse($this.attr('data-plan')).gaapId;
        var gstdId = JSON.parse($this.attr('data-plan')).gstdId;
        $.spinner().start();
        $.ajax({
            url: url,
            method: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ plan: plan, benefitType: benefitType }),
            success: function (response) {
                $.spinner().stop();
                if (response.success) {
                    toastMessageHelper.showNotification(null, response.message, 'rateProtectionPlan');
                    if (!$this.hasClass('plan-redeem-btn')) {
                        $this.addClass('d-none');
                    }
                    $('#maincontent').trigger('cart:refreshCartSummary');
                    var basketModel = response && response.basketModel;
                    var items = (basketModel && basketModel.items) || [];
                    // Single-pass: detect ERP override and mark discount force-hide
                    items.forEach(function (item) {
                        var hasErp = false;
                        var adjs = item && item.priceAdjustments;
                        if (adjs && adjs.length) {
                            for (var k = 0; k < adjs.length; k += 1) {
                                var adj = adjs[k];
                                var type = (adj && (adj.adjustmentType || adj.type || (adj.custom && adj.custom.adjustmentType)));
                                var name = (adj && (adj.promotion && adj.promotion.name)) || adj.name || '';
                                if (type === 'ERPDiscountOverride' || (typeof name === 'string' && name.indexOf('ERPDiscountOverride') > -1)) {
                                    hasErp = true;
                                    break;
                                }
                            }
                        }
                        item.hasErpOverride = !!hasErp;
                        // After RPP redemption, always hide discount percentage in UI
                        item.hidePercentageAfterRPP = true;
                    });
                    rppDiscountAmountApplied(items);
                    if ($('#openStatusRedeemModal').hasClass('show')) {
                        $('#openStatusRedeemModal').on('hidden.bs.modal', function () {
                            $('#rateProtectionPlanModal').modal('show');
                        }).modal('hide');
                        $('.plan-footer').each(function () {
                            var $footer = $(this);
                            var footerPlanId = $footer.find('.redeem-btn, .open-status-redeem-btn').data('plan-id');
                            if (footerPlanId === planId) {
                                $footer.find('.redeemed-section').removeClass('d-none');
                                $footer.find('.open-status-redeem-btn').addClass('d-none');
                            }
                        });
                    }
                    var finalId = planId || gaapId || gstdId;
                    var $card = $('.plan-card[data-plan-id="' + finalId + '"]');
                    if ($card.find('.benefit-box').not('.selected')) {
                        $card.find('.benefit-box').not('.selected').addClass('btndisabled');
                    }
                    $this.closest('.plan-footer').find('.redeemed-section').removeClass('d-none');
                } else {
                    if ($('#openStatusRedeemModal').hasClass('show')) {
                        $('#openStatusRedeemModal').modal('hide');
                    }
                    toastMessageHelper.showNotification(null, response.message, 'rateProtectionPlan');
                }
            },
            error: function () {
                if ($('#openStatusRedeemModal').hasClass('show')) {
                    $('#openStatusRedeemModal').modal('hide');
                }
                toastMessageHelper.showNotification(null, genericErrorMsg, 'rateProtectionPlan');
            }
        });
    });
    $('body').on('click', '.redeemed-section .redeemed-btn', function (e) {
        e.preventDefault();

        var $btn = $(this);
        var url = $btn.data('url');
        var rawPlan = $btn.attr('data-plan');

        var planObj = JSON.parse(rawPlan);
        var planId = planObj.gaapId;
        var gstdId = planObj.gstdId;
        var gaapId = planObj.gaapId;
        $.spinner().start();
        $.ajax({
            url: url,
            type: 'post',
            data: {
                plan: JSON.stringify(planObj)
            },
            success: function (response) {
                $.spinner().stop();
                if (response.success) {
                    toastMessageHelper.showNotification(null, response.message, 'rateProtectionPlan');
                    $('.plan-card').each(function () {
                        var $plan = $(this);
                        var $footer = $plan.find('.plan-footer');
                        var $benefits = $plan.find('.benefits');
                        $footer.find('.redeemed-section').removeClass('d-flex').addClass('d-none');
                        $footer.find('.redeem-btn, .open-status-redeem-btn').removeClass('d-none');
                        $footer.find('.redeem-btn').attr('disabled', true);
                        $plan.find('.benefit-box.selected').removeClass('selected');
                        var $openPlanBtn = $footer.find('.open-status-redeem-btn');
                        if (!$openPlanBtn.hasClass('no-plan-benefits')) {
                            $openPlanBtn.prop('disabled', true);
                        }
                        if (!$benefits.hasClass('d-none')) {
                            $benefits.addClass('d-none').removeClass('d-flex');
                            $plan.find('.see-benefits').removeClass('d-none');
                            $plan.find('.close-benefits').addClass('d-none');
                            $footer.addClass('close-benefits-section');
                        }
                    });
                    $('#maincontent').trigger('cart:resetLoyalityPoints', response.basketModel);
                    $('#maincontent').trigger('cart:refreshCartSummary');
                    var basketModel = response && response.basketModel;
                    var items = (basketModel && basketModel.items) || [];
                    // Client-side ERP override detection per item after removal
                    items.forEach(function (item) {
                        var hasErp = false;
                        var adjs = item && item.priceAdjustments;
                        if (adjs && adjs.length) {
                            for (var k = 0; k < adjs.length; k += 1) {
                                var adj = adjs[k];
                                var type = (adj && (adj.adjustmentType || adj.type || (adj.custom && adj.custom.adjustmentType)));
                                var name = (adj && (adj.promotion && adj.promotion.name)) || adj.name || '';
                                if (type === 'ERPDiscountOverride' || (typeof name === 'string' && name.indexOf('ERPDiscountOverride') > -1)) {
                                    hasErp = true;
                                    break;
                                }
                            }
                        }
                        item.hasErpOverride = !!hasErp;
                    });
                    rppDiscuntAmountRemoved(items);
                    var finalId = planId || gstdId || gaapId;
                    var $card = $('.plan-card[data-plan-id="' + finalId + '"]');
                    if ($card.find('.benefit-box').not('.selected')) {
                        $card.find('.benefit-box').not('.selected').removeClass('btndisabled');
                    }
                    $card.find('.benefit-box.redeemed').removeClass('redeemed');
                }
            },
            error: function () {
            }
        });
    });
    $('body').on('click', '.close-redeem-modal', function () {
        var $currentModal = $(this).closest('.modal');
        $currentModal.on('hidden.bs.modal', function () {
            $rateProtectionPlanModal.modal('show');
            $('body').addClass('modal-open');
        });
    });
};
