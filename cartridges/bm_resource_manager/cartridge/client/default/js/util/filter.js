'use strict';

/**
 * @private toggleBundleStyling
 * @param {HTMLElement} bundle - The bundle's table
 *
 * @description
 * Will hide bundle tables that have no results
 * And show the amount of search results in a bundle after the bundle name
 */
function toggleBundleStyling(bundle) {
    const allRows = [...bundle.querySelectorAll('tr[data-resource-key]')]
    const visibleRows = allRows.filter(row => {
        return row.style.display !== 'none';
    })

    const bundleWrapper = bundle.closest('.js-bundle-wrapper');
    const heading = bundleWrapper.querySelector('.js-bundle-heading');

    if (visibleRows.length === 0) {
        bundle.style.display = 'none';
        heading.style.display = 'none';
        return;
    } else {
        bundle.style.display = '';
        heading.style.display = '';
    }

    const bundleName = heading.getAttribute('data-bundle-name');
    if (allRows.length !== visibleRows.length) {
        heading.textContent = `${bundleName} (${visibleRows.length})`;
    } else {
        heading.textContent = bundleName;
    }
}

/**
 * @private highlightText
 * @param {string} searchQuery - The search query
 * @param {HTMLTableRowElement} row - A table row element
 * 
 * @description
 * Will highlight the text of the row that matches the search query
 */
function highlightText(searchQuery, row) {
    const texts = [...row.querySelectorAll('.js-resource-key, .js-resource-value')];
    const regExp = new RegExp(searchQuery, "gi");

    texts.forEach(node => {
        node.innerHTML = node.innerHTML.replace(regExp, (match) => `<mark class="rm-highlight">${match}</mark>`);
    })
}

/**
 * @private removeHighlight
 * @param {string} searchQuery - The search query
 * @param {HTMLTableRowElement} row - A table row element
 * 
 * @description
 * Will remove the highlight from the row
 */
function removeHighlight(row = document) {
    const highlights = [...row.querySelectorAll('.rm-highlight')];
    
    highlights.forEach(highlight => {
        highlight.outerHTML = highlight.innerHTML;
    });
}

/**
 * @public filter
 * @param {string} searchQuery - The value to filter on
 * @param {Array<HTMLTableRowElement>} rows - An array of table row elements
 *
 * @description
 * Filters the table rows
 */
function filter(searchQuery, rows) {
    rows.filter((row) => {
        return [...row.getElementsByTagName('td')].length > 0;
    }).forEach((row) => {
        const tds = [...row.getElementsByTagName('td')];
        const referenceFound = tds.reduce((result, td, index, src) => {
            const val = (td.textContent || td.innerText).toUpperCase();
            if (val.indexOf(searchQuery.toUpperCase().trim()) > -1 && index !== src.length) {
                return true;
            }
            return result;
        }, false);

        row.style.display = referenceFound ? '' : 'none';

        // First remove any old highlight
        if (row.querySelector('.rm-highlight')) removeHighlight(row);

        // If the row has a match, highlight it
        if (referenceFound) highlightText(searchQuery, row);
    });

    [...document.querySelectorAll('.js-bundle-table')].forEach(toggleBundleStyling);
}

// Check to see if we have 0 results. In that case, show/hide some elements
let resourceRows;
let resultsElements;
let noResultsElement;

function checkNoResults(grid, hasSearchQuery) {
    resourceRows = resourceRows || [...grid.querySelectorAll('tr[data-resource-key]')];
    resultsElements = resultsElements || document.querySelectorAll('.js-results');
    noResultsElement = noResultsElement || document.querySelector('.js-no-results');

    // Check for the amount of visible rows
    const visibleRows = resourceRows.filter(row => row.style.display !== 'none');
    if (visibleRows.length === 0) {
        noResultsElement.style.display = '';

        resultsElements.forEach(el => {
            el.style.display = 'none';
        });
    } else {
        noResultsElement.style.display = 'none'

        if (hasSearchQuery) {
            resultsElements.forEach(el => {
                el.style.display = '';
            });
        }
    }
}

export { filter, checkNoResults, removeHighlight };
