'use strict';

var Mail = require('dw/net/Mail');
var Site = require('dw/system/Site');
var Logger = require('dw/system/Logger');
var System = require('dw/system/System');

var log = Logger.getLogger('catalog-import-job', 'job-email-helper');

/**
 * Resolve a Site object only from job parameter siteId.
 * @param {Object} args - Job arguments.
 * @returns {dw.system.Site|null} Site object or null.
 */
function resolveSite(args) {
    var site = null;
    try {
        if (args && args.siteId) {
            site = Site.getSite(String(args.siteId));
        }
    } catch (e2) {
        site = null;
    }

    return site;
}

/**
 * @param {*} value - any
 * @returns {string} HTML-escaped text.
 */
function htmlEscape(value) {
    var v = (value === null || typeof value === 'undefined') ? '' : String(value);
    return v
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * @param {string} filePath - Full file path.
 * @param {number} maxChars - Maximum characters to read.
 * @returns {string} File content up to maxChars (may be truncated).
 */
function readTextFileUpTo(filePath, maxChars) {
    if (!filePath) {
        return '';
    }

    var limit = (typeof maxChars === 'number' && maxChars > 0) ? maxChars : 50000;
    var content = '';

    try {
        var File = require('dw/io/File');
        var FileReader = require('dw/io/FileReader');
        var f = new File(String(filePath));
        if (!f.exists() || !f.isFile()) {
            return '';
        }

        var fr = new FileReader(f, 'UTF-8');
        try {
            var line = fr.readLine();
            while (line !== null) {
                if (content.length + line.length + 1 > limit) {
                    break;
                }
                content += line + '\n';
                line = fr.readLine();
            }
        } finally {
            try { fr.close(); } catch (e) { /* no-op */ }
        }
    } catch (e2) {
        return '';
    }

    return content;
}

/**
 * @param {number} ms - Duration in milliseconds.
 * @returns {string} Duration formatted as HH:mm:ss.
 */
function formatDurationMs(ms) {
    var total = ms;
    if (!total || total < 0) {
        total = 0;
    }

    var hours = Math.floor(total / 3600000);
    var minutes = Math.floor((total % 3600000) / 60000);
    var seconds = Math.floor((total % 60000) / 1000);

    var pad2 = function (n) {
        var s = String(n);
        return s.length < 2 ? ('0' + s) : s;
    };

    return pad2(hours) + ':' + pad2(minutes) + ':' + pad2(seconds);
}

/**
 * @param {Object} args - Job arguments.
 * @returns {string} From email.
 */
function getFromEmail(args) {
    var site = resolveSite(args);
    var fromEmail = site ? site.getCustomPreferenceValue('fromEmail') : null;
    return fromEmail || 'noreply@ckcjewellers.com';
}

/**
 * @param {Object} args - Job arguments.
 * @param {string} fallbackTo - Fallback email.
 * @returns {string} Comma-separated recipient list.
 */
function resolveToEmail(args, fallbackTo) {
    var to = fallbackTo || '';

    var site = resolveSite(args);

    var prefProductManagerEmail = null;
    try {
        prefProductManagerEmail = site ? site.getCustomPreferenceValue('productManagerEmail') : null;
    } catch (e) {
        prefProductManagerEmail = null;
    }

    if (prefProductManagerEmail) {
        to = String(prefProductManagerEmail);
    }

    // Job parameter overrides site preference when provided
    if (args && args.EmailTo) {
        to = String(args.EmailTo);
    }

    // Legacy param name (backward compatibility)
    if (args && args.ErrorEmailTo) {
        to = String(args.ErrorEmailTo);
    }

    if (!to) {
        log.error('No To email resolved from site preference (productManagerEmail) or job parameter (ErrorEmailTo).');
    }

    return to;
}

/**
 * @param {string} list - Comma or semicolon-separated email list.
 * @returns {string[]} Array of trimmed emails.
 */
function splitEmailList(list) {
    var normalized = list ? String(list).replace(/;/g, ',') : '';
    return normalized
        ? normalized.split(',').map(function (s) { return String(s).trim(); }).filter(function (s) { return !!s; })
        : [];
}

/**
 * @returns {string} Environment label (Sandbox/Development/Stage/Production).
 */
function getEnvironmentLabel() {
    var host = '';
    try {
        host = System.getInstanceHostname();
    } catch (e) {
        host = '';
    }

    if (host && /sandbox/i.test(String(host))) {
        return 'Sandbox';
    }

    var t = null;
    try {
        t = System.getInstanceType();
    } catch (e2) {
        t = null;
    }

    if (t === System.PRODUCTION_SYSTEM || t === 2) {
        return 'Production';
    }
    if (t === System.STAGING_SYSTEM || t === 1) {
        return 'Pre-Production';
    }
    if (t === System.DEVELOPMENT_SYSTEM || t === 0) {
        return 'Development';
    }

    return 'Sandbox';
}

/**
 * @param {Object} args - Job arguments.
 * @returns {string} Comma-separated CC recipient list.
 */
function resolveCcEmail(args) {
    var cc = '';

    var site = resolveSite(args);

    var ecomTechTeamEmail = null;
    try {
        ecomTechTeamEmail = site ? site.getCustomPreferenceValue('ecomTechTeamEmail') : null;
    } catch (e) {
        ecomTechTeamEmail = null;
    }

    if (ecomTechTeamEmail) {
        cc = String(ecomTechTeamEmail);
    }

    if (args && args.EmailCc) {
        cc = String(args.EmailCc);
    }

    // Legacy param name (backward compatibility)
    if (args && args.EcomTechTeamEmail) {
        cc = String(args.EcomTechTeamEmail);
    }

    return cc;
}

/**
 * @param {string} recipients - Comma-separated To email list.
 * @param {string|null} ccRecipients - Comma-separated CC email list.
 * @param {string} subject - Email subject.
 * @param {string} body - HTML body.
 * @param {Object} [args] - Optional job arguments for resolving Site context.
 * @returns {void} No return.
 */
function sendEmail(recipients, ccRecipients, subject, body, args) {
    // Backward compatible signature: sendEmail(to, subject, body)
    var finalTo = recipients;
    var finalCc = ccRecipients;
    var finalSubject = subject;
    var finalBody = body;

    if (typeof finalBody === 'undefined') {
        finalBody = finalSubject;
        finalSubject = finalCc;
        finalCc = null;
    }

    var mail = new Mail();
    var to = finalTo ? String(finalTo) : '';
    if (!to) {
        return;
    }

    splitEmailList(to).forEach(function (addr) {
        mail.addTo(addr);
    });

    var cc = finalCc ? String(finalCc) : '';
    if (cc) {
        splitEmailList(cc).forEach(function (addr) {
            mail.addCc(addr);
        });
    }

    try {
        mail.setFrom(getFromEmail(args));
    } catch (eFrom) {
        // fallback that should never throw
        try { mail.setFrom('no-reply@yourdomain.com'); } catch (eFrom2) { /* no-op */ }
    }

    try {
        mail.setSubject(String(finalSubject));
        mail.setContent(String(finalBody), 'text/html', 'UTF-8');
    } catch (eSet) {
        log.error('Failed to build job email: {0}', String(eSet));
        return;
    }

    try {
        mail.send();
    } catch (e) {
        log.error('Failed to send job email: {0}', String(e));
    }
}

/**
 * @param {Object} options - Email options.
 * @param {boolean} options.success - True when success email.
 * @param {string} options.jobName - Job name.
 * @param {string} options.runDateTimeIst - Job run date/time string.
 * @param {number} options.durationMs - Execution duration in ms.
 * @param {string} options.sourceFilePath - Source file full path.
 * @param {string} [options.reportFilePath] - Error report path.
 * @param {number} options.totalDataRows - Total data rows (excluding metadata).
 * @param {number} options.uploadedRows - Processed/uploaded rows.
 * @param {number} options.skippedRows - Skipped rows.
 * @param {string} options.idLabel - Column label for id.
 * @param {Array} [options.errors] - List of skipped row objects.
 * @returns {string} HTML email body.
 */
function buildJobEmailBody(options) {
    var success = !!(options && options.success);
    var jobName = options && options.jobName ? String(options.jobName) : '';
    var runDateTimeIst = options && options.runDateTimeIst ? String(options.runDateTimeIst) : '';
    var executionTime = formatDurationMs(options && options.durationMs ? options.durationMs : 0);
    var sourceFilePath = options && options.sourceFilePath ? String(options.sourceFilePath) : '';
    var outputFilePath = options && options.outputFilePath ? String(options.outputFilePath) : '';
    var reportFilePath = options && options.reportFilePath ? String(options.reportFilePath) : '';
    var totalDataRows = options && typeof options.totalDataRows !== 'undefined' ? options.totalDataRows : '';
    var uploadedRows = options && typeof options.uploadedRows !== 'undefined' ? options.uploadedRows : '';
    var skippedRows = options && typeof options.skippedRows !== 'undefined' ? options.skippedRows : '';
    var environmentLabel = getEnvironmentLabel();
    var siteId = options && options.siteId ? String(options.siteId) : '';
    var errorMessage = options && options.errorMessage ? String(options.errorMessage) : '';
    var errorDetails = options && options.errorDetails ? String(options.errorDetails) : '';

    var html = [];
    html.push('<div style="font-family:Arial,Helvetica,sans-serif; font-size:13px; color:#222;">');
    html.push('<p>Hi Team,</p>');
    html.push('<p>This is to inform you that the <b>' + htmlEscape(jobName) + '</b> job has been executed.</p>');
    html.push('<p><b>Environment:</b> ' + htmlEscape(environmentLabel) + '<br/>');
    if (siteId) {
        html.push('<b>Site:</b> ' + htmlEscape(siteId) + '<br/>');
    }
    html.push('<b>Run date/time (IST):</b> ' + htmlEscape(runDateTimeIst) + '<br/>');
    html.push('<b>Execution time:</b> ' + htmlEscape(executionTime) + '</p>');

    if (success) {
        html.push('<p><b>Status:</b> Success. All rows were processed successfully.</p>');
    } else if (errorMessage) {
        html.push('<p><b>Status:</b> Failed.</p>');
        html.push('<p>' + htmlEscape(errorMessage) + '</p>');
    } else {
        html.push('<p><b>Missing mandatory fields detected</b>; affected rows were skipped and captured in the report below.</p>');
    }

    html.push('<p>Source file: <span>' + htmlEscape(sourceFilePath) + '</span><br/>');
    if (outputFilePath) {
        html.push('Output file (IMPEX): <span>' + htmlEscape(outputFilePath) + '</span><br/>');
    }
    if (!success && reportFilePath) {
        html.push('Error report (IMPEX): <span>' + htmlEscape(reportFilePath) + '</span><br/>');
    }
    html.push('Total data rows (excluding metadata): <b>' + htmlEscape(totalDataRows) + '</b><br/>');
    html.push('Uploaded rows: <b>' + htmlEscape(uploadedRows) + '</b><br/>');
    html.push('Total skipped rows: <b>' + htmlEscape(skippedRows) + '</b></p>');

    if (errorDetails) {
        var detailsLabel = success ? 'Details' : 'Error details';
        html.push('<p><b>' + detailsLabel + ':</b></p>');
        html.push('<pre style="white-space:pre-wrap; font-family:Consolas,Monaco,monospace; font-size:12px; background:#f7f7f7; padding:10px; border:1px solid #ddd;">' + htmlEscape(errorDetails) + '</pre>');
    }

    if (!success) {
        if (reportFilePath) {
            html.push('<p><b>Error report (file):</b> <span>' + htmlEscape(reportFilePath) + '</span></p>');
        } else {
            html.push('<p><b>Error report:</b> Please check the IMPEX errors folder for the generated report file.</p>');
        }
        html.push('<p><b>Summary:</b> Total data rows: ' + htmlEscape(totalDataRows) + ' | Uploaded: ' + htmlEscape(uploadedRows) + ' | Skipped: ' + htmlEscape(skippedRows) + '</p>');

        // Include the report content in the email body (read safely to avoid quota issues)
        if (reportFilePath) {
            var reportText = readTextFileUpTo(reportFilePath, 50000);
            if (reportText) {
                html.push('<p><b>Error report content (preview):</b></p>');
                html.push('<pre style="white-space:pre-wrap; font-family:Consolas,Monaco,monospace; font-size:12px; background:#f7f7f7; padding:10px; border:1px solid #ddd;">' + htmlEscape(reportText) + '</pre>');
                html.push('<p><i>Note:</i> If the report is large, this preview may be truncated. The full content is available at the file path above.</p>');
            }
        }
    }

    html.push('<p>Thanks,<br/>Team C. Krishniah Chetty Group Of Jewellers.</p>');
    html.push('</div>');
    return html.join('');
}

/**
 * Send a job email. If `options.success` is true, sends a success email.
 * @param {Object} args - Job arguments.
 * @param {string} subject - Subject.
 * @param {Object} options - Build options.
 * @returns {void} No return.
 */
function sendJobEmail(args, subject, options) {
    var environmentLabel = getEnvironmentLabel();
    var siteId = (args && args.siteId) ? String(args.siteId) : '';

    var finalSubject = subject;

    if (environmentLabel && siteId) {
        finalSubject = environmentLabel + ' - ' + siteId + ' - ' + subject;
    } else if (environmentLabel) {
        finalSubject = environmentLabel + ' - ' + subject;
    } else if (siteId) {
        finalSubject = siteId + ' - ' + subject;
    }

    var to = resolveToEmail(args, '');
    var cc = resolveCcEmail(args);
    var mergedOptions = options || {};
    if (siteId) {
        mergedOptions = Object.assign({}, mergedOptions, { siteId: siteId });
    }
    var body = buildJobEmailBody(mergedOptions);
    sendEmail(to, cc, finalSubject, body, args);
}

/**
 * Formats an email subject using the same prefix rules as sendJobEmail.
 * Prefix order: Environment - siteId - subject (when provided).
 * @param {Object} args - Job arguments.
 * @param {string} subject - Subject without prefix.
 * @returns {string} Formatted subject.
 */
function formatSubject(args, subject) {
    var environmentLabel = getEnvironmentLabel();
    var siteId = (args && args.siteId) ? String(args.siteId) : '';
    var finalSubject = subject;

    if (environmentLabel && siteId) {
        finalSubject = environmentLabel + ' - ' + siteId + ' - ' + subject;
    } else if (environmentLabel) {
        finalSubject = environmentLabel + ' - ' + subject;
    } else if (siteId) {
        finalSubject = siteId + ' - ' + subject;
    }

    return finalSubject;
}

module.exports = {
    formatDurationMs: formatDurationMs,
    resolveToEmail: resolveToEmail,
    resolveCcEmail: resolveCcEmail,
    getEnvironmentLabel: getEnvironmentLabel,
    sendEmail: sendEmail,
    buildJobEmailBody: buildJobEmailBody,
    sendJobEmail: sendJobEmail,
    formatSubject: formatSubject
};
