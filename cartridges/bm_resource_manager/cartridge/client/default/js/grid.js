'use strict';

// import { filter, checkNoResults, removeHighlight } from 'Util/filter';
var { filter, checkNoResults, removeHighlight } = require('./util/filter');

/**
 * @class SfGrid
 * @param {HTMLElement} node - The element to attach the grd to
 */
class SfGrid {
    constructor(node) {
        this.grid = node;
        if (!this.grid.querySelector('tbody')) return;

        this.rows = [...this.grid.querySelectorAll('tbody tr, tbody [role="row"]')];

        this.onSortClick = this.onSortClick.bind(this);
        this.handleSort = this.handleSort.bind(this);

        this.grid.addEventListener('click', this.onSortClick.bind(this));
    }

    /**
     * @private onSortClick
     * @param {MouseEvent} evt - Click event
     */
    onSortClick(evt) {
        const headerNode = evt.target.parentNode;
        if (headerNode.matches('th[aria-sort]')) {
            this.handleSort(headerNode);
        }
    }

    /**
     * @private handleSort
     * @param {HTMLTableHeaderCellElement} headerNode - A table header
     *
     * @description
     * Determines sorting direction and starts sorting
     */
    handleSort(headerNode) {
        const columnIndex = headerNode.cellIndex;
        let sortOrder;
        if (headerNode.getAttribute('aria-sort') === 'ascending') {
            sortOrder = 'descending';
        } else {
            sortOrder = 'ascending';
        }

        // reset other table headers
        [...this.grid.querySelectorAll(['th[aria-sort]'])].forEach((row) => {
            row.setAttribute('aria-sort', 'none');
        });

        // set new table header sort order
        headerNode.setAttribute('aria-sort', sortOrder);

        const comparator = (row1, row2) => {
            const row1Text = row1.children[columnIndex].innerText;
            const row2Text = row2.children[columnIndex].innerText;

            if (sortOrder === 'ascending') {
                return row1Text < row2Text ? -1 : 1;
            }
            return row2Text > row1Text ? 1 : -1;
        };
        this.sortRows(comparator);
    }

    /**
     * @private sortRows
     * @param {Function} fn - Sorting method
     *
     * @description
     * Starts sorting and updates the DOM.
     */
    sortRows(fn) {
        const rows = this.rows;
        const tbody = this.rows[0].parentNode;

        rows.sort(fn).forEach((row) => {
            tbody.appendChild(row);
        });
    }
}

/**
 * @private onLoad
 *
 * @description
 * Initiates the grid on load
 */
function onLoad() {
    const grid = document.getElementById('resourcesOverview');

    if (!grid) {
        return;
    }

    new SfGrid(grid); // eslint-disable-line

    const minimumQueryLength = parseInt(document.querySelector('[data-query-length]').dataset.queryLength, 10);
    const searchField = document.getElementById('search');

    // Elements to show/hide based on whether a search query is active or not
    const elementsToShow = document.querySelectorAll('.js-toggle-show');
    const elementsToHide = document.querySelectorAll('.js-toggle-hide');

    if (searchField) {
        const rows = [...grid.querySelectorAll('tr, [role="row"]')];
        const searchRemove = searchField.nextElementSibling;

        /**
         * @private
         * @param {KeyboardEvent} evt - Keyup event
         *
         * @description
         * Will toggle elements based on whether a search query is active or not
         */
        searchField.addEventListener('keyup', (evt) => {
            const searchQuery = evt.target.value;
            const hasSearchQuery = searchQuery.length >= minimumQueryLength;

            searchRemove.style.display = hasSearchQuery ? '' : 'none';

            elementsToShow.forEach(el => {
                el.style.display = hasSearchQuery ? '' : 'none';
            });
            elementsToHide.forEach(el => {
                el.style.display = hasSearchQuery ? 'none' : '';
            });

            if (hasSearchQuery) {
                filter(searchQuery, rows);
            } else {
                removeHighlight();
                rows.forEach(row => row.style.display = '');
            }

            // Check to see if we have 0 results. In that case, show/hide some elements
            checkNoResults(grid, hasSearchQuery);
        });

        /**
         * @private
         * @param {MouseEvent} click - Click event
         *
         * @description
         * Clears the search field
         */
        searchRemove.addEventListener('click', () => {
            searchField.value = '';
            searchField.dispatchEvent(new CustomEvent('keyup'));
        });
    }
}

window.addEventListener('load', onLoad);

export default SfGrid;
