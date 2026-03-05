"use strict";

const path = require('path');

/**
 * Allows to configure aliases for you require loading
 */
module.exports.aliasConfig = {
    // enter all aliases to configure

    alias: {
        app_custom_ckc: path.resolve(
            process.cwd(),
            './cartridges/app_custom_ckc/cartridge/client/default/',
        ),
        app_custom_crashclub: path.resolve(
            process.cwd(),
            './cartridges/app_custom_crashclub/cartridge/client/default/',
        ),
        plugin_buynow: path.resolve(
            process.cwd(),
            './cartridges/plugin_buynow/cartridge/client/default/',
        ),
        int_razorpay: path.resolve(
            process.cwd(),
            './cartridges/int_razorpay/cartridge/client/default/',
        ),
        int_voice_search: path.resolve(
            process.cwd(),
            './cartridges/int_voice_search/cartridge/client/default/',
        ),
        plugin_wishlists: path.resolve(
            process.cwd(),
            './cartridges/plugin_wishlists/cartridge/client/default/',
        ),
        plugin_ordermanagement: path.resolve(
            process.cwd(),
            './cartridges/plugin_ordermanagement/cartridge/client/default/',
        ),
        base: path.resolve(
            process.cwd(),
            './storefront-reference-architecture/cartridges/app_storefront_base/cartridge/client/default/',
        ),
    },
};

/**
 * Allows copying files to static folder
 */
module.exports.copyConfig = {
    './cartridges/app_custom_ckc/': [
        { from: './cartridges/app_custom_ckc/cartridge/client/default/fonts/', to: './default/fonts/' },
        { from: './cartridges/app_custom_ckc/cartridge/client/default/images/', to: './default/images/' }
    ],
    './cartridges/app_custom_crashclub/': [
        { from: './cartridges/app_custom_crashclub/cartridge/client/default/fonts/', to: './default/fonts/' },
    ],
    './cartridges/bm_resource_manager/': [
        {
            from: 'node_modules/@salesforce-ux/design-system/assets/',
            to: path.resolve('./cartridges/bm_resource_manager/cartridge/static/default/assets')
        },
        { from: './cartridges/bm_resource_manager/cartridge/client/default/icons/', to: './default/icons/' },

    ],
    './storefront-reference-architecture/cartridges/app_storefront_base/': [
      { from: './node_modules/font-awesome/fonts/', to: 'default/fonts' },
      { from: './node_modules/flag-icons/flags', to: 'default/fonts/flags' },
    ]
};

/**
 * Allows custom include path config
 */
module.exports.includeConfig = {
    './cartridges/app_storefront_base': {
        scss: ['my-custom-node_modules'],
    },
};

/**
 * Exposes cartridges included in the project
 */
module.exports.cartridges = [
    './cartridges/app_custom_ckc/',
    './cartridges/app_custom_crashclub/',
    './cartridges/plugin_buynow/',
    './cartridges/bm_resource_manager/',
    './cartridges/int_razorpay/',
    './cartridges/int_voice_search/',
    './cartridges/plugin_wishlists/',
    './cartridges/plugin_ordermanagement/',
    './storefront-reference-architecture/cartridges/app_storefront_base/',
];

/**
 * Lint options
 */
module.exports.lintConfig = {
    eslintFix: true,
    stylelintFix: true,
};