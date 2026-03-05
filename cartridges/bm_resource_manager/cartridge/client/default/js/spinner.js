'use strict';

/**
 * @class Spinner
 *
 * @description
 * Creates and manages a spinner.
 */
class Spinner {
    constructor() {
        this.element = null;
        this.showing = false;

        this.create = this.create.bind(this);
        this.start = this.start.bind(this);
        this.stop = this.stop.bind(this);
    }

    /**
     * @private create
     *
     * @description
     * Creates the spinner
     */
    create() {
        if (this.element) return;

        document.body.insertAdjacentHTML('beforeend', `
            <div class="slds-spinner_container" aura:id="publishSpinner">
                <div class="slds-spinner slds-spinner--medium" aria-hidden="false" role="alert">
                    <div class="slds-spinner__dot-a"></div>
                    <div class="slds-spinner__dot-b"></div>
                </div>
            </div>
        `);

        this.element = document.querySelector('.slds-spinner_container');
    }

    /**
     * @public start
     *
     * @description
     * Shows the spinner
     */
    start() {
        if (this.showing) return;
        if (!this.element) this.create();

        this.element.classList.remove('is-hidden');
        this.showing = true;
    }

    /**
     * @public stop
     *
     * @description
     * Hides the spinner
     */
     stop() {
        if (!this.showing) return;

        this.element.classList.add('is-hidden');
        this.showing = false;
    }
}

export default Spinner;
