'use strict';

/**
 * Checks if the given presentation ID corresponds to an image file type.
 *
 * Supported image extensions are: .jpg, .jpeg, .png, .svg (case-insensitive).
 *
 * @param {string} presentationId - The presentation identifier or filename.
 * @returns {boolean} - Returns true if the presentationId ends with a supported image extension, false otherwise.
 */
function checkRefinementPresentationType(presentationId) {
    const pattern = /\.(jpe?g|png|svg)$/i;
    var backgroundImage = false;
    if (presentationId && pattern.test(presentationId)) {
        backgroundImage = true;
    }

    return backgroundImage;
}

module.exports = {
    checkRefinementPresentationType: checkRefinementPresentationType
};
