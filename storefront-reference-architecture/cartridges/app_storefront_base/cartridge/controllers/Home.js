'use strict';

/**
 * @namespace Home
 */

var server = require('server');
var cache = require('*/cartridge/scripts/middleware/cache');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
var pageMetaData = require('*/cartridge/scripts/middleware/pageMetaData');

/**
 * Any customization on this endpoint, also requires update for Default-Start endpoint
 */
/**
 * Home-Show : This endpoint is called when a shopper navigates to the home page
 * @name Base/Home-Show
 * @function
 * @memberof Home
 * @param {middleware} - consentTracking.consent
 * @param {middleware} - cache.applyDefaultCache
 * @param {category} - non-sensitive
 * @param {renders} - isml
 * @param {serverfunction} - get
 */
server.get('Show', consentTracking.consent, cache.applyDefaultCache, function (req, res, next) {
    var Site = require('dw/system/Site');
    var PageMgr = require('dw/experience/PageMgr');
    var pageMetaHelper = require('*/cartridge/scripts/helpers/pageMetaHelper');

    pageMetaHelper.setPageMetaTags(req.pageMetaData, Site.current);

    var page = PageMgr.getPage('homepage');

    if (page && page.isVisible()) {
        res.page('homepage');
    } else {
        res.render('home/homePage');
    }
    next();
}, pageMetaData.computedPageMetaData);

server.get('ErrorNotFound', function (req, res, next) {
    res.setStatusCode(404);
    res.render('error/notFound');
    next();
});

module.exports = server.exports();

/**
 * Home-UploadImage : Handles image upload from storefront and uploads to WebDAV
 * @name Home-UploadImage
 * @function
 * @memberof HomePs
 * @param {serverfunction} - post
 */
server.post('UploadImage', function (req, res, next) {
    var Status = require('dw/system/Status');
    var File = require('dw/io/File');
    var FileWriter = require('dw/io/FileWriter');
    var Logger = require('dw/system/Logger');
    var WebDAVUpload = require('*/cartridge/scripts/helpers/WebDAVUpload');

    try {
        var upload = req.httpParameterMap.file;
        // SFCC: upload.value is a MediaFileUpload object if file is present
        if (!upload || !upload.value || !upload.value.getInputStream) {
            res.json({ success: false, message: 'No file uploaded' });
            return next();
        }

        // Get file name from upload.value (MediaFileUpload)
        var fileName = upload.value.getName ? upload.value.getName() : 'uploaded_image';

        // Prepare temp directory
        var tempDir = File.IMPEX + File.SEPARATOR + 'src' + File.SEPARATOR + 'tempUploads';
        var tempDirFile = new File(tempDir);
        if (!tempDirFile.exists()) {
            tempDirFile.mkdirs();
        }
        var tempFilePath = tempDir + File.SEPARATOR + fileName;
        var tempFile = new File(tempFilePath);

        // Write uploaded file to temp location using FileWriter
        var inputStream = upload.value.getInputStream();
        var fileWriter = new FileWriter(tempFile, 'binary');
        var bytes;
        while ((bytes = inputStream.read()) !== -1) {
            fileWriter.write(bytes);
        }
        inputStream.close();
        fileWriter.close();

        // Upload to WebDAV
        var remotePath = '/images/uploads/'; // Change as needed
        var status = WebDAVUpload.uploadFile(tempFile, remotePath);

        // Remove temp file
        tempFile.remove();

        if (status.status === Status.OK) {
            res.json({ success: true, message: 'File uploaded successfully' });
        } else {
            res.json({ success: false, message: status.message });
        }
    } catch (e) {
        var errMsg = (e && e.message) ? e.message : String(e);
        Logger.error('Error in Home-UploadImage: {0}', errMsg);
        res.json({ success: false, message: 'Exception: ' + errMsg });
    }
    return next();
});
