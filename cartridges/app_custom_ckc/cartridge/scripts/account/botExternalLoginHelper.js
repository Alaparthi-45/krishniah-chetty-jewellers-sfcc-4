'use strict';

var Cipher = require('dw/crypto/Cipher');
const preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
/**
 * Helper utilities for encrypting/decrypting external login tokens.
 * Token is an encrypted user id string (Base64 output from dw/crypto/Cipher).
 */

/**
 * Retrieves decryption configuration settings from custom preferences.
 *
 * @returns {Object} Decryption settings.
 * @returns {string} return.encryptionKey - Base64 encoded decryption key.
 * @returns {string} return.encryptionSalt - Base64 encoded decryption salt.
 * @returns {string} return.transformationAlgorithm - Algorithm used for decryption.
 * @returns {number} return.iterationCount - Number of key derivation iterations.
 */
function getDecryptionSettings() {
    var encryptionKey = preferenceHelper.getCustomPreference('botExternalLoginDescryptionKey') || 'T3wrOo4dnwxqW30+nI8qGw==';
    var encryptionSalt = preferenceHelper.getCustomPreference('botExternalLoginDescryptionSalt') || 'ZGVmYXVsdFNhbHQ0NTY3OA==';
    var transformationAlgorithm = preferenceHelper.getCustomPreference('botExternalLoginDescryptionTransformation') || 'AES/CBC/PKCS5Padding';
    var iterationCountPreference = preferenceHelper.getCustomPreference('botExternalLoginDescryptionIterations') || 10;
    return {
        encryptionKey: encryptionKey,
        encryptionSalt: encryptionSalt,
        transformationAlgorithm: transformationAlgorithm,
        iterationCount: iterationCountPreference
    };
}

/**
 * Encrypts a plain text string using configured encryption settings.
 *
 * @param {string} plainTextString - The string to be encrypted.
 * @returns {Object} Result object.
 * @returns {boolean} return.ok - Indicates success or failure.
 * @returns {string} [return.value] - Encrypted Base64 string if successful.
 * @returns {string} [return.error] - Error message if encryption fails.
 */
function encryptString(plainTextString) {
    try {
        if (typeof plainTextString !== 'string') {
            return { ok: false, error: 'invalidInput' };
        }
        var encryptionSettings = getDecryptionSettings();
        if (!encryptionSettings) {
            return { ok: false, error: 'missingEncryptionConfig' };
        }
        var cipher = new Cipher();
        var encryptedBase64String = cipher.encrypt(
            plainTextString,
            encryptionSettings.encryptionKey,
            encryptionSettings.transformationAlgorithm,
            encryptionSettings.encryptionSalt,
            encryptionSettings.iterationCount
        );
        return { ok: true, value: encryptedBase64String };
    } catch (e) {
        return { ok: false, error: 'encryptionException..' + e.message };
    }
}

/**
 * Decrypts a Base64-encoded encrypted string using configured decryption settings.
 *
 * @param {string} encryptedBase64String - The encrypted Base64 string to decrypt.
 * @returns {Object} Result object.
 * @returns {boolean} return.ok - Indicates success or failure.
 * @returns {string} [return.value] - Decrypted plain text string if successful.
 * @returns {string} [return.error] - Error message if decryption fails.
 */
function decryptString(encryptedBase64String) {
    try {
        if (typeof encryptedBase64String !== 'string') {
            return { ok: false, error: 'invalidInput' };
        }
        var decryptionSettings = getDecryptionSettings();
        if (!decryptionSettings) {
            return { ok: false, error: 'missingDecryptionConfig' };
        }
        var cipher = new Cipher();
        var decryptedPlainTextString = cipher.decrypt(
            encryptedBase64String,
            decryptionSettings.encryptionKey,
            decryptionSettings.transformationAlgorithm,
            decryptionSettings.encryptionSalt,
            decryptionSettings.iterationCount
        );
        return { ok: true, value: decryptedPlainTextString };
    } catch (e) {
        return { ok: false, error: 'decryptionException' };
    }
}

/**
 * Extracts the external user ID from an encrypted token string.
 *
 * @param {string} encryptedTokenString - The encrypted token containing the user ID.
 * @returns {Object} Result object.
 * @returns {boolean} return.ok - Indicates success or failure.
 * @returns {string} [return.externalUserId] - Decrypted external user ID if successful.
 * @returns {string} [return.error] - Error message if extraction fails.
 */
function extractExternalUserIdFromEncryptedToken(encryptedTokenString) {
    try {
        if (!encryptedTokenString || typeof encryptedTokenString !== 'string') {
            return { ok: false, error: 'invalidToken' };
        }
        var decryptionResult = decryptString(encryptedTokenString);
        if (!decryptionResult.ok || !decryptionResult.value) {
            return { ok: false, error: decryptionResult.error || 'decryptFailed' };
        }
        return { ok: true, externalUserId: decryptionResult.value };
    } catch (e) {
        return { ok: false, error: 'exception' };
    }
}

module.exports = {
    encryptString: encryptString,
    decryptString: decryptString,
    extractExternalUserIdFromEncryptedToken: extractExternalUserIdFromEncryptedToken
};
