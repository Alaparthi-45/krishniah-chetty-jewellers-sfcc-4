'use strict';
/**
 * Toggles the visibility of a menu and changes the `aria-expanded` attribute.
 *
 * @private
 * @param {Event} evt - The click event.
 * @returns {void}
 * @description This function is used as an event handler to toggle the visibility
 * of a menu when a user clicks a menu button. It also changes the `aria-expanded`
 * attribute to indicate whether the menu is open or closed.
 */
function toggleMenu(evt) {
    evt.preventDefault();
    const button = evt.target;
    const menuContainer = button.parentNode;
    const menuStateExpanded = button.dataset.expanded === 'true';

    menuContainer.classList.toggle('slds-is-open');
    button.toggleAttribute('aria-expanded', !menuStateExpanded);
}

/**
 * Toggles the `slds-is-selected` class on a clicked menu item and sets the
 * corresponding local storage value.
 *
 * @private
 * @param {Event} evt - The click event.
 * @returns {void}
 * @description This function is used as an event handler to toggle the `slds-is-selected`
 * class on a clicked menu item and set the corresponding local storage value. It also
 * removes the `slds-is-selected` class from other menu items.
 */
function toggleSelected(evt) {
    const target = evt.currentTarget;
    const style = target.dataset.style;
    const isSelected = target.classList.toggle('slds-is-selected');

    // Set local storage values
    document.querySelectorAll('.js-translation-style').forEach((input) => {
        input.value = isSelected ? style : '';
        if (isSelected) {
            localStorage.setItem('translationStyle', style);
        } else {
            localStorage.removeItem('translationStyle');
        }
    });

    // Remove 'slds-is-selected' from other menu items
    document.querySelectorAll('.js-style-menu li[role="presentation"]').forEach((item) => {
        if (item !== target) {
            item.classList.remove('slds-is-selected');
        }
    });
}

/**
 * Initializes the menus and click event listeners for menu buttons.
 *
 * @private
 * @returns {void}
 * @description This function initializes the menus and click event listeners for
 * menu buttons. It also checks if a translation style has been saved in local storage
 * and sets the `slds-is-selected` class on the corresponding menu item.
 */
function initializeMenus() {
    document.addEventListener('click', (evt) => {
        if (evt.target.matches('button[aria-haspopup="true"]')) {
            toggleMenu(evt);
        }
    });

    const savedValue = localStorage.getItem('translationStyle');
    const items = document.querySelectorAll('.js-style-menu li[role="presentation"]');
    items.forEach((item) => {
        item.addEventListener('click', toggleSelected);
        if (savedValue && item.dataset.style === savedValue) {
            item.classList.add('slds-is-selected');
        }
    });
}

window.addEventListener('load', initializeMenus);
