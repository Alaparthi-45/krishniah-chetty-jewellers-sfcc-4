'use strict';

import './grid';
import './settings';
import './util/menus';
import './util/scrollableTable';

import Spinner from './spinner';
import Modal from './modal';
import SFToast from './toast';

/**
 * @class ResourceManager
 */
class ResourceManager {
    constructor() {
        this.modal = new Modal(document.querySelector('.slds-modal'));
        this.spinner = new Spinner();

        this.onEditClick = this.onEditClick.bind(this);
        this.updateForm = this.updateForm.bind(this);
        this.publish = this.publish.bind(this);
        this.translate = this.translate.bind(this);
        this.selectBundleBtn = document.querySelector('.js-select-bundle-btn');
        this.translateForm = document.getElementById('translate-form');

        [...document.querySelectorAll('.js-edit-item')].forEach((editButton) => {
            editButton.addEventListener('click', this.onEditClick);
        });

        document.getElementById('publish-form').addEventListener('submit', this.publish);

        if (this.translateForm) {
            this.translateForm.addEventListener('submit', this.translate);
        }

        if (this.selectBundleBtn) {
            this.selectBundleBtn.addEventListener('click', this.constructor.onSelectBundleClick);
        }
    }

    /**
     * @function onSelectBundleClick
     * @description When the select bundle button is clicked, this will put focus on the dropdown.
     * @returns {void} Early exit if no dropdown is found.
     */
    static onSelectBundleClick() {
        const selectBundleDropdown = document.querySelector('.js-select-bundle-dropdown');
        if (!selectBundleDropdown) return;
        selectBundleDropdown.focus();
    }

    /**
     * @private onEditClick
     * @param {MouseEvent} evt - Click event
     *
     * @description
     * Updates the modal for editing and opens the modal.
     */
    onEditClick(evt) {
        const key = evt.target.getAttribute('data-resource-key');
        const value = evt.target.getAttribute('data-value');
        const bundle = evt.target.getAttribute('data-bundle');

        this.updateForm(key, value, bundle);
        this.modal.open();
    }

    /**
     * @private updateForm
     * @param {string} key - The current resource key
     * @param {string} value - The current resource value
     * @param {string} bundle - The current bundle value
     *
     * @description
     * Updates the form in the modal with the selected resource key, value and bundle
     */
    updateForm(key, value, bundle) {
        this.modal.element.querySelector('#value').value = value;

        const valueInput = this.modal.element.querySelector('#lbl-value');
        valueInput.textContent = `Key - ${key}`;
        const keyInput = this.modal.element.querySelector('.js-key');
        keyInput.value = key;
        const bundleInput = this.modal.element.querySelector('.js-bundle');
        bundleInput.value = bundle;
    }

    /**
     * @public onResourceUpdate
     * @param {CustomEvent} evt - A custom resource:updated event.
     *
     * @description
     * Updates the grid with the new resource value.
     */
    onResourceUpdate(evt) {
        if (evt.detail.success) {
            const keyField = document.querySelector(`[data-resource-key="${evt.detail.form.get('key')}"]`);
            const value = evt.detail.form.get('value');
            const tds = keyField.getElementsByTagName('td');
            tds[1].innerText = value;
            tds[2].children[0].setAttribute('data-value', value);
        }
    }

    publish(evt) {
        const formAction = evt.submitter && evt.submitter.formAction;
        if (formAction) {
            evt.preventDefault();

            const form = evt.target;
            const { statuscheck } = form.dataset;

            this.spinner.start();

            // A fetch for the publication
            fetch(formAction)
                .then(() => {
                    // Function to fetch and check the status
                    const doStatusCheck = () => {
                        fetch(statuscheck)
                            .then((res) => res.json())
                            .then((res) => {
                                const status = res.status.toLowerCase();

                                if (status === 'ok') {
                                    // If the status is done, show a success toast
                                    this.showToast('success', 'Successfully published resources');
                                } else if (status === 'error') {
                                    // If the status has an error, show an error toast
                                    this.showToast('error', 'Unable to publish resources. Please try again.');
                                } else {
                                    // Otherwise, it must have the status 'running' so do another status check
                                    setTimeout(() => {
                                        doStatusCheck();
                                    }, 500);
                                }
                            })
                            .catch(() => {
                                this.showToast('error', 'Unable to publish resources. Please try again.');
                            });
                    };

                    doStatusCheck();
                })
                .catch(() => {
                    this.showToast('error', 'Unable to publish resources');
                });
        }
    }

    translate(evt) {
        const formAction = evt.submitter?.formAction;
        if (formAction) {
            evt.preventDefault();

            // const style = evt.target['translation-style']?.value ?? '';
            const style = localStorage.getItem('translationStyle') || '';
            const data = { style };

            this.spinner.start();

            // A fetch for the translation
            fetch(formAction, {
                method: 'POST',
                body: JSON.stringify(data),
                headers: {
                    'Content-Type': 'application/json'
                }
            })
                .then((response) => {
                    if (!response.ok) {
                        throw new Error('Error retrieving translation');
                    }
                    return response.json();
                })
                .then((data) => {
                    if (data) {
                        this.showToast('success', 'Successfully translated resource bundle');
                        setTimeout(() => {
                            location.reload();
                        }, 500);
                    }
                })
                .catch((error) => {
                    console.error('There was a problem with the fetch operation:', error);
                    this.showToast('error', 'Unable to retrieve translation. Please try again.');
                });
        }
    }

    showToast(state, message) {
        this.spinner.stop();
        const toast = document.createElement('sf-toast');
        toast.setAttribute('state', state);
        toast.setAttribute('message', message);
        document.body.append(toast);
    }
}

// initiate on load
window.addEventListener('load', function onLoad() {
    const RM = new ResourceManager();
    document.addEventListener('resource:updated', RM.onResourceUpdate);
    customElements.define('sf-toast', SFToast);
});
