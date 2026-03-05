'use strict';

var CustomerMgr = require('dw/customer/CustomerMgr');
var sap = require('int_sap/cartridge/scripts/services/sapHelper');
var ProductMgr = require('dw/catalog/ProductMgr');
var Logger = require('dw/system/Logger');
var loyaltyLogger = Logger.getLogger('loyalty', 'helper');
var Transaction = require('dw/system/Transaction');

/**
 * Retrieves loyalty points and related messages for a given product.
 *
 * @param {dw.system.Request} req - The current request object
 * @returns {Object} a lookup result with these fields:
 *  * message - {string} Primary reward/loyalty message (varies for guest, enrolled, or not enrolled)
 *  * message1 - {string} Secondary message (next purchase info or terms)
 */
function getLoyaltyPoints(req) {
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    var rewardPoints = '';
    var customerPoints = 0;
    var loyaltyPointMesages = {};
    var productId = req.querystring && req.querystring.pid;
    var customer = req.currentCustomer.raw;
    let cleanProductId = productHelpers.getCleanProductID(productId);
    var results;
    var requestData = {
        BATCH: {
            item: [
                {
                    CHARG: cleanProductId
                }
            ]
        },
        ZOUTPUT_POINT: {
            item: {
                CHARG: '',
                PRICE_WO_PROMOTION: '',
                PRICE_WITH_PROMOTION: ''
            }
        }
    };

    // Check if customer is logged in
    var isAuthenticated = customer && customer.authenticated;
    var product = ProductMgr.getProduct(productId);
    var productEntity = product && product.custom && product.custom.entity;

    // Call SAP service based on product entity type to get product-level points (points earned for this purchase)
    if (productEntity === 'CKCJ') {
        results = sap.getProdCartPointsCkcj(requestData);
        rewardPoints = results && results.object[0] && results.object[0].priceWithPromotion;
    } else {
        results = sap.getProdCartPointsCkcpl(requestData);
        rewardPoints = results && results.object[0] && results.object[0].priceWithPromotion;
    }

    if (isAuthenticated) {
        var customerNo = customer.profile && customer.profile.customerNo;
        var customerData = customerNo ? CustomerMgr.getCustomerByCustomerNumber(customerNo) : null;
        var isLoyaltyProgramEnrolled = customerData && customerData.profile && customerData.profile.custom && customerData.profile.custom.isLoyaltyProgramEnrolled;
        if (isLoyaltyProgramEnrolled) {
            // Authenticated + Enrolled -> try to fetch customer's available loyalty points and show different content
            var erpCustomerId = customerData && customerData.profile && customerData.profile.custom && customerData.profile.custom.erpCustomerId;
            try {
                if (erpCustomerId) {
                    var losPayload = {
                        ImKunnr: erpCustomerId,
                        ItBatch: {
                            item: [
                                {
                                    Charg: cleanProductId
                                }
                            ]
                        }
                    };
                    var losResults = productEntity === 'CKCJ' ? sap.getLosPointsCkcj(losPayload) : sap.getLosPointsCkcpl(losPayload);
                    customerPoints = losResults && losResults.object && losResults.object[0] && (losResults.object[0].losPoints || losResults.object[0].LOS_POINTS) ? Number(losResults.object[0].losPoints || losResults.object[0].LOS_POINTS) : 0;
                }
            } catch (e) {
                // swallow errors from SAP call and fall back to default messaging
                customerPoints = 0;
            }

            if (customerPoints > 0) {
                // Authenticated + Enrolled
                loyaltyPointMesages.customerPoints = customerPoints;
                loyaltyPointMesages.rewardPoints = rewardPoints;
                loyaltyPointMesages.isAuthenticated = true;
                loyaltyPointMesages.isLoyaltyProgramEnrolled = true;
                loyaltyPointMesages.currencySymbol = req.session && req.session.currency ? req.session.currency.symbol : '';
            }
        } else {
            // Authenticated but not enrolled
            loyaltyPointMesages.customerPoints = customerPoints;
            loyaltyPointMesages.rewardPoints = rewardPoints;
            loyaltyPointMesages.isAuthenticated = true;
            loyaltyPointMesages.isLoyaltyProgramEnrolled = false;
        }
    } else {
        // Guest user
        loyaltyPointMesages.customerPoints = customerPoints;
        loyaltyPointMesages.rewardPoints = rewardPoints;
        loyaltyPointMesages.isAuthenticated = false;
        loyaltyPointMesages.isLoyaltyProgramEnrolled = false;
    }

    return {
        loyaltyPointMesages: loyaltyPointMesages
    };
}

/**
 * Submit loyalty enrolment data to SAP.
 * @param {Object} enrolmentData - form data for enrolment.
 * @param {dw.system.Request} req - request object.
 * @returns {Object} result object with `ok`, optional `payload`, and optional `errorMessage`.
 */
function submitLoyaltyEnrolment(enrolmentData, req) {
    var profile = req.currentCustomer && req.currentCustomer.raw && req.currentCustomer.raw.profile;
    var erpCustomerId = profile && profile.custom ? profile.custom.erpCustomerId : null;
    var serviceResponse;
    if (!erpCustomerId) {
        var GtCustRequest = {
            firstName: enrolmentData.loyaltyFirstName,
            lastName: enrolmentData.loyaltyLastName,
            email: enrolmentData.loyaltyEmail,
            mobileCountryCode: enrolmentData.loyaltyMobileDialingCode || enrolmentData.loyaltyOfficeMobileDialCode,
            mobile: enrolmentData.loyaltyMobile || enrolmentData.loyaltyOfficeMobile,
            gender: profile && profile.gender ? profile.gender.displayValue : '',
            country: '',
            dob: profile && profile.birthday ? profile.birthday : ''
        };

        serviceResponse = sap.createCustomer(GtCustRequest);
        if (serviceResponse && serviceResponse.object[0] && serviceResponse.object[0].custid) {
            erpCustomerId = serviceResponse.object[0].custid;
            Transaction.wrap(function () {
                profile.custom.erpCustomerId = erpCustomerId;
            });
        }
    }
    var firstName = enrolmentData.loyaltyPartnerFirstName;
    var Lastanme = enrolmentData.loyaltyPartnerLastName;
    var spouseName = firstName + ' ' + Lastanme;

    var preferredCard = enrolmentData.preferredCard || [];
    var musicPreference = enrolmentData.musicPreference || [];

    var marriedChilds = [];
    if (enrolmentData.marriedChildren && enrolmentData.marriedChildren.length) {
        for (let index = 0; index < enrolmentData.marriedChildren.length; index++) {
            var marriedChildren = enrolmentData.marriedChildren[index];
            marriedChilds.push({
                SR_NO: '',
                NAME: marriedChildren.firstName + ' ' + marriedChildren.lastName,
                DOB: marriedChildren.dateOfBirth,
                AGE: '',
                IS_DELETED: '',
                PHONE_NO: marriedChildren.mobile,
                MOBILE: marriedChildren.mobile,
                EMAIL: '',
                FAMILY_CARD: '',
                TITLE: marriedChildren.title
            });
        }
    }

    var unmarriedChilds = [];
    if (enrolmentData.unMarriedChildren && enrolmentData.unMarriedChildren.length) {
        for (let u = 0; u < enrolmentData.unMarriedChildren.length; u++) {
            var unMarriedChildren = enrolmentData.unMarriedChildren[u];
            unmarriedChilds.push({
                SR_NO: '',
                NAME: unMarriedChildren.firstName + ' ' + unMarriedChildren.lastName,
                DOB: unMarriedChildren.dateOfBirth,
                AGE: '',
                IS_DELETED: '',
                PHONE_NO: unMarriedChildren.mobile,
                MOBILE: unMarriedChildren.mobile,
                EMAIL: '',
                FAMILY_CARD: '',
                TITLE: unMarriedChildren.title
            });
        }
    }
    var payload = {
        IS_ADDRESS: {
            MOBILE2_INDIA: (profile && profile.phoneHome) || '',
            EMAIL2: (profile && profile.email) || '',
            SEC_EMAIL: (profile && profile.email) || ''
        },
        IS_ZLOYAL_CUST: {
            MARITAL_STATUS: enrolmentData.maritalStatus || '',
            SPOUSE_NAME: spouseName || '',
            SPOUSE_DOB: '',
            WEDDING_ANN: '',
            NOMINEE_NAME: '',
            SHOPPING_FROM: '',
            INDIAN_AIRLINE: '',
            AIR_INDIA: '',
            JET_AIRWAYS: '',
            BRITISH_AIRWAYS: '',
            SAHARA_AIRLINES: '',
            OTHERS_AIRLINE: '',
            OTHER_AIRNAME: '',
            VISA: preferredCard.includes('Visa') ? 'X' : '',
            CITIBANK: preferredCard.includes('Citibank') ? 'X' : '',
            MASTER: preferredCard.includes('MasterCard') ? 'X' : '',
            SBI: preferredCard.includes('SBI') ? 'X' : '',
            AMERICAN_EXPRESS: preferredCard.includes('AmericanExpress') ? 'X' : '',
            OTHERS_CARD: preferredCard.includes('Other') ? 'X' : '',
            OTHER: '',
            NATURE_BUSSINESS: enrolmentData.loyaltyProfession,
            DESIGNATION: enrolmentData.loyaltyDesignation || '',
            BUY_FOR_BUSS: enrolmentData.buyGiftForBusiness === 'Yes' ? 'X' : '',
            FREQUENT_BUYER: '',
            FAMILY_TYPE: '',
            CAR_OWN: '',
            IS_DELETED: '',
            LOL: 'X',
            FAV_HOLIDAY_DEST: '',
            GAMES_PLAY: '',
            TEETOTALLER: enrolmentData.teetotaller === 'Yes' ? '1' : '0',
            INDIAN_CLASSIC: musicPreference.includes('Indian') ? 'X' : '',
            WESTERN_CLASSICA: musicPreference.includes('WesternClassical') ? 'X' : '',
            FOLK: musicPreference.includes('Folk') ? 'X' : '',
            POP_VARIATION: musicPreference.includes('Pop Variation') ? 'X' : '',
            OTHER_MUSIC: musicPreference.includes('Other') ? 'X' : '',
            PREFERR_PHONE: '',
            PREFERR_EMAIL: '',
            PREFERR_POST: '',
            REMARKS_TASTE: '',
            USE_SOCIAL_SITES: enrolmentData.socialNetworking === 'Yes' ? 'X' : '',
            TITLE: enrolmentData.loyaltyPartnerTitle || '',
            NOMINEE_DOB: '',
            MEMBER_CLUBS: enrolmentData.membersOfClubs || '',
            LANG_SPOKEN: enrolmentData.languagesSpokenAtHome || '',
            COMMUNITY: enrolmentData.community || '',
            NEWSPAPER: enrolmentData.newspapersRead || '',
            TEMP_ID: '',
            ENTERED_BY: '',
            ENTERED_ON: '',
            REMARKS_TICKETS: '',
            LOS_ID: '',
            NOMINEE_CONTACT: '',
            SPOUSE_TITLE: enrolmentData.loyaltyPartnerTitle || '',
            NOMINEE_TITLE: '',
            PREFERR_NONE: ''
        },
        IT_ZLOYAL_CHILD_MR: {
            item: marriedChilds
        },

        IT_ZLOYAL_CHILD_UM: {
            item: unmarriedChilds
        },
        IV_CUST_ID: erpCustomerId
    };

    try {
        var results = sap.updateLoyaltyProfileCkcj(payload);
        var list = results.object;
        var responseItems = [];

        for (let r = 0; r < list.length; r++) {
            var item = list[r];

            responseItems.push({
                loyaltyNumber: item.lvLoyalty || item.lvLoyalty || '',
                orderNumber: item.lvOrder || item.lvOrder || '',
                message: item.message ? item.message : (item.lvMsg || ''),
                messageType: item.type || item.TYPE || ''
            });
        }

        var message = '';
        var loyaltyNumber = '';
        for (var pi = 0; pi < responseItems.length; pi++) {
            if (responseItems[pi] && responseItems[pi].message) {
                message = responseItems[pi].message;
            }
            if (responseItems[pi] && responseItems[pi].loyaltyNumber) {
                loyaltyNumber = responseItems[pi].loyaltyNumber;
            }
            if (message && loyaltyNumber) {
                break;
            }
        }

        // Updating customer profile level attributes after successfully enrolling in the loyalty program
        Transaction.wrap(function () {
            profile.custom.isLoyaltyProgramEnrolled = true;
            profile.custom.loyaltyEnrolmentDate = new Date();
            if (loyaltyNumber) {
                profile.custom.loyaltyEnrolmentId = loyaltyNumber;
            }
        });

        return {
            ok: true,
            message: message,
            responseItems: responseItems
        };
    } catch (e) {
        loyaltyLogger.error('submitLoyaltyEnrolment failed: {0}', String(e));
        return {
            ok: false,
            errorMessage: String(e)
        };
    }
}

module.exports = {
    getLoyaltyPoints: getLoyaltyPoints,
    submitLoyaltyEnrolment: submitLoyaltyEnrolment
};
