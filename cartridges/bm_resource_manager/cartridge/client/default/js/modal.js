'use strict';

/**
 * @class Modal
 * @param {HTMLElement} modalNode - The modal to open
 *
 * @description
 * Creates a modal.
 */
class Modal {
    constructor(modalNode) {
        this.element = modalNode;
        this.backdrop = document.querySelector('.slds-backdrop');
        this.tooltip = document.getElementById('tooltip-translate');
        this.translateValueBtn = document.querySelector('.js-modal-translate');

        this.open = this.open.bind(this);
        this.close = this.close.bind(this);
        this.save = this.save.bind(this);
        this.onEscape = this.onEscape.bind(this);
        this.toggleTooltip = this.toggleTooltip.bind(this);
        this.translateValue = this.translateValue.bind(this);

        [...this.element.querySelectorAll('.js-modal-close')].forEach((closeButton) => {
            closeButton.addEventListener('click', this.close);
        });

        this.element.querySelector('form').addEventListener('submit', this.save);

        if (this.translateValueBtn) {
            this.translateValueBtn.addEventListener('click', this.translateValue);
            this.translateValueBtn.addEventListener('mouseover', this.toggleTooltip);
            this.translateValueBtn.addEventListener('mouseout', this.toggleTooltip);
        }
    }

    /**
     * @public open
     * @returns {Promise} a promise
     *
     * @description
     * Opens the modal, shows the backdrop and binds events
     */
    open() {
        return new Promise((resolve) => {
            this.element.classList.add('slds-fade-in-open');
            this.backdrop.classList.add('slds-backdrop_open');

            document.addEventListener('keyup', this.onEscape);
            resolve(this);
        });
    }

    /**
     * @private close
     * @returns {Promise} a Promise
     *
     * @description
     * Should close the modal and remove all attached events.
     */
    close() {
        return new Promise((resolve) => {
            this.element.classList.remove('slds-fade-in-open');
            this.backdrop.classList.remove('slds-backdrop_open');

            document.removeEventListener('keyup', this.onEscape);
            resolve(this);
        });
    }

    /**
     * @private save
     * @param {Event} evt - Form submit event
     *
     * @description
     * When submitting the form, data is passed to the backend and
     * the resource updates. On success a custom event is triggered
     * to update the DOM.
     */
    save(evt) {
        evt.preventDefault();
        if (evt.submitter.hasClassName('js-modal-save')) {
            const data = new FormData(evt.target);
            fetch(evt.target.action, {
                method: evt.target.method || 'POST',
                body: data
            })
                .then((res) => res.status === 200)
                .then((success) => {
                    document.dispatchEvent(
                        new CustomEvent('resource:updated', {
                            detail: {
                                success: success,
                                form: data
                            }
                        })
                    );
                    this.close();
                });
        } else {
            this.close();
        }
    }

    /**
     * @private onEscape
     * @param {KeyboardEvent} evt - keyup event
     *
     * @description
     * The modal should close when pressing the Escape button
     */
    onEscape(evt) {
        if (evt.target.nodeName !== 'INPUT' && evt.code.toLowerCase() === 'escape') {
            this.close();
        }
    }

    /**
     * @private toggleTooltip
     * @param {MouseEvent} evt - Mouse Event
     *
     * @description
     * Toggles the visibility of a tooltip element based on 'show' parameter.
     */
    toggleTooltip(evt) {
        if (evt.type === 'mouseover') {
            this.tooltip.classList.replace('slds-hide', 'slds-show');
        } else {
            this.tooltip.classList.replace('slds-show', 'slds-hide');
        }
    }

    /**
     * @private translateValue
     * @param {MouseEvent} evt - Click event
     *
     * @description
     * Translates the value in the modal.
     */
    translateValue(evt) {
        const value = this.element.querySelector('#value').value;
        const locale = evt.target.getAttribute('data-locale');
        const url = evt.target.getAttribute('data-translate-url');
        const style = localStorage.getItem('translationStyle') || '';

        if (url) {
            evt.preventDefault();

            const data = {
                locale: locale,
                value: value,
                style: style
            };

            fetch(url, {
                method: 'POST',
                body: JSON.stringify(data),
                headers: {
                    'Content-Type': 'application/json'
                }
            })
                .then((response) => {
                    if (!response.ok) {
                        throw new Error('Network response was not ok');
                    }
                    return response.json();
                })
                .then((data) => {
                    console.log(data.translation);
                    this.element.querySelector('#value').value = data.translation;
                })
                .catch((error) => {
                    console.error('There was a problem with the fetch operation:', error);
                });
        }
    }
}

export default Modal;
