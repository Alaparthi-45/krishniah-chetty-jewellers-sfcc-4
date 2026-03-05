'use strict';

var processInclude = require('base/util');
var toastMessageHelper = require('./utils/toastMessageHelper');

$(document).ready(function () {
    processInclude(require('./account/ordersPage'));
    processInclude(require('./account/myAppointment'));

    var uploadImageLabel = $('#uploadImageLabel').val();
    var deletionImageLabel = $('#deletionImageLabel').val();
    var uploadErrorLabel = $('#uploadErrorLabel').val();
    var deletionErrorLabel = $('#deletionErrorLabel').val();
    var maximumImageLimitErrorLabel = $('#maximumImageLimitErrorLabel').val();

    /**
     * Initialize sidebar functionality
     */
    function initSidebar() {
        var $hamburgerIcon = $('.account-hamburger-icon');
        var $closeIcon = $('.account-sidebar-closeicon');
        var $sidebar = $('.account-wrapper > .col-12.col-lg-3');

        if ($hamburgerIcon.length === 0 || $sidebar.length === 0) {
            return;
        }

        /**
         * Open sidebar
         * @param {Event} e - The click event
         */
        function openSidebar(e) {
            e.preventDefault();
            $sidebar.removeClass('d-none');
            // Use setTimeout to ensure the transition triggers
            setTimeout(function () {
                $sidebar.addClass('account-sidebar-active');
            }, 10);
        }

        /**
         * Close sidebar
         * @param {Event} e - The click event
         */
        function closeSidebar(e) {
            e.preventDefault();
            $sidebar.removeClass('account-sidebar-active');
            // Wait for transition to complete before hiding
            setTimeout(function () {
                $sidebar.addClass('d-none');
            }, 300);
        }

        // Open sidebar on hamburger icon click
        $hamburgerIcon.on('click', openSidebar);

        // Close sidebar on close icon click
        if ($closeIcon.length > 0) {
            $closeIcon.on('click', closeSidebar);
        }
    }

    // Initialize sidebar
    initSidebar();

    /**
     * Initialize loyalty club progress bars
     */
    function initLoyaltyProgressBars() {
        var $progressBars = $('.progress-bar-fill[data-progress]');

        $progressBars.each(function () {
            var $bar = $(this);
            var progress = parseFloat($bar.attr('data-progress')) || 0;

            // Ensure progress is between 0 and 100
            progress = Math.min(Math.max(progress, 0), 100);

            // Set the width with a slight delay for animation
            setTimeout(function () {
                $bar.css('width', progress + '%');
            }, 100);
        });
    }

    /**
     * Initialize sticky sidebar behavior for desktop viewports.
     * @returns {void}
     */
    function accountSidebarSticky() {
        var $sidebar = $('.account-sidebar-wrapper');
        if (!$sidebar.length) return;

        var $window = $(window);
        var $header = $('.header');
        var minWidth = 1024;

        /**
         * Apply inline styles to the sidebar.
         * @param {Object} styles - jQuery css styles map.
         * @returns {void}
         */
        function applyStyles(styles) {
            $sidebar.css(styles);
        }

        /**
         * Reset inline styles applied by sticky behavior.
         * @returns {void}
         */
        function resetStyles() {
            applyStyles({
                top: '',
                'max-height': '',
                'overflow-y': ''
            });
        }

        /**
         * Update sticky position and scrolling behavior based on scroll/resize.
         * @returns {void}
         */
        function updateSticky() {
            if (($window.width() || 0) < minWidth) {
                resetStyles();
                return;
            }

            resetStyles(); // Reset before recalculating

            var headerHeight = $header.outerHeight() || 0;
            var sidebarTop = $sidebar.offset().top;
            var maxHeight = Math.max(($window.height() || 0) - headerHeight, 0);
            var shouldStick = $window.scrollTop() + headerHeight >= sidebarTop;

            applyStyles({
                top: headerHeight + 'px',
                'max-height': shouldStick ? (maxHeight + 'px') : '',
                'overflow-y': shouldStick ? 'auto' : ''
            });
        }

        updateSticky();
        $window.on('scroll.accountSidebarSticky resize.accountSidebarSticky', updateSticky);
    }

    // Initialize progress bars on page load
    initLoyaltyProgressBars();

    // Initialize sticky sidebar behavior
    accountSidebarSticky();

    /**
     * Initialize loyalty club tier tabs
     */
    function initLoyaltyTierTabs() {
        var $tierNames = $('.tier-name');
        var $tabPanes = $('.benefits-content .tab-pane');

        // Set the correct active tier on page load
        var $activeTier = $('.tier-name.active');
        if ($activeTier.length > 0) {
            var currentTier = '';
            if ($activeTier.hasClass('classic')) {
                currentTier = 'classic';
            } else if ($activeTier.hasClass('silver')) {
                currentTier = 'silver';
            } else if ($activeTier.hasClass('gold')) {
                currentTier = 'gold';
            } else if ($activeTier.hasClass('diamond')) {
                currentTier = 'diamond';
            }

            // Ensure the correct tab is shown on page load
            if (currentTier) {
                $tabPanes.removeClass('show active');
                $('#' + currentTier + '-benefits').addClass('show active');
            }
        }

        $tierNames.on('click', function (e) {
            e.preventDefault();
            var $this = $(this);

            // Get the tier from class (classic, gold, or diamond)
            var tier = '';
            if ($this.hasClass('classic')) {
                tier = 'classic';
            } else if ($this.hasClass('silver')) {
                tier = 'silver';
            } else if ($this.hasClass('gold')) {
                tier = 'gold';
            } else if ($this.hasClass('diamond')) {
                tier = 'diamond';
            }

            if (!tier) return;

            // Remove active class from all tier names
            $tierNames.removeClass('active');

            // Add active class to clicked tier
            $this.addClass('active');

            // Hide all tab panes
            $tabPanes.removeClass('show active');

            // Show the corresponding tab pane
            $('#' + tier + '-benefits').addClass('show active');
        });
    }

    // Initialize tier tabs on page load
    initLoyaltyTierTabs();

    /**
     * Initialize showroom modal
     */
    function initShowroomModal() {
        var $showroomLink = $('.redeemable-showroom-link');
        var $modal = $('#showroom-overlay');

        if ($showroomLink.length === 0 || $modal.length === 0) {
            return;
        }

        // Open modal on click
        $showroomLink.on('click', function (e) {
            e.preventDefault();
            $modal.modal('show');
        });

        // Close modal on close button click
        $modal.find('[data-dismiss="modal"]').on('click', function (e) {
            e.preventDefault();
            $modal.modal('hide');
        });

        // Close modal when clicking outside
        $modal.on('click', function (e) {
            if ($(e.target).is($modal)) {
                $modal.modal('hide');
            }
        });
    }

    // Initialize showroom modal on page load
    initShowroomModal();

    /**
     * Initialize inspiration board image deletion
     */
    function initInspirationBoardDelete() {
        $(document).on('click', '#deleteInspirationImage', function (e) {
            e.preventDefault();
            var $icon = $(this);
            var fileName = $icon.data('image-id');
            var url = $icon.data('delete-url');

            if (!fileName) return;

            $.spinner().start();

            $.ajax({
                url: url,
                type: 'POST',
                data: { fileName: fileName },
                success: function (response) {
                    $.spinner().stop();
                    $('#removeInspirationModal').modal('hide');
                    if (response.success) {
                        toastMessageHelper.showNotification(deletionImageLabel || 'Image deleted successfully');
                        // Reload page after short delay to show success message
                        setTimeout(function () {
                            window.location.reload();
                        }, 500);
                    } else {
                        toastMessageHelper.showNotification('Failed to delete image: ' + (response.error || 'Unknown error'));
                    }
                },
                error: function () {
                    $.spinner().stop();
                    toastMessageHelper.showNotification(deletionErrorLabel || 'Failed to delete image. Please try again.');
                }
            });
        });
    }

    /**
     * Initialize inspiration board upload modal
     */
    function initInspirationBoardUploadModal() {
        var $modal = $('#inspiration-upload-modal');
        var $openModalBtn = $('#open-upload-modal-btn');

        if ($modal.length === 0) return;

        $openModalBtn.on('click', function (e) {
            e.preventDefault();
            $modal.modal('show');
        });
    }

    /**
     * Initialize inspiration board upload validation and handling
     */
    function initInspirationBoardUpload() {
        var $wrapper = $('.my-inspiration-board-wrapper');
        var maxLimit = parseInt($wrapper.data('max-limit'), 10) || 15;
        var currentCount = parseInt($wrapper.data('current-count'), 10) || 0;

        // Trigger file input when custom button is clicked
        $('.upload-btn[for]').on('click', function (e) {
            e.preventDefault();
            var inputId = $(this).attr('for');
            $('#' + inputId).trigger('click');
        });

        // Prevent file selection if at max limit
        $('#inspiration-file-upload-images, #inspiration-file-upload, #inspiration-file-upload-modal').on('click', function (e) {
            if (currentCount >= maxLimit) {
                e.preventDefault();
                toastMessageHelper.showNotification(maximumImageLimitErrorLabel || 'Maximum image limit (' + maxLimit + ') reached. Please delete an image before uploading a new one.');
            }
            return undefined;
        });

        // Handle file upload via AJAX
        $('form.upload-form, form.upload-container, form.modal-upload-form').on('submit', function (e) {
            e.preventDefault();
            var $form = $(this);
            var formData = new FormData($form[0]);
            var $uploadBtn = $form.find('.upload-btn, label[for^="inspiration-file-upload"]');

            // Disable upload button and show loading state
            $uploadBtn.addClass('upload-btn-disabled');
            $uploadBtn.css('pointer-events', 'none');

            $.spinner().start();

            $.ajax({
                url: $form.attr('action'),
                type: 'POST',
                data: formData,
                processData: false,
                contentType: false,
                success: function (response) {
                    $.spinner().stop();
                    if (response.success) {
                        $('#inspiration-upload-modal').modal('hide');
                        toastMessageHelper.showNotification(uploadImageLabel);
                        setTimeout(function () {
                            window.location.reload();
                        }, 500);
                    } else {
                        $uploadBtn.removeClass('upload-btn-disabled');
                        $uploadBtn.css('pointer-events', '');
                        toastMessageHelper.showNotification(response.error || uploadErrorLabel);
                    }
                },
                error: function () {
                    $.spinner().stop();
                    $uploadBtn.removeClass('upload-btn-disabled');
                    $uploadBtn.css('pointer-events', '');
                    toastMessageHelper.showNotification(uploadErrorLabel);
                }
            });
        });

        // Trigger form submit when file is selected (single file upload for non-modal)
        $('#inspiration-file-upload-images, #inspiration-file-upload').on('change', function () {
            var file = this.files[0];
            if (file) {
                $(this).closest('form').submit();
            }
        });

        // Handle multiple file upload for modal
        $('#inspiration-file-upload-modal').on('change', function () {
            var files = this.files;
            if (files && files.length > 0) {
                // Validate file count
                var remainingSlots = maxLimit - currentCount;
                if (files.length > remainingSlots) {
                    toastMessageHelper.showNotification('You can only upload ' + remainingSlots + ' more image(s). Current limit: ' + maxLimit);
                    this.value = '';
                    return;
                }

                // Validate file sizes (max 5MB per file)
                var maxSize = 5 * 1024 * 1024; // 5MB in bytes
                var oversizedFiles = [];
                for (var i = 0; i < files.length; i++) {
                    if (files[i].size > maxSize) {
                        oversizedFiles.push(files[i].name);
                    }
                }

                if (oversizedFiles.length > 0) {
                    var errorMsg = $('#inspiration-file-upload-modal').data('file-size-error-msg');
                    toastMessageHelper.showNotification(errorMsg);
                    this.value = '';
                    return;
                }

                // Submit form for multiple files
                $(this).closest('form').submit();
            }
        });
    }

    /**
     * Initialize lazy loading fade-in effect for inspiration board images
     */
    function initInspirationBoardLazyLoading() {
        var $lazyImages = $('.masonry-image[loading="lazy"]');

        if ($lazyImages.length === 0) return;

        $lazyImages.each(function () {
            var $img = $(this);

            // Add loaded class when image loads
            if (this.complete && this.naturalHeight !== 0) {
                $img.addClass('loaded');
            } else {
                $img.on('load', function () {
                    $(this).addClass('loaded');
                });

                // Handle error case
                $img.on('error', function () {
                    $(this).addClass('loaded'); // Still show it even if failed
                    // Failed to load image
                });
            }
        });
    }

    $(document).on('click', '#inspiration-gallery .masonry-item-content .delete-icon', function () {
        $('#removeInspirationModal').modal('show');
        var imageId = $(this).data('image-id');
        $('#deleteInspirationImage').attr('data-image-id', imageId);
    });

    // Initialize inspiration board delete
    initInspirationBoardDelete();

    // Initialize inspiration board upload modal
    initInspirationBoardUploadModal();

    // Initialize inspiration board upload validation
    initInspirationBoardUpload();

    // Initialize lazy loading effects
    initInspirationBoardLazyLoading();

    $(document).on('click', '.know-estimation-price', function (e) {
        e.preventDefault();
        $.spinner().start();
        $.ajax({
            url: url, // eslint-disable-line no-undef
            type: 'GET',
            dataType: 'html',
            success: function (response) { // eslint-disable-line no-unused-vars
                // To Be Done:- Logic for updating Price.
                $.spinner().stop();
            },
            error: function () {
                $.spinner().stop();
            }
        });
    });
});
