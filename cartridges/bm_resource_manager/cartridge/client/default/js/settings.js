// import { appendParameterToURL, removeParameterFromURL } from 'Util/urlUtils';
var { appendParameterToURL, removeParameterFromURL } = require('./util/urlUtils');

/**
 * @public onBundleChange
 * @param {ChangeEvent} evt - Change event
 *
 * @description
 * Reloads the page with the new bundle
 */
function onBundleChange(evt) {
    var url = location.href;
    url = removeParameterFromURL(url, 'bundle');
    url = appendParameterToURL(url, 'bundle', evt.target.value);

    location.href = url;
}

/**
 * @public onLocaleChange
 * @param {ChangeEvent} evt - Change event
 *
 * @description
 * Reloads the page with the new locale
 */
function onLocaleChange(evt) {
    var url = location.href;
    url = removeParameterFromURL(url, 'locale');
    url = appendParameterToURL(url, 'locale', evt.target.value);

    location.href = url;
}

document.getElementById('bundle').addEventListener('change', onBundleChange);
document.getElementById('locale').addEventListener('change', onLocaleChange);

