'use strict';

var LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
var Logger = require('dw/system/Logger');

/**
 * Creates and configures a service for sending lead information to the sales price API.
 * @param {string} accesstoken - The access token required for authorization.
 * @returns {dw.svc.Service} The configured service instance for handling sales price lead requests.
 */
function salesCloudLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.data.create', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates the Try@Showroom holidays service with authorization headers.
 *
 * @param {string} accesstoken - Bearer token for authentication.
 * @returns {dw.svc.Service} Configured service instance for fetching holiday list.
 */
function trAtShowroomHolidaysLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.holidays.list', {
        createRequest: function (svc) {
            try {
                svc.setRequestMethod('GET');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqURL;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates the Try@Home holidays service with authorization headers.
 *
 * @param {string} accesstoken - Bearer token for authentication.
 * @returns {dw.svc.Service} Configured service instance for fetching holiday list.
 */
function trAtHomeHolidaysLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.home.holidays.list', {
        createRequest: function (svc) {
            try {
                svc.setRequestMethod('GET');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqURL;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates and returns the Try-At-Showroom Time Slots CRM service instance.
 *
 * @param {string} accesstoken - CRM access token used for Authorization header.
 * @returns {dw.svc.Service} Configured SFCC service object for fetching time slots.
 */
function trAtShowroomTimeSlotsLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.timeslots.list', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates and returns a service instance to fetch Try At Home time slots from CRM.
 *
 * This service makes a POST request with the given parameters and uses
 * Bearer token authentication.
 *
 * @param {string} accesstoken - OAuth access token used for Authorization header.
 * @returns {dw.svc.Service} Service instance configured for Try At Home time slots lead API.
 */
function tryAtHomeTimeSlotsLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.timeslots.list', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates and returns a service instance to fetch Try At Home time slots from CRM.
 *
 * This service makes a POST request with the given parameters and uses
 * Bearer token authentication.
 *
 * @param {string} accesstoken - OAuth access token used for Authorization header.
 * @returns {dw.svc.Service} Service instance configured for Try At Home time slots lead API.
 */
function salesCloudAstrologerLeadService(accesstoken) {
    var salesCloudAstologerList = LocalServiceRegistry.createService('crm.http.astologer.list', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudAstologerList;
}

/**
 * Creates and returns a service instance to fetch Try At Home time slots from CRM.
 *
 * This service makes a POST request with the given parameters and uses
 * Bearer token authentication.
 *
 * @param {string} accesstoken - OAuth access token used for Authorization header.
 * @returns {dw.svc.Service} Service instance configured for Try At Home time slots lead API.
 */
function salesCloudOnlineAstrologerLeadService(accesstoken) {
    var salesCloudAstologerList = LocalServiceRegistry.createService('crm.http.onlineastologer.list', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudAstologerList;
}

/**
 * Creates and returns the franchise lead service with authorization headers.
 *
 * @param {string} accesstoken - Bearer token used for service authentication.
 * @returns {dw.svc.Service} Franchise lead creation service instance.
 */
function franchiseCreateLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.franchise.request.create', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates and returns the Try At Showroom Create Lead service instance.
 *
 * @param {string} accesstoken - Bearer token for service authentication.
 * @returns {dw.svc.Service} Configured service instance for creating showroom appointment leads.
 */
function trAtShowroomCreateLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.appointment.booking.list', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates and returns the Try At Home Create Lead service instance.
 *
 * @param {string} accesstoken - Bearer token for service authentication.
 * @returns {dw.svc.Service} Configured service instance for creating home appointment leads.
 */
function trAtHomeCreateLeadService(accesstoken) {
    var salesCloudHolidayRequest = LocalServiceRegistry.createService('crm.http.home.appointment.booking.list', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudHolidayRequest;
}

/**
 * Creates and configures a service for sending lead information to the sales price API.
 * @param {string} accesstoken - The access token required for authorization.
 * @returns {dw.svc.Service} The configured service instance for handling sales price lead requests.
 */
function salesCloudContactUSLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.contactus.create', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates an SFCC service to create a Request Catalog lead in Sales Cloud.
 *
 * @param {string} accesstoken - OAuth Bearer access token.
 * @returns {dw.svc.Service} Configured Sales Cloud service instance.
 */
function requestCatalogLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.request.catalog.create', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and returns a Salesforce service to fetch astrologer showroom list.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Salesforce service instance.
 */
function salesCloudAstrologerShowroomList(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.astro.showroom.list', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Generates a sales token using the LocalServiceRegistry.
 * @param {string} generateToken - The token payload to be sent in the request body.
 * @returns {dw.svc.Service} The configured service instance for generating the sales token.
 */
function generateAuthToken(generateToken) {
    var salesToken = LocalServiceRegistry.createService('crm.auth.http.generateToken', {
        createRequest: function (svc) {
            try {
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/x-www-form-urlencoded');
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);
                return generateToken;
            } catch (e) {
                Logger.error('Exception in CRMAuth token createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('CRMAuth token service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
    return salesToken;
}

/**
 * Creates and returns a Salesforce service for Vintage Car appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Vintage Car lead service instance.
 */
function vintageCarCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.appointment.vintagecar', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and returns a Salesforce service for Jewelry Appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Jewelry Appointment lead service instance.
 */
function jewelryAppointmentCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.jewelryvaluationappointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and returns a Salesforce service for Jewelry Stylist appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Jewelry Stylist appointment service instance.
 */
function jewelryStylishAppointmentCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.jewelrystylistappointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and returns a Salesforce service for Jewelry Maintenance appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Jewelry Maintenance appointment service instance.
 */
function jewelryMaintananceAppointmentCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.jewelrymaintananceappointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and returns a Salesforce service for Pick-Up and Drop appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Pick-Up and Drop appointment service instance.
 */
function pickUpDropAppointmentCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.pickupdropappointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and returns a Salesforce service for Ear Piercing Price lead retrieval.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Ear Piercing Price lead service instance.
 */
function earPiercingPriceLeadService(accesstoken) {
    var earPiercingPriceRequest = LocalServiceRegistry.createService('crm.http.earpiercingprice.list', {
        createRequest: function (svc) {
            try {
                svc.setRequestMethod('GET');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqURL;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return earPiercingPriceRequest;
}

/**
 * Creates and returns a Salesforce service for Ear Piercing Price lead retrieval.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Ear Piercing Price lead service instance.
 */
function astrologerAppointmentCreateLeadService(accesstoken) {
    var astrologerAppointmentRequest = LocalServiceRegistry.createService('crm.http.astro.appointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return astrologerAppointmentRequest;
}

/**
 * Creates and returns a Salesforce service for Ear Piercing Appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Ear Piercing Appointment lead service instance.
 */
function earPiercingAppointmentCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.earpiercingappointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudRequest;
}

/**
 * Creates and configures a service for creating RPP (Rate Protection Plan) leads in CRM.
 * This service is called when a customer attempts to apply multiple different RPP plans
 * to a cart with multiple items, which is restricted. A lead is created for customer care follow-up.
 *
 * @param {string} accesstoken - The access token required for authorization.
 * @returns {dw.svc.Service} The configured service instance for handling RPP lead creation.
 */
function createRPPLeadService(accesstoken) {
    var rppLeadService = LocalServiceRegistry.createService('crm.http.rpp.lead.create', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('RPP Lead service request URL - {0}', reqURL);
                Logger.info('RPP Lead service request payload - {0}', formBody);

                return formBody;
            } catch (e) {
                Logger.error('Exception in RPP Lead createRequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('RPP Lead service response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return rppLeadService;
}

/**
 * Creates and returns a service instance for sending abandoned cart data to CRM.
 *
 * @param {string} accesstoken - CRM OAuth access token.
 * @returns {dw.svc.Service} Configured abandoned cart service instance.
 */
function abandonedCartCRMService(accesstoken) {
    var abandonedCartService = LocalServiceRegistry.createService('crm.http.abandoned.cart.create', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var cartsArray = params.abandonedCarts || params;
                var formBody = JSON.stringify(cartsArray);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                return formBody;
            } catch (e) {
                Logger.error('Exception in Abandoned Cart createRequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return abandonedCartService;
}

/**
 * Creates and returns a Salesforce service for Live Video Shopping appointment lead creation.
 *
 * @param {string} accesstoken - Salesforce OAuth access token.
 * @returns {dw.svc.Service} Configured Live Video Shopping appointment lead service instance.
 */
function liveVideoAppointmentCreateLeadService(accesstoken) {
    var salesCloudRequest = LocalServiceRegistry.createService('crm.http.service.livevideoappointment', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);
                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
    return salesCloudRequest;
}

/**
 * Creates the Try@Showroom holidays service with authorization headers.
 *
 * @param {string} accesstoken - Bearer token for authentication.
 * @returns {dw.svc.Service} Configured service instance for fetching holiday list.
 */
function vintageCarTimeSlotsLeadService(accesstoken) {
    var vintageCarRequest = LocalServiceRegistry.createService('crm.http.availabletimeslots.list', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);
                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
    return vintageCarRequest;
}

/**
 * Creates and returns a service instance to fetch Pick-Up time slots from CRM.
 *
 * This service makes a POST request with the given parameters and uses
 * Bearer token authentication.
 *
 * @param {string} accesstoken - OAuth access token used for Authorization header.
 * @returns {dw.svc.Service} Service instance configured for Pick-Up time slots lead API.
 */
function pickUPTimeSlotsLeadService(accesstoken) {
    var salesCloudPickUPSlotRequest = LocalServiceRegistry.createService('crm.http.pickup.timeslots', {
        createRequest: function (svc, params) {
            try {
                var reqBody = JSON.stringify(params);
                svc.setRequestMethod('POST');
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);

                return reqBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });

    return salesCloudPickUPSlotRequest;
}

/**
 * Creates the Try@Showroom holidays service with authorization headers.
 *
 * @param {string} accesstoken - Bearer token for authentication.
 * @returns {dw.svc.Service} Configured service instance for fetching holiday list.
 */
function astralOnlineTimeSlotsLeadService(accesstoken) {
    var AstroOnlineRequest = LocalServiceRegistry.createService('crm.http.onlineAstrotimeslots.list', {
        createRequest: function (svc, params) {
            try {
                svc.setRequestMethod('POST');
                var formBody = JSON.stringify(params);
                var reqURL = svc.getURL();
                svc.setURL(reqURL);
                svc.addHeader('Content-Type', 'application/json');
                svc.addHeader('Authorization', 'Bearer ' + accesstoken);
                svc.addHeader('Accept', '*/*');
                Logger.info('Search service request URL - {0}', reqURL);
                return formBody;
            } catch (e) {
                Logger.error('Exception in SalesPrice lead createrequest - {0}', e.message);
                return JSON.stringify({ error: 'Request creation failed' });
            }
        },
        parseResponse: function (svc, response) {
            Logger.info('SalesPrice lead service-Response - {0}', response);
            return response;
        },
        filterLogMessage: function (msg) {
            return msg;
        }
    });
    return AstroOnlineRequest;
}

module.exports = {
    salesCloudLeadService: salesCloudLeadService,
    generateAuthToken: generateAuthToken,
    salesCloudContactUSLeadService: salesCloudContactUSLeadService,
    trAtShowroomHolidaysLeadService: trAtShowroomHolidaysLeadService,
    trAtHomeHolidaysLeadService: trAtHomeHolidaysLeadService,
    trAtShowroomTimeSlotsLeadService: trAtShowroomTimeSlotsLeadService,
    tryAtHomeTimeSlotsLeadService: tryAtHomeTimeSlotsLeadService,
    trAtShowroomCreateLeadService: trAtShowroomCreateLeadService,
    requestCatalogLeadService: requestCatalogLeadService,
    trAtHomeCreateLeadService: trAtHomeCreateLeadService,
    franchiseCreateLeadService: franchiseCreateLeadService,
    salesCloudAstrologerLeadService: salesCloudAstrologerLeadService,
    salesCloudAstrologerShowroomList: salesCloudAstrologerShowroomList,
    jewelryAppointmentCreateLeadService: jewelryAppointmentCreateLeadService,
    jewelryStylishAppointmentCreateLeadService: jewelryStylishAppointmentCreateLeadService,
    jewelryMaintananceAppointmentCreateLeadService: jewelryMaintananceAppointmentCreateLeadService,
    pickUpDropAppointmentCreateLeadService: pickUpDropAppointmentCreateLeadService,
    earPiercingPriceLeadService: earPiercingPriceLeadService,
    earPiercingAppointmentCreateLeadService: earPiercingAppointmentCreateLeadService,
    vintageCarCreateLeadService: vintageCarCreateLeadService,
    createRPPLeadService: createRPPLeadService,
    abandonedCartCRMService: abandonedCartCRMService,
    liveVideoAppointmentCreateLeadService: liveVideoAppointmentCreateLeadService,
    astrologerAppointmentCreateLeadService: astrologerAppointmentCreateLeadService,
    pickUPTimeSlotsLeadService: pickUPTimeSlotsLeadService,
    vintageCarTimeSlotsLeadService: vintageCarTimeSlotsLeadService,
    astralOnlineTimeSlotsLeadService: astralOnlineTimeSlotsLeadService,
    salesCloudOnlineAstrologerLeadService: salesCloudOnlineAstrologerLeadService
};
