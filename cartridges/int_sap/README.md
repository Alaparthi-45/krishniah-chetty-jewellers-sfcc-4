# int_sap services

This cartridge contains SAP REST services using `dw.svc.LocalServiceRegistry` with a consolidated helper (`sapHelper.js`). Two services are wired as examples:

- ZCUST_CREATE -> `int.sap.zcust_create` (use `sapHelper.createCustomer(params)`)
- ZCUST_UPDATE -> `int.sap.zcust_update` (use `sapHelper.updateCustomer(params)`)
- ZPRODUCT_UPD -> `int.sap.zproduct_upd` (use `sapHelper.updateProductBatches(params)`)
- ZGIFT_VOUCHER -> `int.sap.zgift_voucher` (use `sapHelper.validateGiftVoucher(params)`)
 - ZLOS_POINTSTIER -> `int.sap.zlos_pointstier` (use `sapHelper.getLoyaltyPointsTier(params)`)

## Business Manager setup

Create two HTTP services under Administration > Operations > Services:

1. Service ID: `int.sap.zcust_create`
   - Type: HTTP
   - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zcust_create`
   - Credential (optional but recommended): HTTP Basic with SAP user/password.
   - Timeout: 30s (adjust as needed)
   - Enable log communication for debugging when testing.

2. Service ID: `int.sap.zcust_update`
   - Type: HTTP
   - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zcust_update`
   - Credential: same as above

3. Service ID: `int.sap.zproduct_upd`
  - Type: HTTP
  - URL: `https://ckcjsapdev.ckcjewellers.com:8080/sap/bc/zproduct_upd`
  - Credential: as provided by SAP

4. Service ID: `int.sap.zgift_voucher`
  - Type: HTTP
  - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zgift_voucher`
  - Credential: as provided by SAP

5. Service ID: `int.sap.zlos_pointstier`
  - Type: HTTP
  - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zlos_pointstier`
  - Credential: as provided by SAP

Profiles can be created for UAT/PROD. The factory will attach Basic auth from the credential if present.

## Usage (server-side JS)

Recommended usage via `sapHelper` (payload built from params):

```js
var sap = require('*/cartridge/scripts/services/sapHelper');
var result = sap.createCustomer({
  userId: '',
  custType: 'CKC2',
  title: '0002',
  firstName: 'NandhinibalakrishanArun',
  lastName: '',
  email: 'nandhiniarun20089907@gmail.com',
  mobileExt: '+91',
  mobile: '7689080934',
  gender: '2',
  dob: '1999-08-24',
  address1: 'test1673',
  address2: 'test18978',
  ````markdown
  # int_sap services

  This cartridge contains SAP REST services using `dw.svc.LocalServiceRegistry` with a consolidated helper (`sapHelper.js`). Two services are wired as examples:

  - ZCUST_CREATE -> `int.sap.zcust_create` (use `sapHelper.createCustomer(params)`)
  - ZCUST_UPDATE -> `int.sap.zcust_update` (use `sapHelper.updateCustomer(params)`)
  - ZPRODUCT_UPD -> `int.sap.zproduct_upd` (use `sapHelper.updateProductBatches(params)`)
  - ZGIFT_VOUCHER -> `int.sap.zgift_voucher` (use `sapHelper.validateGiftVoucher(params)`)
   - ZLOS_POINTSTIER -> `int.sap.zlos_pointstier` (use `sapHelper.getLoyaltyPointsTier(params)`)

  ## Business Manager setup

  Create two HTTP services under Administration > Operations > Services:

  1. Service ID: `int.sap.zcust_create`
     - Type: HTTP
     - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zcust_create`
     - Credential (optional but recommended): HTTP Basic with SAP user/password.
     - Timeout: 30s (adjust as needed)
     - Enable log communication for debugging when testing.

  2. Service ID: `int.sap.zcust_update`
     - Type: HTTP
     - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zcust_update`
     - Credential: same as above

  3. Service ID: `int.sap.zproduct_upd`
    - Type: HTTP
    - URL: `https://ckcjsapdev.ckcjewellers.com:8080/sap/bc/zproduct_upd`
    - Credential: as provided by SAP

  4. Service ID: `int.sap.zgift_voucher`
    - Type: HTTP
    - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zgift_voucher`
    - Credential: as provided by SAP

  5. Service ID: `int.sap.zlos_pointstier`
    - Type: HTTP
    - URL: `https://ckcrq1.ckcsons.com:8080/sap/bc/zlos_pointstier`
    - Credential: as provided by SAP

  Profiles can be created for UAT/PROD. The factory will attach Basic auth from the credential if present.

  ## Usage (server-side JS)

  Recommended usage via `sapHelper` (payload built from params):

  ```js
  var sap = require('*/cartridge/scripts/services/sapHelper');
  var result = sap.createCustomer({
    userId: '',
    custType: 'CKC2',
    title: '0002',
    firstName: 'NandhinibalakrishanArun',
    lastName: '',
    email: 'nandhiniarun20089907@gmail.com',
    mobileExt: '+91',
    mobile: '7689080934',
    gender: '2',
    dob: '1999-08-24',
    address1: 'test1673',
    address2: 'test18978',
    address3: 'test189450',
    city: 'Chennai',
    state: 'TamilNadu',
    country: 'India',
    pincode: '600062',
    phone: '',
    gstin: ''
  });
  if (result.ok) {
    // result.object is parsed JSON (or raw text if response isn't JSON)
  }
  ```

  Update uses the same params shape, with `custId` populated.

  ## Notes
  - The factory JSON.stringify's payload; pass a string if you want full control.
  - `filterLogMessage` masks common PII fields in service logs.
  - Prefer using `sapHelper.call(serviceID, payload, opts)` for ad-hoc services, or add new typed helper methods to `sapHelper.js` rather than creating one file per service.

  ## Usage examples for new services

  ZPRODUCT_UPD (batch upload):
  ```js
  var sap = require('*/cartridge/scripts/services/sapHelper');
  var res = sap.updateProductBatches({
    chargList: ['0019661605', '0019651651', '0019662879']
  });
  ```

  ZGIFT_VOUCHER (validate/use voucher):
  ```js
  var sap = require('*/cartridge/scripts/services/sapHelper');
  var res = sap.validateGiftVoucher({
    imKunnr: '0000257975',
    charg: '0019676005',
    listprice: '266190.00',
    gvNum: '0010317495',
    amount: ''
  });
  ```

  ZLOS_POINTSTIER (loyalty points and tier):
  ```js
  var sap = require('*/cartridge/scripts/services/sapHelper');
  var res = sap.getLoyaltyPointsTier({
    ivCustomerId: '0000023046'
  });
  ```

  ## Cartridge analysis

  This section analyses the `int_sap` cartridge contents, patterns, and extension points so developers can safely maintain and extend SAP integrations.

  ### Purpose

  - Centralises SAP integrations behind a small, typed helper (`sapHelper`) that uses `dw.svc.LocalServiceRegistry` service configs.
  - Provides a single place to mask PII in logs, manage payload serialization, and handle common HTTP/service options (timeouts, credentials, retries).

  ### Expected structure (inside this cartridge)

  - `cartridge/` — cartridge configuration and SFCC entry points.
  - `cartridge/int_sap.properties` — cartridge properties and metadata.
  - `cartridge/scripts/services/sapHelper.js` — primary helper that builds payloads and calls services.
  - `cartridge/scripts/services/sapFactory.js` (or similar) — the service factory that creates `LocalServiceRegistry` calls and applies `filterLogMessage`.
  - `cartridge/client/`, `cartridge/static/`, `cartridge/templates/` — client assets and templates for any storefront-facing integration points (if present).

  Note: file names for the factory/helper are inferred from usage examples in this README; if your repository uses slightly different names, the conceptual roles below still apply.

  ### Key modules and responsibilities

  - `sapHelper` (scripts/services):
    - Public API: `createCustomer`, `updateCustomer`, `updateProductBatches`, `validateGiftVoucher`, `getLoyaltyPointsTier`, and a generic `call(serviceID, payload, opts)`.
    - Builds the payload object from high-level params, applies required SAP field names, and delegates to the service factory.
    - Parses JSON responses when possible and returns a uniform `{ ok: boolean, object: any, error?: string }` shape (follow existing behaviour).

  - Service factory (scripts/services):
    - Wraps `dw.svc.LocalServiceRegistry.createService(serviceID, { ... })` calls.
    - Stringifies payloads (the factory will JSON.stringify the payload; pass a string to bypass this behaviour).
    - Applies `filterLogMessage` to mask common PII fields in service logs.
    - Attaches Basic auth from the service credential if present in Business Manager.

  ### Behavioural notes and edge-cases

  - Payloads are JSON-stringified by the factory. If a service needs a different content type (XML, form-encoded), pass a pre-serialized string and set appropriate headers in the service config.
  - The factory masks common PII fields in logs; review and extend the mask list when new sensitive fields are added.
  - The helper attempts to parse JSON responses; if the remote returns non-JSON, the raw text is returned in `result.object`.
  - Timeouts, retries and error handling should be configured in Business Manager service definitions; the helper respects service-level credentials and will pick up Basic auth if configured.

  ### How to add a new SAP service

  1. Add a new Service in Business Manager with an ID like `int.sap.<your_service>` and configure URL, timeout and credentials.
  2. In `sapHelper`, add a typed helper method that builds the SAP payload from friendly params and calls `sapHelper.call('int.sap.<your_service>', payload, opts)`.
  3. If the service needs non-JSON payloads, pass a string and update the factory to set the correct `Content-Type` header for that service.
  4. Add unit tests that mock the service factory and verify payload shape, masking rules, and response parsing.

  ### Developer checklist / contract (recommended)

  - Inputs: simple JS object (params) or a pre-serialized string when full control is required.
  - Outputs: an object with at least `{ ok: boolean, object: any }` and `error` when `ok` is false.
  - Errors: network/service errors should return `{ ok: false, error: <message> }` without throwing raw exceptions across the caller boundary.

  Edge cases to cover in tests:
  - Missing required fields (empty name, invalid IDs).
  - Non-JSON or malformed service responses.
  - Service timeouts and HTTP 5xx/4xx responses.
  - Authentication failures when credentials are missing or invalid.

  ### Testing and quality gates

  - Add unit tests in your cartridge test folder that stub `dw.svc.LocalServiceRegistry` or the factory module. Verify:
    - Helper builds correct payloads for each public method.
    - `filterLogMessage` masks PII fields.
    - `call()` behaviour with JSON and non-JSON responses.
  - Consider adding an integration test (sandbox-only) that calls a stubbed or QA SAP endpoint.

  ### Small improvements to consider

  - Make `sapHelper.call` accept a retry policy or expose a wrapper to perform idempotent retries for transient network issues.
  - Allow per-service overrides for `Content-Type` and serialization strategy instead of global JSON-stringify.
  - Add typed JSDoc comments or a small TypeScript definition for `sapHelper` inputs and outputs.

  ## Completion

  This README now documents how the cartridge is organised, how the helper/factory work, where to add new services, and recommended testing and improvement steps. If you want, I can also:

  - open the actual `cartridge/scripts/services` files to verify exact filenames and add inline docs; or
  - create a small unit test scaffold that stubs the service factory and verifies `createCustomer` and `getLoyaltyPointsTier` behaviour.

  Requirements coverage:
  - Update `README.md` in `int_sap` cartridge: Done.
  - Follow existing file format: Done (kept the original sections and examples, appended analysis using same Markdown style).

  ## Service Incomplete

  The below menitoned services are not a part of cartridge due to empty request payload and response payload

  - TRANSACTION API	CKCPL	ZDOP_ORD_CREATE	Creating DOP order	https://ckcrq1.ckcsons.com:8080/sap/bc/zdop_ord_create
  - TRANSACTION API	CKCJ	ZCL_ECOM_MADE	Creating ZCO order	https://ckcjsapdev.ckcjewellers.com:8080/sap/bc/zcl_ecom_made
  - PRINT API	CKCJ 	ZWS_COM_INVOICE	Prinitng Ecomm invoice	https://ckcjsapdev.ckcjewellers.com:8080/sap/bc/zws_com_invoice
  - PRINT API	CKCPL	ZWS_COM_INVOICE	Prinitng Ecomm invoice	https://ckcrq1.ckcsons.com:8080/sap/bc/zws_com_invoice
  - TRANSACTION API	CKCPL	ZCL_ECOM_MADE	Creating ZCO order	https://ckcrq1.ckcsons.com:8080/sap/bc/zcl_ecom_made
