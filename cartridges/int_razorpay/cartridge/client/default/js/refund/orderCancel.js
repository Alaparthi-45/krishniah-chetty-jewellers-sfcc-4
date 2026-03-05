'use strict';

module.exports = function () {
    /**
     * CLICK EVENT
     * event handler triggered with the click of yes order cancel modal
     */
    $('body').on('click', '.cancel-order-link', function (e) {
        e.preventDefault();
        const orderTimerElement = e.target.closest('.timer');
        var url = $(this).attr('href');
        var orderNo = $('.cancel-order-section-timer').attr('order-no');
        if (url && orderNo) {
            url = (url.indexOf('?') === -1) ? url + '?' : url + '&';
            url += 'orderNo=' + orderNo;
        }
        $('.cancel-order-section-timer').removeClass('order-to-cancel');
        $(this).closest('.cancel-order-section-timer').addClass('order-to-cancel');
        $('.order-cannot-cancel').addClass('d-none');
        $('.order-cancel-oms-fail').addClass('d-none');
        $('#confirmCancelOrderModal')
            .removeClass('cancelled')
            .modal('show')
            .attr('data-cancel-url', url)
            .attr('orderNo', orderNo)
            .addClass('timer')
            .attr('order-place-time', orderTimerElement.getAttribute('order-place-time'))
            .attr('order-cancel-buffer', orderTimerElement.getAttribute('order-cancel-buffer'));
    });

    /**
       * CLICK EVENT
       * event handler triggered with the click of yes order cancel modal
       */
    $('body').on('click', 'button.cancel-order-modal-yes', function (e) {
        e.preventDefault();
        $('#confirmCancelOrderModal').spinner().start();
        var $orderCancelUrl = $('#confirmCancelOrderModal').attr('data-cancel-url');
        if ($orderCancelUrl && $orderCancelUrl.length > 0) {
            $.ajax({
                url: $orderCancelUrl,
                method: 'GET',
                data: {
                    ajax: true
                },
                success: function (data) {
                    var orderTimerEle = document.querySelector('.order-to-cancel');
                    if (!data.error) {
                        if ($(orderTimerEle).parents('.order-history-section').length > 0) {
                            $(orderTimerEle).parents('.order-history-section').find('.order-status-to-change').html('Canceled');
                        } else {
                            $('.order-status-to-change').html('Canceled');
                        }
                        orderTimerEle.remove();
                        $('#confirmCancelOrderModal').addClass('cancelled');
                        $('#confirmCancelOrderModal').modal('hide');
                    } else {
                        $('#confirmCancelOrderModal').modal('hide');
                        $('.order-cannot-cancel').removeClass('d-none');
                        orderTimerEle.remove();
                        $('html, body').animate(
                            {
                                scrollTop: 0
                            },
                            500
                        );
                    }
                    $.spinner().stop();
                },
                error: function () {
                    $.spinner().stop();
                }
            });
        } else {
            $.spinner().stop();
            $('#confirmCancelOrderModal').modal('hide');
            $('.order-cannot-cancel').removeClass('d-none');
            $('html, body').animate(
                {
                    scrollTop: 0
                },
                500
            );
        }
    });
};
