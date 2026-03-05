'use strict';

var server = require('server');
server.extend(module.superModule);

var Site = require('dw/system/Site');
var Resource = require('dw/web/Resource');
var URLUtils = require('dw/web/URLUtils');
var BasketMgr = require('dw/order/BasketMgr');
var Transaction = require('dw/system/Transaction');

var CartProductListModel = require('*/cartridge/models/cartProductList');
var selectiveCheckoutHelper = require('*/cartridge/scripts/cart/selectiveCheckoutHelper');
var isSelectiveCheckoutEnabled = Site.getCurrent().getCustomPreferenceValue('isSelectiveCheckoutEnabled') || false;
const basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
const CartModel = require('*/cartridge/models/cart');
var productPriceHelpers = require('*/cartridge/scripts/helpers/productPriceHelpers');

/**
 * Adds product list items, product list out of stock item and product count
 */
server.append('Show', function (req, res, next) {
    var viewData = res.getViewData();
    var productLists = [];
    var productListOOS = [];
    var productListSold = [];

    if (isSelectiveCheckoutEnabled) {
        var list = selectiveCheckoutHelper.getOrCreateProductList(false);

        if (list) {
            var productListModel = new CartProductListModel(list);
            if (productListModel && productListModel.productList) {
                productLists = productListModel.productList.items || [];
                productListOOS = productListModel.productList.oosItems || [];
                productListSold = productListModel.productList.soldItems || [];
            }
        }
    }

    var pliCount = {
        selected: viewData.items.length,
        inStock: viewData.items.length + productLists.length,
        outOfStock: productListOOS.length,
        soldOut: productListSold.length
    };

    Object.assign(viewData, {
        listItems: productLists,
        productListOOS: productListOOS,
        productListSold: productListSold,
        pliCount: pliCount
    });
    next();
});

/**
 * Moves out of stock product line items to product list item on load.
 */
server.prepend('Show', function (req, res, next) {
    if (isSelectiveCheckoutEnabled) {
        Transaction.wrap(function () {
            selectiveCheckoutHelper.moveOOSLineItemsToList();
        });
    }

    next();
});

/**
 * Cart-MovePLIsToProductlist : Endpoint removes a product line item from the basket
 * @name selectiveCheckout/Cart-MovePLIsToProductlist
 * @function
 * @memberof Cart
 * @param {httpparameter} - productIds - array of objects contains product ID & uuid
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.post('MovePLIsToProductlist', function (req, res, next) {
    var currentBasket = BasketMgr.getCurrentBasket();
    const bodyJSON = req.body;

    if (!currentBasket || !bodyJSON) {
        res.setStatusCode(500);
        res.json({
            error: true,
            errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null),
            redirectUrl: URLUtils.url('Cart-Show').toString()
        });
        return next();
    }

    try {
        const products = JSON.parse(bodyJSON);
        Transaction.wrap(function () {
            productPriceHelpers.removeAllAppliedBenefits(currentBasket);
            selectiveCheckoutHelper.movePLIsToProductlist(products, currentBasket);
            basketCalculationHelpers.calculateTotals(currentBasket);
        });
        var basketModel = new CartModel(currentBasket);
        res.json({
            error: false,
            basketModel: basketModel
        });
    } catch (err) {
        res.json({ error: true, errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null) });
    }

    return next();
});

/**
 * Cart-RemoveProductLineItem : The Cart-RemoveProductLineItem endpoint removes a product line item from the basket
 * @name Base/Cart-RemoveProductLineItem
 * @function
 * @memberof Cart
 * @param {querystringparameter} - pid - the product id
 * @param {querystringparameter} - uuid - the universally unique identifier of the product object
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - get
 */
server.append('RemoveProductLineItem', function (req, res, next) {
    if (!isSelectiveCheckoutEnabled) {
        next();
        return;
    }

    var productLists = [];
    var list = selectiveCheckoutHelper.getOrCreateProductList(false);
    if (list) {
        var productListModel = new CartProductListModel(list);
        if (productListModel && productListModel.productList && productListModel.productList.items) {
            productLists = productListModel.productList.items;
        }
    }

    res.setViewData({
        listItems: productLists
    });
    next();
});

/**
 * Cart-MoveProductlistToPLIs : Endpoint removes a product list item from the basket
 * @name selectiveCheckout/Cart-MoveProductlistToPLIs
 * @function
 * @memberof Cart
 * @param {httpparameter} - productIds - array of objects contains product ID & uuid
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.post('MoveProductlistToPLIs', function (req, res, next) {
    const bodyJSON = req.body;

    if (!bodyJSON) {
        res.json({ error: true, errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null) });
        next();
        return;
    }

    try {
        var currentBasket;
        const products = JSON.parse(bodyJSON);

        Transaction.wrap(function () {
            currentBasket = BasketMgr.getCurrentOrNewBasket();
            productPriceHelpers.removeAllAppliedBenefits(currentBasket);
            products.forEach(function (productObj) {
                selectiveCheckoutHelper.moveProductlistToBasket(productObj, currentBasket);
            });
            basketCalculationHelpers.calculateTotals(currentBasket);
        });

        var basketModel = new CartModel(currentBasket);
        res.json({
            error: false,
            basketModel: basketModel
        });
    } catch (error) {
        res.json({
            error: true,
            errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null)
        });
    }

    next();
});

/**
 * Cart-UpdateProductlistQty : Endpoint updates product list item quantity from the basket
 * @name selectiveCheckout/Cart-UpdateProductlistQty
 * @function
 * @memberof Cart
 * @param {httpparameter} - productIds, uuid, quantity
 * @param {returns} - json
 * @param {serverfunction} - get
 */
server.get('UpdateProductlistQty', function (req, res, next) {
    var { pid, uuid, quantity } = req.querystring;

    try {
        var list = selectiveCheckoutHelper.updateProductlistQty(pid, parseInt(quantity, 10));
        var productListItems = new CartProductListModel(list);

        res.json({
            productListAction: true, error: false, pliUUID: uuid, productListItems: productListItems.productList.items
        });
    } catch (err) {
        res.json({
            productListAction: true,
            error: true,
            errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null),
            pliUUID: uuid
        });
    }

    next();
});

/**
 * Cart-RemoveProductlist : Endpoint removes a product list item from the basket
 * @name selectiveCheckout/Cart-RemoveProductlist
 * @function
 * @memberof Cart
 * @param {httpparameter} - productIds, uuid.
 * @param {returns} - json
 * @param {serverfunction} - get
 */
server.get('RemoveProductlist', function (req, res, next) {
    var { pid, uuid } = req.querystring;

    try {
        selectiveCheckoutHelper.removeProductFromProductList(pid);
        res.json({
            productListAction: true,
            error: false,
            pliUUID: uuid
        });
    } catch (err) {
        res.setStatusCode(500);
        res.json({
            error: true,
            errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null),
            redirectUrl: URLUtils.url('Cart-Show').toString(),
            pliUUID: uuid
        });
    }

    next();
});

/**
 * Cart-RemoveProductLineItems : Endpoint removes selected product line items from the basket
 * @name selectiveCheckout/Cart-RemoveProductLineItems
 * @function
 * @memberof Cart
 * @param {httpparameter} - productIds - array of objects contains product ID & uuid
 * @param {returns} - json
 * @param {serverfunction} - post
 */
server.post('RemoveProductLineItems', function (req, res, next) {
    const currentBasket = BasketMgr.getCurrentBasket();
    const bodyJSON = req.body;

    if (empty(currentBasket) || empty(bodyJSON)) {
        res.json({ error: true, errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null) });
        next();
        return;
    }

    try {
        const data = JSON.parse(bodyJSON) || [];
        selectiveCheckoutHelper.deleteMultiplePLIs(data, currentBasket);
        res.json({ error: false });
    } catch (err) {
        res.json({ error: true, errorMessage: Resource.msg('error.general.technical', 'selectiveCheckout', null) });
    }
    next();
});

/**
 * Cart-GetListProduct : The Cart-GetListProduct endpoint handles showing the product details in a modal/quickview for editing a product in basket on cart page
 * @name Cart-GetListProduct
 * @function

 * @memberof Cart
 * @param {querystringparameter} - uuid - UUID of the product list item (to edit)
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - get
 */
server.get('GetListProduct', function (req, res, next) {
    var ProductFactory = require('*/cartridge/scripts/factories/product');
    var renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');

    var context = null;
    var updateCartUrl = null;
    var requestQuantity = null;
    var selectedOptionValueId = null;
    var requestUuid = req.querystring.uuid;
    var productID = req.querystring.pid;
    var isProductListEdit = false;
    var requestProductList = null;
    var productList = selectiveCheckoutHelper.getOrCreateProductList();

    if (productList) {
        var productListItems = productList.getItems().iterator();
        while (productListItems.hasNext()) {
            var productListItem = productListItems.next();
            if (productListItem.productID === productID) {
                requestQuantity = productListItem.quantityValue;
                requestProductList = productListItem;
            }
        }
    }

    var options = requestProductList.productOptionModel ? [] : null;

    if (options) {
        requestProductList.productOptionModel.options.toArray().forEach(function (option) {
            var selectedOption = requestProductList.productOptionModel.getSelectedOptionValue(option);
            var result = {
                optionId: option.ID,
                selectedValueId: selectedOption.ID,
                productId: requestProductList.productID
            };
            options.push(result);
        });
    }

    selectedOptionValueId = (options && options[0].selectedValueId) || null;

    var pliProduct = {
        pid: productID,
        quantity: requestQuantity,
        options: options
    };

    isProductListEdit = true;
    updateCartUrl = URLUtils.url('Cart-EditProductListItem');

    context = {
        isProductListEdit: isProductListEdit,
        product: ProductFactory.get(pliProduct),
        selectedQuantity: requestQuantity,
        selectedOptionValueId: selectedOptionValueId,
        uuid: requestUuid,
        updateCartUrl: updateCartUrl,
        closeButtonText: Resource.msg('link.editProduct.close', 'cart', null),
        enterDialogMessage: Resource.msg('msg.enter.edit.product', 'cart', null),
        template: 'product/quickView.isml'
    };

    res.setViewData(context);

    this.on('route:BeforeComplete', function (req, res) { // eslint-disable-line no-shadow
        var viewData = res.getViewData();

        res.json({
            renderedTemplate: renderTemplateHelper.getRenderedHtml(viewData, viewData.template)
        });
    });

    next();
});

/**
 * Cart-EditProductListItem : The Cart-EditProductListItem endpoint handles editing of a product in list item
 * @name Cart-EditProductListItem
 * @function

 * @memberof Cart
 * @param {querystringparameter} - pid - the new product id
 * @param {querystringparameter} - quantity
 * @param {querystringparameter} - currentPid - the current product id
 * @param {returns} - json
 */
server.post('EditProductListItem', function (req, res, next) {
    var renderTemplateHelper = require('*/cartridge/scripts/renderTemplateHelper');

    var pid = req.form.pid;
    var removeProductID = req.form.currentPid;
    var quantity = parseInt(req.form.quantity, 10);
    var selectedOptionValueId = req.form.selectedOptionValueId;

    selectiveCheckoutHelper.removeProductFromProductList(removeProductID);
    selectiveCheckoutHelper.moveProductToProductList(pid, quantity, selectedOptionValueId);

    var list = selectiveCheckoutHelper.getOrCreateProductList(false);
    var listItem = null;
    if (list) {
        var productListModel = new CartProductListModel(list);
        if (productListModel && productListModel.productList) {
            var productListItems = productListModel.productList.items || [];
            productListItems.forEach(function (item) {
                if (pid === item.id) {
                    listItem = item;
                }
            });
        }
    }

    var actionUrls = {
        updatePLQuantityUrl: URLUtils.url('Cart-UpdateProductlistQty').toString()
    };

    res.json({
        renderedTemplate: renderTemplateHelper.getRenderedHtml({ lineItem: listItem, actionUrls: actionUrls }, 'cart/productCard/cartProductCardServer.isml'),
        uuid: listItem.UUID
    });
    next();
});

module.exports = server.exports();
