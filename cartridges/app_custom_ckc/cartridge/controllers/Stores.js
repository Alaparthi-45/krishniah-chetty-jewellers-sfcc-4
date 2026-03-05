'use strict';

var server = require('server');
server.extend(module.superModule);

var bopisHelper = require('*/cartridge/scripts/helpers/bopisHelper');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');

server.replace('Find', function (req, res, next) {
    var sortedStores = bopisHelper.getStores();

    res.render('storeCarousel/ourLocationsHome', {
        storeData: sortedStores,
        isSearchLocationEnabled: preferenceHelper.getCustomPreference('isSearchLocationEnabled')
    });

    return next();
});

module.exports = server.exports();
