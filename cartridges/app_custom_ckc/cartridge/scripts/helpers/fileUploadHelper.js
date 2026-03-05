'use strict';

var File = require('dw/io/File');
var Logger = require('dw/system/Logger');
var URLUtils = require('dw/web/URLUtils');
var ocapiHelper = require('*/cartridge/scripts/helpers/ocapiHelper');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var logger = Logger.getLogger('fileUploadHelper', 'fileUpload');

/**
 * Ensure directory exists, create via job if needed
 * @param {string} customerNumber - Customer number
 * @param {string} dirPath - Directory path
 * @param {string} impexFolders - IMPEX folders to create
 * @param {string} libraryFolders - Library folders to create
 * @returns {boolean} True if directory exists or was created
 */
function ensureDirectory(customerNumber, dirPath, impexFolders, libraryFolders) {
    var dir = new File(dirPath);
    if (dir.exists()) return true;

    var jobResult = ocapiHelper.executeOcapiJob({
        jobId: preferenceHelper.getCustomPreference('customerDirectoryJobID'),
        parameters: {
            customerNumber: customerNumber,
            impexFolders: impexFolders || '',
            libraryFolders: libraryFolders || ''
        }
    });

    return jobResult && new File(dirPath).exists();
}

/**
 * Centralized multipart upload handler
 * @param {Object} config - Configuration object with req, targetPath, customerNumber, impexFolders, libraryFolders, fileNameGenerator, autoCreateDir
 * @param {dw.system.Request} config.req - Request object
 * @param {string} config.targetPath - Full target directory path
 * @param {string} [config.customerNumber] - Customer number (for directory creation)
 * @param {string} [config.impexFolders] - IMPEX folders to create
 * @param {string} [config.libraryFolders] - LIBRARY folders to create
 * @param {Function} [config.fileNameGenerator] - Custom file name generator (fileName, timestamp) => newFileName
 * @param {boolean} [config.autoCreateDir] - Auto create directory if not exists (default: true)
 * @returns {Object} {success, file, fileName, filePath, error}
 */
function uploadFile(config) {
    var uploadedFile = null;
    var targetDir = new File(config.targetPath);

    try {
        if (!targetDir.exists()) {
            if (config.autoCreateDir !== false) {
                if (config.customerNumber) {
                    if (!ensureDirectory(config.customerNumber, config.targetPath, config.impexFolders, config.libraryFolders)) {
                        return { success: false, error: 'Directory creation failed' };
                    }
                } else {
                    targetDir.mkdirs();
                }
            } else {
                return { success: false, error: 'Directory does not exist' };
            }
        }

        var timestamp = new Date().getTime();
        config.req.httpParameterMap.processMultipart(function (field, contentType, fileName) {
            if (!fileName) return null;

            var finalFileName = config.fileNameGenerator
                ? config.fileNameGenerator(fileName, timestamp)
                : timestamp + '-' + fileName;

            uploadedFile = new File(targetDir, finalFileName);
            return uploadedFile;
        });

        if (!uploadedFile || !uploadedFile.exists()) {
            return { success: false, error: 'File upload failed' };
        }

        return {
            success: true,
            file: uploadedFile,
            fileName: uploadedFile.getName(),
            filePath: uploadedFile.getFullPath()
        };
    } catch (e) {
        logger.error('uploadFile error: {0}', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * Upload to customer IMPEX folder
 * @param {dw.system.Request} req - Request object
 * @param {string} customerNumber - Customer number
 * @param {string} folder - Folder name
 * @param {string} filePrefix - File prefix
 * @returns {Object} Upload result
 */
function uploadToCustomerImpex(req, customerNumber, folder, filePrefix) {
    return uploadFile({
        req: req,
        targetPath: File.IMPEX + '/src/customers/' + customerNumber + '/' + folder,
        customerNumber: customerNumber,
        impexFolders: folder,
        fileNameGenerator: function (fileName, timestamp) {
            return filePrefix + '_' + customerNumber + '_' + timestamp + fileName.substring(fileName.lastIndexOf('.'));
        }
    });
}

/**
 * Upload to customer LIBRARY folder
 * @param {dw.system.Request} req - Request object
 * @param {string} customerNumber - Customer number
 * @param {string} folder - Folder name
 * @param {string} filePrefix - File prefix
 * @returns {Object} Upload result
 */
function uploadToCustomerLibrary(req, customerNumber, folder, filePrefix) {
    return uploadFile({
        req: req,
        targetPath: File.LIBRARIES + '/CKC/default/customers/' + customerNumber + '/' + folder,
        customerNumber: customerNumber,
        libraryFolders: folder,
        fileNameGenerator: function (fileName, timestamp) {
            return filePrefix + '_' + customerNumber + '_' + timestamp + fileName.substring(fileName.lastIndexOf('.'));
        }
    });
}

/**
 * Upload to base IMPEX folder (non-customer)
 * @param {dw.system.Request} req - Request object
 * @param {string} folderPath - Folder path
 * @returns {Object} Upload result
 */
function uploadToImpexBase(req, folderPath) {
    return uploadFile({
        req: req,
        targetPath: File.IMPEX + folderPath,
        autoCreateDir: true
    });
}

/**
 * Generate public URL for LIBRARY file
 * @param {string} host - Host name
 * @param {string} customerNumber - Customer number
 * @param {string} folder - Folder name
 * @param {string} fileName - File name
 * @returns {string} Relative path for use with URLUtils.staticURL (URL encoded)
 */
function getLibraryPublicUrl(host, customerNumber, folder, fileName) {
    return 'customers/' + customerNumber + '/' + folder + '/' + encodeURIComponent(fileName);
}

/**
 * Generate WebDAV URL for LIBRARY file
 * @param {string} host - Host name
 * @param {string} customerNumber - Customer number
 * @param {string} folder - Folder name
 * @param {string} fileName - File name
 * @returns {string} WebDAV URL (URL encoded)
 */
function getLibraryWebDavUrl(host, customerNumber, folder, fileName) {
    return 'https://' + host + '/on/demandware.servlet/webdav/Sites/Libraries/CKC/default/customers/' + customerNumber + '/' + folder + '/' + encodeURIComponent(fileName);
}

/**
 * Upload to LIBRARY folder
 * @param {dw.system.Request} req - Request object
 * @param {string} filePrefix - File prefix
 * @returns {Object} Upload result
 */
function uploadToLibrary(req, filePrefix) {
    return uploadFile({
        req: req,
        targetPath: File.LIBRARIES + '/CKC/default/companyProfile',
        fileNameGenerator: function (fileName, timestamp) {
            return filePrefix + '_' + timestamp + fileName.substring(fileName.lastIndexOf('.'));
        }
    });
}

/**
* Upload multiple files for DYOJ
* @param {Object} config - Configuration object
* @param {dw.system.Request} config.req - Request object
* @param {string} config.targetPath - Full target directory path
* @param {Function} config.fileNameGenerator - Custom file name generator (fileName, timestamp) => newFileName
* @returns {Object} {success, files: [{file, fileName, filePath}], error}
*/
function uploadMultipleFiles(config) {
    var uploadedFiles = [];
    var targetDir = new File(config.targetPath);

    try {
        if (!targetDir.exists()) {
            targetDir.mkdirs();
        }

        var timestamp = new Date().getTime();
        config.req.httpParameterMap.processMultipart(function (field, contentType, fileName) {
            if (!fileName) return null;

            var finalFileName = config.fileNameGenerator
                ? config.fileNameGenerator(fileName, timestamp)
                : timestamp + '-' + fileName;

            var uploadedFile = new File(targetDir, finalFileName);
            uploadedFiles.push({
                file: uploadedFile,
                fileName: finalFileName,
                filePath: uploadedFile.getFullPath()
            });
            return uploadedFile;
        });

        if (uploadedFiles.length === 0) {
            return { success: false, error: 'No files uploaded' };
        }

        return {
            success: true,
            files: uploadedFiles
        };
    } catch (e) {
        logger.error('uploadMultipleFiles error: {0}', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * Generate public static URL for LIBRARY file
 * @param {string} customerNumber - Customer number
 * @param {string} folder - Folder name
 * @param {string} fileName - File name
 * @returns {string} Absolute static URL
 */
function generateLibraryStaticUrl(customerNumber, folder, fileName) {
    return URLUtils.absStatic(URLUtils.CONTEXT_LIBRARY, null, 'customers/' + customerNumber + '/' + folder + '/' + encodeURIComponent(fileName)).toString();
}

module.exports = {
    ensureDirectory: ensureDirectory,
    uploadFile: uploadFile,
    uploadToCustomerImpex: uploadToCustomerImpex,
    uploadToCustomerLibrary: uploadToCustomerLibrary,
    uploadToImpexBase: uploadToImpexBase,
    getLibraryPublicUrl: getLibraryPublicUrl,
    getLibraryWebDavUrl: getLibraryWebDavUrl,
    uploadToLibrary: uploadToLibrary,
    uploadMultipleFiles: uploadMultipleFiles,
    generateLibraryStaticUrl: generateLibraryStaticUrl
};
