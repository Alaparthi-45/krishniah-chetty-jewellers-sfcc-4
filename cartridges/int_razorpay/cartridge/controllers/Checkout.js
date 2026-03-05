'use strict';

/**
 * Prepends a middleware function to the server pipeline.
 * @memberof module:server
 * @function prepend
 * @param {string} name - The name of the middleware function.
 * @param {function} fn - The middleware function to prepend.
 */
var server = require('server');
server.extend(module.superModule);

server.prepend('Begin', function (req, res, next) {
    var viewData = res.getViewData();
    var backFromPG = req.querystring.backFromPG ? req.querystring.backFromPG : false;
    Object.assign(viewData, {
        backFromPG: backFromPG
    });

    res.setViewData(viewData);
    next();
});

module.exports = server.exports();
