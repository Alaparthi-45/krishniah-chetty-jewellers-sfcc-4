'use strict';

var server = require('server');

var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
var BasketMgr = require('dw/order/BasketMgr');
var renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');

server.get('Show', function (req, res, next) {
    var pid = req.querystring.pid;
    var uuid = req.querystring.uuid;
    var basket = BasketMgr.getCurrentBasket();
    var modalid = `staticBackdrop-${uuid}`;
    var productLineItem = productHelpers.getProductLineItemByUUID(basket, uuid);

    var getCustomObject = CustomObjectMgr.getCustomObject('PersonalizationServices', 'GiftWrap');
    var giftwrapSuggestions = {
        headertitle: (getCustomObject && 'ServiceName' in getCustomObject.custom) ? getCustomObject.custom.ServiceName : '',
        Title: (getCustomObject && 'displayName' in getCustomObject.custom) ? getCustomObject.custom.displayName : '',
        describtion: (getCustomObject && 'description' in getCustomObject.custom) ? getCustomObject.custom.description : '',
        mobdescribtion: (getCustomObject && 'description' in getCustomObject.custom) ? getCustomObject.custom.description.replace(/\|/g, ' ').trim() : '',
        messageCharLimit: (getCustomObject && 'messageCharLimit' in getCustomObject.custom) ? getCustomObject.custom.messageCharLimit : '',
        suggestoption: (getCustomObject && 'MessageOptions' in getCustomObject.custom) ? getCustomObject.custom.MessageOptions : '',
        previewImage1Path: (getCustomObject && 'previewImage1Path' in getCustomObject.custom) ? getCustomObject.custom.previewImage1Path.URL : '',
        previewImage2Path: (getCustomObject && 'previewImage2Path' in getCustomObject.custom) ? getCustomObject.custom.previewImage2Path.URL : '',
        previewstaticImagemobpath: (getCustomObject && 'previewstaticImagemobpath' in getCustomObject.custom) ? getCustomObject.custom.previewstaticImagemobpath.URL : ''
    };
    var splitDescription = [];
    if (giftwrapSuggestions.describtion) {
        splitDescription = giftwrapSuggestions.describtion.split('|').map(function (text) {
            return text.trim();
        });
    }
    var Suggestionsmsg = giftwrapSuggestions.suggestoption ? JSON.parse(giftwrapSuggestions.suggestoption) : [];

    var dataobj = {
        giftwrapfrom: productLineItem.custom.giftWrapFrom || '',
        giftwrapto: productLineItem.custom.giftWrapTo || '',
        giftwrapmessage: productLineItem.custom.giftWrapMessage || ''
    };

    var modalHtml = {
        pid: pid,
        uuid: uuid,
        lineItem: productLineItem,
        modalid: modalid,
        giftwrapSuggestions: giftwrapSuggestions,
        Suggestionsmsg: Suggestionsmsg,
        splitDescription: splitDescription
    };

    var htmldata = renderTemplateHelper.getRenderedHtml(modalHtml, 'cart/giftwrap');

    res.json({
        success: true,
        modalHtml: htmldata,
        dataobj: dataobj
    });

    next();
});

server.post('Savefrom', function (req, res, next) {
    var data = req.form;
    var giftWrapTo = data.tomessage;
    var giftWrapFrom = data.frommessage;
    var paramessage = data.paramessage;
    var giftWrapuuid = data.uuid;
    var giftwrapsave = (data.giftwrapsave === 'true');
    var giftwrapdelete = (data.giftwrapdelete === 'true');
    var basket = BasketMgr.getCurrentBasket();
    var giftwrapbool = !!giftwrapsave;

    var giftwrapobj;

    if (giftwrapdelete) {
        giftwrapobj = {
            giftWrapFrom: null,
            giftWrapTo: null,
            giftWrapMessage: null
        };
    } else {
        giftwrapobj = {
            giftWrapFrom: giftWrapFrom,
            giftWrapTo: giftWrapTo,
            giftWrapMessage: paramessage
        };
    }

    var savedata = productHelpers.handleProductLineItemGiftWrap(basket, giftWrapuuid, giftwrapbool, giftwrapobj);

    if (savedata) {
        res.json({
            success: true,
            message: savedata.message,
            giftWrapuuid: giftWrapuuid
        });
    }

    next();
});

module.exports = server.exports();
