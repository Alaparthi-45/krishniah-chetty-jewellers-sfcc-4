# Technical Design Document - Krishniah Chetty Jewellers SFCC Implementation

## 1. Executive Summary
This document outlines the technical architecture, customizations, and data models for the Krishniah Chetty Jewellers (CKC) Salesforce Commerce Cloud (SFCC) implementation. The solution is built on top of the Storefront Reference Architecture (SFRA) and includes several custom cartridges for specific business requirements such as Diamond Search, Loyalty Program, SAP Integration, and Razorpay Payment Gateway.

## 2. Cartridge Architecture

The project follows a modular cartridge structure to separate concerns and maintain upgradeability.

| Cartridge Name | Type | Description |
| :--- | :--- | :--- |
| `app_custom_ckc` | Custom | **Core Customization Cartridge.** Contains the main business logic, overrides, and extensions to SFRA. Includes custom controllers, models, and templates for the storefront. |
| `app_custom_crashclub` | Custom | Customizations specific to the "Crash Club" feature or sub-brand. |
| `bc_job_components` | Job | Reusable job components and steps for backend processes. |
| `bm_resource_manager` | Business Manager | Extension for managing resources/labels directly from Business Manager. |
| `int_razorpay` | Integration | **Payment Gateway Integration.** Handles payment processing, order creation, and status updates with Razorpay. |
| `int_sap` | Integration | **ERP Integration.** Connects to SAP for Customer data, Loyalty points, Order synchronization, and Inventory updates. |
| `int_voice_search` | Integration | Provides voice search capabilities on the storefront. |
| `lib_productlist` | Library | Shared library for managing product lists (Wishlists, etc.). |
| `plugin_buynow` | Plugin | Implements the "Buy Now" quick checkout functionality. |
| `plugin_dis` | Plugin | **Digital Image Suite.** Integration for advanced image handling or 360-degree views. |
| `plugin_selectivecheckout` | Plugin | Logic to allow/disallow checkout based on specific criteria (e.g., product types, locations). |
| `plugin_wishlists` | Plugin | Extended wishlist functionality. |

## 3. Key Scripts & Services

### 3.1 Services (`services.xml`)
The application integrates with several external systems via the Service Framework.

*   **SAP Services**:
    *   `sap.soap.customer.create`: Creates customer profiles in SAP.
    *   `sap.soap.loyalty.get`: Retrieves loyalty points and status.
    *   `sap.soap.order.export`: Exports placed orders to SAP.
*   **Razorpay Services**:
    *   `razorpay.http.payment.create`: Initiates payment.
    *   `razorpay.http.payment.verify`: Verifies payment signature.
*   **Diamond Feed**:
    *   `diamond.http.feed.import`: Fetches diamond inventory from external vendors.

### 3.2 Key Scripts
*   **`importCustomer.js`**: Handles the import of customer data, including logic to match existing customers by Email or Mobile and link them with ERP IDs.
*   **`diamondAddToCart.js`**: Custom logic for adding loose diamonds or customized jewelry to the cart.
*   **`customSearch.js`**: Extends search functionality, possibly for specific diamond attributes (Cut, Color, Clarity).
*   **`authService.js`**: Manages authentication tokens for external services.

## 4. Custom Data Model (System Object Extensions)

The following tables detail the custom attributes added to system objects to support business requirements.

### 4.1 Site Preferences (`SitePreferences`)
Global configuration settings for the storefront.

| Attribute ID | Type | Description |
| :--- | :--- | :--- |
| `CRMClient_ID` | String | Client ID for CRM integration. |
| `googleMapAPI` | String | API Key for Google Maps integration. |
| `isBuyNowEnabled` | Boolean | Master switch for Buy Now functionality. |
| `isDISenable` | Boolean | Master switch for Digital Image Suite. |
| `enableBlueDart` | Boolean | Enable BlueDart shipping integration. |
| `enableRazorPay` | Boolean | Enable Razorpay payment gateway. |
| `otpLogin` | String | Configuration for OTP-based login. |
| `erpCustomerCreation` | Boolean | Flag to enable/disable real-time customer creation in ERP. |
| `goldRate` | Money | Current gold rate (if managed via preferences). |

### 4.2 Category (`Category`)
Extensions for catalog categorization.

| Attribute ID | Type | Description |
| :--- | :--- | :--- |
| `paperGoldSilverCategoryId` | String | ID for Paper Gold/Silver category. |
| `isGiftCardCategory` | Boolean | Identifies if the category contains gift cards. |
| `sizeChartID` | String | Reference to a size chart content asset. |

### 4.3 Product (`Product`)
Extensive customizations for jewelry attributes.

| Attribute ID | Type | Description |
| :--- | :--- | :--- |
| `isDYOJProduct` | Boolean | **Design Your Own Jewellery.** Marks product as customizable. |
| `diamondCarat` | Double | Weight of the diamond. |
| `diamondColor` | String | Color grade (D, E, F, etc.). |
| `diamondClarity` | String | Clarity grade (VS1, VVS2, etc.). |
| `diamondCut` | String | Cut grade (Excellent, Very Good, etc.). |
| `metalType` | String | Gold, Platinum, Silver, etc. |
| `metalPurity` | String | 18K, 22K, 24K. |
| `makingCharges` | Money | Manufacturing cost component. |
| `wastagePercentage` | Double | Gold wastage calculation factor. |
| `stoneWeight` | Double | Total weight of stones. |
| `grossWeight` | Double | Total product weight. |
| `netWeight` | Double | Net gold weight. |
| `videoURL` | String | URL for product video. |
| `tryOnEnabled` | Boolean | Flag for Virtual Try-On feature. |

### 4.4 Basket & Order (`Basket`, `Order`)
Attributes to track order-level custom data.

| Attribute ID | Type | Description |
| :--- | :--- | :--- |
| `isBuyNowOrder` | Boolean | Indicates if order was placed via Buy Now flow. |
| `otpValidatedOnCheckout` | Boolean | Confirms if OTP was verified during checkout. |
| `erpDiscountApplied` | Boolean | Flag if ERP-specific discount was used. |
| `loyaltyApplied` | Boolean | Flag if loyalty points were redeemed. |
| `loyalityPointsRedeemed` | Integer | Amount of points used. |
| `panCardNumber` | String | PAN Card for high-value transactions (Compliance). |
| `form60Submitted` | Boolean | Flag if Form 60 was submitted instead of PAN. |
| `giftMessage` | String | Custom gift message. |
| `deliveryDate` | Date | Requested/Scheduled delivery date. |

### 4.5 Customer & Profile (`Profile`)
Extensions for CRM and Loyalty.

| Attribute ID | Type | Description |
| :--- | :--- | :--- |
| `erpCustomerId` | String | Unique ID from SAP ERP. |
| `isLoyaltyProgramEnrolled` | Boolean | Enrollment status. |
| `loyaltyPoints` | Integer | Current loyalty point balance. |
| `panNumber` | String | Stored PAN number. |
| `spouseName` | String | Spouse name for anniversary marketing. |
| `weddingAnniversary` | Date | Wedding anniversary date. |
| `childrenDetails` | String | JSON/String of children details. |
| `isImportedCustomer` | Boolean | Flag for migrated customers. |

## 5. Custom Flows & Architecture

### 5.1 Loyalty Program Flow
The loyalty program is tightly integrated with SAP.

**Flow:**
1.  **Enrollment**: User signs up -> `sap.soap.customer.create` called -> SAP returns `erpCustomerId`.
2.  **Accrual**: Order Placed -> `sap.soap.order.export` -> Points calculated in SAP.
3.  **Redemption**: Cart Page -> `sap.soap.loyalty.get` -> User selects points -> Basket calculation hook applies discount.

### 5.2 Design Your Own Jewellery (DYOJ)
Allows users to customize products (e.g., choose diamond + setting).

**Flow:**
1.  User selects Setting (Ring/Pendant).
2.  User selects Diamond (filtered by attributes).
3.  `diamondAddToCart.js` combines these into a bundled line item or separate line items with a linking attribute (`parentLineItemUUID`).
4.  Price is calculated dynamically based on components.

### 5.3 High Value Order Compliance (PAN/Form 60)
Indian regulations require PAN card for jewelry purchases over a certain threshold (e.g., 2 Lakhs).

**Logic:**
1.  **Cart Calculation**: Check `Basket.getAdjustedMerchandizeTotalPrice()`.
2.  **Threshold Check**: If > Limit (defined in SitePreferences), set `isPanRequired = true`.
3.  **Checkout UI**: If `isPanRequired`, show PAN/Form 60 upload field.
4.  **Validation**: Validate PAN format or Form 60 file presence.
5.  **Order**: Save `panCardNumber` or `form60File` to Order object.

## 6. UML Class Diagram (Custom Flows)

```mermaid
classDiagram
    class Storefront {
        +Search()
        +AddToCart()
        +Checkout()
    }

    class SAP_Integration {
        +createCustomer()
        +getLoyaltyPoints()
        +exportOrder()
    }

    class Razorpay_Integration {
        +createOrder()
        +verifyPayment()
    }

    class CustomerProfile {
        +String erpCustomerId
        +Boolean isLoyaltyEnrolled
        +Integer loyaltyPoints
        +Date weddingAnniversary
    }

    class Product {
        +Boolean isDYOJProduct
        +String diamondCut
        +String diamondColor
        +String diamondClarity
    }

    class Order {
        +Boolean isBuyNowOrder
        +String panCardNumber
        +Boolean otpValidated
    }

    Storefront --> SAP_Integration : Syncs Data
    Storefront --> Razorpay_Integration : Process Payment
    Storefront -- CustomerProfile : Manages
    Storefront -- Product : Displays
    Storefront -- Order : Creates

    note for SAP_Integration "SOAP / HTTP Services\nSyncs Customer & Order Data"
    note for Product "Extended with Diamond Attributes"
```

## 7. Controller & Route Reference

This section details the controllers and routes exposed by each cartridge.

### 7.1 app_custom_ckc
The core customization cartridge containing the majority of the storefront logic.

*   **Account.js**
    *   `Header` (Append): Adds custom header logic.
    *   `Show` (Append): Extends account dashboard.
    *   `CountryList` (Get): Returns list of countries.
    *   `IndividualRegister` (Get): Renders individual registration form.
    *   `CorporateRegister` (Get): Renders corporate registration form.
    *   `ResetVerifyMail` (Post): Handles password reset email verification.
    *   `VerifyOtp` (Post): Verifies OTP for account operations.
    *   `ResetPassWord` (Post): Handles password reset.
    *   `GetToken` (Get): Retrieves authentication token.
*   **ApiTester.js**
    *   `Show` (Get): Renders API tester page.
    *   `Execute` (Post): Executes API test calls.
*   **Cart.js**
    *   `MiniCartShow` (Prepend): Custom logic before showing mini cart.
    *   `Show` (Append): Extends cart page.
    *   `AddProduct` (Replace): Custom product addition logic (DYOJ, etc.).
    *   `RemoveProductLineItem` (Replace): Custom removal logic.
    *   `MyDayDiscount` (Get): Checks My Day discount eligibility.
    *   `ApplyMyDayVoucher` (Post): Applies My Day voucher.
    *   `ApplyLoyalty` (Post): Applies loyalty points.
    *   `Vouchers` (Get): Retrieves available vouchers.
    *   `AddCoupon` (Replace): Custom coupon application.
    *   `ApplyPrepaidGiftVoucher` (Post): Applies prepaid gift voucher.
    *   `GenerateOTP` (Post): Generates OTP for cart actions.
    *   `VerifyOTP` (Post): Verifies OTP for cart actions.
*   **Checkout.js**
    *   `Begin` (Replace): Completely replaces checkout entry point.
    *   `GetGuestAddressForm` (Get): Returns guest address form.
    *   `SubmitPAN` (Post): Handles PAN card submission.
    *   `ValidateGSTN` (Post): Validates GST number.
*   **CheckoutAddressServices.js**
    *   `GetShippingAddress` (Get): Retrieves shipping address.
    *   `SaveBillingAddress` (Post): Saves billing address.
*   **CheckoutShippingServices.js**
    *   `SubmitShipping` (Replace): Custom shipping submission logic.
*   **CKCService.js**
    *   `Show` (Get): Renders service page.
    *   `SubmitService` (Post): Handles service submission.
*   **COD.js**
    *   `InitiatePayment` (Post): Initiates Cash on Delivery payment.
*   **CustomPLP.js**
    *   `Show` (Get): Renders custom product listing page.
    *   `UpdateGrid` (Get): AJAX grid update.
*   **DevTools.js**
    *   `ApplyRPP` (Get): Applies Rate Protection Plan (Dev tool).
    *   `RPP` (Get): RPP debug.
    *   `Current` (Get): Shows current session info.
*   **DYOJProduct.js**
    *   `Landing` (Get): Design Your Own Jewellery landing page.
    *   `Tile` (Get): Renders DYOJ product tile.
*   **Giftwrapper.js**
    *   `Show` (Get): Renders gift wrapper options.
    *   `Savefrom` (Post): Saves gift wrapper selection.
*   **Inscription.js**
    *   `Show` (Get): Renders inscription options.
    *   `Save` (Post): Saves inscription text.
*   **Login.js**
    *   `Logout` (Prepend): Custom logout logic.
    *   `BotLoginByExternalId` (Get): Login via external bot ID.
*   **Loyalty.js**
    *   `Redeem` (Get): Redeems loyalty points.
*   **MetalRatesBanner.js**
    *   `Show` (Get): Returns current metal rates.
*   **OtpVerification.js**
    *   `CheckUser` (Post): Checks user existence via OTP.
*   **Page.js**
    *   `LanguageSelector` (Get): Renders language selector.
    *   `CurrencyUpdate` (Get): Updates session currency.
    *   `ContactUs` (Post): Handles contact form submission.
*   **PageDesigner.js**
    *   `CommerceAssets_ProductTile` (Replace): Custom product tile rendering.
*   **PickUpAtShowRoom.js**
    *   `Show` (Get): Renders pickup options.
    *   `GetSlots` (Get): Returns available time slots.
    *   `SaveSelection` (Post): Saves pickup selection.
*   **PriceRequestForm.js**
    *   `Form` (Get): Renders price request form.
    *   `Validate` (Post): Validates price request.
*   **Product.js**
    *   `AddCustomProductToBasket` (Get): Adds custom product to basket.
    *   `GetApproximateProductPrice` (Post): Calculates dynamic price.
    *   `Show` (Prepend, Append): Extends PDP.
    *   `EnquireForm` (Post): Handles product enquiry.
    *   `RequestPrice` (Post): Handles price request.
    *   `BulkOrderRequest` (Post): Handles bulk order request.
*   **RateProtection.js**
    *   `CheckPlans` (Get): Checks available RPP plans.
    *   `RedeemPlan` (Post): Redeems RPP plan.
*   **RazorpayOrder.js**
    *   `Confirm` (Append): Custom confirmation logic.
*   **ResumeUpload.js**
    *   `Handle` (Post): Handles resume file upload.
*   **Search.js**
    *   `Show` (Append, Prepend): Extends search results.
    *   `Refinebar` (Append, Prepend): Extends refinement bar.
    *   `TopCategories` (Get): Returns top categories.
*   **Serviceability.js**
    *   `Check` (Get): Checks pincode serviceability.
*   **Stores.js**
    *   `Find` (Replace): Custom store finder.
*   **Tile.js**
    *   `Show` (Append): Extends product tile.
    *   `ProductActionButtons` (Get): Renders action buttons.
*   **TryAtHome.js**
    *   `Show` (Get): Renders Try At Home page.
    *   `Submit` (Post): Submits Try At Home request.
*   **TryAtShowRoom.js**
    *   `Show` (Get): Renders Try At Showroom page.
    *   `GetTimeSlots` (Post): Returns slots.
    *   `ConfirmSelection` (Post): Confirms selection.
*   **Wishlist.js**
    *   `Show` (Append): Extends wishlist page.
    *   `AddProducts` (Post): Adds multiple products to wishlist.

### 7.2 int_razorpay
Integration cartridge for Razorpay Payment Gateway.

*   **Checkout.js**
    *   `Begin` (Prepend): Initializes Razorpay flow.
*   **Order.js**
    *   `Cancel` (Get): Cancels order.
*   **OrderConfirm.js**
    *   `Confirm` (Get): Renders order confirmation.
*   **Payment.js**
    *   `HandleCallBack` (Post): Handles Razorpay callback.
    *   `OnRazorPayPopUpDismissal` (Post): Handles popup dismissal.
*   **RazorPay.js**
    *   `InitiatePayment` (Post): Initiates payment request.
*   **RazorpayOrder.js**
    *   `Confirm` (Get): Renders confirmation.

### 7.3 bm_resource_manager
Business Manager extension for managing resources.

*   **ResourceManager.js**
    *   `Start`: Main entry point.
    *   `Edit`: Edit resource.
    *   `Publish`: Publish resources.

### 7.4 plugin_buynow
Implements "Buy Now" functionality.

*   **Cart.js**
    *   `Show` (Prepend): Intercepts cart show.
    *   `AddProduct` (Prepend): Intercepts add to cart.
*   **Checkout.js**
    *   `Begin` (Append): Extends checkout begin.
*   **CheckoutServices.js**
    *   `LoginCustomer` (Append): Extends login.
*   **Order.js**
    *   `Confirm` (Prepend): Intercepts confirmation.

### 7.5 plugin_selectivecheckout
Manages selective checkout logic.

*   **Cart.js**
    *   `Show` (Append, Prepend): Extends cart.
    *   `MovePLIsToProductlist` (Post): Moves items to product list.
    *   `RemoveProductLineItem` (Append): Extends removal.
    *   `UpdateProductlistQty` (Get): Updates quantity.

### 7.6 plugin_wishlists
Extended wishlist functionality.

*   **Account.js**
    *   `Login` (Prepend, Append): Extends login.
    *   `SubmitRegistration` (Prepend, Append): Extends registration.
*   **CheckoutServices.js**
    *   `PlaceOrder` (Append): Extends order placement.
*   **Order.js**
    *   `CreateAccount` (Prepend, Append): Extends account creation.
*   **Wishlist.js**
    *   `GetListJson` (Get): Returns wishlist as JSON.
    *   `AddProduct` (Post): Adds product to wishlist.
    *   `Search` (Get): Searches public wishlists.
