'use strict';

/**
 * Handles adding DiamondOnCall products to cart
 */
module.exports = function () {
    /**
     * Add diamond product to cart
     */
    $(document).on('click', '.add-to-cart-diamond', function (e) {
        e.preventDefault();

        var $btn = $(this);
        var stockId = $btn.data('stock-id');
        var productName = $btn.data('product-name');
        var price = $btn.data('price');
        var image = $btn.data('image');

        // Validate required data
        if (!stockId || !price || !productName) {
            $btn.trigger('product:notValid');
            return;
        }

        // Disable button during request
        $btn.prop('disabled', true);

        // Step 1: Create product in catalog via OCAPI
        var createProductUrl = $btn.data('create-url') || $('.add-to-cart-diamond').data('create-url');

        $.ajax({
            url: createProductUrl,
            type: 'POST',
            dataType: 'json',
            data: {
                stockId: stockId,
                productName: productName,
                image: image
            },
            success: function (createResponse) {
                if (createResponse.error) {
                    // console.error(createResponse.message || 'Unable to create diamond product');
                    $btn.prop('disabled', false);
                    return;
                }

                // Step 2: Add created product to cart
                var addToCartUrl = $btn.data('action-url') || $('.add-to-cart-diamond').data('action-url');

                $.ajax({
                    url: addToCartUrl,
                    type: 'POST',
                    dataType: 'json',
                    data: {
                        stockId: stockId,
                        productName: productName,
                        price: price,
                        image: image
                    },
                    success: function (response) {
                        if (response.success || !response.error) {
                            // Update minicart
                            $('body').trigger('product:afterAddToCart', response);

                            // Show success message
                            $.spinner().stop();

                            // Redirect to cart
                            if (response.cartUrl) {
                                window.location.href = response.cartUrl;
                            } else {
                                // Fallback URL construction
                                var cartUrl = $('.add-to-cart-diamond').data('cart-url');
                                if (cartUrl) {
                                    window.location.href = cartUrl;
                                } else {
                                    window.location.reload();
                                }
                            }
                        } else {
                            // Show error message
                            // var errorMsg = response.message || response.errorMessage || 'Unable to add diamond to cart';
                            // console.error(errorMsg);

                            // Re-enable button
                            $btn.prop('disabled', false);
                        }
                    },
                    error: function () {
                        // console.error('Unable to add diamond to cart. Please try again.');

                        // Re-enable button
                        $btn.prop('disabled', false);
                    }
                });
            },
            error: function () {
                // console.error('Unable to create diamond product. Please try again.');

                // Re-enable button
                $btn.prop('disabled', false);
            }
        });
    });
};
