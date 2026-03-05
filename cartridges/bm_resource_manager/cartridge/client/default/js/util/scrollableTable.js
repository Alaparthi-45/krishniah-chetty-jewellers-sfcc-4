'use strict';

/**
 * @function getOffsetTop
 * @param {HTMLElement} elem - An HTML element
 * @return {number} top offset
 *
 * @description
 * Calculates the offset top relative to the document
 */
function getOffsetTop( elem ) {
    let offsetTop = 0;
    do {
        if (!isNaN(elem.offsetTop)) {
            offsetTop += elem.offsetTop;
        }
    } while( elem = elem.offsetParent );
    return offsetTop;
}

/**
 * @function calculateMaxHeight
 * @param {HTMLElement} table
 * @returns {number} maximum height
 *
 * @description
 * Calculates the maximum height the table can have by getting the top offset,
 * the padding bottom of the wrapper and excluding the footer height;
 */
function calculateMaxHeight(table) {
    try {
        return getOffsetTop(table) + parseInt(window.getComputedStyle(document.getElementById('bm_content_column')).paddingBottom, 10) + document.querySelector('.footer').offsetHeight;
    }
    catch(e) {
        return false;
    }
}

/**
 * @function setMaximumHeight
 * @description
 *
 * Sets the maximum height on a table to make it scrollable
 */
function setMaximumHeight() {
    const tableWrapper = document.querySelector('.js-table-wrapper');
    const hasNoBundleSelected = !!document.querySelector('.js-no-bundle-selected');
    const maxHeight = calculateMaxHeight(tableWrapper);

    // When there is no bundle selected, an illustration is shown, in that case, we do not set maxheight.
    if (maxHeight && maxHeight !== NaN && !hasNoBundleSelected) {
        tableWrapper.style.overflow = 'auto';

        // Adding an amount of 10 pixels to the max height so it does not stick to the footer.
        tableWrapper.style.maxHeight =  `calc(100vh - ${maxHeight + 10}px)`;
    }
}

/**
 * @function setIllustrationWrapperHeight
 * @description When no bundle is selected, and the illustration is shown, this function wil set the correct height for the illustration
 * and the article element that wraps it so that it takes up all the available vertical space and there is no empty blue space below it,
 */
function setIllustrationWrapperHeight() {
    const resultsWrapper = document.querySelector('.js-slds-card'); // article element
    const noBundleIllustrationElement = document.querySelector('.js-no-bundle-selected');

    if (noBundleIllustrationElement) {
        const resultsWrapperHeight = calculateMaxHeight(resultsWrapper);
        const noBundleIllustrationElementHeight = calculateMaxHeight(noBundleIllustrationElement);

        resultsWrapper.style.height =  `calc(100vh - ${resultsWrapperHeight}px)`;
        noBundleIllustrationElement.style.height =  `calc(100vh - ${noBundleIllustrationElementHeight}px)`;
    }
}

window.addEventListener('load', setMaximumHeight);
window.addEventListener('load', setIllustrationWrapperHeight);
