'use strict';

var server = require('server');
var apiTesterService = require('~/cartridge/scripts/services/apiTesterService');

server.get('Show', function (req, res, next) {
    res.render('api/apiTester');
    next();
});

server.post('Execute', server.middleware.https, function (req, res, next) {
    var requestBody = req.body;
    var params = JSON.parse(requestBody);

    var result = apiTesterService.execute(params);

    res.json(result);
    next();
});

module.exports = server.exports();
