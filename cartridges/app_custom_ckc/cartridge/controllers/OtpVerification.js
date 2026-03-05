'use strict';

var server = require('server');
var Resource = require('dw/web/Resource');
var consentTracking = require('*/cartridge/scripts/middleware/consentTracking');
var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper');
var CustomerMgr = require('dw/customer/CustomerMgr');
var Logger = require('dw/system/Logger');
var OTPHelper = require('*/cartridge/scripts/helpers/OTPHelper');
const sapHelper = require('*/cartridge/scripts/services/sapHelper');
var URLUtils = require('dw/web/URLUtils');
const Transaction = require('dw/system/Transaction');
var Calendar = require('dw/util/Calendar');
var loginHelper = require('*/cartridge/scripts/helpers/loginHelperForValidation');

server.post(
    'CheckUser',
    consentTracking.consent,
    server.middleware.https,
    function (req, res, next) {
        try {
            var email = req.form.email ? req.form.email.toLocaleLowerCase() : null;
            var phone = req.form.phone ? req.form.phone : null;
            var phoneDialingCode = req.form.countryCode;
            var countriesEnumList = preferenceHelper.getCustomPreference('countrySelectorConfig');
            var listOfCountries = countriesEnumList ? JSON.parse(countriesEnumList) : [];
            var matchedCountry = listOfCountries.find(function (country) {
                return country.phoneDialingCode === phoneDialingCode;
            });
            var customerProfile;
            var customerProfileByEmail;

            // Validate phone format if provided
            if (matchedCountry && phone) {
                var phoneRegExp = new RegExp(matchedCountry.phoneRegExp);
                if (!phoneRegExp.test(phone)) {
                    res.json({
                        error: [Resource.msg('error.message.phone.format', 'common', null)],
                        phone: phone,
                        regExp: true
                    });
                    return next();
                }
            }

            // Check if customer exists by phone
            if (phone) {
                customerProfile = CustomerMgr.searchProfile('phoneHome = {0}', phone);
            }

            // Check if customer exists by email
            if (email) {
                customerProfileByEmail = CustomerMgr.searchProfile('email = {0}', email);
            }

            var customerPayLoad = { email: email, phone: phone };
            var serviceResponse = sapHelper.checkCustomer(customerPayLoad);

            if (email || phone) {
                if (serviceResponse && serviceResponse.object && serviceResponse.object[0] && ((serviceResponse.object[0].emailExist === 'True' && (!customerProfileByEmail || (customerProfileByEmail && !customerProfileByEmail.custom.erpCustomerId))) || (serviceResponse.object[0].mobileExist === 'True' && (!customerProfile || (customerProfile && !customerProfile.custom.erpCustomerId))))) {
                    var fetchedCustomer;
                    if (email) {
                        fetchedCustomer = sapHelper.getCustomerDetails({ email: email });
                    } else {
                        fetchedCustomer = sapHelper.getCustomerDetails({ phone: phone });
                    }
                    if (fetchedCustomer.object && fetchedCustomer.object[0].ltCustomerDetails) {
                        var parsedDate;
                        var gender = '';
                        var fetchedCustomerDetails = fetchedCustomer.object[0].ltCustomerDetails[0];
                        Transaction.wrap(function () {
                            var newCustomer;
                            var newCustomerProfile;
                            if (customerProfileByEmail || customerProfile) {
                                newCustomerProfile = customerProfileByEmail || customerProfile;
                            } else {
                                newCustomer = CustomerMgr.createCustomer(fetchedCustomerDetails.emailId, 'Ckcs@2025');
                                newCustomerProfile = newCustomer.getProfile();
                            }
                            var customerTitle = loginHelper.customerTitlePreference('customerTitlesList', fetchedCustomerDetails.title, 'title', 'code');
                            var genderPreference = preferenceHelper.getCustomPreference('genderOptions') ? JSON.parse(preferenceHelper.getCustomPreference('genderOptions')) : '';
                            if (genderPreference && fetchedCustomerDetails.gender) {
                                gender = Object.keys(genderPreference).find(
                                    (key) => genderPreference[key] === fetchedCustomerDetails.gender
                                );
                            }

                            var birthDate = fetchedCustomerDetails.dob;
                            if (birthDate && birthDate !== '..') {
                                var day = parseInt(birthDate.split('.')[0], 10);
                                var month = parseInt(birthDate.split('.')[1], 10);
                                var year = parseInt(birthDate.split('.')[2], 10);
                                var calendar = new Calendar();
                                calendar.set(year, month - 1, day);
                                parsedDate = calendar.getTime();
                            }
                            if (!fetchedCustomerDetails.lastName && fetchedCustomerDetails.firstName) {
                                var customerFullName = fetchedCustomerDetails.firstName.trim().split(/\s+/);
                                var firstName = customerFullName.shift();
                                var secondName = customerFullName.join(' ');

                                if (firstName && secondName) {
                                    newCustomerProfile.firstName = firstName;
                                    newCustomerProfile.lastName = secondName;
                                } else {
                                    newCustomerProfile.lastName = firstName;
                                }
                            } else {
                                newCustomerProfile.firstName = fetchedCustomerDetails.firstName;
                                newCustomerProfile.lastName = fetchedCustomerDetails.lastName;
                            }
                            newCustomerProfile.phoneHome = fetchedCustomer.object[0].mobileNo[0].mobileNo;
                            newCustomerProfile.gender = gender;
                            if (parsedDate) {
                                newCustomerProfile.birthday = fetchedCustomerDetails.dob ? parsedDate : '';
                            }
                            newCustomerProfile.email = fetchedCustomerDetails.emailId ? fetchedCustomerDetails.emailId.toLowerCase() : '';
                            newCustomerProfile.custom.mobileDialingCode = '+' + fetchedCustomer.object[0].mobileNo[0].mobileNoExtension;
                            newCustomerProfile.custom.customerCountry = fetchedCustomerDetails.country;
                            newCustomerProfile.custom.customerRecordType = fetchedCustomerDetails.custType;
                            newCustomerProfile.custom.customerTitle = customerTitle;
                            newCustomerProfile.custom.erpCustomerId = fetchedCustomerDetails.custId;
                            if (!customerProfileByEmail && !customerProfile) {
                                newCustomerProfile.custom.isPasswordResetRequiredForImportedCustomer = true;
                            }

                            if (fetchedCustomerDetails.custId === 'CKC3') {
                                newCustomerProfile.custom.gstnumber = fetchedCustomerDetails.gstinNo;
                            }

                            if (fetchedCustomerDetails.line1) {
                                var addressObj = {
                                    firstName: newCustomerProfile.firstName,
                                    lastName: newCustomerProfile.lastName,
                                    country: fetchedCustomerDetails.country,
                                    address1: fetchedCustomerDetails.line1,
                                    address2: fetchedCustomerDetails.line2,
                                    city: fetchedCustomerDetails.city,
                                    postalCode: fetchedCustomerDetails.pincode,
                                    phone: newCustomerProfile.phoneHome,
                                    email: newCustomerProfile.email,
                                    mobileDialingCode: newCustomerProfile.custom.mobileDialingCode
                                };

                                if (!newCustomerProfile.addressBook.getAddress('primary_address')) {
                                    newCustomerProfile.addressBook.createAddress('primary_address');
                                }
                                var primaryAddress = newCustomerProfile.addressBook.getAddress('primary_address');
                                primaryAddress.setFirstName(addressObj.firstName);
                                primaryAddress.setLastName(addressObj.lastName);
                                if (addressObj.country) {
                                    primaryAddress.setCountryCode(loginHelper.getCountryCodeFromName(addressObj.country));
                                }
                                primaryAddress.setAddress1(addressObj.address1);
                                primaryAddress.setAddress2(addressObj.address2);
                                primaryAddress.setCity(addressObj.city);
                                primaryAddress.setPostalCode(addressObj.postalCode);
                                primaryAddress.setPhone(addressObj.phone);
                                primaryAddress.setStateCode(fetchedCustomerDetails.state);
                                primaryAddress.custom.mobileDialingCode = addressObj.mobileDialingCode;
                                primaryAddress.custom.email = addressObj.email;
                                if (fetchedCustomerDetails.title) {
                                    primaryAddress.custom.customerTitle = loginHelper.customerTitlePreference('customerTitlesList', fetchedCustomerDetails.title, 'title', 'code');
                                }
                            }

                            if (fetchedCustomerDetails.loyaltyNo) {
                                newCustomerProfile.custom.loyaltyEnrolmentId = fetchedCustomerDetails.loyaltyNo;
                                newCustomerProfile.custom.isLoyaltyProgramEnrolled = true;
                            }

                            var customerDirectoryJobID = preferenceHelper.getCustomPreference('customerDirectoryJobID');
                            var ocapiHelperService = require('*/cartridge/scripts/helpers/ocapiHelper.js');

                            if (customerDirectoryJobID && newCustomerProfile.customerNo) {
                                var jobResult = ocapiHelperService.executeOcapiJob({
                                    jobId: customerDirectoryJobID,
                                    parameters: {
                                        customerNumber: newCustomerProfile.customerNo
                                    }
                                });

                                if (!jobResult) {
                                    Logger.error('OCAPI job failed to create directory for customer: {0}', newCustomerProfile.customerNo);
                                }
                            } else {
                                Logger.error('customerDirectoryJobID preference not configured');
                            }
                        });
                        if (!customerProfileByEmail && !customerProfile) {
                            res.json({
                                redirectUrl: URLUtils.url('Home-Show').toString(),
                                message: Resource.msg('error.account.failed.login', 'login', null)
                            });
                            return next();
                        }
                    }
                }
            }

            // Determine which channels to use based on provided information
            var validCustomer = false;
            var customerEmail = email;
            var customerName;

            if (phone && email && (customerProfile || customerProfileByEmail)) {
                // Both phone and email provided  send via WhatsApp, SMS, and Email
                validCustomer = true;
                if (customerProfile && customerProfile.email) {
                    customerEmail = customerProfile.email;
                }
                // Get customer name
                var profile = customerProfile || customerProfileByEmail;
                if (profile && profile.firstName) {
                    customerName = profile.firstName + (profile.lastName ? ' ' + profile.lastName : '');
                }
            } else if (phone && !email && customerProfile) {
                // Only phone provided send via WhatsApp and SMS
                validCustomer = true;
                customerEmail = customerProfile.email;
                if (customerProfile.firstName) {
                    customerName = customerProfile.firstName + (customerProfile.lastName ? ' ' + customerProfile.lastName : '');
                }
            } else if (email && !phone && customerProfileByEmail) {
                // Only email provided send via Email
                validCustomer = true;
                if (customerProfileByEmail.firstName) {
                    customerName = customerProfileByEmail.firstName + (customerProfileByEmail.lastName ? ' ' + customerProfileByEmail.lastName : '');
                }
            }

            if (!validCustomer) {
                res.json({
                    error: [Resource.msg('ckc.error.message.login.form', 'common', null)],
                    phone: phone || undefined,
                    email: email || undefined,
                    register: true
                });
                return next();
            }

            // Use centralized OTP handler - only pass what user entered, not profile data
            var otpResult = OTPHelper.handleOTPRequest({
                phone: phone || undefined,
                email: email || undefined,
                phoneDialingCode: phoneDialingCode,
                customerName: customerName,
                context: 'login'
            });

            if (otpResult.success) {
                res.json({
                    success: true,
                    phone: phone || undefined,
                    email: email || customerEmail || undefined,
                    results: otpResult.results,
                    channels: otpResult.channels
                });
            } else {
                Logger.error('OTP service error: {0}', otpResult.details ? otpResult.details.join(', ') : 'Unknown error');
                res.json({
                    error: otpResult.error || 'OTP service unavailable',
                    details: otpResult.details
                });
            }
        } catch (e) {
            Logger.error('CheckUser controller error: {0}', e.message);
            Logger.error('Stack trace: {0}', e.stack);
            res.json({ error: e.message });
        }

        return next();
    }
);

module.exports = server.exports();
