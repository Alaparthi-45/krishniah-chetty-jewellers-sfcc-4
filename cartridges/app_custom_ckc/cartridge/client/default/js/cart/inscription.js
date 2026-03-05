'use strict';

var toastMessageHelper = require('../utils/toastMessageHelper');

$(document).ready(function () {
    var base64Image;
    var imageName;
    var imageSize;
    var savedData = false;

    /**
    * Calculate inscription charges and update the UI.
    *
    * Reads numeric values from #fixedCharge and #perCharCharge (fallback 0 if absent/NaN),
    * counts characters in .msg-preview, computes total charge = fixed + (chars * perchar),
    * and updates elements:
    * - .charge-calculation .charge-chars (character count)
    * - .charge-calculation .charge-amount (formatted amount with 2 decimals)
    *
    * @returns {void}
    */
    function calculateCharges() {
        var textCharge = parseFloat($('#inscriptionTextCharge').val()) || 0;
        var imageCharge = parseFloat($('#inscriptionImageCharge').val()) || 0;
        var taxPercent = parseFloat($('#taxPercent').val()) || 0;
        var message = $('.msg-preview').val();
        var messageLength = String(message || '').trim().length;
        var imageExist = $('#imgInput').attr('img-uploaded') === 'true';

        var totalCharge = ((messageLength ? textCharge : 0) + (imageExist ? imageCharge : 0)) * (1 + taxPercent / 100);

        $('.charge-calculation .charge-chars').text(messageLength);
        $('.charge-calculation .charge-amount').text(totalCharge.toFixed(2));
    }

    /**
     * - Clears any error messages and resets all modal inputs (text, selected font, checkbox, image input)
     */
    function clearForm() {
        $('.inscription-error-msg').addClass('d-none').removeClass('d-block').text('');
        $('.inscription-msg, .msg-preview, #imgInput, #selected-inscription-font').val('');
        $('.fonts-dropdown .selected-value').removeClass().addClass('selected-value').text('Select Font');
        $('#terms-and-conditions-checkbox').prop('checked', false);
        $('.text-button-wrapper #img-preview, .img-uploader .img-details').addClass('d-none').removeClass('d-flex');
        $('.text-button-wrapper .text-content, .text-button-wrapper #uploadBtn').removeClass('d-none');
        $('#img-preview').html('');
        $('#file-name, #file-size').text('');
        $('.fonts-dropdown-value, .accordion-body ul li').removeClass('selected');
        $('.no-preview').addClass('d-none');
        $('#suggestionAccordion .accordion-button').each(function () {
            if (!$(this).hasClass('collapsed')) {
                $(this).trigger('click');
            }
        });
        base64Image = '';
        imageSize = '';
        imageName = '';
        $('#imgInput').attr('img-uploaded', false);
        calculateCharges();
    }

    /**
     * Hide and reset the inscription modal.
     *
     * - Hides the #inscriptionModal Bootstrap modal
     * - Clears any error messages and resets all modal inputs (text, selected font, checkbox, image input)
     * - Resets preview areas and uploaded file metadata
     * @param {string} [toast] - Optional toast message to display in `.inscription-toast-message`; auto-hides after 5 seconds.
     * @returns {void}
     */
    function onModalHide(toast) {
        $('#inscriptionModal').modal('hide');
        clearForm();
        toastMessageHelper.showNotification(toast, '');
    }

    /**
     * displays error msga
     * @param {string} msg - takes message to be displayed
     * @returns {void}
     */
    function showError(msg) {
        $('.inscription-error-msg').text(msg).removeClass('d-none').addClass('d-block');
        var $modalBody = $('#inscriptionModal .modal-body');
        $modalBody.scrollTop($modalBody[0].scrollHeight);
    }

    $('#uploadBtn').on('click', function (e) {
        e.preventDefault();
        $('#imgInput').click();
    });

    $('.img-uploader #close').on('click', function (e) {
        e.preventDefault();
        base64Image = '';
        imageSize = '';
        imageName = '';
        $('#imgInput').val('');
        $('.text-button-wrapper #img-preview, .img-uploader .img-details').addClass('d-none').removeClass('d-flex');
        $('.text-button-wrapper .text-content, .text-button-wrapper #uploadBtn').removeClass('d-none');
        $('#img-preview').html('');
        $('#file-name, #file-size').text('');
        $('.no-preview').addClass('d-none');
        $('#imgInput').attr('img-uploaded', false).attr('src', '');
        calculateCharges();
    });

    $('#imgInput').on('change', function () {
        var file = this.files[0];
        var maxImageSize = $('#maxImageSize').val();
        var imgsize = file.size / (1024 * 1024);
        let allowedImageFormats = $('#imageFormat').val();
        var errormsg;

        if (file) {
            let check = file.name.split('.').pop().toLowerCase().trim();
            let allowedFormats = allowedImageFormats.toLowerCase();
            if (imgsize <= maxImageSize && allowedFormats.includes(check)) {
                var allowedFormat = 'jpeg, jpg, png, webp, svg';
                $('.text-button-wrapper .text-content, .text-button-wrapper #uploadBtn').addClass('d-none');
                $('.img-uploader .img-details').removeClass('d-none');
                if (allowedFormat.includes(check)) {
                    $('.text-button-wrapper #img-preview').removeClass('d-none');
                } else {
                    $('.text-button-wrapper, .no-preview').removeClass('d-none');
                }
                $('.img-uploader .img-details').addClass('d-flex');
                const reader = new FileReader();
                reader.onload = function (e) {
                    $('#img-preview').html('<img src="' + e.target.result + '" />');
                    base64Image = e.target.result;
                    imageName = file.name;
                    imageSize = file.size;
                };
                reader.readAsDataURL(file);
                $('#file-name').text(`${file.name}`);
                $('#file-size').text(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
                $('#imgInput').attr('img-uploaded', true);
                $('.inscription-error-msg').text('').addClass('d-none').removeClass('d-block');
                calculateCharges();
            } else if (imgsize > maxImageSize) {
                errormsg = $('#resourceimgsize').val();
                showError(errormsg);
            } else {
                errormsg = $('#resourceimgformat').val();
                showError(errormsg);
            }
        }
    });

    $('#inscriptionModal').on('hidden.bs.modal', function () {
        clearForm();
    });

    $('#suggestionAccordion .accordion-body ul li').on('click', function () {
        $('.accordion-body ul li').removeClass('selected');
        $(this).addClass('selected');
        $('.msg-preview').val($(this).text());
        $('.inscription-msg').val('');
        calculateCharges();
    });

    $('.inscription-msg').on('input', function () {
        let input = $(this);
        let msg = input.val();
        let trimmed = msg.trim();

        if (trimmed === '') {
            input.val('');
            if (input.data('hadText')) {
                $('.msg-preview').val('');
                input.data('hadText', false);
            }
        } else {
            $('.msg-preview').val(msg);
            input.data('hadText', true);
            $('#suggestionAccordion .accordion-body ul li').removeClass('selected');
        }

        calculateCharges();
    });

    $('.fonts-dropdown .fonts-dropdown-value').on('click', function () {
        var font = $(this).data('family');
        $('.fonts-dropdown .selected-value').removeClass().addClass(`selected-value ${font}`);
        $('#selected-inscription-font').val(`${font}`);
        $('.inscription-error-msg').addClass('d-none').removeClass('d-block');
    });

    $('.accordion-button').on('click', function () {
        $('.accordion-button .down-arrow').not($(this).find('.down-arrow')).removeClass('rotate');
        $(this).find('.down-arrow').toggleClass('rotate');
    });

    $('.terms-consent .ckc-checkbox').on('click', function (e) {
        e.preventDefault();
        if ($('#terms-and-conditions-checkbox').prop('checked')) {
            $('#terms-and-conditions-checkbox').prop('checked', !$('#terms-and-conditions-checkbox').prop('checked'));
        } else {
            $('#inscriptionModal').addClass('d-none');
            $('#terms-modal').modal('show');
        }
    });

    $('#agree-btn').on('click', function () {
        $('#terms-and-conditions-checkbox').prop('checked', true);
        $('.inscription-error-msg').addClass('d-none').removeClass('d-block');
    });

    $('#terms-modal').on('hidden.bs.modal', function (e) {
        if (e.target.id === 'terms-modal') {
            $('#terms-modal').modal('hide');
            $('#inscriptionModal').removeClass('d-none');
        }
    });

    $('.inscription-modal-btn').on('click', function () {
        var productID = $(this).siblings('#productID').val();
        var formData = new FormData();
        formData.append('productID', productID);
        var url = $('#inscription-prefill-url').val();
        $('#inscriptionProductID').val(productID);

        $.ajax({
            url: url,
            method: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: function (data) {
                var result = data.result;
                if (result.inscribed) {
                    $('.msg-preview').val(result.inscribedText ? result.inscribedText : '');
                    $('.fonts-dropdown .selected-value').removeClass().addClass(`selected-value ${result.inscribedFont}`).text(result.inscribedFont);
                    $('#selected-inscription-font').val(`${result.inscribedFont}`);
                    $('.fonts-dropdown-value').each(function () {
                        const value = $(this).data('family');
                        if (value === result.inscribedFont) {
                            $(this).addClass('selected');
                        }
                    });
                    $('#terms-and-conditions-checkbox').prop('checked', true);
                    if (result.inscribedImage) {
                        $('#img-preview').html('<img src="' + result.inscribedImage + '" />');
                        $('.img-uploader .img-details').addClass('d-flex');
                        $('#file-name').text(`${result.inscribedImageName}`);
                        $('#file-size').text(`${(result.inscribedImageSize / (1024 * 1024)).toFixed(2)} MB`);

                        let check = result.inscribedImageName.split('.').pop().toLowerCase().trim();
                        var allowedFormat = 'jpeg, jpg, png, webp, svg';
                        $('.text-button-wrapper .text-content, .text-button-wrapper #uploadBtn').addClass('d-none');
                        $('.img-uploader .img-details').removeClass('d-none');
                        if (allowedFormat.includes(check)) {
                            $('.text-button-wrapper #img-preview').removeClass('d-none');
                            $('#imgInput').attr('src', result.inscribedImage);
                        } else {
                            $('.text-button-wrapper, .no-preview').removeClass('d-none');
                        }
                        $('#imgInput').attr('img-uploaded', true);
                        base64Image = result.inscribedImage;
                        imageSize = result.inscribedImageSize;
                        imageName = result.inscribedImageName;
                    }
                    savedData = true;
                } else {
                    clearForm();
                    savedData = false;
                }
                $('#inscriptionModal').modal('show');
                // scroll to top of modal when opened
                $('#inscriptionModal .modal-body').scrollTop(0);
                calculateCharges();
            }
        });
    });

    $('#inscriptionModal .inscription-save').on('click', function (e) {
        e.preventDefault();

        var inscriptionMsg = $('.msg-preview').val().trim();
        var inscriptionImg = base64Image;
        var inscriptionFont = $('#selected-inscription-font').val();
        var isTermsAgreed = $('#terms-and-conditions-checkbox').prop('checked');
        var csrfToken = $('#inscription-csrf-token').val();
        var productID = $('#inscriptionProductID').val();
        var maxCharLimit = $('.max-char-limit').val();

        if (!isTermsAgreed) {
            showError($('#resourceterms').val());
        } else if (!inscriptionMsg && !inscriptionImg) {
            showError($('#resourcetextlogo').val());
        } else if (inscriptionMsg.trim().length > maxCharLimit) {
            showError($('#resourcecharlength').val());
        } else if (!inscriptionFont) {
            showError($('#resourceselectfont').val());
        } else {
            $('.inscription-error-msg').addClass('d-none').removeClass('d-block');
            var formData = new FormData();
            formData.append('message', inscriptionMsg);
            formData.append('font', inscriptionFont);
            formData.append('csrf_token', csrfToken);
            formData.append('isTermsAgreed', isTermsAgreed);
            var fileInput = document.getElementById('imgInput');
            var hasNewFile = fileInput.files.length > 0;
            if (hasNewFile) {
                formData.append('image', fileInput.files[0]);
            } else if (base64Image && imageName) {
                // When reopening with existing image, indicate we're keeping it
                formData.append('keepExistingImage', 'true');
            }
            formData.append('imageName', imageName || '');
            formData.append('imageSize', imageSize || '');
            formData.append('productID', productID);
            var url = $('#validation-url').val();

            $.ajax({
                url: url,
                method: 'POST',
                data: formData,
                processData: false,
                contentType: false,
                success: function (data) {
                    if (data.result.error) {
                        $('.inscription-error-msg').removeClass('d-none').addClass('d-block');
                        if (data.result.messageError && data.result.imageError) {
                            showError($('#resourcetextlogo').val());
                        } else if (data.result.termsError) {
                            showError($('#resourceterms').val());
                        } else if (data.result.fontsError) {
                            showError($('#resourceselectfont').val());
                        } else if (data.result.characterLimitError) {
                            showError($('#resourcecharlength').val());
                        }
                    } else {
                        // Update base64Image with the returned static URL for future edits
                        if (data.result.inscribedImage) {
                            base64Image = data.result.inscribedImage;
                        }
                        $(`#productID[value="${productID}"]`).siblings('.inscription-modal-btn').addClass('inscribed');
                        var toastMsg = savedData ? $('#inscriptionUpdated').val() : $('#inscriptionAdded').val();
                        onModalHide(toastMsg);
                    }
                    $('#maincontent').trigger('cart:refreshCartSummary');
                }
            });
        }
    });

    $('#inscriptionModal .inscription-delete').on('click', function () {
        var formData = new FormData();
        var csrfToken = $('#inscription-csrf-token').val();
        var productID = $('#inscriptionProductID').val();
        formData.append('csrf_token', csrfToken);
        formData.append('productID', productID);
        var url = $('#delete-inscription-url').val();
        $.ajax({
            url: url,
            method: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: function () {
                $(`#productID[value="${productID}"]`).siblings('.inscription-modal-btn').removeClass('inscribed');
                if (savedData) {
                    var toastMsg = 'Inscription deleted successfully';
                    savedData = false;
                    onModalHide(toastMsg);
                } else {
                    $('#inscriptionModal').modal('hide');
                    clearForm();
                }
                base64Image = '';
                imageName = '';
                imageSize = '';
                $('#img-preview').html('<img src="" />');
                $('#imgInput').attr('src', '');
                $('#maincontent').trigger('cart:refreshCartSummary');
            }
        });
    });
});
