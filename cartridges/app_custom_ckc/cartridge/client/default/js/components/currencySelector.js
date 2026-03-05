'use strict';

module.exports = function () {
    $('.currency-selector').on('click', function () { // To handle currency selection based on user click
        var urlParams = new URLSearchParams(window.location.search);
        var isCustomizable = urlParams.get('isCustomizable');
        var currentCurrency = $('.currency-options').data('currency');

        if (isCustomizable === 'true' && currentCurrency === 'INR') {
            $('#currencychangecustomizationrestrictionmodal').modal('show');
            return false;
        }

        var localeCurrencyCode = $(this).data('currencycode');
        var url = $(this).data('url');
        var locale = $(this).data('locale');
        var currentURL = new URL(window.location);
        currentURL.searchParams.delete('pmin');
        currentURL.searchParams.delete('pmax');
        currentURL.searchParams.set('currencyCode', localeCurrencyCode);
        window.history.replaceState(null, '', currentURL.toString());

        // Remove 'selected' class from all options and add it to the clicked one
        // $('.main-texts.currency-selector').removeClass('selected');
        // $(this).addClass('selected');
        $('#currency-list').collapse('hide');
        $('.lang-n-currency-set').addClass('collapsed');

        $.spinner().start();

        $.ajax({
            url: url,
            type: 'get',
            dataType: 'json',
            data: {
                CurrencyCode: localeCurrencyCode,
                locale: locale
            },
            success: function (data) {
                $.spinner().stop();
                if (data.error) {
                    if (data.updatedCurrencyCode) {
                        currentURL.searchParams.set('currencyCode', data.updatedCurrencyCode);
                        window.history.replaceState(null, '', currentURL.toString());
                    }
                    $('#currency-or-locale-change-restricted').modal('show');
                } else {
                    window.location.reload();
                }
            },
            error: function () {
                $.spinner().stop();
            }
        });

        return true;
    });
};

var selectedCurrency = $('.selected-prefrence.currency-options').attr('data-currency');
// Updating the element's text to show the selected currency
$('.selected-prefrence.currency-options').text(selectedCurrency);
