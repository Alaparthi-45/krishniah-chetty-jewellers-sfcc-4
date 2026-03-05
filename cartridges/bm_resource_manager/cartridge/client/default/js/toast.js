'use strict';

export default class SFToast extends HTMLElement {
    constructor() {
        super();
    }

    connectedCallback() {
        const state = this.getAttribute('state');
        const message = this.getAttribute('message');
        const template = document.getElementById(`${state}-toast`);

        template.content.querySelector('h2').innerText = message;

        this.appendChild(template.content.cloneNode(true));

        const closeBtn = this.querySelector('.slds-notify__close button');
        closeBtn.addEventListener('click', () => {
            this.remove();
        });

        setTimeout(() => {
            if (document.body.contains(this)) this.remove();
        }, 5000);
    }
}
