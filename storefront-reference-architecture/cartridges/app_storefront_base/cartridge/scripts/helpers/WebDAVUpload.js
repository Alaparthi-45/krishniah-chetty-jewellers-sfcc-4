
'use strict';

var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var WebDAVClient = require('dw/net/WebDAVClient');

/**
 * Uploads a file to a WebDAV location
 * @param {dw.io.File} file - The file to upload
 * @param {string} remotePath - The remote WebDAV path (e.g. '/images/uploads/')
 * @returns {dw.system.Status}
 */
function uploadFile(file, remotePath) {
    try {
        var webdav = new WebDAVClient();
        var inputStream = new dw.io.FileInputStream(file);
        var remoteFilePath = remotePath + file.getName();
        var result = webdav.put(remoteFilePath, inputStream);
        inputStream.close();
        if (result.statusCode === 201 || result.statusCode === 200) {
            return new Status(Status.OK, 'OK', 'File uploaded successfully');
        } else {
            Logger.error('WebDAV upload failed: {0} {1}', result.statusCode, result.statusMessage);
            return new Status(Status.ERROR, 'ERROR', 'WebDAV upload failed: ' + result.statusMessage);
        }
    } catch (e) {
        Logger.error('WebDAV upload exception: {0}', e.message);
        return new Status(Status.ERROR, 'ERROR', 'WebDAV upload exception: ' + e.message);
    }
}

module.exports = {
    uploadFile: uploadFile
};
