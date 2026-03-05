'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var Resource = require('dw/web/Resource');
var logger = Logger.getLogger('OTPLogger', 'customOtpLog');
// var renderTemplateHelper = require('*/cartridge/scripts/helpers/renderTemplateHelper');

/**
 * Generate 6-digit OTP.
 * @returns {string} OTP code
 */
function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Create OTP SMS service
 * @param {string} context - Context (login, registration, reset)
 * @param {Object} req - Request object
 * @returns {dw.svc.Service} Returns service
 */
function getSMSService(context, req) {
    var SMSServiceId = preferenceHelper.getCustomPreference('SMSServiceId');
    return LocalServiceRegistry.createService(SMSServiceId, {
        createRequest: function (svc, payload) {
            svc.setRequestMethod('GET');
            svc.addHeader('Content-Type', 'application/json');

            var credential = svc.configuration.credential;

            var customerName = 'Customer';
            var profile;
            var firstName;
            var lastName;
            try {
                if (req && req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile) {
                    profile = req.currentCustomer.raw.profile;
                    firstName = profile.firstName || '';
                    lastName = profile.lastName || '';
                    customerName = (firstName + (lastName ? ' ' + lastName : '')).trim() || 'Customer';
                } else {
                    var CustomerMgr = require('dw/customer/CustomerMgr');
                    profile = CustomerMgr.queryProfile('phoneHome = {0}', payload.phone);
                    if (profile) {
                        firstName = profile.firstName || '';
                        lastName = profile.lastName || '';
                        customerName = (firstName + (lastName ? ' ' + lastName : '')).trim() || 'Customer';
                    }
                }
            } catch (e) {
                Logger.error('Error getting customer name: {0}', e.message);
            }

            var smsKey = 'SMS.' + context;
            var smsMessage = Resource.msgf(smsKey, 'sms', null, customerName, payload.otp);

            var params = [
                'user=' + encodeURIComponent(credential.user),
                'password=' + encodeURIComponent(credential.password),
                'senderid=' + encodeURIComponent(preferenceHelper.getCustomPreference('senderid')),
                'channel=' + encodeURIComponent(preferenceHelper.getCustomPreference('channel')),
                'DCS=' + encodeURIComponent(preferenceHelper.getCustomPreference('DCS')),
                'flashsms=' + encodeURIComponent(preferenceHelper.getCustomPreference('flashsms')),
                'number=' + encodeURIComponent(payload.phone),
                'text=' + encodeURIComponent(smsMessage)
            ];

            var fullURL = credential.URL + '?' + params.join('&');
            svc.setURL(fullURL);

            Logger.info('SMS Request URL: {0}', fullURL);
            return '';
        },
        parseResponse: function (svc, response) {
            try {
                return JSON.parse(response.text);
            } catch (e) {
                Logger.error('SMS parse error: {0}', e.message);
                return response.text;
            }
        }
    });
}

/**
 * Create OTP WhatsApp service using DoubleTick API
 * @returns {dw.svc.Service} Returns service
 */
function getWhatsAppService() {
    var WhatsAppServiceId = preferenceHelper.getCustomPreference('getWhatsAppServiceId');
    return LocalServiceRegistry.createService(WhatsAppServiceId, {
        createRequest: function (svc, payload) {
            svc.setRequestMethod('POST');
            svc.addHeader('accept', 'application/json');
            svc.addHeader('content-type', 'application/json');

            // Get authorization key from site preferences
            var authKey = preferenceHelper.getCustomPreference('whatsappAuthKey');
            svc.addHeader('Authorization', authKey);

            // Set URL from credential
            var credential = svc.configuration.credential;
            svc.setURL(credential.URL);

            // Get WhatsApp template configuration from site preferences
            var templateName = preferenceHelper.getCustomPreference('whatsappTemplateName');
            var templateLanguage = preferenceHelper.getCustomPreference('whatsappTemplateLanguage');

            // Build request body
            var requestBody = {
                messages: [
                    {
                        to: payload.phoneDialingCode + payload.phone,
                        content: {
                            templateName: templateName,
                            language: templateLanguage,
                            templateData: {
                                body: {
                                    placeholders: [
                                        payload.otp
                                    ]
                                }
                            }
                        }
                    }
                ]
            };

            Logger.info('WhatsApp Request - Phone: {0}, Template: {1}', payload.phone, templateName);
            return JSON.stringify(requestBody);
        },
        parseResponse: function (svc, response) {
            try {
                var parsedResponse = JSON.parse(response.text);
                Logger.info('WhatsApp Response: {0}', JSON.stringify(parsedResponse));
                return parsedResponse;
            } catch (e) {
                Logger.error('WhatsApp parse error: {0}', e.message);
                return response.text;
            }
        }
    });
}

/**
 * Send OTP via SMS
 * @param {string} phone - Customer phone number
 * @param {string} otp - OTP to send
 * @param {string} context - Context (login, registration, reset)
 * @param {Object} req - Request object
 * @returns {Object} { success: boolean, error: string }
 */
function sendViaSMS(phone, otp, context, req) {
    var service = getSMSService(context, req);

    try {
        var result = service.call({ phone: phone, otp: otp });

        if (result && result.ok && result.object) {
            Logger.info('SMS service success: {0}', JSON.stringify(result.object));
            return { success: true };
        }

        Logger.error('SMS service failed: {0}', result.errorMessage || 'No response');
        return { success: false, error: 'SMS service unavailable' };
    } catch (e) {
        Logger.error('Error in sendViaSMS: {0}', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * Send OTP via Email
 * @param {string} email - Customer Email Address
 * @param {string} otp - OTP to send
 * @param {string} context - Context (login, registration, reset)
 * @param {Object} req - Request object
 * @param {string} customerNo - Customer number
 * @returns {Object} { success: boolean, error: string }
 */
function sendViaEmail(email, otp, context, req, customerNo) {
    var customerName;
    try {
        var CustomerMgr = require('dw/customer/CustomerMgr');
        var profile = req && req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile;

        if (!profile && customerNo) {
            var customer = CustomerMgr.getCustomerByCustomerNumber(customerNo);
            if (customer && customer.profile) {
                profile = customer.profile;
            }
        }

        if (!profile && email) {
            profile = CustomerMgr.queryProfile('email = {0}', email);
        }

        if (profile) {
            customerName = ((profile.firstName || '') + ' ' + (profile.lastName || '')).trim();
        }
    } catch (e) {
        Logger.error('Error getting customer name for email: {0}', e.message);
    }
    try {
        var customEmailHelper = require('*/cartridge/scripts/helpers/customEmailHelper');
        var template;

        if (context === 'reset') {
            template = 'mail/passwordResetEmail';
        } else if (context === 'redemption') {
            template = 'mail/redeemOtpEmail';
        } else {
            template = 'mail/otpLoginEmail';
        }

        customEmailHelper.sendCustomEmail(template, {
            customerEmail: email,
            customerName: customerName,
            otp: otp,
            context: context
        });

        Logger.info('Email OTP sent successfully to: {0}', email);
        Logger.info('OTP sent successfully to: {0}', otp);

        return { success: true };
    } catch (e) {
        Logger.error('Error in sendViaEmail: {0}', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * Send OTP via WhatsApp
 * @param {string} phone - Customer phone number
 * @param {string} phoneDialingCode - Country dialing code
 * @param {string} otp - OTP to send
 * @returns {Object} { success: boolean, error: string }
 */
function sendViaWhatsApp(phone, phoneDialingCode, otp) {
    var service = getWhatsAppService();

    try {
        var result = service.call({ phone: phone, phoneDialingCode: phoneDialingCode, otp: otp });

        if (result && result.ok && result.object) {
            Logger.info('WhatsApp service success: {0}', JSON.stringify(result.object));
            return { success: true };
        }

        Logger.error('WhatsApp service failed: {0}', result.errorMessage || 'No response');
        return { success: false, error: 'WhatsApp service unavailable' };
    } catch (e) {
        Logger.error('Error in sendViaWhatsApp: {0}', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * Send OTP through multiple channels
 * @param {Object} options - Options object
 * @param {string} options.phone - Customer phone number (for SMS and WhatsApp)
 * @param {string} options.email - Customer email address (for Email)
 * @param {string} options.customerNo - Customer number
 * @param {string} options.context - Context (login, registration, reset)
 * @param {Array<string>} options.channels - Array of channels to send OTP through ['sms', 'email', 'whatsapp']
 * @param {Object} options.req - Request object
 * @returns {Object} { success: boolean, otp: string, results: Object, errors: Array }
 */
function sendOTP(options) {
    var phone = options.phone;
    var email = options.email;
    var customerNo = options.customerNo;
    var phoneDialingCode = options.phoneDialingCode;
    var context = options.context || 'login';
    var channels = options.channels || [];
    var req = options.req;

    var enableOTPCall = preferenceHelper.getCustomPreference('enableOTPCall');
    var otp;

    // Clear any existing OTP session data
    if (session.custom.generatedOtp || session.custom.otpGeneratedAt || session.custom.otpSent) {
        delete session.custom.generatedOtp;
        delete session.custom.otpGeneratedAt;
        delete session.custom.otpSent;
        Logger.info('Cleared existing OTP session data');
    }

    // Check enableOTPCall flag - this function should only be called when true
    if (enableOTPCall) {
        // Generate random 6-digit OTP and store in session with timestamp
        otp = generateOTP();
        session.custom.generatedOtp = otp;
        session.custom.otpGeneratedAt = new Date().getTime();
        session.custom.otpSent = true;
        Logger.info('Generated random OTP for live environment');
    }

    var results = {};
    var errors = [];
    var hasSuccess = false;

    // Send OTP through all requested channels (SMS, WhatsApp, Email)
    for (var i = 0; i < channels.length; i++) {
        var channel = channels[i].toLowerCase();

        if (channel === 'sms' && phone) {
            var smsResult = sendViaSMS(phone, otp, context, req);
            results.sms = smsResult.success;
            if (smsResult.success) {
                hasSuccess = true;
            } else {
                errors.push('SMS: ' + (smsResult.error || 'Failed to send'));
            }
        } else if (channel === 'email' && email) {
            var emailResult = sendViaEmail(email, otp, context, req, customerNo);
            results.email = emailResult.success;
            if (emailResult.success) {
                hasSuccess = true;
            } else {
                errors.push('Email: ' + (emailResult.error || 'Failed to send'));
            }
        } else if (channel === 'whatsapp' && phone) {
            var whatsappResult = sendViaWhatsApp(phone, phoneDialingCode, otp);
            results.whatsapp = whatsappResult.success;
            if (whatsappResult.success) {
                hasSuccess = true;
            } else {
                errors.push('WhatsApp: ' + (whatsappResult.error || 'Failed to send'));
            }
        }
    }

    return {
        success: hasSuccess,
        otp: otp,
        results: results,
        errors: errors.length > 0 ? errors : null
    };
}

/**
 * Validates OTP against session-stored OTP
 * @param {string} otp - The OTP to validate
 * @returns {Object} { valid: boolean, error: string }
 */
function validateOTP(otp) {
    var otpLogin = preferenceHelper.getCustomPreference('otpLogin');
    var enableOTPCall = preferenceHelper.getCustomPreference('enableOTPCall');
    var generatedOtp = session.custom.generatedOtp;
    var otpGeneratedAt = session.custom.otpGeneratedAt;
    var presentTime = new Date().getTime();
    var otptimelimit = preferenceHelper.getCustomPreference('otptimelimit');

    // Check if OTP was sent
    if (!session.custom.otpSent) {
        return {
            valid: false,
            error: 'OTP was not sent or session expired'
        };
    }

    // Check if OTP matches
    var isOtpMatch = enableOTPCall ? otp === generatedOtp : otp === otpLogin;

    // Check time limit
    var isWithinTimeLimit = otpGeneratedAt && (presentTime - otpGeneratedAt) <= otptimelimit;

    if (!isWithinTimeLimit) {
        return {
            valid: false,
            error: 'OTP has expired. Please request a new one.'
        };
    }

    if (!isOtpMatch) {
        return {
            valid: false,
            error: 'Invalid OTP. Please check and try again.'
        };
    }

    return {
        valid: true,
        error: null
    };
}

/**
 * Clears OTP session data
 * @returns {void}
 */
function clearOTPSession() {
    if (session.custom.generatedOtp) {
        delete session.custom.generatedOtp;
    }
    if (session.custom.otpGeneratedAt) {
        delete session.custom.otpGeneratedAt;
    }
    if (session.custom.otpSent) {
        delete session.custom.otpSent;
    }
    Logger.info('OTP session data cleared');
}

/**
 * Handles OTP sending for login/registration scenarios
 * @param {Object} params - Parameters object
 * @param {string} params.phone - Customer phone number
 * @param {string} params.email - Customer email address
 * @param {string} params.phoneDialingCode - Country dialing code
 * @param {string} params.customerNo - Customer number
 * @param {string} params.context - Context (login, register, reset)
 * @param {Object} params.req - Request object
 * @returns {Object} { success: boolean, error: string }
 */
function handleOTPRequest(params) {
    var phone = params.phone;
    var email = params.email;
    var phoneDialingCode = params.phoneDialingCode;
    var customerNo = params.customerNo;
    var context = params.context || 'login';
    var req = params.req;

    var enableOTPCall = preferenceHelper.getCustomPreference('enableOTPCall');

    // Determine channels based on what's provided
    var channels = [];
    if (phone && email) {
        // Both available - use all channels (including for password reset)
        channels = ['whatsapp', 'sms', 'email'];
    } else if (phone && !email) {
        // Only phone - use WhatsApp and SMS
        channels = ['whatsapp', 'sms'];
    } else if (email && !phone) {
        // Only email
        channels = ['email'];
    }

    if (enableOTPCall) {
        // Send OTP via API
        var otpResult = sendOTP({
            phone: phone,
            email: email,
            customerNo: customerNo,
            phoneDialingCode: phoneDialingCode,
            context: context,
            channels: channels,
            req: req
        });

        if (!otpResult.success) {
            Logger.error('OTP send failed: {0}', otpResult.errors ? otpResult.errors.join(', ') : 'Unknown error');
            return {
                success: false,
                error: Resource.msg('error.otp.send.failed', 'common', null),
                details: otpResult.errors
            };
        }

        // Mark that OTP was successfully sent
        session.custom.otpSent = true;
        return {
            success: true,
            channels: channels,
            results: otpResult.results
        };
    }

    // Clear existing OTP session if exists
    clearOTPSession();

    // Set timestamp for time validation (no random OTP, no API call)
    session.custom.otpGeneratedAt = new Date().getTime();
    session.custom.otpSent = true;
    session.custom.generatedOtp = preferenceHelper.getCustomPreference('otpLogin');

    return {
        success: true,
        channels: channels
    };
}

/**
 * Validates OTP and handles post-validation logic for login
 * @param {Object} params - Parameters object
 * @param {string} params.otp - OTP to validate
 * @param {string} params.context - Context (login, register, reset)
 * @returns {Object} { success: boolean, error: string, data: Object }
 */
function validateAndProcessOTP(params) {
    var otp = params.otp;

    // Validate OTP
    var validationResult = validateOTP(otp);

    if (!validationResult.valid) {
        return {
            success: false,
            error: validationResult.error
        };
    }

    // Clear OTP session after successful validation
    clearOTPSession();

    return {
        success: true,
        error: null,
        data: {
            validated: true
        }
    };
}

/**
 * Handles OTP for user registration
 * @param {Object} params - Parameters object
 * @param {string} params.otp - OTP to validate
 * @param {string} params.phone - Customer phone number
 * @param {string} params.email - Customer email address
 * @param {string} params.phoneDialingCode - Country dialing code
 * @returns {Object} { valid: boolean, error: string }
 */
function validateRegistrationOTP(params) {
    var otp = params.otp;
    var enableOTPCall = preferenceHelper.getCustomPreference('enableOTPCall');

    // Verify OTP was sent when enableOTPCall is true
    if (enableOTPCall && !session.custom.otpSent) {
        return {
            valid: false,
            error: Resource.msg('error.otp.not.sent', 'common', null)
        };
    }

    // Validate OTP
    var validationResult = validateOTP(otp);

    if (!validationResult.valid) {
        return {
            valid: false,
            error: validationResult.error
        };
    }

    return {
        valid: true,
        error: null
    };
}

/**
 * Sends OTP for phone/email and stores OTP result in session.
 * @param {Object} options - OTP request options.
 * @param {Object} options.req - Request object
 * @returns {Object} OTP result.
 */
function sendOTPForProfile(options) {
    var phone = options.phone;
    var email = options.email;
    var phoneDialingCode = options.phoneDialingCode;
    var channels = options.channels || [];
    var req = options.req;

    // Clear old session OTPs
    if (phone && email) {
        delete session.custom.otpPhone;
        delete session.custom.otpEmail;
        delete session.custom.otpGeneratedAtPhone;
        delete session.custom.otpGeneratedAtEmail;
        logger.debug('Cleared existing OTP session data');
    } else if (phone) {
        delete session.custom.otpPhone;
        delete session.custom.otpGeneratedAtPhone;
    } else {
        delete session.custom.otpEmail;
        delete session.custom.otpGeneratedAtEmail;
    }

    var results = {};
    var errors = [];
    var hasSuccess = false;

    // Generate separate OTPs
    var phoneOtp = phone ? generateOTP() : null;
    var emailOtp = email ? generateOTP() : null;

    // Store separately in session
    if (phoneOtp) {
        session.custom.otpPhone = phoneOtp;
        session.custom.otpGeneratedAtPhone = new Date().getTime();
    }
    if (emailOtp) {
        session.custom.otpEmail = emailOtp;
        session.custom.otpGeneratedAtEmail = new Date().getTime();
    }

    logger.info('Generated separate OTPs for channels');

    // Send through channels
    for (var i = 0; i < channels.length; i++) {
        var channel = channels[i].toLowerCase();

        if (channel === 'sms' && phone && phoneOtp) {
            var smsResult = sendViaSMS(phone, phoneOtp, 'login', req);
            results.sms = smsResult.success;
            results.phone = phone;
            results.phoneDialingCode = phoneDialingCode;
            if (smsResult.success) hasSuccess = true;
            else errors.push('SMS: ' + (smsResult.error || 'Failed to send'));
        }

        if (channel === 'whatsapp' && phone && phoneOtp) {
            var whatsappResult = sendViaWhatsApp(phone, phoneDialingCode, phoneOtp);
            results.whatsapp = whatsappResult.success;
            if (whatsappResult.success) hasSuccess = true;
            else errors.push('WhatsApp: ' + (whatsappResult.error || 'Failed to send'));
        }

        if (channel === 'email' && email && emailOtp) {
            var emailResult = sendViaEmail(email, emailOtp, 'login', req, null);
            results.email = emailResult.success;
            if (emailResult.success) hasSuccess = true;
            else errors.push('Email: ' + (emailResult.error || 'Failed to send'));
        }
    }

    return {
        success: hasSuccess,
        results: results,
        phone: phone,
        emailAddress: email,
        phoneDialingCode: phoneDialingCode,
        errors: errors.length > 0 ? errors : null
    };
}

/**
 * Sends OTP for profile via selected channels or stores fallback OTP in session.
 * @param {Object} params - OTP request parameters.
 * @param {string} [params.phone] - Phone number for OTP.
 * @param {string} [params.email] - Email address for OTP.
 * @param {string} [params.phoneDialingCode] - Country dialing code.
 * @param {string} [params.context] - OTP context type.
 * @param {Object} [params.req] - Request object.
 * @returns {Object} OTP response object.
 */
function handleOTPRequestForProfile(params) {
    var phone = params.phone;
    var email = params.email;
    var phoneDialingCode = params.phoneDialingCode;
    var context = params.context || 'general';
    var req = params.req;

    var enableOTPCall = preferenceHelper.getCustomPreference('enableOTPCall');

    // Determine channels
    var channels = [];
    if (context === 'reset') {
        channels = ['email'];
    } else if (phone && email) {
        channels = ['whatsapp', 'sms', 'email'];
    } else if (phone && !email) {
        channels = ['whatsapp', 'sms'];
    } else if (email && !phone) {
        channels = ['email'];
    }

    if (enableOTPCall) {
        var otpResult = sendOTPForProfile({
            phone: phone,
            email: email,
            phoneDialingCode: phoneDialingCode,
            channels: channels,
            req: req
        });

        if (!otpResult.success) {
            logger.error('OTP send failed: {0}', otpResult.errors ? otpResult.errors.join(', ') : 'Unknown error');
            return {
                success: false,
                error: Resource.msg('error.otp.send.failed', 'common', null),
                details: otpResult.errors
            };
        }

        session.custom.otpSent = true;
        return {
            success: true,
            channels: channels,
            results: otpResult.results
        };
    }

    clearOTPSession();

    // Fallback OTP from BM preference (non-live)
    session.custom.otpGeneratedAtPhone = new Date().getTime();
    session.custom.otpGeneratedAtEmail = new Date().getTime();
    session.custom.otpPhone = phone ? preferenceHelper.getCustomPreference('otpLogin') : null;
    session.custom.otpEmail = email ? preferenceHelper.getCustomPreference('otpLogin') : null;
    session.custom.otpSent = true;

    return {
        success: true,
        channels: channels,
        phone: phone,
        emailAddress: email,
        phoneDialingCode: phoneDialingCode
    };
}

/**
 * Validates phone/email OTP against generated or fallback OTP within expiry time.
 * @param {string} [phoneOtp] - OTP entered for phone.
 * @param {string} [emailOtp] - OTP entered for email.
 * @returns {Object} OTP validation result.
 */
function validateOTPForProfile(phoneOtp, emailOtp) {
    var otpLogin = preferenceHelper.getCustomPreference('otpLogin');
    var enableOTPCall = preferenceHelper.getCustomPreference('enableOTPCall');
    var phoneGeneratedOtp = session.custom.otpPhone;
    var phoneOtpGeneratedAt = session.custom.otpGeneratedAtPhone;
    var emailGeneratedOtp = session.custom.otpEmail;
    var emailOtpGeneratedAt = session.custom.otpGeneratedAtEmail;
    var presentTime = new Date().getTime();
    var otptimelimit = preferenceHelper.getCustomPreference('otptimelimit');

    // Check if OTP was sent
    if (!session.custom.otpSent) {
        return {
            valid: false,
            error: 'OTP was not sent or session expired'
        };
    }

    var isPhoneOtpMatch;
    var isEmailOtpMatch;
    var isWithinTimeLimitForPhone;
    var isWithinTimeLimitForEmail;

    // Check if OTP matches
    if (phoneOtp && emailOtp) {
        isPhoneOtpMatch = enableOTPCall ? phoneOtp === phoneGeneratedOtp : phoneOtp === otpLogin;
        isEmailOtpMatch = enableOTPCall ? emailOtp === emailGeneratedOtp : emailOtp === otpLogin;
        isWithinTimeLimitForPhone = phoneOtpGeneratedAt && (presentTime - phoneOtpGeneratedAt) <= otptimelimit;
        isWithinTimeLimitForEmail = emailOtpGeneratedAt && (presentTime - emailOtpGeneratedAt) <= otptimelimit;
        if (isPhoneOtpMatch && isEmailOtpMatch && isWithinTimeLimitForPhone && isWithinTimeLimitForEmail) {
            return {
                success: true,
                error: null
            };
        }
        return {
            success: false,
            isPhoneOtpMatch: isPhoneOtpMatch,
            isEmailOtpMatch: isEmailOtpMatch,
            isWithinTimeLimitForPhone: isWithinTimeLimitForPhone,
            isWithinTimeLimitForEmail: isWithinTimeLimitForEmail
        };
    } if (phoneOtp) {
        isPhoneOtpMatch = enableOTPCall ? phoneOtp === phoneGeneratedOtp : phoneOtp === otpLogin;
        isWithinTimeLimitForPhone = phoneOtpGeneratedAt && (presentTime - phoneOtpGeneratedAt) <= otptimelimit;
        if (isPhoneOtpMatch && isWithinTimeLimitForPhone) {
            return {
                success: true,
                error: null
            };
        }
        return {
            success: false,
            isPhoneOtpMatch: isPhoneOtpMatch,
            isWithinTimeLimitForPhone: isWithinTimeLimitForPhone
        };
    }
    isEmailOtpMatch = enableOTPCall ? emailOtp === emailGeneratedOtp : emailOtp === otpLogin;
    isWithinTimeLimitForEmail = emailOtpGeneratedAt && (presentTime - emailOtpGeneratedAt) <= otptimelimit;
    if (isEmailOtpMatch && isWithinTimeLimitForEmail) {
        return {
            success: true,
            error: null
        };
    }
    return {
        success: false,
        isEmailOtpMatch: isEmailOtpMatch,
        isWithinTimeLimitForEmail: isWithinTimeLimitForEmail
    };
}

/**
 * Sends a registration welcome email to new customer
 * @param {dw.customer.Customer} customer - The customer object
 * @param {string} locale - The current request's locale
 * @returns {void}
 */
function sendRegistrationWelcomeEmail(customer) {
    var customEmailHelper = require('*/cartridge/scripts/helpers/customEmailHelper');

    var customerName = customer.profile.firstName + ' ' + (customer.profile.lastName || '');
    if (!customerName || customerName.trim() === '') {
        customerName = 'Valued Customer';
    }

    try {
        customEmailHelper.sendCustomEmail('mail/registrationWelcomeEmail', {
            customerEmail: customer.profile.email,
            customerName: customerName.trim(),
            context: 'registration'
        });
        logger.info('Registration welcome email sent successfully to: {0}', customer.profile.email);
    } catch (e) {
        logger.error('ERROR sending registration welcome email to {0}: {1}', customer.profile.email, e.message);
        throw e;
    }
}

module.exports = {
    sendOTP: sendOTP,
    validateOTP: validateOTP,
    clearOTPSession: clearOTPSession,
    handleOTPRequest: handleOTPRequest,
    validateAndProcessOTP: validateAndProcessOTP,
    validateRegistrationOTP: validateRegistrationOTP,
    handleOTPRequestForProfile: handleOTPRequestForProfile,
    sendOTPForProfile: sendOTPForProfile,
    validateOTPForProfile: validateOTPForProfile,
    sendRegistrationWelcomeEmail: sendRegistrationWelcomeEmail
};
