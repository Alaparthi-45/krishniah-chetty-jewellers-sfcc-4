# SAP service helper usage

Prefer using `sapHelper.js` to avoid one file per service.

Examples:

```js
var sap = require('*/cartridge/scripts/services/sapHelper');

// Create customer
var createRes = sap.createCustomer({ /* vendor JSON */ });
if (createRes.ok) {
  // handle createRes.object
}

// Update customer
var updateRes = sap.updateCustomer({ /* vendor JSON */ });

// Generic call
var res = sap.call('int.sap.some_service', { foo: 'bar' }, { method: 'POST' });
```
