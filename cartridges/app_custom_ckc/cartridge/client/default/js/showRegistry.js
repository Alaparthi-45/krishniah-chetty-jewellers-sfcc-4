'use strict';

$(document).ready(function () {
    if ($('.wedding-registry-carousel').length > 0) {
        $('.wedding-registry-carousel').slick({
            slidesToShow: 2.5, // Desktop (1024px and up)
            slidesToScroll: 1,
            infinite: false,
            dots: false,
            arrows: true,
            autoplay: false,
            responsive: [
                {
                    breakpoint: 1024,
                    settings: {
                        slidesToShow: 1.2
                    }
                }
            ]
        });
    }
});
