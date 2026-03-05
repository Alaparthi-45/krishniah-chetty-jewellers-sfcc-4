'use strict';

$(document).ready(function () {
    $(document).on('click', function (event) {
        if ($(event.target).is('[disabled]')) {
            return;
        }
        if (!($(event.target).is('.custom-drop-down, .selected-value, .down-arrow, .custom-drop-down .sort-down, .sort-by-text, .sort-icon, .sort-text, .sort-heading-section, .custom-drop-down-sticky, path'))) {
            $('.custom-option-values').hide();
            $('.down-arrow').removeClass('rotate-arrow');
            $('.custom-drop-down').removeClass('opened');

            if ($(event.target).is('.sort-custom-options')) {
                $('.modal-background').hide();
                $('body').removeClass('overflow-hidden');
            }
        }
    });
    $(document).on('click', '.custom-drop-down', '.down-arrow', function () {
        var $this = $(this);
        var $options = $this.parent().find('.custom-option-values');
        var $allOptions = $('.custom-option-values');
        var $customDropDown = $('.custom-drop-down');

        if (!$this.hasClass('opened') && $customDropDown.is('.opened')) {
            $customDropDown.removeClass('opened');
            $customDropDown.find('.down-arrow').removeClass('rotate-arrow');
        }

        if ($options.css('display') !== 'block') {
            $allOptions.hide();
            $this.next().show();
            $('.custom-option-values ul').scrollTop(0);
            $this.addClass('opened');
            $this.find('.down-arrow').addClass('rotate-arrow');
        } else if ($this.hasClass('opened')) {
            $this.find('.down-arrow').removeClass('rotate-arrow');
            $this.parent().find('.custom-option-values').css('display', 'none');
            $this.removeClass('opened');
        }
    });
    $(document).on('click', '.custom-option-value', function () {
        let optionValue = $(this);
        if (!optionValue.is('[disabled]')) { // Run only if not disabled
            var $optionValues = optionValue.closest('.custom-option-values');
            var selectedValue = $optionValues.prev().find('.selected-value');
            var $traditionalSelect = $(this).parents('.custom-drop-down-section').prev();
            $optionValues.hide();
            $(this).parent().find('.custom-option-value').removeClass('selected');
            optionValue.addClass('selected');
            $optionValues.prev().find('.down-arrow').removeClass('rotate-arrow');
            $traditionalSelect.find('option[selected=selected]').removeAttr('selected');
            $traditionalSelect.find('option[data-id="' + $(this).attr('data-id') + '"]').attr('selected', ' ');
            $traditionalSelect.trigger('change');
            if ($(this).closest('.custom-options').hasClass('title-select')) {
                selectedValue.text(optionValue.find('.title').text()).removeClass('d-none');
            } else {
                selectedValue.text(optionValue.text()).removeClass('d-none');
            }
            if ($('.page').data('action') === 'Search-Show' && $(this).parents().closest('.custom-drop-down-section').find('.sort-by-text').length > 0) {
                $('.sort-by-text .selected-value').text(optionValue.text()).removeClass('d-none');
            }
            $optionValues.hide();
            $optionValues.prev().removeClass('opened');
        }
    });
});
