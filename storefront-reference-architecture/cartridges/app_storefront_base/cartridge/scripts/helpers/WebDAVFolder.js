var Status = require('dw/system/Status');
var Logger = require('dw/system/Logger');
var WebDAVClient = require('dw/net/WebDAVClient');

/**
 * Creates a folder in WebDAV location
 * @param {string} remotePath - The remote WebDAV folder path (e.g. '/images/uploads/user123/')
 * @returns {dw.system.Status}
 */
function createFolder(remotePath) {
    try {
        var webdav = new WebDAVClient();
        var result = webdav.mkcol(remotePath);
        if (result.statusCode === 201 || result.statusCode === 200) {
            return new Status(Status.OK, 'OK', 'Folder created successfully');
        } else if (result.statusCode === 405) {
            // Folder already exists
            return new Status(Status.OK, 'OK', 'Folder already exists');
        } else {
            Logger.error('WebDAV create folder failed: {0} {1}', result.statusCode, result.statusMessage);
            return new Status(Status.ERROR, 'ERROR', 'WebDAV create folder failed: ' + result.statusMessage);
        }
    } catch (e) {
        Logger.error('WebDAV create folder exception: {0}', e.message);
        return new Status(Status.ERROR, 'ERROR', 'WebDAV create folder exception: ' + e.message);
    }
}

module.exports = {
    createFolder: createFolder
};
