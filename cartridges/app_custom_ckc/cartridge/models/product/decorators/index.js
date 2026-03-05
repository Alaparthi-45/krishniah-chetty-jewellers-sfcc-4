'use strict';

var base = module.superModule;
base.customAttributes = require('*/cartridge/models/product/decorators/customAttributes');
base.priceAttributes = require('*/cartridge/models/product/decorators/priceAttributes');
base.plpQuantity = require('*/cartridge/models/product/decorators/plpQuantity');

module.exports = base;
