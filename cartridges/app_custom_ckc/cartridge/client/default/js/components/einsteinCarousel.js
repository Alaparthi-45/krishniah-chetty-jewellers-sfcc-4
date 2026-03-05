'use strict';

/*
 * Initializes the PLP recommendation Slick carousel.
 */

$(document).ready(function () {
    if (!($.fn && $.fn.slick)) {
        return;
    }

    var $plpCarouselAll = $('.plp-slick-carousel');
    if ($plpCarouselAll.length) {
        $plpCarouselAll.not('.slick-initialized').slick({
            slidesToShow: 3,
            slidesToScroll: 1,
            infinite: false,
            dots: true,
            arrows: true,
            responsive: [
                {
                    breakpoint: 1024,
                    settings: {
                        slidesToShow: 2,
                        slidesToScroll: 1
                    }
                }
            ]
        });
    }

    var $carousel = $('.plp-recommendation .plp-slick-carousel');
    var $container = $carousel.closest('.plp-recommendation');
    if ($carousel.length && $carousel.hasClass('slick-initialized')) {
        var slickInstance = $carousel.slick('getSlick');
        if (slickInstance && slickInstance.slideCount < 1) {
            $container.hide();
        } else {
            $container.find('.carousel-title').removeClass('d-none');
        }
    }

    var $einsteinCarousel = $('.einstein-slick-carousel');
    if ($einsteinCarousel.length) {
        $einsteinCarousel.not('.slick-initialized').slick({
            slidesToShow: 4,
            slidesToScroll: 1,
            infinite: false,
            dots: true,
            arrows: true,
            responsive: [
                {
                    breakpoint: 1024,
                    settings: {
                        slidesToShow: 2,
                        slidesToScroll: 1
                    }
                }
            ]
        });
    }
    // Privilage-static-page
    var $privilageSlick = $('.privilage-slick');
    if ($privilageSlick.length) {
        $privilageSlick.not('.slick-initialized').slick({
            slidesToShow: 2.5,
            slidesToScroll: 1,
            infinite: false,
            dots: false,
            arrows: false,
            autoplay: true,
            autoplaySpeed: 2000,
            responsive: [
                {
                    breakpoint: 375,
                    settings: {
                        slidesToShow: 1.5,
                        slidesToScroll: 1
                    }
                }
            ]
        });
    }

    // heritage-static-page
    var $heritageSlick = $('.heritage-slick-carousel');
    if ($heritageSlick.length) {
        $heritageSlick.not('.slick-initialized').slick({
            slidesToShow: 2,
            slidesToScroll: 1,
            infinite: false,
            dots: false,
            arrows: true
        });
    }
});
