'use strict';

/**
 * @public appendParameterToURL
 * @param {String} url the url to which the parameter will be added
 * @param {String} name the name of the parameter
 * @param {String} value the value of the parameter
 *
 * @description
 * appends the parameter with the given name and value to the given url
 * and returns the changed url
 */
export function appendParameterToURL(url, name, value) {
    if (url.indexOf(`${name}=`) !== -1) {
        return url;
    }
    const separator = url.indexOf('?') !== -1 ? '&' : '?';
    return `${url}${separator}${name}=${encodeURIComponent(value)}`;
}

/**
 * @public removeParameterFromURL
 * @param {string} url the url from which the parameter will be removed
 * @param {string} name the name of parameter that will be removed from url
 * @returns {string} url
 *
 * @description
 * remove the parameter and its value from the given url and returns the
 * changed url
 */
export function removeParameterFromURL(url, name) {
    if (url.indexOf('?') === -1 || url.indexOf(`${name}=`) === -1) {
        return url;
    }

    let hash;
    const hostname = url.split('?')[0];
    let URLParameters = url.split('?')[1];
    const newURLParameters = [];

    if (URLParameters.indexOf('#') > -1) {
        hash = URLParameters.split('#')[1] || '';
        URLParameters = URLParameters.split('#')[0];
    }
    const params = URLParameters.split('&');
    for (let i = 0; i < params.length; i++) {
        if (params[i].split('=')[0] !== name) {
            newURLParameters.push(params[i]);
        }
    }
    return `${hostname}?${newURLParameters.join('&')}${hash ? `#${hash}` : ''}`;
}
