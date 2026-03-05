'use strict';

var container = $('#our-locations-section');
var url = container.data('url');

/**
 * Initializes the Slick carousel on elements with the 'store-carousel' class
 * inside the container. Sets responsive behavior for screen sizes below 1024px.
 */
function initializeSlick() {
    container.find('.store-carousel').slick({
        dots: true,
        infinite: false,
        speed: 300,
        slidesToShow: 4.1495,
        slidesToScroll: 1,
        arrows: true,
        responsive: [
            {
                breakpoint: 1024,
                settings: 'unslick'
            }
        ]
    });
}

/**
 * Initializes the Slick carousel only if the screen width is 1024px or more
 * and the carousel has not already been initialized.
 */
function handleSlick() {
    if (window.innerWidth >= 1024) {
        if (!container.find('.store-carousel').hasClass('slick-initialized')) {
            initializeSlick();
        }
    }
}

$(window).on('resize', function () {
    handleSlick();
});

$.ajax({
    url: url,
    method: 'GET',
    success: function (html) {
        container.html(html);
        handleSlick(); // Init based on screen width
    },
    error: function () {
        // TODO: Error scenario
    }
});

/**
 * Opens the store link in a new tab if allowed by the current
 * viewport and options.
 *
 * @param {JQuery} storeCard - jQuery element representing the store card.
 * @param {{ desktopOnly: boolean, requireExpandedOnMobile: boolean }} options -
 *     Configuration options controlling when the link should open.
 */
function openStoreLinkIfAllowed(storeCard, options) {
    var link = storeCard.data('link');
    if (!link) return;

    var isDesktop = window.innerWidth >= 1024;

    if (!isDesktop && options.desktopOnly) {
        return;
    }

    if (!isDesktop && options.requireExpandedOnMobile) {
        if (storeCard.find('.accordian-header').hasClass('collapsed')) {
            return;
        }
    }

    window.open(link, '_blank');
}

$('body').on('click', '.store-card .accordian-body', function (e) {
    // Prevent click when clicking on inner anchor links
    if (e.target.tagName.toLowerCase() === 'a') return;
    var storeCard = $(this).closest('.store-card');

    openStoreLinkIfAllowed(storeCard, {
        desktopOnly: false,
        requireExpandedOnMobile: true
    });
});

$('body').on('click', '.store-card,  .store-card .accordian-header', function (e) {
    // Let inner anchor tags handle their own navigation
    if (e.target.tagName.toLowerCase() === 'a') return;

    var storeCard = $(this).closest('.store-card');

    openStoreLinkIfAllowed(storeCard, {
        desktopOnly: true,
        requireExpandedOnMobile: false
    });
});
