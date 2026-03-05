'use strict';

var server = require('server');
var File = require('dw/io/File');
var Logger = require('dw/system/Logger');
var resumeUploadHelper = require('*/cartridge/scripts/helpers/resumeUploadHelper');
var Site = require('dw/system/Site');
var resumeLogger = Logger.getLogger('ResumeUpload', 'resumeUpload');
const Resource = require('dw/web/Resource');

server.post('Handle', function (req, res, next) {
    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');

    try {
        var uploadResult = fileUploadHelper.uploadToImpexBase(req, '/src/resumeUploads/baseFolder');

        if (!uploadResult.success) {
            res.json({
                success: false,
                message: 'No file uploaded or invalid file format.'
            });
            return next();
        }

        res.json({
            success: true,
            message: Resource.msg('label.career.landing.page', 'common', null),
            files: [{
                name: uploadResult.fileName,
                path: '/on/demandware.servlet/webdav/Sites/IMPEX/src/resumeUploads/' + uploadResult.fileName
            }]
        });
    } catch (e) {
        resumeLogger.error('Resume Handle failed: ', e.message);
        res.json({ success: false, message: 'Error while uploading file.' });
    }

    return next();
});

server.post('Submit', function (req, res, next) {
    var customerTitle = req.httpParameterMap.customerTitle.stringValue;
    var firstName = req.httpParameterMap.fname.stringValue;
    var lastName = req.httpParameterMap.lname.stringValue;
    var mobileDiaCode = req.httpParameterMap.mobileDiaCode.stringValue;
    var phone = req.httpParameterMap.phone.stringValue;
    var email = req.httpParameterMap.email.stringValue;
    var jobId = req.httpParameterMap.jobId.stringValue;
    var fileUploadHelper = require('*/cartridge/scripts/helpers/fileUploadHelper');

    try {
        var uploadResult = fileUploadHelper.uploadFile({
            req: req,
            targetPath: File.IMPEX + '/src/resumeUploads/jobFolder',
            autoCreateDir: false,
            fileNameGenerator: function (fileName) {
                return jobId + '_' + firstName.replace(/\s+/g, '') + fileName.substring(fileName.lastIndexOf('.'));
            }
        });

        if (!uploadResult.success) {
            res.json({ success: false, message: 'Error while uploading file.' });
            return next();
        }

        var host = Site.getCurrent().getHttpsHostName();
        var resumeUrl = 'https://' + host + '/on/demandware.servlet/webdav/Sites/IMPEX/src/resumeUploads/jobFolder/' + uploadResult.fileName;
        var userData = {
            customerTitle: customerTitle,
            firstName: firstName,
            lastName: lastName,
            mobileDiaCode: mobileDiaCode,
            phone: phone,
            email: email,
            jobId: jobId,
            resumeUrl: resumeUrl
        };

        var resumeProcessResult = resumeUploadHelper.processResumeForm(userData);
        if (!resumeProcessResult.success) {
            res.json({ success: false, message: 'Error processing resume form.' });
            return next();
        }

        res.json({
            success: true,
            message: Resource.msg('label.career.particular.role.applied', 'common', null),
            files: [{
                name: uploadResult.fileName,
                path: '/on/demandware.servlet/webdav/Sites/IMPEX/src/resumeUploads/' + uploadResult.fileName
            }],
            userData: {
                firstName: firstName,
                lastName: lastName,
                phone: phone,
                email: email
            }
        });
    } catch (e) {
        resumeLogger.error('Resume Submit failed: ', e.message);
        res.json({ success: false, message: 'Error while uploading file.' });
    }

    return next();
});

module.exports = server.exports();
