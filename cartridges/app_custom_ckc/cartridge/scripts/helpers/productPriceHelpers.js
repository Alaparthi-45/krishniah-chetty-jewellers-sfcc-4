
'use strict';

var Transaction = require('dw/system/Transaction');
var CustomObjectMgr = require('dw/object/CustomObjectMgr');
var ProductMgr = require('dw/catalog/ProductMgr');
var basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
// Custom attribute IDs
var ARTICLE_TYPE_ATTR = 'articleType';
var Resource = require('dw/web/Resource');
var Money = require('dw/value/Money');
var logger = require('dw/system/Logger').getLogger('pricecalculation');
var prepaidGiftVoucher = require('*/cartridge/scripts/helpers/prepaidGiftVoucher');
var MINIMUM_PRICE_AFTER_APPLY_BENEFITS = 100;

/**
 * Filter out product line items that are coins or bars (non-applicable for vouchers/loyalty)
 * @param {Array} items - array of product line items
 * @returns {Array} filtered items
 */
function filterOutNonApplicableItems(items) {
    if (!items || !items.length) return [];
    return items.filter(function (pli) {
        try {
            return !(pli && pli.custom
                && (pli.product.custom.coinOrBar === true || pli.product.custom.paperGold === true
                || pli.product.custom.paperSilver === true || pli.product.custom.giftVoucher === true));
        } catch (e) {
            return true;
        }
    });
}

/**
 * Rounds a number to the nearest 10
 * @param {*} value - Value to be rounded
 * @returns {Object} - Rounded value
 */
function roundToNearest10(value) {
    if (value && value instanceof dw.value.Money && value.currencyCode === 'INR') {
        var rounded = Math.round(value.value / 10) * 10;
        return new dw.value.Money(rounded, value.getCurrencyCode());
    }
    if (session.currency.currencyCode === 'INR' && typeof value === 'number') {
        return Math.round(value / 10) * 10;
    }
    return value;
}

/**
 * Get list price for a product
 * @param {dw.catalog.Product} product - Product object
 * @return {dw.value.Money} - List price
 */
function getListPrice(product) {
    var priceHelper = require('*/cartridge/scripts/helpers/pricing');
    var price = Money.NOT_AVAILABLE;
    var priceBook;
    var priceBookPrice;
    var localProduct = product;
    var priceModel = localProduct.getPriceModel();
    if ((localProduct.master || localProduct.variationGroup) && localProduct.variationModel.variants.length > 0) {
        localProduct = localProduct.variationModel.variants[0];
        priceModel = localProduct.priceModel;
    }

    if (priceModel.price.valueOrNull === null && priceModel.minPrice) {
        return priceModel.minPrice;
    }

    priceBook = priceHelper.getRootPriceBook(priceModel.priceInfo.priceBook);
    priceBookPrice = priceModel.getPriceBookPrice(priceBook.ID);
    if (priceBookPrice.available) {
        return priceBookPrice;
    }

    price = priceModel.price.available ? priceModel.price : priceModel.minPrice;

    return price;
}

/**
 * Gets the GST percentage for a given HSN code from site preference mapping.
 * @param {string} hsnCode - HSN code of the product.
 * @returns {number} - The GST percentage.
 */
function getGSTPercentage(hsnCode) {
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
    var hsnCodeToGSTMapping = preferenceHelper.getCustomPreference('HSNCodeToGSTMapping');
    var hsnMapping = hsnCodeToGSTMapping ? JSON.parse(hsnCodeToGSTMapping) : [];
    var gst = hsnMapping[String(hsnCode)] || 0.00;
    return gst;
}

/**
 * Removes RPP-related discounts and plan IDs from all product line items in the basket.
 *
 * @param {dw.order.Basket} basket - The basket from which to remove redeemed RPP discounts.
 */
function removeRedeemedDiscounts(basket) {
    Transaction.wrap(function () {
        var lineItems = basket.getAllProductLineItems().toArray();

        lineItems.forEach(function (lineItem) {
            lineItem.custom.rppPlanID = null;
            var priceAdjustment = lineItem.getPriceAdjustments().iterator();
            while (priceAdjustment.hasNext()) {
                var adjustment = priceAdjustment.next();
                if (adjustment.custom.rppBenefitAppliedAmount > 0 || adjustment.custom.rppInstallmentAppliedAmount > 0) {
                    lineItem.removePriceAdjustment(adjustment);
                }
            }
            lineItem.custom.rppTaxAdjustedAmount = 0;
            lineItem.custom.rppApplied = false;
        });
        basket.custom.rppApplied = false;
        basketCalculationHelpers.calculateTotals(basket);
    });
}

/**
 * Calculates the price excluding GST for a product.
 * @param {string} productId - The product ID
 * @param {string|number} price - The price including GST
 * @returns {number|null} - The price excluding GST, or null if product not found
 */
function getNetPriceExcludingGST(productId, price) {
    var productObj = ProductMgr.getProduct(productId);
    if (!productObj) {
        return null;
    }
    var hsnCode = productObj.custom.hsnCode;
    logger.debug('Calculating net price for productId: {0}, price: {1}, hsnCode: {2}', productId, price, hsnCode);
    var gstPercent = getGSTPercentage(hsnCode);
    var finalPrice = parseFloat(price) / (1 + (gstPercent / 100));
    logger.debug('Calculated net price excluding GST: {0} for productId: {1}', finalPrice, productId);
    return finalPrice;
}

/**
 * Gets the product price details.
 * @param {*} product - The product object.
 * @returns {Object} - The price details object.
 */
function getProductPrice(product) {
    var priceObject = {};
    var currencyCode = product.priceModel.price.getCurrencyCode().toLowerCase();
    priceObject.currency = currencyCode;
    priceObject.metalCost = product.custom.metalCost ? JSON.parse(product.custom.metalCost)[currencyCode] : 0;
    priceObject.makingCost = product.custom.totalMakingCost ? JSON.parse(product.custom.totalMakingCost)[currencyCode] : 0;
    priceObject.stoneCost = product.custom.stoneCost ? JSON.parse(product.custom.stoneCost)[currencyCode] : 0;
    priceObject.diamondCost = product.custom.diamondCost ? JSON.parse(product.custom.diamondCost)[currencyCode] : 0;
    priceObject.gemStoneCost = product.custom.gemstoneCost ? JSON.parse(product.custom.gemstoneCost)[currencyCode] : 0;
    priceObject.accessoryCost = product.custom.accessoriesCost ? JSON.parse(product.custom.accessoriesCost)[currencyCode] : 0;
    // priceObject.gst = product.custom.gst ? product.custom.gst : 0;
    priceObject.sellingPriceWithoutPromotion = product.custom.sellingPriceWithoutPromotion ? JSON.parse(product.custom.sellingPriceWithoutPromotion)[currencyCode] : 0;
    priceObject.sellingPriceWithPromotion = product.custom.sellingPriceWithPromotion ? JSON.parse(product.custom.sellingPriceWithPromotion)[currencyCode] : 0;
    return priceObject;
}

/**
 * Gets the base value for a given component type from the product.
 * @param {dw.catalog.Product} product - The product object.
 * @param {string} componentType - The component type (metal, stone, diamond).
 * @returns {number} - The base value for the component.
 */
function getComponentBase(product, componentType) {
    var priceData = getProductPrice(product);
    switch (componentType) {
        case 'metal': return priceData.metalCost;
        case 'stone': return priceData.stoneCost;
        case 'diamond': return priceData.diamondCost;
        case 'making': return priceData.makingCost;
        case 'gemstone': return priceData.gemStoneCost;
        case 'accessory': return priceData.accessoryCost;
        default: return 0;
    }
}

/**
 * Calculates the discount amount for a component.
 * @param {number} base - The base value for the component.
 * @param {number} discountType - The discount type (1=% off, 2=amount off, 3=fixed amount).
 * @param {number} discountValue - The discount value.
 * @returns {number} - The calculated discount amount.
 */
function calculateDiscount(base, discountType, discountValue) {
    var discountAmount = 0;
    if (discountType === 1) { // %
        discountAmount = (base * discountValue) / 100;
    } else if (discountType === 2) { // amount off
        discountAmount = discountValue;
    } else if (discountType === 3) { // fixed amount
        discountAmount = base - discountValue;
    }
    return discountAmount;
}

/**
 * Applies the discount to the base value for a component.
 * @param {number} base - The base value for the component.
 * @param {Object} discount - The discount object {value, type, raw}.
 * @returns {number} - The discounted value for the component.
 */
function applyDiscount(base, discount) {
    var discountAmount = base;
    if (discount.type === 1 || discount.type === 2) {
        discountAmount = base - discount.value;
    } else if (discount.type === 3) {
        discountAmount = discount.raw;
    }
    return discountAmount;
}

/**
 * Gets the eligible promotions for a given product.
 * @param {*} product - The product object.
 * @returns {Array} - An array of eligible promotions.
 */
function getEligiblePromotions(product) {
    var eligiblePromotions = [];
    var customPromotionEnabled = true;
    if (customPromotionEnabled) {
        var query = 'custom.enabled = true AND custom.customerGroups != NULL';
        var allCustomPromotions = CustomObjectMgr.queryCustomObjects('CKCPromotion', query, null);
        var productCategory = null;
        // Collect all category IDs for the product (primary and all parents)
        if (product && product.primaryCategory) {
            productCategory = product.primaryCategory;
            var sessionCustomerGroups = customer && customer.customerGroups ? customer.customerGroups : [];

            while (allCustomPromotions.hasNext()) {
                var customPromotion = allCustomPromotions.next();
                var eligibleCustomerGroupsArr = customPromotion.custom.customerGroups;
                if (eligibleCustomerGroupsArr) {
                    var eligibleCategoriesStr = customPromotion.custom.eligibleCategories;
                    if (eligibleCategoriesStr) {
                        var eligibleCategoriesArr = String(eligibleCategoriesStr).split(',').map(function (c) { return c.trim(); }).filter(function (c) { return c.length > 0; });
                        // Check if any product category matches eligibleCategories
                        if (eligibleCategoriesArr && eligibleCategoriesArr.indexOf(productCategory.ID) !== -1) {
                            for (var j = 0; j < sessionCustomerGroups.length; j += 1) {
                                if (eligibleCustomerGroupsArr.indexOf(sessionCustomerGroups[j].ID) !== -1) {
                                    eligiblePromotions.push(customPromotion);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    return eligiblePromotions;
}

/**
 * Finds the best discount for each component from eligible promotions.
 * @param {dw.catalog.Product} product - The product object.
 * @returns {Object} - Discounts for each component.
 */
function getBestDiscounts(product) {
    var eligiblePromotions = getEligiblePromotions(product);
    var discounts = {
        available: false,
        metal: {
            value: 0, type: 1, id: null, calloutMessage: null
        },
        stone: {
            value: 0, type: 1, id: null, calloutMessage: null
        },
        diamond: {
            value: 0, type: 1, id: null, calloutMessage: null
        },
        making: {
            value: 0, type: 1, id: null, calloutMessage: null
        },
        gemstone: {
            value: 0, type: 1, id: null, calloutMessage: null
        },
        accessory: {
            value: 0, type: 1, id: null, calloutMessage: null
        }
    };
    var sessionCustomerGroups = customer && customer.customerGroups ? customer.customerGroups : [];
    for (var i = 0; i < eligiblePromotions.length; i += 1) {
        var promoObj = eligiblePromotions[i];
        if (promoObj && promoObj.custom && promoObj.custom.discountValue && promoObj.custom.discountType && promoObj.custom.componentType) {
            var promoCustomerGroups = promoObj.custom.customerGroups;
            if (promoCustomerGroups) {
                for (var k = 0; k < promoCustomerGroups.length; k += 1) {
                    var promoCustomerGroup = promoCustomerGroups[k];
                    for (var j = 0; j < sessionCustomerGroups.length; j += 1) {
                        if (promoCustomerGroup === sessionCustomerGroups[j].ID) {
                            var discountValue = Number(promoObj.custom.discountValue) || 0;
                            var discountType = Number(promoObj.custom.discountType) || 1;
                            var componentType = String(promoObj.custom.componentType).toLowerCase();
                            var base = getComponentBase(product, componentType);
                            var effectiveDiscount = calculateDiscount(base, discountType, discountValue);
                            if (effectiveDiscount > discounts[componentType].value) {
                                discounts[componentType] = {
                                    value: effectiveDiscount,
                                    type: discountType,
                                    raw: discountValue,
                                    id: promoObj.custom.PromotionID,
                                    calloutMessage: promoObj.custom.calloutMessage || null
                                };
                                discounts.available = true;
                            }
                        }
                    }
                }
            }
        }
    }
    return discounts;
}

/**
 * Calculates the custom sale price for a product based on eligible promotions and component types.
 * @param {dw.catalog.Product} product - The product object.
 * @param {dw.value.Money} pListPrice - The list price of the product.
 * @param {dw.value.Money} pSalesPrice - The sales price of the product.
 * @returns {priceObject} - The calculated price.
 */
function getProductAttributePrices(product, pListPrice, pSalesPrice) {
    var preferenceHelper = require('*/cartridge/scripts/helpers/preferenceHelper.js');
    var paperGoldArticleType = preferenceHelper.getCustomPreference('paperGoldArticleType') || 'Paper Gold';
    var paperSilverArticleType = preferenceHelper.getCustomPreference('paperSilverArticleType') || 'Paper Silver';
    var priceObject = {};
    var discounts = getBestDiscounts(product);
    var priceData = getProductPrice(product);
    var metalCost = priceData.metalCost;
    var makingPrice = priceData.makingCost;
    var stonePrice = priceData.stoneCost;
    var diamondPrice = priceData.diamondCost;
    var gemStonePrice = priceData.gemStoneCost;
    var accessoryPrice = priceData.accessoryCost;

    var basePrice = pListPrice ? pListPrice.value : pSalesPrice;

    var discountedMetal = (discounts.metal && discounts.metal.value > 0) ? applyDiscount(metalCost, discounts.metal) : metalCost;
    var discountedStone = (discounts.stone && discounts.stone.value > 0) ? applyDiscount(stonePrice, discounts.stone) : stonePrice;
    var discountedDiamond = (discounts.diamond && discounts.diamond.value > 0) ? applyDiscount(diamondPrice, discounts.diamond) : diamondPrice;
    var discountedMaking = (discounts.making && discounts.making.value > 0) ? applyDiscount(makingPrice, discounts.making) : makingPrice;
    var discountedGemstone = (discounts.gemstone && discounts.gemstone.value > 0) ? applyDiscount(gemStonePrice, discounts.gemstone) : gemStonePrice;
    var discountedAccessory = (discounts.accessory && discounts.accessory.value > 0) ? applyDiscount(accessoryPrice, discounts.accessory) : accessoryPrice;

    var netPrice = pSalesPrice && pSalesPrice.value > 0 ? pSalesPrice.value : basePrice;
    if (discounts.available && basePrice > 0) {
        netPrice = parseFloat(discountedMetal) + parseFloat(discountedMaking) + parseFloat(discountedStone) + parseFloat(discountedDiamond) + parseFloat(discountedGemstone) + parseFloat(discountedAccessory);
    }
    var gst = 0;
    var gstPercentage = 0;

    if (session.currency.currencyCode === 'INR') {
        gstPercentage = getGSTPercentage(product.custom.hsnCode);
        gst = gstPercentage && gstPercentage > 0 ? netPrice * (gstPercentage / 100) : 0;
    }

    priceObject = {
        metal: {
            priceBeforeDiscount: metalCost,
            priceAfterDiscount: discountedMetal,
            promoId: discounts.metal.id,
            calloutMessage: discounts.metal.calloutMessage,
            hasDiscount: (discounts.metal && discounts.metal.value > 0)
        },
        making: {
            priceBeforeDiscount: makingPrice,
            priceAfterDiscount: discountedMaking,
            promoId: discounts.making.id,
            calloutMessage: discounts.making.calloutMessage,
            hasDiscount: (discounts.making && discounts.making.value > 0)
        },
        stone: {
            priceBeforeDiscount: stonePrice,
            priceAfterDiscount: discountedStone,
            promoId: discounts.stone.id,
            calloutMessage: discounts.stone.calloutMessage,
            hasDiscount: (discounts.stone && discounts.stone.value > 0)
        },
        diamond: {
            priceBeforeDiscount: diamondPrice,
            priceAfterDiscount: discountedDiamond,
            promoId: discounts.diamond.id,
            calloutMessage: discounts.diamond.calloutMessage,
            hasDiscount: (discounts.diamond && discounts.diamond.value > 0)
        },
        gemstone: {
            priceBeforeDiscount: gemStonePrice,
            priceAfterDiscount: discountedGemstone,
            promoId: discounts.gemstone.id,
            calloutMessage: discounts.gemstone.calloutMessage,
            hasDiscount: (discounts.gemstone && discounts.gemstone.value > 0)
        },
        accessory: {
            priceBeforeDiscount: accessoryPrice,
            priceAfterDiscount: discountedAccessory,
            promoId: discounts.accessory.id,
            calloutMessage: discounts.accessory.calloutMessage,
            hasDiscount: (discounts.accessory && discounts.accessory.value > 0)
        },
        netPrice: netPrice,
        gst: gst,
        gstPercent: gstPercentage,
        basePrice: basePrice,
        discountAmount: (basePrice - netPrice),
        hasDiscount: (basePrice - netPrice) > 0,
        discountPercentage: (basePrice > 0) ? ((basePrice - netPrice) / basePrice) * 100 : 0
    };
    var articleType = product.custom[ARTICLE_TYPE_ATTR];
    if (articleType === paperGoldArticleType || articleType === paperSilverArticleType) {
        priceObject.metal.priceBeforeDiscount = pListPrice ? pListPrice.value : 0;
        priceObject.metal.priceAfterDiscount = pSalesPrice ? pSalesPrice.value : 0;
    }
    return priceObject;
}

/**
 * Creates a RPP price adjustment for a product line item.
 * @param {*} productLineItem - The product line item.
 * @param {*} rateProtectionPlan - The rate protection plan.
 * @param {*} discountAmount - The discount amount.
 */
function createRPPPriceAdjustment(productLineItem, rateProtectionPlan, discountAmount) {
    if (productLineItem && rateProtectionPlan && discountAmount > 0) {
        // Remove existing RPP price adjustments
        var existingAdjustments = productLineItem.getPriceAdjustments().toArray().filter(function (adj) {
            return adj.getID().startsWith('rpp-' + rateProtectionPlan.planId + '_');
        });
        existingAdjustments.forEach(function (adj) {
            productLineItem.removePriceAdjustment(adj);
        });
        // var rppPriceAdjustment = productLineItem.createPriceAdjustment('rpp-' + rateProtectionPlan.planId + '_' + productLineItem.productID, new dw.campaign.AmountDiscount(discountAmount));
    }
}

/**
 * Calculates total redeemable amount based on benefitType and compares with productLineItem net price.
 * @param {Object} groupLineItems - The product line item.
 * @param {Object} rateProtectionPlan - The rate protection plan object.
 * @param {string} benefitType - The type of benefit ('cash' or 'quantity').
 * @returns {Object} - { allowed: boolean, redeemableAmount: number, netPrice: number }
 */
function isRedeemableAllowed(groupLineItems, rateProtectionPlan, benefitType) {
    var rppLogger = require('dw/system/Logger').getLogger('rpp', 'rpp');
    rppLogger.debug('Entering isRedeemableAllowed function');
    var allowed = false;
    // var redeemableAmount = 0;
    var entityItemsNetPrice = 0;
    var entityItemsGrossPrice = 0;
    rppLogger.debug('Group Line Items Length: ' + (groupLineItems ? groupLineItems.length : 'null'));
    if (groupLineItems && groupLineItems.length > 0) {
        for (var i = 0; i < groupLineItems.length; i++) {
            var lineItem = groupLineItems[i];
            entityItemsNetPrice += lineItem.getAdjustedNetPrice() && lineItem.getAdjustedNetPrice().value ? Number(lineItem.getAdjustedNetPrice().value) : 0;
            entityItemsNetPrice -= MINIMUM_PRICE_AFTER_APPLY_BENEFITS;
            entityItemsGrossPrice += lineItem.getAdjustedNetPrice() && lineItem.getAdjustedNetPrice().value ? Number(lineItem.getAdjustedNetPrice().value * (1 + lineItem.taxRate)) : 0;
            if (entityItemsGrossPrice > 0) {
                entityItemsGrossPrice -= MINIMUM_PRICE_AFTER_APPLY_BENEFITS;
            }
        }
    }
    if (!groupLineItems || !rateProtectionPlan) {
        throw new Error(Resource.msg('error.missing.required.arguments', 'cart', null));
    }
    // Calculate redeemableAmount based on benefitType
    var benefitAmount = 0;
    if (rateProtectionPlan.status === 'OPEN') {
        if (benefitType === 'cash') {
            benefitAmount = Number(rateProtectionPlan.cashBen) || 0;
        } else if (benefitType === 'quantity') {
            benefitAmount = Number(rateProtectionPlan.quanBen) || 0;
        }
    } else {
        if (!benefitType) {
            throw new Error(Resource.msg('error.missing.required.arguments.benefitType', 'cart', null));
        }
        if (benefitType === 'cash') {
            benefitAmount = Number(rateProtectionPlan.cashBen) || 0;
        } else if (benefitType === 'quantity') {
            benefitAmount = Number(rateProtectionPlan.quanBen) || 0;
        } else {
            throw new Error(Resource.msg('error.invalid.benefit.type', 'cart', null));
        }
    }
    rppLogger.debug('Entity Items Net Price: ' + entityItemsNetPrice);
    rppLogger.debug('Entity Items Gross Price: ' + entityItemsGrossPrice);
    rppLogger.debug('Benefit Amount: ' + benefitAmount);
    rppLogger.debug('Rate Protection Plan Total Amount: ' + rateProtectionPlan.totAmt);
    rppLogger.debug('Rate Protection Plan Installment: ' + rateProtectionPlan.installment);
    // redeemableAmount = rateProtectionPlan.installment + benefitAmount;
    entityItemsGrossPrice = entityItemsGrossPrice && entityItemsGrossPrice > 0 ? entityItemsGrossPrice : entityItemsNetPrice;
    allowed = entityItemsGrossPrice > rateProtectionPlan.totAmt && entityItemsNetPrice > benefitAmount && entityItemsGrossPrice - MINIMUM_PRICE_AFTER_APPLY_BENEFITS > rateProtectionPlan.totAmt + benefitAmount;
    rppLogger.debug('Is Redeemable Allowed: ' + allowed);
    return allowed;
}

/**
 * Calculates the final payable price for a product.
 * Formula:
 *   Net Price = NP
 *   Benefit = B
 *   Installment Gross = IG
 *   GST Rate = G (e.g., 10% → 0.10)
 *   Final Payable = (NP - B - 1 + G * IG) * (1 + G)
 * @param {dw.order.ProductLineItem} productLineItem - productLineItem
 * @param {Object} planPriceObject - planPriceObject
 * @param {number} gstRate - GST Rate (G), e.g. 0.10 for 10%
 * @returns {Object} - Final payable price
 */
function rateProtectionDiscount(productLineItem, planPriceObject, gstRate) {
    if (!productLineItem || !planPriceObject || typeof gstRate !== 'number') {
        throw new Error(Resource.msg('error.arguments.must.be.numbers', 'cart', null));
    }
    var netPrice = typeof productLineItem.getPrice().value === 'number' ? productLineItem.getPrice().value : Number(productLineItem.getPrice().value) || 0;
    var benefit = typeof planPriceObject.benefit === 'number' ? planPriceObject.benefit : 0;
    var installment = typeof planPriceObject.installment === 'number' ? planPriceObject.installment : 0;
    // var r_benefit = netPrice - benefit;
    // var r_installment = (netPrice * gstRate) - installment;
    var result = (netPrice - benefit - 1 + (gstRate * installment)) * (1 + gstRate);
    var discountAmount = productLineItem.getPrice() && productLineItem.getPrice().value ? Number(productLineItem.getPrice().value) - result : 0;

    return {
        finalPayable: Number(result.toFixed(2)),
        discountAmount: discountAmount
    };
}

/**
 * Groups product line items based on the custom attribute 'entity'.
 * Line items are sorted by adjustedPrice in descending order within each entity group.
 * @param {dw.order.Basket} basket - The current basket.
 * @returns {Object} - { CKCJ: [], CKCS: [] }
 */
function groupLineItemsByEntity(basket) {
    var result = {};
    var ckcjItems = [];
    var ckcsItems = [];
    var productLineItems = basket.getAllProductLineItems().toArray();
    if (productLineItems && productLineItems.length > 0) {
        for (var i = 0; i < productLineItems.length; i++) {
            var productLineItem = productLineItems[i];
            var entity = productLineItem && productLineItem.product && productLineItem.product.custom && productLineItem.product.custom.entity ? String(productLineItem.product.custom.entity) : '';
            if (entity === 'CKCJ') {
                ckcjItems.push(productLineItem);
            } else if (entity === 'CKCS') {
                ckcsItems.push(productLineItem);
            }
        }
    }

    // Sort each entity group by adjustedPrice in descending order
    ckcjItems.sort(function (a, b) {
        var priceA = a.getAdjustedPrice() ? a.getAdjustedPrice().getValue() : 0;
        var priceB = b.getAdjustedPrice() ? b.getAdjustedPrice().getValue() : 0;
        return priceB - priceA;
    });

    ckcsItems.sort(function (a, b) {
        var priceA = a.getAdjustedPrice() ? a.getAdjustedPrice().getValue() : 0;
        var priceB = b.getAdjustedPrice() ? b.getAdjustedPrice().getValue() : 0;
        return priceB - priceA;
    });

    result.CKCJ = ckcjItems;
    result.CKCS = ckcsItems;
    return result;
}

/**
 * Calculates the average tax rate across product line items.
 *
 * Note: This is a simple arithmetic mean of the item tax rates (not weighted).
 *
 * @param {dw.util.Collection|Array<dw.order.ProductLineItem>} entityProductLineItems - Product line items for an entity
 * @returns {number} Average tax rate (e.g. 0.03 for 3%). Returns 0 if not available.
 */
function getAverageTaxRate(entityProductLineItems) {
    if (!entityProductLineItems) {
        return 0;
    }

    var items = entityProductLineItems;
    if (!Array.isArray(entityProductLineItems)
        && typeof entityProductLineItems === 'object'
        && 'toArray' in entityProductLineItems
        && typeof entityProductLineItems.toArray === 'function') {
        items = entityProductLineItems.toArray();
    }

    if (!items || !items.length) {
        return 0;
    }

    var totalTaxRate = 0;
    var taxRateCount = 0;

    for (var i = 0; i < items.length; i += 1) {
        var pli = items[i];
        if (pli) {
            var taxRate;
            if (pli.taxRate !== undefined && pli.taxRate !== null) {
                taxRate = Number(pli.taxRate);
            } else if (typeof pli.getTaxRate === 'function') {
                taxRate = Number(pli.getTaxRate());
            }

            // Avoid restricted globals (isNaN/isFinite) per lint rules
            // NaN fails all comparisons, so (n >= 0 || n < 0) filters NaN without self-compare.
            if (typeof taxRate === 'number'
                && taxRate !== Infinity
                && taxRate !== -Infinity
                && (taxRate >= 0 || taxRate < 0)) {
                totalTaxRate += taxRate;
                taxRateCount += 1;
            }
        }
    }

    return taxRateCount > 0 ? (totalTaxRate / taxRateCount) : 0;
}

/**
 * Checks if any product line item in the basket has a coupon applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any coupon is applied to a product line item, else false
 */
function hasECOMPromotionApplied(basket) {
    if (!basket) {
        return false;
    }
    var productLineItems = basket.getAllProductLineItems().toArray();
    for (var i = 0; i < productLineItems.length; i += 1) {
        var pli = productLineItems[i];
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        for (var j = 0; j < priceAdjustments.length; j += 1) {
            var adj = priceAdjustments[j];
            if ((adj.promotion && adj.campaign && !adj.couponLineItem && !adj.basedOnCoupon && !adj.manual)
                || (adj.manual && adj.custom && adj.custom.adjustmentType === 'ProductAttributeDiscounts')) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Checks if any product line item in the basket has a coupon applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any coupon is applied to a product line item, else false
 */
function hasERPPromotionApplied(basket) {
    if (basket) {
        var productLineItems = basket.getAllProductLineItems().toArray();
        for (var i = 0; i < productLineItems.length; i += 1) {
            var pli = productLineItems[i];
            if (pli && pli.product) {
                var listPricebookPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices');
                var salePricebookPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-sale-prices');
                if (listPricebookPrice && salePricebookPrice && listPricebookPrice.value > salePricebookPrice.value) {
                    return true;
                }
            }
            var priceAdjustments = pli.getPriceAdjustments().toArray();
            for (var j = 0; j < priceAdjustments.length; j += 1) {
                var adj = priceAdjustments[j];
                if (adj.manual && adj.custom && adj.custom.adjustmentType === 'ERPDiscountOverride') {
                    return true;
                }
            }
        }
    }
    return false;
}

/**
 * Checks if any product line item in the basket has a coupon applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any coupon is applied to a product line item, else false
 */
function hasECOMCouponApplied(basket) {
    if (!basket) {
        return false;
    }
    var productLineItems = basket.getAllProductLineItems().toArray();
    for (var i = 0; i < productLineItems.length; i += 1) {
        var pli = productLineItems[i];
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        for (var j = 0; j < priceAdjustments.length; j += 1) {
            var adj = priceAdjustments[j];
            if (adj.promotion && adj.couponLineItem && adj.basedOnCoupon) {
                return true;
            }
        }
    }
    if (basket.couponLineItems && basket.couponLineItems.length > 0) {
        return true;
    }
    return false;
}

/**
 * Checks if any product line item in the basket has a discount voucher applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any discount voucher is applied to a product line item, else false
 */
function hasDiscountVoucherApplied(basket) {
    if (!basket) {
        return false;
    }
    var productLineItems = basket.getAllProductLineItems().toArray();
    for (var i = 0; i < productLineItems.length; i += 1) {
        var pli = productLineItems[i];
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        for (var j = 0; j < priceAdjustments.length; j += 1) {
            var adj = priceAdjustments[j];
            if (adj.manual && adj.custom && adj.custom.adjustmentType === 'DiscountVoucher' && pli.custom.discountVoucherApplied > 0) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Checks if any product line item in the basket has loyalty points applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any loyalty points are applied to a product line item, else false
 */
function hasLoyaltyPointsApplied(basket) {
    if (!basket) {
        return false;
    }
    var productLineItems = basket.getAllProductLineItems().toArray();
    for (var i = 0; i < productLineItems.length; i += 1) {
        var pli = productLineItems[i];
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        for (var j = 0; j < priceAdjustments.length; j += 1) {
            var adj = priceAdjustments[j];
            if (adj.manual && adj.custom && adj.custom.adjustmentType === 'LoyaltyPoints' && adj.custom.loyaltyPointsApplied > 0) {
                return true;
            }
        }
    }
    return false;
}

/**
* Checks if any product line item in the basket has a MyDay discount applied.
* @param {dw.order.Basket} basket - Current basket object
* @returns {boolean} - true if any MyDay discount is applied to a product line item, else false
*/
function hasMyDayDiscountApplied(basket) {
    if (!basket) {
        return false;
    }
    var productLineItems = basket.getAllProductLineItems().toArray();
    for (var i = 0; i < productLineItems.length; i += 1) {
        var pli = productLineItems[i];
        var priceAdjustments = pli.getPriceAdjustments().toArray();
        for (var j = 0; j < priceAdjustments.length; j += 1) {
            var adj = priceAdjustments[j];
            if (adj.manual && adj.custom && adj.custom.adjustmentType === 'MyDayDiscount' && adj.custom.myDayDiscountAmount > 0) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Checks if any product line item in the basket has a prepaid voucher applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any prepaid voucher is applied to a product line item, else false
 */
function hasPrepaidVoucherApplied(basket) {
    if (!basket) {
        return false;
    }
    var priceAdjustments = basket.getPriceAdjustments().toArray();
    for (var j = 0; j < priceAdjustments.length; j += 1) {
        var adj = priceAdjustments[j];
        if (adj.manual && adj.custom && adj.custom.adjustmentType === 'PrepaidVoucher') {
            return true;
        }
    }
    return false;
}

/**
 * Checks if any product line item in the basket has a  voucher applied.
 * @param {dw.order.Basket} basket - Current basket object
 * @returns {boolean} - true if any voucher is applied to a product line item, else false
 */
function hasVouchersApplied(basket) {
    if (!basket) {
        return false;
    }

    let productLineItems = basket.getAllProductLineItems().toArray();
    for (let i = 0; i < productLineItems.length; i += 1) {
        const pli = productLineItems[i];
        let priceAdjustments = pli.getPriceAdjustments().toArray();
        for (let j = 0; j < priceAdjustments.length; j += 1) {
            let adj = priceAdjustments[j];
            if (adj.manual && adj.custom && (adj.custom.adjustmentType === 'MyDayDiscount' || adj.custom.adjustmentType === 'DiscountVoucher' || (adj.promotion && adj.couponLineItem && adj.basedOnCoupon))) {
                return true;
            }
        }
    }

    let priceAdjustments = basket.getPriceAdjustments().toArray();
    for (let j = 0; j < priceAdjustments.length; j += 1) {
        let adj = priceAdjustments[j];
        if (adj.manual && adj.custom && (adj.custom.adjustmentType === 'PrepaidVoucher')) {
            return true;
        }
    }

    if (basket.couponLineItems && basket.couponLineItems.length > 0) {
        return true;
    }

    return false;
}

/**
 * Checks if the MyDay discount can be applied.
 * @param {dw.order.Basket} basket - Current basket
 * @returns {boolean} - true if MyDay discount can be applied
 */
function isMyDayDiscountEligible(basket) {
    var myDayDiscountEligible = false;
    if (basket) {
        var currencyCode = basket && basket.currencyCode ? basket.currencyCode : 'INR';
        myDayDiscountEligible = currencyCode === 'INR' && !hasERPPromotionApplied(basket) && !hasECOMPromotionApplied(basket)
            && !hasDiscountVoucherApplied(basket) && !hasECOMCouponApplied(basket);
    }
    return myDayDiscountEligible;
}

/**
 * Checks if the ECOM coupon can be applied.
 * @param {dw.order.Basket} basket - Current basket
 * @returns {boolean} - true if ECOM coupon can be applied
 */
function isECOMCouponEligible(basket) {
    var ecomCouponEligible = false;
    if (basket) {
        ecomCouponEligible = !hasERPPromotionApplied(basket) && !hasECOMPromotionApplied(basket)
            && !hasDiscountVoucherApplied(basket) && !hasMyDayDiscountApplied(basket);
    }
    return ecomCouponEligible;
}

/**
 * Checks if the discount voucher can be applied.
 * @param {dw.order.Basket} basket - Current basket
 * @returns {boolean} - true if discount voucher can be applied
 */
function isDiscountVoucherEligible(basket) {
    var discountVoucherEligible = false;
    if (basket) {
        discountVoucherEligible = !hasERPPromotionApplied(basket) && !hasECOMCouponApplied(basket)
            && !hasECOMPromotionApplied(basket) && !hasMyDayDiscountApplied(basket);
    }
    return discountVoucherEligible;
}

/**
 * Checks if the prepaid voucher can be applied.
 * @param {dw.order.Basket} basket - Current basket
 * @returns {boolean} - true if prepaid voucher can be applied
 */
function isPrepaidVoucherEligible(basket) {
    var giftVoucherLogger = dw.system.Logger.getLogger('giftVoucher', 'giftVoucher');
    var prepaidVoucherEligible = false;
    var baskeEntities = new dw.util.ArrayList();
    if (basket) {
        var lineItems = basket.getAllProductLineItems().toArray();
        lineItems.forEach(function (pli) {
            let lineItemProduct = pli.product;
            if (lineItemProduct) {
                if (lineItemProduct.custom.paperGold || lineItemProduct.custom.paperSilver || lineItemProduct.custom.giftVoucher) {
                    giftVoucherLogger.error('Prepaid voucher cannot be applied when Paper Gold/Silver or Gift Voucher products are present in the basket.');
                }
                let entity = lineItemProduct.custom.entity;
                if (!baskeEntities.contains(entity)) {
                    baskeEntities.push(entity);
                }
            }
        });
        if (baskeEntities.length === 1) {
            prepaidVoucherEligible = true;
        } else {
            giftVoucherLogger.error('Prepaid voucher cannot be applied when multiple entities are present in the basket.');
        }
    }
    return prepaidVoucherEligible;
}

/**
 * Checks if the Rate Protection Plan (RPP) is eligible for the current basket.
 * @param {dw.order.Basket} basket - Current basket
 * @returns {boolean} - true if RPP can be applied
 */

/**
 * Checks if the Rate Protection Plan (RPP) is eligible for the current basket.
 * @param {dw.order.Basket} basket - Current basket
 * @returns {boolean} - true if RPP can be applied
 */
function isRPPEligible(basket) {
    var rppEligible = false;
    if (basket) {
        rppEligible = !hasLoyaltyPointsApplied(basket) && !hasECOMCouponApplied(basket) && !hasVouchersApplied(basket);
    }
    return rppEligible;
}

/**
 * Apply RPP adjustments to basket line items.
 * @param {dw.order.Basket} basket - Current basket
 * @param {Object} rateProtectionPlan - The rate protection plan object.
 * @param {string} benefitType - The type of benefit ('cash' or 'quantity').
 * @returns {Object} - { remainingBenefit, remainingInstallmentNet, finalPayable, success }
 */
function applyRateProtectionPlan(basket, rateProtectionPlan, benefitType) {
    var entity = rateProtectionPlan.entity;
    var groupedLineItems = groupLineItemsByEntity(basket);
    var redeemableAllowed = isRedeemableAllowed(groupedLineItems[entity], rateProtectionPlan, benefitType);
    /*
    var rateProtectionPlan = {
        planId: 'RPP001',
        cashBenefit: 100,
        quantityBenefit: 100,
        installment: 1100,
        totalAmount: 1200
    };
    */
    if (!redeemableAllowed) {
        return {
            success: false,
            errorMessage: Resource.msg('error.redemption.amount.greater.basket', 'cart', null)
        };
    }
    var lineItems = basket.getAllProductLineItems().toArray();
    var benefit = 0;
    if (benefitType === 'cash') {
        benefit = Number(rateProtectionPlan.cashBen) || 0;
    } else if (benefitType === 'quantity') {
        benefit = Number(rateProtectionPlan.quanBen) || 0;
    }
    var installmentGross = rateProtectionPlan.totAmt;
    var gstRate = 0.03; // 3% GST
    // Convert installment gross to net
    var installmentNet = installmentGross / (1 + gstRate);

    var remainingBenefit = benefit;
    var remainingInstallmentNet = installmentNet;

    lineItems.forEach(function (pli, index) {
        var adjustedPriceObj = pli.getAdjustedPrice();
        if (!adjustedPriceObj) {
            return;
        }

        var netPrice = adjustedPriceObj.getValue() || 0;
        var itemBenefitAdj = 0.0;
        var itemInstallmentAdj = 0.0;

        if (remainingBenefit > 0 && netPrice > 0) {
            var benefitToApply = Math.min(netPrice, remainingBenefit);
            itemBenefitAdj = benefitToApply;
            remainingBenefit -= benefitToApply;
        }

        // Recalculate after benefit
        var adjNet = netPrice - itemBenefitAdj;

        // --- Step 2: Apply Installment on Net (converted from gross) ---
        if (remainingInstallmentNet > 0 && adjNet > 0) {
            var instToApply = Math.min(adjNet, remainingInstallmentNet);
            itemInstallmentAdj = instToApply;
            remainingInstallmentNet -= instToApply;
        }

        var totalAdjNet = itemBenefitAdj + itemInstallmentAdj;

        if (totalAdjNet > 0) {
            Transaction.wrap(function () {
                // Create manual adjustment (negative value)
                var adjustmentID = 'RPP_ADJ_' + Date.now() + '_' + index;
                var priceAdj = pli.createPriceAdjustment(adjustmentID, new dw.campaign.AmountDiscount(totalAdjNet));

                priceAdj.setManual(true);
                priceAdj.custom.rppBenefitAppliedAmount = itemBenefitAdj;
                priceAdj.custom.rppInstallmentAppliedAmount = itemInstallmentAdj;

                // Store plan ID
                if (rateProtectionPlan.id) {
                    var existingPlans = pli.custom.rppPlanID || [];
                    var newPlans = new dw.util.ArrayList(existingPlans);
                    if (!newPlans.contains(rateProtectionPlan.id)) {
                        newPlans.add(rateProtectionPlan.id);
                    }
                    pli.custom.rppPlanID = newPlans.toArray();
                }
            });
        }
    });

    // --- Step 3: Final Payable (for reference) ---
    var finalPayable = (basket.adjustedMerchandizeTotalPrice.value - benefit - installmentNet) * (1 + gstRate);

    return {
        remainingBenefit: remainingBenefit,
        remainingInstallmentNet: remainingInstallmentNet,
        finalPayable: finalPayable,
        success: true
    };
}

/**
 * Calculates percentage discount between original and discounted price.
 * @param {dw.value.Money|number} originalPrice - The original (higher) price.
 * @param {dw.value.Money|number} discountedPrice - The discounted (lower) price.
 * @returns {number} Percentage discount (exact value, not rounded)
 */
function getPercentageDiscount(originalPrice, discountedPrice) {
    // Convert to numbers if Money objects are passed
    var orig = originalPrice instanceof Money ? originalPrice.getValueOrNull() : Number(originalPrice);
    var disc = discountedPrice instanceof Money ? discountedPrice.getValueOrNull() : Number(discountedPrice);

    if (!orig || orig <= 0) {
        return 0;
    }
    if (!disc) {
        disc = 0;
    }

    // Calculate exact (non-rounded) discount percentage
    var discount = ((orig - disc) / orig) * 100;

    return discount;
}

/**
 * Applies percentage adjustment to a price based on the mode.
 * @param {number} price - Base price
 * @param {number} percent - Percentage value (e.g., 10 for 10%)
 * @param {string} mode - 'discount' | 'add' | 'remove'
 * @returns {number} - Adjusted price
 */
/*
function applyPercent(price, percent, mode) {
    var value = Number(price);
    var p = Number(percent) / 100;

    switch (mode) {
        case 'discount': // 10% off
            return value * (1 - p); // 5678 * (1 - (1/10))
        case 'add': // add 10%
            return value * (1 + p);
        case 'remove': // remove included 10%
            return value / (1 + p);
        default:
            return value;
    }
}
*/

/**
 * Removes price adjustments with adjustmentType 'erpDiscountPercentage' from a product line item.
 * @param {dw.order.ProductLineItem} productLineItem - The product line item.
 */
function removeERPDiscountAdjustments(productLineItem) {
    var priceAdjustments = productLineItem.getPriceAdjustments().toArray();

    Transaction.wrap(function () {
        for (var i = 0; i < priceAdjustments.length; i++) {
            var priceAdj = priceAdjustments[i];
            if (priceAdj.custom.adjustmentType === 'ERPDiscountOverride') {
                productLineItem.removePriceAdjustment(priceAdj);
                productLineItem.custom.erpDiscountOverridedOnRPPApply = false;
            }
        }
    });
}

/**
 * Apply RPP adjustments to basket line items.
 * @param {dw.order.Basket} basket - Current basket
 * @param {Object} rateProtectionPlan - The rate protection plan object.
 * @param {string} benefitType - The type of benefit ('cash' or 'quantity').
 * @returns {Object} - { remainingBenefit, remainingInstallmentNet, finalPayable, success }
 */
function applyRateProtectionPlanV1(basket, rateProtectionPlan, benefitType) {
    var rppLogger = require('dw/system/Logger').getLogger('rpp', 'rpp');
    // Todo: Not applicable for paper gold/silver, gift vouchers and accessories
    rppLogger.debug('Applying RPP Plan ID: {0} with Benefit Type: {1}', rateProtectionPlan.id, benefitType);
    var entity = rateProtectionPlan.entity;
    var groupedLineItems = groupLineItemsByEntity(basket);
    var lineItems = filterOutNonApplicableItems(groupedLineItems[entity] || []);
    if (!lineItems || lineItems.length === 0) {
        rppLogger.debug('No applicable line items found for RPP application.');
        return {
            success: false,
            errorMessage: Resource.msg('error.rate.protection.not.applicable', 'cart', null)
        };
    }
    var redeemableAllowed = isRedeemableAllowed(lineItems, rateProtectionPlan, benefitType);
    if (!redeemableAllowed) {
        rppLogger.debug('Redeemable amount exceeds basket total for RPP application.');
        return {
            success: false,
            errorMessage: Resource.msg('error.redemption.amount.greater.basket.add.items', 'cart', null)
        };
    }

    // var lineItems = basket.getAllProductLineItems().toArray();
    var benefit = 0;
    if (benefitType === 'cash') {
        benefit = Number(rateProtectionPlan.cashBen) || 0;
    } else if (benefitType === 'quantity') {
        benefit = Number(rateProtectionPlan.quanBen) || 0;
    }
    rppLogger.debug('Total Benefit to apply: {0}', benefit);
    var installmentGross = rateProtectionPlan.totAmt;

    var remainingBenefit = benefit;
    var remainingInstallment = installmentGross;
    var planAppliedAtleast1Item = false;
    lineItems.forEach(function (pli, index) {
        rppLogger.debug('Processing PLI ID: {0}', pli.productID);
        var adjustedPriceObj = pli.getAdjustedPrice();
        if (!adjustedPriceObj) {
            return;
        }
        // var gstPercentage = getGSTPercentage(pli.product.custom.hsnCode);
        var salePriceBookPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-sale-prices').value;
        var netPrice = pli.product.getPriceModel().getPriceBookPrice('ckc-inr-list-prices').value;
        Transaction.wrap(function () {
            var erpDiscountPercentage = getPercentageDiscount(netPrice, salePriceBookPrice);
            rppLogger.debug('PLI ID: {0}, ERP Discount Percentage: {1}', pli.productID, erpDiscountPercentage);
            if (erpDiscountPercentage > 0) {
                pli.custom.erpDiscountAvailable = true;
                pli.custom.erpDiscountPercentage = erpDiscountPercentage;
            }
        });

        rppLogger.debug('PLI ID: {0}, rppApplied: {1}', pli.productID, pli.custom.rppApplied);
        rppLogger.debug('PLI ID: {0}, Net Price before RPP: {1}, remainingBenefit : {2}, remainingInstallment: {3}', pli.productID, netPrice, remainingBenefit, remainingInstallment);
        // if (netPrice - MINIMUM_PRICE_AFTER_APPLY_BENEFITS >= remainingBenefit + (remainingInstallment / (1 + pli.taxRate))) {
        if (netPrice >= (MINIMUM_PRICE_AFTER_APPLY_BENEFITS / (1 + pli.taxRate))) {
            if (pli.custom.rppApplied) {
                salePriceBookPrice = pli.adjustedPrice.value;
                netPrice = pli.adjustedPrice.value; // pli.custom.erpDiscountPercentage ? pli.adjustedPrice.value - (pli.adjustedPrice.value * (pli.custom.erpDiscountPercentage / 100)) : pli.adjustedPrice.value;
            }
            rppLogger.debug('Processing PLI ID: {0}, Net Price: {1}', pli.productID, netPrice);
            // Todo: Validate the amount before applying RPP
            var appliedBenefit = 0;

            // 1️⃣ Apply Benefit (net)
            if (remainingBenefit > 0) {
                appliedBenefit = Math.min(remainingBenefit, netPrice);
                remainingBenefit -= appliedBenefit;
            }
            rppLogger.debug('Applied Benefit: {0}, Remaining Benefit: {1}', appliedBenefit, remainingBenefit);

            // 2️⃣ Adjusted net after benefit
            var npAdj = netPrice - appliedBenefit;
            var addInstallmentDiscountOnERP = false;
            var installmentDiscountOnERPAmount = 0;
            if (pli.custom.rppApplied && pli.custom.erpDiscountAvailable && pli.custom.erpDiscountPercentage > 0) {
                addInstallmentDiscountOnERP = true;
                installmentDiscountOnERPAmount = (appliedBenefit * (pli.custom.erpDiscountPercentage / 100));
            }
            rppLogger.debug('Net Price after Benefit Adjustment: {0}', npAdj);
            // 3️⃣ Convert remaining installment gross to net equivalent
            // var remainingInstallment = installmentGross;

            // 4️⃣ Apply installment sequentially (in net)
            var appliedInstallment = 0;
            var adjustmentValue = 0;
            var installmentToDeduct = 0;
            var adjInstallment = 0;
            rppLogger.debug('Remaining Installment: {0}, Net Price after Benefit Adjustment: {1}', remainingInstallment, npAdj);

            var npAdjWithTax = npAdj * (1 + pli.taxRate);
            var remainingAfterDeduction = npAdjWithTax - remainingInstallment;
            rppLogger.debug('npAdjWithTax: {0}, remainingAfterDeduction: {1}', npAdjWithTax, remainingAfterDeduction);
            // Check if applying full installment leaves minimum price
            if (npAdjWithTax >= remainingInstallment && remainingAfterDeduction >= MINIMUM_PRICE_AFTER_APPLY_BENEFITS) {
                appliedInstallment = remainingInstallment;
                if (npAdj < (remainingInstallment / (1 + pli.taxRate))) {
                    adjInstallment = Math.min(npAdj, remainingInstallment);
                } else {
                    adjInstallment = Math.min(npAdj, (remainingInstallment / (1 + pli.taxRate)));
                }
                adjustmentValue = appliedBenefit + adjInstallment;
                installmentToDeduct = (adjInstallment - (adjInstallment / (1 + pli.taxRate))) * (1 + pli.taxRate);
                remainingInstallment -= appliedInstallment;
                rppLogger.debug('Full installment applied.');
                rppLogger.debug('appliedInstallment: {0}, adjInstallment: {1}, remainingInstallment : {2}', appliedInstallment, adjInstallment, remainingInstallment);
            } else if (remainingInstallment > 0 && npAdj > (MINIMUM_PRICE_AFTER_APPLY_BENEFITS / (1 + pli.taxRate))) {
                // Apply partial installment
                if (remainingInstallment <= npAdj) {
                    appliedInstallment = Math.min(remainingInstallment, npAdj);
                    adjustmentValue = appliedBenefit + (appliedInstallment / (1 + pli.taxRate));
                } else {
                    appliedInstallment = npAdj - (MINIMUM_PRICE_AFTER_APPLY_BENEFITS / (1 + pli.taxRate));
                    adjustmentValue = appliedBenefit + (appliedInstallment / (1 + pli.taxRate));
                }
                installmentToDeduct = appliedInstallment - (appliedInstallment / (1 + pli.taxRate));
                remainingInstallment -= appliedInstallment;
                rppLogger.debug('Partial installment applied.');
                rppLogger.debug('appliedInstallment: {0}, remainingInstallment : {1}', appliedInstallment, remainingInstallment);
            }
            rppLogger.debug('Applied Installment: {0}, Remaining Installment: {1}', appliedInstallment, remainingInstallment);
            rppLogger.debug('Total Adjustment Value (Benefit + Installment): {0}', adjustmentValue);
            rppLogger.debug('installmentToDeduct (Tax Component): {0}', installmentToDeduct);
            // var adjustmentValue = netPrice - finalNetPayable;
            // var adjustmentValue = appliedBenefit + (appliedInstallment / (1 + (gstPercentage / 100)));
            var afterRPPNet = netPrice - adjustmentValue;
            rppLogger.debug('Net Price after RPP Adjustments: {0}', afterRPPNet);
            if (adjustmentValue > 0) {
                if (pli.custom.rppApplied && pli.custom.erpDiscountAvailable && pli.custom.erpDiscountOverridedOnRPPApply) {
                    // rppLogger.debug('Removing previous ERP discount override on RPP re-application for PLI ID: {0}', pli.productID);
                    // removeERPDiscountAdjustments(pli);
                }
                rppLogger.debug('Creating price adjustment with value: {0}', adjustmentValue);
                Transaction.wrap(function () {
                    // Create manual adjustment (negative value)
                    var adjustmentID = 'RPP_ADJ_' + Date.now() + '_' + index;
                    var priceAdj = pli.createPriceAdjustment(adjustmentID, new dw.campaign.AmountDiscount(adjustmentValue));

                    priceAdj.setManual(true);
                    priceAdj.custom.rppBenefitAppliedAmount = appliedBenefit;
                    priceAdj.custom.rppInstallmentAppliedAmount = appliedInstallment;
                    priceAdj.custom.adjustmentType = 'RPP';
                    priceAdj.custom.rppTotalAppliedAmount = appliedBenefit + appliedInstallment;
                    priceAdj.custom.externalAdjustmentId = rateProtectionPlan.id;
                    priceAdj.custom.rppBenefitType = benefitType;
                    priceAdj.custom.rppStatus = rateProtectionPlan.status || '';
                    priceAdj.custom.amountSettledG = rateProtectionPlan.totAmt || 0;
                    pli.custom.rppApplied = true;
                    basket.custom.rppApplied = true;
                    // Store plan ID
                    var rppTaxAdjustedAmount = pli.custom.rppTaxAdjustedAmount ? pli.custom.rppTaxAdjustedAmount : 0;
                    if (!empty(rppTaxAdjustedAmount)) {
                        rppTaxAdjustedAmount += installmentToDeduct;
                    }
                    pli.custom.rppTaxAdjustedAmount = rppTaxAdjustedAmount;

                    if (rateProtectionPlan.id) {
                        var existingPlans = pli.custom.rppPlanID || [];
                        var newPlans = new dw.util.ArrayList(existingPlans);
                        if (!newPlans.contains(rateProtectionPlan.id)) {
                            newPlans.add(rateProtectionPlan.id);
                        }
                        pli.custom.rppPlanID = newPlans.toArray();
                    }
                });
                if (!pli.custom.erpDiscountOverridedOnRPPApply && pli.custom.erpDiscountAvailable === true && pli.custom.erpDiscountPercentage > 0) {
                    var erpDiscount = pli.custom.erpDiscountPercentage;
                    if (erpDiscount > 0) {
                        rppLogger.debug('Applying ERP discount override of {0}% on PLI ID: {1}', erpDiscount, pli.productID);
                        var netPriceAfterRPP = npAdj; // pli.adjustedPrice.value;
                        // var netPriceAfterRPPWithERPDiscount = netPriceAfterRPP - (netPriceAfterRPP / (1 + (erpDiscount / 100)));
                        // var netPriceAfterRPPWithERPDiscount = netPriceAfterRPP- (netPriceAfterRPP * (1 - (1/erpDiscount)));
                        var netPriceAfterRPPWithERPDiscount = netPriceAfterRPP * (erpDiscount / 100);
                        Transaction.wrap(function () {
                            var priceAdj = pli.createPriceAdjustment('ERPDiscountOverride', new dw.campaign.AmountDiscount(netPriceAfterRPPWithERPDiscount));
                            priceAdj.setLineItemText('RPP Override Price Adjustment');
                            priceAdj.setManual(true);
                            priceAdj.custom.externalAdjustmentId = 'ERPOverride_' + rateProtectionPlan.id;
                            priceAdj.custom.adjustmentType = 'ERPDiscountOverride';
                            pli.custom.erpDiscountOverridedOnRPPApply = true;
                        });
                    }
                }
                if (addInstallmentDiscountOnERP && installmentDiscountOnERPAmount > 0) {
                    rppLogger.debug('Applying ERP discount override for installment portion of RPP on PLI ID: {0}', pli.productID);
                    rppLogger.debug('Installment Discount on ERP Amount: {0}', installmentDiscountOnERPAmount);
                    Transaction.wrap(function () {
                        var priceAdj = pli.createPriceAdjustment('ERPDiscountOverride_BenefitTaxAddition-' + rateProtectionPlan.id, new dw.campaign.AmountDiscount(-installmentDiscountOnERPAmount));
                        // ToDo: This amount should be adjusted to the discount and send to OMS
                        priceAdj.setLineItemText('RPP Installment Tax Component ERP Discount');
                        priceAdj.setManual(true);
                        priceAdj.custom.externalAdjustmentId = 'ERPOverride_BenefitTaxAddition-' + rateProtectionPlan.id;
                        priceAdj.custom.adjustmentType = 'ERPDiscountOverride';
                        pli.custom.erpDiscountOverridedOnRPPApply = true;
                    });
                }
                planAppliedAtleast1Item = true;
            }
        }
    });
    // Calculate the basket
    Transaction.wrap(function () {
        basketCalculationHelpers.calculateTotals(basket);
    });

    if (!planAppliedAtleast1Item) {
        rppLogger.debug('Redeemable amount exceeds basket total for RPP application.');
        return {
            success: false,
            errorMessage: Resource.msg('error.redemption.amount.greater.basket.add.items', 'cart', null)
        };
    }

    return {
        remainingBenefit: remainingBenefit,
        remainingInstallment: remainingInstallment,
        success: true
    };
}

/**
 * Applies the Rate Protection Plan (RPP) to the specified basket and entity.
 * @param {dw.order.Basket} basket - The current basket.
 * @param {Object} rateProtectionPlan - The rate protection plan object.
 * @param {string} benefitType - The type of benefit ('cash' or 'quantity').
 * @param {string} entity - The entity to apply the RPP to.
 */
function applyRPPTest(basket, rateProtectionPlan, benefitType, entity) {
    var groupedLineItems = groupLineItemsByEntity(basket);
    // var redeemableAllowed = isRedeemableAllowed(groupedLineItems[entity], rateProtectionPlan, benefitType);
    if (groupedLineItems && groupedLineItems[entity] && groupedLineItems[entity].length > 0) {
        var productLineItems = groupedLineItems[entity];
        var remainingAmount = 0;
        if (benefitType === 'cash') {
            remainingAmount = Number(rateProtectionPlan.cashBenefit) || 0;
        } else if (benefitType === 'quantity') {
            remainingAmount = Number(rateProtectionPlan.quantityBenefit) || 0;
        } else {
            throw new Error(Resource.msg('error.invalid.benefit.type', 'cart', null));
        }
        remainingAmount += rateProtectionPlan.installment;
        for (var i = 0; i < productLineItems.length; i++) {
            if (remainingAmount <= 0) {
                break;
            }
            var productLineItem = productLineItems[i];
            var discountAmount = rateProtectionDiscount(productLineItem, rateProtectionPlan, 0.03);
            var netPrice = productLineItem.getPrice() && productLineItem.getPrice().value ? Number(productLineItem.getPrice().value) : 0;
            if (netPrice > remainingAmount) {
                createRPPPriceAdjustment(productLineItem, discountAmount);
                remainingAmount = 0;
            } else {
                createRPPPriceAdjustment(productLineItem, discountAmount);
                remainingAmount -= netPrice;
            }
        }
    }
}

/**
 * Applies the MyDay discount to the specified basket.
 */
/**
 * Applies My Day Discount to the basket and returns discounted price details.
 * @param {dw.order.Basket} basket - The current basket
 * @returns {Object} Discount details for response
 */
function applyMyDayDiscount(basket) {
    var AmountDiscount = require('dw/campaign/AmountDiscount');
    var myDayDiscountEligible = false;
    var myDayDiscountApplied = false;
    var message = '';
    var currencyCode = 'INR';
    try {
        currencyCode = basket && basket.currencyCode ? basket.currencyCode : 'INR';
        var productLineItems = basket.productLineItems;
        Transaction.wrap(function () {
            for (var i = 0; i < productLineItems.length; i += 1) {
                var pli = productLineItems[i];
                var percentage = pli.custom.myDayDiscountAvailablePercentage || 0;
                if (percentage >= 0) {
                    var adjustedPrice = pli.getAdjustedPrice();
                    var inscriptionAmount = 0;
                    var priceAdjustments = pli.getPriceAdjustments().toArray();
                    for (var j = 0; j < priceAdjustments.length; j += 1) {
                        var adj = priceAdjustments[j];
                        var adjType = adj.custom && adj.custom.adjustmentType;
                        if (adjType === 'Inscription' || adj.promotionID === 'INSCRIPTION_SURCHARGE') {
                            inscriptionAmount += adj.price ? adj.price.value : 0;
                        }
                    }
                    var priceForDiscount = adjustedPrice.value - inscriptionAmount;
                    var discountAmount = priceForDiscount * (percentage / 100);
                    var priceAdj = pli.createPriceAdjustment('MyDayDiscount', new AmountDiscount(discountAmount));
                    priceAdj.setManual(true);
                    priceAdj.custom.myDayDiscountPercentage = percentage;
                    priceAdj.custom.myDayDiscountAmount = Number(discountAmount.toFixed(2));
                    priceAdj.custom.externalAdjustmentId = 'MYDAY_' + pli.productID;
                    priceAdj.custom.adjustmentType = 'MyDayDiscount';
                    priceAdj.custom.myDayReferenceId = pli.custom.myDayReferenceId;
                    pli.custom.myDayDiscountApplied = true;
                    myDayDiscountApplied = true;
                }
            }
            if (myDayDiscountApplied) {
                basket.custom.myDayDiscountApplied = myDayDiscountApplied;
                message = Resource.msg('msg.discount.applied.successfully', 'cart', null);
            }
            basketCalculationHelpers.calculateTotals(basket);
        });
        return {
            isEligibleForMyDay: myDayDiscountEligible,
            currencyCode: currencyCode,
            message: message,
            myDayDiscountApplied: myDayDiscountApplied
        };
    } catch (error) {
        return {
            isEligibleForMyDay: myDayDiscountEligible,
            myDayDiscountApplied: false,
            currencyCode: currencyCode,
            message: Resource.msg('error.myday.discount.application', 'cart', null),
            stack: error.stack
        };
    }
}

/**
 * Removes all price adjustments related to MyDayDiscount from all PLIs in the basket
 * @param {dw.order.Basket} basket - The current basket
 * @returns {Object} Result object with details about removed adjustments
 */
function removeAllMyDayPriceAdjustments(basket) {
    var removedCount = 0;
    var totalOriginalPriceAdd = [];
    var totalOriginalPrice = 0;
    var isEligibleForMyDay = true;
    var currencyCode = basket && basket.currencyCode ? basket.currencyCode : 'INR';
    var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
    if (basket && basket.productLineItems.length > 0) {
        Transaction.wrap(function () {
            var productLineItems = basket.productLineItems;
            for (var i = 0; i < productLineItems.length; i += 1) {
                var pli = productLineItems[i];
                var originalPrice = pli.basePrice ? pli.basePrice.value : 0;
                var priceAdjustments = pli.getPriceAdjustments().toArray();
                // Filter only MyDayDiscount adjustments
                var myDayAdjustments = priceAdjustments.filter(function (adj) {
                    return adj.promotionID === 'MyDayDiscount' || (adj.getPromotionID && adj.getPromotionID() === 'MyDayDiscount');
                });
                for (var j = 0; j < myDayAdjustments.length; j += 1) {
                    pli.removePriceAdjustment(myDayAdjustments[j]);
                    removedCount++;
                }
                totalOriginalPriceAdd.push({
                    uuid: pli.UUID,
                    productName: pli.productName,
                    originalPrice: Money ? moneyHelpers.formatMoney(new Money(originalPrice, currencyCode)) : originalPrice,
                    quantity: pli.quantity ? pli.quantity.value : 1
                });
                totalOriginalPrice += originalPrice * (pli.quantity ? pli.quantity.value : 1);
            }
            if (isEligibleForMyDay && basket && basket.custom) {
                isEligibleForMyDay = false;
                basket.custom.myDayDiscountApplied = isEligibleForMyDay;
            }
        });
    }
    return {
        isEligibleForMyDay: isEligibleForMyDay,
        totalOriginalPrice: totalOriginalPrice,
        totalOriginalPriceAdd: totalOriginalPriceAdd,
        message: removedCount > 0 ? Resource.msg('msg.myday.voucher.remove.success', 'cart', null) : 'No price adjustments found.'
    };
}

/**
 * Applies the ECOM coupon to the specified basket.
 * @param {dw.order.Basket} currentBasket - Current basket
 * @returns {Object} - { success: boolean, message: string }
 */
function applyECOMCoupon(currentBasket) { // Todo: Revist there
    var message = '';
    var success = false;

    try {
        if (currentBasket) {
            Transaction.wrap(function () {
                currentBasket.custom.ecomCouponApplied = true;
            });
            message = Resource.msg('ecom.coupon.applied.success', 'cart', null);
            success = true;
        } else {
            message = Resource.msg('error.no.active.basket', 'cart', null);
        }

        return {
            success: success,
            message: message,
            ecomCouponApplied: currentBasket ? !!currentBasket.custom.ecomCouponApplied : false
        };
    } catch (error) {
        return {
            success: false,
            message: Resource.msg('error.applying.ecom.coupon', 'cart', null),
            stack: error.stack
        };
    }
}

/** * Applies the discount voucher to the specified basket.
 * @param {dw.order.Basket} basket - The current basket.
 * @param {Object} voucherInfo - The discount voucher result object.
 * @returns {Object} - { success: boolean, errorCode: string, message: string }
 */
function applyDiscountVoucher(basket, voucherInfo) {
    var discountVoucherDetails = [];
    var URLUtils = require('dw/web/URLUtils');
    var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
    var disCountAmount = 0;
    var customerData = customer.profile ? customer.profile.email : 'Guest ' + customer.ID;
    var response = {
        success: false,
        errorCode: '',
        message: ''

    };
    try {
        var currencyCode = basket && basket.currencyCode ? basket.currencyCode : 'INR';
        var groupedLineItems = groupLineItemsByEntity(basket);
        var entity = voucherInfo.entity;
        // var entityProductLineItems = groupedLineItems && groupedLineItems[entity] ? groupedLineItems[entity] : [];
        var entityProductLineItems = filterOutNonApplicableItems(groupedLineItems[entity] || []);
        var totalAvailable = 0;
        for (var i = 0; i < entityProductLineItems.length; i += 1) {
            var pli = entityProductLineItems[i];
            var itemPrice = pli.getAdjustedPrice() && pli.getAdjustedPrice().value ? Number(pli.getAdjustedPrice().value) : 0;
            if (itemPrice > MINIMUM_PRICE_AFTER_APPLY_BENEFITS) {
                totalAvailable += (itemPrice - MINIMUM_PRICE_AFTER_APPLY_BENEFITS);
            }
        }
        if (totalAvailable < voucherInfo.value) {
            logger.error('Total available value {0} is less than voucher {1} value for the customer {2}', totalAvailable, voucherInfo.id, customerData);
            response.errorCode = 'INSUFFICIENT_TOTAL';
            response.message = Resource.msg('error.voucher.value.less.than.total.available', 'cart', null);
            return response;
        }
        var remainingValue = voucherInfo.value;
        if (entityProductLineItems && entityProductLineItems.length > 0) {
            for (var j = 0; j < entityProductLineItems.length; j += 1) {
                let applyAmount = 0;
                let productLineItem = entityProductLineItems[j];
                // var discountVoucherApplied = productLineItem.custom.discountVoucherApplied;
                var price = productLineItem.getPrice() && productLineItem.getPrice().value ? Number(productLineItem.getPrice().value) : 0;
                if (price > MINIMUM_PRICE_AFTER_APPLY_BENEFITS && remainingValue > 0) {
                    var maxApply = price - MINIMUM_PRICE_AFTER_APPLY_BENEFITS;
                    applyAmount = Math.min(remainingValue, maxApply);
                    var totalPrice = productLineItem.getAdjustedPrice().value;
                    if (applyAmount > 0 && totalPrice > MINIMUM_PRICE_AFTER_APPLY_BENEFITS) {
                        disCountAmount = totalPrice - applyAmount;
                        let appliedVouchers = (basket && basket.custom && basket.custom.appliedDiscountVoucherIDs)
                            ? new dw.util.ArrayList(basket.custom.appliedDiscountVoucherIDs)
                            : new dw.util.ArrayList();
                        let voucherToAdd = String(voucherInfo.id || '');
                        if (voucherToAdd && !appliedVouchers.contains(voucherToAdd)) {
                            appliedVouchers.add(voucherToAdd);
                        }
                        dw.system.Transaction.wrap(function () {
                            let adjustmentID = voucherInfo.id + '_' + Date.now();
                            let priceAdj = productLineItem.createPriceAdjustment(adjustmentID + new Date().getTime(), new dw.campaign.AmountDiscount(applyAmount));
                            priceAdj.setManual(true);
                            priceAdj.custom.discountVoucherAmountApplied = applyAmount;
                            priceAdj.custom.externalAdjustmentId = voucherInfo.id;
                            priceAdj.custom.adjustmentType = 'DiscountVoucher';
                            // productLineItem.custom.discountVoucherAmountApplied = applyAmount;
                            productLineItem.custom.discountVoucherApplied = true;
                            basket.custom.discountVoucherApplied = true;
                            basket.custom.appliedDiscountVoucherIDs = appliedVouchers.toArray();
                        });
                        remainingValue -= applyAmount;
                    }
                }
                dw.system.Transaction.wrap(function () {
                    basketCalculationHelpers.calculateTotals(basket);
                });
                var adjs = productLineItem.getPriceAdjustments().iterator();
                while (adjs.hasNext()) {
                    var adj = adjs.next();
                    if (adj.custom && adj.custom.adjustmentType === 'DiscountVoucher') {
                        discountVoucherDetails.push({
                            voucherTitle: adj.custom.adjustmentType,
                            value: adj.custom.discountVoucherAmountApplied,
                            voucherID: adj.custom.externalAdjustmentId,
                            adjustmentUUID: adj.UUID,
                            lineItemTotalPrice: moneyHelpers.formatMoney(new Money(disCountAmount, currencyCode)),
                            currencyCode: currencyCode,
                            currencySymbol: session.currency.symbol,
                            removeUrl: URLUtils.https('Cart-RemoveDiscountVoucher').toString()
                        });
                    }
                }
                if (remainingValue <= 0) {
                    break;
                }
            }
        }
        response.discountVoucherDetails = discountVoucherDetails;
        response.success = true;
        response.errorCode = '';
        response.voucherInfo = voucherInfo;
        response.message = Resource.msg('success.discount.voucher.applied', 'cart', null);
        logger.debug('Discount voucher applied successfully {0} for the customer {1}', voucherInfo.id, customerData);
        return response;
    } catch (e) {
        response.errorCode = 'EXCEPTION';
        response.message = e.message || Resource.msg('error.discount.voucher.application', 'cart', null);
        logger.error('Error applying discount. Voucher id {0} for the customer {1}, error: {2}', voucherInfo.id, customerData, e.message + ' : ' + e.stack);
        return response;
    }
}

/**
 * Applying discount vouchers to the basket.
 * @param {dw.order.Basket} basket - Current basket
 * @param {Object} discountVouchers - input payload
 * @returns {Object} - Result of applying discount vouchers
 */
function applyDiscountVouchers(basket, discountVouchers) {
    var appliedVouchers = {
        discountVoucherDetails: [],
        success: false,
        message: '',
        errorCode: ''
    };
    var customerData = customer.profile ? customer.profile.email : 'Guest ' + customer.ID;
    if (basket) {
        var groupedLineItems = groupLineItemsByEntity(basket);
        var entityProductLineItemsCKCJ = filterOutNonApplicableItems(groupedLineItems.CKCJ || []);
        var entityProductLineItemsCKCS = filterOutNonApplicableItems(groupedLineItems.CKCS || []);

        if ((!entityProductLineItemsCKCJ || entityProductLineItemsCKCJ.length === 0) && (!entityProductLineItemsCKCS || entityProductLineItemsCKCS.length === 0)) {
            logger.error('No applicable items in the basket for discount voucher redemption for the customer {0}', customerData);
            return {
                success: false,
                errorMessage: Resource.msg('error.items.not.applicable.for.redemption', 'cart', null),
                errorCode: 'NO_VALID_ITEMS'
            };
        }
        for (var i = 0; i < discountVouchers.length; i += 1) {
            var voucher = discountVouchers[i];
            if (voucher.status === '1' && voucher.denomination > 0) {
                var voucherInfo = {
                    id: voucher.dvNum || '',
                    value: voucher.denomination || 0,
                    entity: voucher.entity
                };
                var appliedVoucher = applyDiscountVoucher(basket, voucherInfo);
                if (appliedVoucher) {
                    appliedVouchers.success = true;
                    appliedVouchers.message = appliedVoucher.message;
                    appliedVouchers.errorCode = appliedVoucher.errorCode;
                    if (appliedVoucher.success && appliedVoucher.discountVoucherDetails && appliedVoucher.discountVoucherDetails.length > 0) {
                        for (var j = 0; j < appliedVoucher.discountVoucherDetails.length; j += 1) {
                            appliedVouchers.discountVoucherDetails.push(appliedVoucher.discountVoucherDetails[j]);
                        }
                    }
                }
            }
        }
    }
    /*
    if (appliedVouchers && appliedVouchers.length > 0) {
        var groupedVouchers = [];
        appliedVouchers.forEach(function (voucher) {

            if(!groupedVouchers[voucher.voucherInfo.id]) {
                groupedVouchers.push(voucher);
            } else {

            }
            var id = voucher.voucherInfo.id;
            var value = Number(voucher.voucherInfo.value) || 0;
            if (!grouped[id]) {
                grouped[id] = 0;
            }
            grouped[id] += value;
        });
        return groupedVouchers;
    }
    */
    return appliedVouchers;
}

/** * Applies the prepaid voucher to the specified basket.
 * @param {dw.order.Basket} basket - The current basket.
 * @param {string} voucherNumber - The prepaid voucher number to apply.
 * @returns {Object} - Result object with success, errorCode, message, and optional details.
 */
function applyPrepaidVoucher(basket, voucherNumber) {
    // var collections = require('*/cartridge/scripts/util/collections');
    var productHelpers = require('*/cartridge/scripts/helpers/productHelpers');
    var URLUtils = require('dw/web/URLUtils');
    var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
    // var disCountAmount = 0;
    var prepaidVoucherApplied = false;
    var totalPrepaidVoucherAmountApplied = 0;
    var prepaidVoucherDetails = [];
    var response = { success: false, errorCode: '', message: '' };
    var customerData = customer.profile ? customer.profile.email : 'Guest ' + customer.ID;
    if (!basket.allProductLineItems || basket.allProductLineItems.length === 0) {
        response.errorCode = 'NO_ITEMS';
        response.message = Resource.msg('error.no.items', 'cart', null);
        return response;
    }

    try {
        var ckcjResponse = {};
        var ckcsResponse = {};
        var denomination = 0;
        var denominationAvailable = 0;
        var gvTaxAdjustment = basket.custom && basket.custom.gvTaxAdjustment ? basket.custom.gvTaxAdjustment : 0;
        var entity = basket.allProductLineItems[0].product && basket.allProductLineItems[0].custom && basket.allProductLineItems[0].product.custom.entity ? basket.allProductLineItems[0].product.custom.entity : '';
        var customerNo = customer.profile && customer.profile.custom.erpCustomerId ? customer.profile.custom.erpCustomerId : '';

        var groupedLineItems = groupLineItemsByEntity(basket);
        var entityProductLineItems = groupedLineItems && groupedLineItems[entity] ? groupedLineItems[entity] : [];
        if (entityProductLineItems && entityProductLineItems.length === 0) {
            logger.error('No applicable items in the basket for discount voucher redemption for the customer {0}', customerData);
            response.errorCode = 'NO_ITEMS';
            response.message = Resource.msg('error.no.items', 'cart', null);
            return response;
        }

        // Filter out GV products to get only jewelry items eligible for voucher application
        var jewelryItems = filterOutNonApplicableItems(entityProductLineItems);
        if (!jewelryItems || jewelryItems.length === 0) {
            logger.error('No jewelry items in the basket eligible for prepaid voucher application for the customer {0}', customerData);
            response.errorCode = 'NO_ELIGIBLE_ITEMS';
            response.message = Resource.msg('error.no.jewelry.items.for.voucher', 'cart', null);
            return response;
        }

        // Calculate total price of jewelry items only (excluding GV products)
        var jewelryTotalWithTax = 0;
        for (var j = 0; j < jewelryItems.length; j++) {
            var item = jewelryItems[j];
            jewelryTotalWithTax += item.getAdjustedGrossPrice() ? item.getAdjustedGrossPrice().getValue() : 0;
        }

        var voucherInfo = {
            customerNo: customerNo,
            voucherNumber: voucherNumber,
            Listprice: entityProductLineItems && entityProductLineItems.length > 0 ? entityProductLineItems[0].price.value : '',
            productId: entityProductLineItems && entityProductLineItems.length > 0 ? productHelpers.getCleanProductID(entityProductLineItems[0].productID) : ''
        };

        if (entity === 'CKCJ') {
            ckcjResponse = prepaidGiftVoucher.validatePrepaidVoucherCKCJ(voucherInfo);
            denomination = ckcjResponse.denomination;
        } else if (entity === 'CKCS') {
            ckcsResponse = prepaidGiftVoucher.validatePrepaidVoucherCKCS(voucherInfo);
            denomination = ckcsResponse.denomination;
        }

        if (denomination <= 0) {
            logger.error('Invalid voucher denomination {0} for the customer {1}', denomination, customerData);
            response.errorCode = 'ZERO_VOUCHER_VALUE';
            response.message = Resource.msg('error.voucher.cannot.be.applied.zero.value', 'cart', null);
            return response;
        }

        // Calculate already applied prepaid voucher amount from basket adjustments
        var alreadyAppliedVoucherAmount = 0;
        var basketAdjustments = basket.getPriceAdjustments().toArray();
        for (var k = 0; k < basketAdjustments.length; k++) {
            var basketAdj = basketAdjustments[k];
            if (basketAdj.custom && basketAdj.custom.adjustmentType === 'PrepaidVoucher' && basketAdj.custom.prepaidVoucherAmountApplied) {
                alreadyAppliedVoucherAmount += Number(basketAdj.custom.prepaidVoucherAmountApplied);
            }
        }

        // Check if voucher exceeds jewelry total (excluding GV products), considering minimum payable amount and already applied vouchers
        var maxTotalVoucherAmount = this.roundToNearest10(jewelryTotalWithTax) - MINIMUM_PRICE_AFTER_APPLY_BENEFITS;
        var remainingApplicableAmount = maxTotalVoucherAmount - alreadyAppliedVoucherAmount;

        if (maxTotalVoucherAmount <= 0) {
            logger.error('Jewelry total {0} is less than minimum payable amount for prepaid voucher application for the customer {1}', jewelryTotalWithTax, customerData);
            response.errorCode = 'INSUFFICIENT_JEWELRY_TOTAL';
            response.message = Resource.msg('error.voucher.jewelry.total.insufficient', 'cart', null);
            return response;
        }

        if (remainingApplicableAmount <= 0) {
            logger.error(
                'Maximum voucher amount already applied. Already applied: {0}, Max allowed: {1} for the customer {2}',
                alreadyAppliedVoucherAmount,
                maxTotalVoucherAmount,
                customerData
            );
            response.errorCode = 'MAX_VOUCHER_REACHED';
            response.message = Resource.msg('error.voucher.max.amount.already.applied', 'cart', null);
            return response;
        }

        if (denomination && parseFloat(denomination) > remainingApplicableAmount) {
            logger.error(
                'Voucher denomination {0} exceeds remaining applicable amount {1} (jewelry total {2} - minimum payable {3} - already applied {4}) for the customer {5}',
                denomination,
                remainingApplicableAmount,
                jewelryTotalWithTax,
                MINIMUM_PRICE_AFTER_APPLY_BENEFITS,
                alreadyAppliedVoucherAmount,
                customerData
            );
            response.errorCode = 'EXCEEDS_JEWELRY_TOTAL';
            response.message = Resource.msg('error.voucher.exceeds.remaining.amount', 'cart', null);
            return response;
        }

        var totalAdjustedTax = new dw.value.Money(0, basket.currencyCode);
        // Calculate denomination available based on remaining applicable amount (jewelry total - minimum payable - already applied)
        denominationAvailable = Math.min(parseFloat(denomination), remainingApplicableAmount);
        var orginalGvValue = denominationAvailable;
        // var totalTax = basket.totalTax.value;
        // var totalProductValue = basket.getAdjustedMerchandizeTotalPrice(false);
        var blendedTaxRate = getAverageTaxRate(jewelryItems);
        // var blendedTaxRate = totalTax / (totalProductValue.value);
        jewelryItems.forEach(function (pli) {
            totalAdjustedTax = totalAdjustedTax.add(pli.adjustedTax);
            // gvTaxAdjustment = appliedInstallment - (appliedInstallment / (1 + pli.taxRate));
        });
        denominationAvailable /= (1 + blendedTaxRate);
        gvTaxAdjustment += (orginalGvValue - (orginalGvValue / (1 + blendedTaxRate)));

        Transaction.wrap(function () {
            var adjustmentID = 'PrepaidVoucher_' + voucherNumber;
            var priceAdj = basket.createPriceAdjustment(adjustmentID, new dw.campaign.AmountDiscount(denominationAvailable));

            priceAdj.setManual(true);
            priceAdj.custom.prepaidVoucherAmountApplied = orginalGvValue;
            priceAdj.custom.externalAdjustmentId = voucherNumber;
            priceAdj.custom.adjustmentType = 'PrepaidVoucher';
        });
        var adjs = basket.getPriceAdjustments().iterator();
        while (adjs.hasNext()) {
            var adj = adjs.next();
            if (adj.custom && adj.custom.adjustmentType === 'PrepaidVoucher') {
                prepaidVoucherDetails.push({
                    voucherTitle: adj.custom.adjustmentType,
                    value: adj.custom.prepaidVoucherAmountApplied,
                    voucherID: adj.custom.externalAdjustmentId,
                    adjustmentUUID: adj.UUID,
                    currencySymbol: session.currency.symbol,
                    removeUrl: URLUtils.https('Cart-RemovePrepaidVoucher').toString()
                });
            }
        }
        prepaidVoucherApplied = true;

        // Recalculate totals
        Transaction.wrap(function () {
            basketCalculationHelpers.calculateTotals(basket);
            if (prepaidVoucherApplied) {
                basket.custom.prepaidVoucherApplied = true;
                basket.custom.prepaidVoucherNumbers = basket.custom.prepaidVoucherNumbers
                    ? basket.custom.prepaidVoucherNumbers + ',' + voucherNumber
                    : voucherNumber;
                basket.custom.taxBeforePrePaidGiftVoucher = totalAdjustedTax.value;
                basket.custom.gvTaxAdjustment = gvTaxAdjustment;
            }
        });

        response.prepaidVoucherDetails = prepaidVoucherDetails;
        response.success = true;
        response.errorCode = '';
        response.message = Resource.msg('success.voucher.applied', 'cart', null);
        response.totalPrepaidVoucherAmountApplied = moneyHelpers.formatMoney(new dw.value.Money(totalPrepaidVoucherAmountApplied, basket.currencyCode));
        response.basketTotalAfterVoucher = moneyHelpers.formatMoney(new dw.value.Money(basket.adjustedMerchandizeTotalGrossPrice.value, basket.currencyCode));
        logger.debug('Prepaid voucher applied successfully {0} for the customer {1}', voucherNumber, customerData);
        return response;
    } catch (e) {
        logger.error('Error applying prepaid voucher {0} for the customer {1}, error: {2}', voucherNumber, customerData, e.message + ' : ' + e.stack);
        response.success = false;
        response.errorCode = 'EXCEPTION';
        response.message = Resource.msg('error.unable.to.apply.vocuher', 'cart', null);
        response.stack = e.stack;
        return response;
    }
}

/**
 * Removes applied prepaid voucher(s) from a basket.
 *
 * @param {dw.order.Basket} basket - Current basket object
 * @param {string} [voucherNumber] - Optional prepaid voucher number to remove
 * @returns {Object} Response object:
 *   - success {boolean} - true if removal succeeded
 *   - message {string} - Success or error message
 *   - errorCode {string} - Error code if failed
 *   - totalRemovedAmount {string} - Total amount removed (formatted)
 *   - removedItems {Array<string>} - UUIDs of line items updated
 */
function removePrepaidVoucher(basket, voucherNumber) {
    var response = { success: false, message: '', errorCode: '' };
    var moneyHelpers = require('*/cartridge/scripts/helpers/moneyHelpers');
    var customerData = customer.profile ? customer.profile.email : 'Guest ' + customer.ID;
    if (!basket || !basket.allProductLineItems || basket.allProductLineItems.length === 0) {
        logger.error('No items found in the basket for the customer {0}', customerData);
        response.errorCode = 'NO_ITEMS';
        response.message = Resource.msg('error.basket.has.no.product.line.items', 'cart', null);
        return response;
    }
    try {
        var totalRemoved = 0;
        var removedItems = [];
        var appliedVouchers = basket.custom.prepaidVoucherNumbers
            ? basket.custom.prepaidVoucherNumbers.split(',')
            : [];

        // Check if the voucher to remove actually exists
        if (voucherNumber && !appliedVouchers.includes(voucherNumber)) {
            logger.error('Voucher number {0} not found in applied vouchers for the customer {1}', voucherNumber, customerData);
            response.errorCode = 'VOUCHER_NOT_FOUND';
            response.message = Resource.msg('error.voucher.not.found.in.basket', 'cart', null);
            return response;
        }

        // basket.allProductLineItems.toArray().forEach(function (pli) {
        // if (!pli.custom.prepaidVoucherApplied) return;

        var adjustments = basket.priceAdjustments.toArray().filter(function (adj) {
            if (!adj.custom || adj.custom.adjustmentType !== 'PrepaidVoucher') {
                return false;
            }

            // If removing a specific voucher, match by adjustment ID
            if (voucherNumber) {
                var expectedAdjustmentID = 'PrepaidVoucher' + voucherNumber;
                return adj.custom.externalAdjustmentId === expectedAdjustmentID;
            }

            // If no specific voucher, remove all prepaid vouchers
            return true;
        });

        if (adjustments.length) {
            Transaction.wrap(function () {
                adjustments.forEach(function (adj) {
                    var amountApplied = adj.custom.prepaidVoucherAmountApplied || Math.abs(adj.getPrice().value);
                    totalRemoved += amountApplied;
                    basket.removePriceAdjustment(adj);
                });

                // Check if there are any remaining prepaid voucher adjustments
                var remainingAdjustments = basket.priceAdjustments.toArray().filter(function (adj) {
                    return adj.custom && adj.custom.adjustmentType === 'PrepaidVoucher';
                });

                // Only set to false if no prepaid vouchers remain
                if (remainingAdjustments.length === 0) {
                    // pli.custom.prepaidVoucherApplied = false;
                    // pli.custom.prepaidVoucherAmountApplied = 0;
                }
            });
            // removedItems.push(pli.UUID);
        }
        // });

        Transaction.wrap(function () {
            // Update basket-level voucher info
            if (voucherNumber) {
                appliedVouchers = appliedVouchers.filter(function (v) { return v !== voucherNumber; });
            } else {
                appliedVouchers = [];
            }
            basket.custom.prepaidVoucherNumbers = appliedVouchers.length ? appliedVouchers.join(',') : null;
            basket.custom.prepaidVoucherApplied = appliedVouchers.length > 0;
            basket.custom.taxBeforePrePaidGiftVoucher = 0;
            basket.custom.gvTaxAdjustment = 0;

            // Recalculate totals
            basketCalculationHelpers.calculateTotals(basket);
        });

        response.success = true;
        response.message = Resource.msg('success.prepaid.voucher.removed', 'cart', null);
        response.totalRemovedAmount = moneyHelpers.formatMoney(new dw.value.Money(totalRemoved, basket.currencyCode));
        response.removedItems = removedItems;
        logger.debug('Prepaid voucher removed successfully {0} for the customer {1}', voucherNumber || 'ALL', customerData);
        return response;
    } catch (e) {
        response.success = false;
        response.errorCode = 'EXCEPTION';
        response.message = e.message || Resource.msg('error.removing.prepaid.voucher', 'cart', null);
        logger.error('Error removing prepaid voucher {0} for the customer {1}, error: {2}', voucherNumber, customerData, e.message + ' : ' + e.stack);
        return response;
    }
}

/**
 * Validates loyalty points redemption against minimum payment rule.
 * Returns true if redemption is allowed, false if not.
 *
 * @param {dw.order.ProductLineItem} productLineItem - Target product line item
 * @param {number} pointsToApply - Points customer is trying to apply
 * @returns {boolean} - true if valid, false if invalid
 */
function minPaymentRuleLoyality(productLineItem, pointsToApply) {
    if (!productLineItem) {
        return false;
    }
    logger.debug('Validating loyalty points redemption for PLI {0} with points to apply: {1}', productLineItem.productID, pointsToApply);
    var productPrice = productLineItem.proratedPrice.value; // Get the prorated price of the product line item
    var maxRedeemable = productPrice - MINIMUM_PRICE_AFTER_APPLY_BENEFITS;
    // If RPP applied, iterarte through adjustments to find RPP applied instalment tax amount
    var adjustments = productLineItem.getPriceAdjustments().toArray();
    var rppRedeemAdjustment = 0;
    adjustments.forEach(function (adj) {
        if (adj.custom && adj.custom.adjustmentType === 'RPP') {
            var appAmount = adj.price.value;
            maxRedeemable -= appAmount;
            let taxRate = productLineItem.getTaxRate();
            logger.debug('Tax Rate for PLI {0} is {1}', productLineItem.productID, taxRate);
            if (taxRate > 0) {
                rppRedeemAdjustment += adj.custom.rppInstallmentAppliedAmount ? adj.custom.rppInstallmentAppliedAmount / (1 + productLineItem.getTaxRate()) : 0;
            } else {
                rppRedeemAdjustment += adj.custom.rppInstallmentAppliedAmount ? adj.custom.rppInstallmentAppliedAmount : 0;
            }
        }
    });
    logger.debug('RPP Redeem Adjustment for PLI {0} is {1}', productLineItem.productID, rppRedeemAdjustment);
    maxRedeemable -= rppRedeemAdjustment + MINIMUM_PRICE_AFTER_APPLY_BENEFITS;
    logger.debug('Max Redeemable for PLI {0} is {1}', productLineItem.productID, maxRedeemable);
    if (pointsToApply > maxRedeemable) {
        return false;
    }

    return true;
}

/**
 * Applies the loyalty points to the specified basket.
 * @param {dw.order.ProductLineItem} productLineItem - The product line item.
 * @param {number} pointsToApply - The number of loyalty points to apply.
 */
function applyLoyaltyPoints(productLineItem, pointsToApply) {
    // Implementation for Loyalty Points application
    var currentBasket = dw.order.BasketMgr.getCurrentOrNewBasket();
    if (currentBasket) {
        var entity = productLineItem.product.custom && productLineItem.product.custom.entity ? String(productLineItem.product.custom.entity) : '';
        if (!empty(entity)) {
            var err;

            // 🧠 Find current total remaining for the entity
            var currentAvailablePoints = productLineItem.custom.loyaltyAvailablePoints || 0;

            if (currentAvailablePoints < pointsToApply) {
                err = new Error(Resource.msg('label.max.ponits.execded.loyality', 'cart', null));
                err.type = 'normal_error';
                throw err;
            }

            if (!minPaymentRuleLoyality(productLineItem, pointsToApply)) {
                err = new Error(Resource.msg('min.payment.for.loyality', 'cart', null));
                err.type = 'toast_msg';
                throw err;
            }

            var groupedLineItems = groupLineItemsByEntity(currentBasket);
            var entityProductLineItems = groupedLineItems[entity] || [];

            dw.system.Transaction.wrap(function () {
                // Apply to current product
                var adjustmentID = 'LOYALTY_POINTS' + Date.now();
                var priceAdjustment = productLineItem.createPriceAdjustment(adjustmentID, new dw.campaign.AmountDiscount(Number(pointsToApply)));
                priceAdjustment.setManual(true);
                priceAdjustment.custom.loyaltyPointsApplied = pointsToApply;
                priceAdjustment.custom.adjustmentType = 'LoyaltyPoints';
                priceAdjustment.custom.externalAdjustmentId = 'LOYALTY_' + productLineItem.productID; // Todo: Use actual loyalty ID from service if available
                productLineItem.custom.loyaltyApplied = true;
                productLineItem.custom.loyaltyAppliedPoints = pointsToApply;

                // 🔹 Calculate new remaining points for this entity
                var remainingPoints = currentAvailablePoints - pointsToApply;

                // Update all line items for same entity
                entityProductLineItems.forEach(function (pli) {
                    pli.custom.loyaltyAvailablePoints = remainingPoints;
                });

                currentBasket.custom.loyaltyApplied = true;
                basketCalculationHelpers.calculateTotals(currentBasket);
            });
        }
    }
}

/**
 * Build request payload for loyalty points API
 * @param {Object} customerData - current customer profile data
 * @param {Object} items - basket line item (expects productID)
 * @returns {Object} - payload with ImKunnr, Listprice
 */
function buildRequestData(customerData, items) {
    if (!customerData || !items) {
        return null;
    }

    // Filter out products not applicable for loyalty
    var eligibleItems = items.filter(function (i) {
        var c = i.product.custom || {};
        return !(c.paperGold || c.paperSilver || c.giftVoucher || c.coinOrBar);
    });

    if (eligibleItems.length === 0) {
        return null;
    }

    var itemArray = eligibleItems.map(function (i) {
        var trimmedProId = i.productID.replace(/^CKC[JS]_/, '');
        return { Charg: trimmedProId };
    });

    return {
        ImKunnr: customerData.profile.custom.erpCustomerId,
        ItBatch: {
            item: itemArray
        }
    };
}

/**
 * Price excluding loyalty adjustments.
 * @param {dw.order.ProductLineItem} pli - Product line item
 * @returns {{adjustedPrice: dw.value.Money, adjustedGrossPrice: dw.value.Money}} - Prices excluding loyalty adjustments
 */
function getPricesExcludingCustomAdjustments(pli) {
    var basePrice = pli.basePrice.multiply(pli.quantityValue);
    var currency = pli.basePrice.currencyCode;
    var totalAdjustment = new Money(0, currency);

    var adjustments = pli.getPriceAdjustments();

    for (var i = 0; i < adjustments.length; i++) {
        var adj = adjustments[i];

        // Skip loyalty-based adjustments
        if (!((adj.custom && adj.custom.adjustmentType === 'LoyaltyPoints')
            || (adj.custom && adj.custom.adjustmentType === 'RPP')
            || (adj.custom && adj.custom.adjustmentType === 'MyDayDiscount')
            || (adj.custom && adj.custom.adjustmentType === 'DiscountVoucher')
            || (adj.custom && adj.custom.adjustmentType === 'ERPDiscountOverride')
            || (adj.promotion && adj.couponLineItem && adj.basedOnCoupon)
            || (adj.custom && adj.custom.adjustmentType === 'Inscription')
        )) {
            // Include normal promotions
            totalAdjustment = totalAdjustment.add(adj.price);
        }
    }

    // Adjusted (net) price excluding loyalty
    var adjustedPrice = basePrice.add(totalAdjustment);

    // Compute adjustedGrossPrice
    // Option 1: Use tax from the PLI itself
    /*
    var tax = pli.getTax() || new Money(0, currency);
    var adjustedGrossPrice = adjustedPrice;
    if (tax && tax.value > 0) {
        adjustedGrossPrice = adjustedPrice.add(tax);
    }
    */

    // Option 2 (alternative): if tax depends on gross value
    var taxRate = pli.getTaxRate(); // example: 0.18 for 18%
    var adjustedGrossPrice = adjustedPrice.multiply(1 + taxRate);

    return {
        adjustedPrice: adjustedPrice,
        adjustedGrossPrice: adjustedGrossPrice
    };
}

/**
 * Remove all benefits
 * @param {dw.order.Basket} basket  - Current basket
 * @returns{boolean} benefitsRemoved - benefitsRemoved
 */
function removeAllAppliedBenefits(basket) {
    var benefitsRemoved = false;
    if (basket && basket.getAllProductLineItems() && basket.getAllProductLineItems().length > 0) {
        var productLineItems = basket.getAllProductLineItems();
        for (var i = 0; i < productLineItems.length; i += 1) {
            let pli = productLineItems[i];
            let priceAdjustments = pli.getPriceAdjustments().toArray();
            for (let j = 0; j < priceAdjustments.length; j += 1) {
                let adj = priceAdjustments[j];
                if (adj.manual) {
                    Transaction.wrap(function () {
                        if (adj.custom.adjustmentType === 'PrepaidVoucher') {
                            pli.removePriceAdjustment(adj);
                            pli.custom.prepaidVoucherApplied = false;
                            basket.custom.prepaidVoucherApplied = false;
                            basket.custom.prepaidVoucherNumbers = '';
                            basket.custom.taxBeforePrePaidGiftVoucher = 0;
                        } else if (adj.custom.adjustmentType === 'MyDayDiscount') {
                            pli.removePriceAdjustment(adj);
                            pli.custom.myDayDiscountApplied = false;
                            basket.custom.myDayDiscountApplied = false;
                        } else if (adj.custom.adjustmentType === 'LoyaltyPoints') {
                            pli.removePriceAdjustment(adj);
                            pli.custom.loyaltyApplied = false;
                            pli.custom.loyaltyAppliedPoints = 0;
                            if (pli.product.custom.entity === 'CKCS' && !(pli.product.custom.paperGold || pli.product.custom.paperSilver || pli.product.custom.giftVoucher || pli.product.custom.coinOrBar)) {
                                pli.custom.loyaltyAvailablePoints = basket.custom.loyalityPointsCkcs;
                            } else if (pli.product.custom.entity === 'CKCJ' && !(pli.product.custom.paperGold || pli.product.custom.paperSilver || pli.product.custom.giftVoucher || pli.product.custom.coinOrBar)) {
                                pli.custom.loyaltyAvailablePoints = basket.custom.loyalityPointsCkcj;
                            } else {
                                pli.custom.loyaltyAvailablePoints = null;
                            }
                            basket.custom.loyaltyApplied = false;
                        } else if (adj.custom.adjustmentType === 'DiscountVoucher') {
                            pli.removePriceAdjustment(adj);
                            pli.custom.discountVoucherApplied = false;
                            basket.custom.appliedCKCJDiscountVoucherIDs = new dw.util.ArrayList();
                            basket.custom.appliedCKCSDiscountVoucherIDs = new dw.util.ArrayList();
                            basket.custom.appliedDiscountVoucherIDs = new dw.util.ArrayList();
                            basket.custom.discountVoucherApplied = false;
                        } else if (adj.custom.adjustmentType === 'ERPDiscountOverride') {
                            pli.removePriceAdjustment(adj);
                            pli.custom.erpDiscountOverridedOnRPPApply = false;
                        } else if (adj.custom.adjustmentType === 'RPP') {
                            pli.removePriceAdjustment(adj);
                            pli.custom.rppApplied = false;
                            pli.custom.rppTaxAdjustedAmount = 0;
                            basket.custom.rppApplied = false;
                        }
                    });
                    benefitsRemoved = true;
                }
            }
        }
        let priceOrderAdjustments = basket.getPriceAdjustments().toArray();
        for (let j = 0; j < priceOrderAdjustments.length; j += 1) {
            let adj = priceOrderAdjustments[j];
            if (adj.manual) {
                Transaction.wrap(function () {
                    if (adj.custom.adjustmentType === 'PrepaidVoucher') {
                        basket.removePriceAdjustment(adj);
                        // pli.custom.prepaidVoucherApplied = false;
                        basket.custom.prepaidVoucherApplied = false;
                        basket.custom.prepaidVoucherNumbers = '';
                        basket.custom.gvTaxAdjustment = 0;
                    }
                });
            }
        }

        if (basket.couponLineItems && basket.couponLineItems.length > 0) { // Remove Promo Code
            let couponLineItems = basket.couponLineItems.toArray();
            if (couponLineItems && couponLineItems.length > 0) {
                Transaction.wrap(function () {
                    for (let k = 0; k < couponLineItems.length; k += 1) {
                        basket.removeCouponLineItem(couponLineItems[k]);
                    }
                    basket.custom.ecomCouponApplied = false;
                });
            }
        }
    }
    // Calculate the basket
    Transaction.wrap(function () {
        basketCalculationHelpers.calculateTotals(basket);
    });
    return benefitsRemoved;
}

/**
 * Gets current metal rates from custom objects
 * @returns {string} JSON string of metal rates
 */
function getMetalRatesData() {
    var feedHelpers = require('*/cartridge/scripts/helpers/feedHelpers');
    var metalRateCustomObj = CustomObjectMgr.getAllCustomObjects('metalRates');
    var metalRateObj = [];

    while (metalRateCustomObj.hasNext()) {
        var currentObj = metalRateCustomObj.next();
        metalRateObj.push({
            matnr: currentObj.custom.matnr,
            rate: currentObj.custom.rate
        });
    }

    metalRateCustomObj.close();

    var currencyCode = (session && session.custom && session.custom.currencyCode) ? String(session.custom.currencyCode) : 'INR';
    if (currencyCode !== 'INR') {
        for (var i = 0; i < metalRateObj.length; i++) {
            var sourcePrice = metalRateObj[i].rate;
            metalRateObj[i].rate = feedHelpers.priceByCurrency(sourcePrice, currencyCode + 'PriceBook');
        }
    }

    return JSON.stringify(metalRateObj);
}

/**
 * Sets metal rates data on basket custom attribute
 * @param {dw.order.Basket} basket - The basket to update
 * @returns {Object|undefined} Parsed metal rate data or undefined if no basket
 */
function setMetalRateOnBasket(basket) {
    if (!basket) {
        return undefined;
    }

    var metalRateData = getMetalRatesData();

    Transaction.wrap(function () {
        basket.custom.metalRate = metalRateData;
    });
    return JSON.parse(metalRateData);
}

module.exports = {
    getPercentageDiscount: getPercentageDiscount,
    removeERPDiscountAdjustments: removeERPDiscountAdjustments,
    roundToNearest10: roundToNearest10,
    hasECOMCouponApplied: hasECOMCouponApplied,
    hasECOMPromotionApplied: hasECOMPromotionApplied,
    hasERPPromotionApplied: hasERPPromotionApplied,
    hasDiscountVoucherApplied: hasDiscountVoucherApplied,
    hasLoyaltyPointsApplied: hasLoyaltyPointsApplied,
    hasMyDayDiscountApplied: hasMyDayDiscountApplied,
    hasPrepaidVoucherApplied: hasPrepaidVoucherApplied,
    hasVouchersApplied: hasVouchersApplied,
    getProductAttributePrices: getProductAttributePrices,
    rateProtectionDiscount: rateProtectionDiscount,
    isRedeemableAllowed: isRedeemableAllowed,
    groupLineItemsByEntity: groupLineItemsByEntity,
    getAverageTaxRate: getAverageTaxRate,
    applyRateProtectionPlan: applyRateProtectionPlan,
    applyRateProtectionPlanV1: applyRateProtectionPlanV1,
    applyRPPTest: applyRPPTest,
    isMyDayDiscountEligible: isMyDayDiscountEligible,
    isECOMCouponEligible: isECOMCouponEligible,
    isDiscountVoucherEligible: isDiscountVoucherEligible,
    isPrepaidVoucherEligible: isPrepaidVoucherEligible,
    isRPPEligible: isRPPEligible,
    applyMyDayDiscount: applyMyDayDiscount,
    applyECOMCoupon: applyECOMCoupon,
    applyDiscountVouchers: applyDiscountVouchers,
    applyPrepaidVoucher: applyPrepaidVoucher,
    applyLoyaltyPoints: applyLoyaltyPoints,
    getGSTPercentage: getGSTPercentage,
    removeAllMyDayPriceAdjustments: removeAllMyDayPriceAdjustments,
    getNetPriceExcludingGST: getNetPriceExcludingGST,
    buildRequestData: buildRequestData,
    removeRedeemedDiscounts: removeRedeemedDiscounts,
    getListPrice: getListPrice,
    getPricesExcludingCustomAdjustments: getPricesExcludingCustomAdjustments,
    removePrepaidVoucher: removePrepaidVoucher,
    removeAllAppliedBenefits: removeAllAppliedBenefits,
    filterOutNonApplicableItems: filterOutNonApplicableItems,
    getMetalRatesData: getMetalRatesData,
    setMetalRateOnBasket: setMetalRateOnBasket
};
