# DHL Shipping Service Integration

## Overview
This integration provides real-time shipping rate calculation from DHL API during basket calculation.

## Components

### 1. Service File
**Location:** `cartridge/scripts/services/DHLShippingService.js`

**Purpose:** Implements LocalServiceRegistry for DHL API calls

**Key Methods:**
- `createRequest()`: Constructs DHL API request with origin, destination, and package details
- `parseResponse()`: Parses DHL API response and extracts shipping rates
- `callDHLShippingService()`: Main service call wrapper

### 2. Hook Implementation
**Location:** `cartridge/scripts/hooks/cart/calculate.js`

**Hook:** `dw.order.calculateShipping`

**Functionality:**
- Loops through all shipments in the basket
- Extracts product dimensions and weight from line items
- Constructs service payload with origin and destination addresses
- Calls DHL shipping service
- Parses response and updates shipping price line items
- Recalculates basket totals

### 3. Service Configuration
**Location:** `data/common/site_template/services.xml`

**Service ID:** `int.dhl.shipping.service`

**Configuration:**
- Credential ID: `int.dhl.shipping.credential`
- Profile ID: `int.dhl.shipping.profile`
- Timeout: 30 seconds
- Circuit Breaker: Enabled (5 calls in 30 seconds)
- Communication Logging: Enabled

## Business Manager Configuration

### Service Configuration
1. Navigate to **Administration > Operations > Services**
2. Find service: `int.dhl.shipping.service`
3. Configure credentials:
   - URL: `https://api.dhl.com/shipping/v1/rates` (or appropriate DHL endpoint)
   - User ID: Your DHL API Key
   - Password: Your DHL API Secret

### Site Preferences
Create the following custom site preferences:

| Preference ID | Type | Description | Example |
|--------------|------|-------------|---------|
| `enableDHLShipping` | Boolean | Enable/disable DHL shipping | `true` |
| `dhlOriginCountry` | String | Origin country code | `IN` |
| `dhlOriginPostalCode` | String | Origin postal code | `560001` |
| `dhlOriginCity` | String | Origin city | `Bangalore` |
| `dhlAccountNumber` | String | DHL account number | `123456789` |

### Product Attributes (Optional)
For accurate shipping calculations, add these custom attributes to Product:

| Attribute ID | Type | Description |
|-------------|------|-------------|
| `weight` | Decimal | Product weight (kg) |
| `length` | Decimal | Product length (cm) |
| `width` | Decimal | Product width (cm) |
| `height` | Decimal | Product height (cm) |

### Shipping Line Item Attributes (Optional)
To store DHL response details:

| Attribute ID | Type | Description |
|-------------|------|-------------|
| `dhlServiceCode` | String | DHL service code |
| `dhlServiceName` | String | DHL service name |
| `dhlDeliveryTime` | String | Estimated delivery time |

## Data Flow

1. **Cart Calculation Trigger**
   - Customer updates cart or proceeds to checkout
   - `dw.order.calculateShipping` hook is called

2. **Package Construction**
   - Loop through shipments → product line items
   - Extract weight, dimensions, quantity from each line item
   - Build packages array

3. **Service Call**
   - Construct payload with:
     - Account number
     - Origin address (from site preferences)
     - Destination address (from shipping address)
     - Packages array
     - Ship date
   - Call DHL API via LocalServiceRegistry

4. **Response Processing**
   - Parse DHL response for rates
   - Extract first rate (or apply logic to select best rate)
   - Update shipping line item price
   - Store service details in custom attributes

5. **Basket Update**
   - Recalculate basket totals
   - Return Status.OK

## Error Handling

- **Service Disabled**: Falls back to `ShippingMgr.applyShippingCost()`
- **No Shipping Address**: Logs warning, skips shipment
- **Service Call Failure**: Logs error, continues with default shipping
- **Parse Error**: Logs error, falls back to default
- **Exception**: Catches all exceptions, falls back to default

## Logging

Logger categories:
- `DHLShippingService`: Service-level logging
- `DHLShipping.calculateShipping`: Hook-level logging

Log files:
- `customdebug-*.log`: Debug level logs
- `customerror-*.log`: Error level logs
- `service-dhl-shipping-*.log`: Service communication logs (when enabled)

## Testing

### Test Scenarios
1. **Happy Path**: Valid address, products with dimensions → DHL rates applied
2. **Fallback**: Service disabled → Standard shipping applied
3. **Invalid Address**: Missing postal code → Log warning, continue
4. **Service Error**: DHL API returns error → Log error, use default
5. **No Products**: Empty shipment → Skip shipment

### Test Commands (Business Manager)
```javascript
// Enable logging
Logger.getLogger('DHLShippingService').setLevel(Logger.DEBUG);
Logger.getLogger('DHLShipping').setLevel(Logger.DEBUG);

// Test service call
var dhlService = require('*/cartridge/scripts/services/DHLShippingService');
var result = dhlService.callDHLShippingService({
    accountNumber: '123456789',
    origin: { countryCode: 'IN', postalCode: '560001', city: 'Bangalore' },
    destination: { countryCode: 'IN', postalCode: '400001', city: 'Mumbai' },
    packages: [{ weight: 1.5, length: 10, width: 10, height: 10, quantity: 1 }]
});
```

## Customization Points

### Rate Selection Logic
Modify `exports.calculateShipping` to select different rate:
```javascript
// Example: Select cheapest rate
var cheapestRate = serviceResult.rates.reduce(function(min, rate) {
    return (rate.totalCharge < min.totalCharge) ? rate : min;
});
```

### Package Consolidation
Modify package building logic to consolidate multiple items:
```javascript
// Example: Single package for all items in shipment
var totalWeight = 0;
productLineItems.forEach(function(item) {
    totalWeight += (item.product.custom.weight || 1.0) * item.quantity;
});
packages.push({ weight: totalWeight, length: 30, width: 30, height: 30 });
```

### Multi-Service Support
Extend to support multiple carriers:
```javascript
if (shipment.shippingMethod.custom.carrierCode === 'DHL') {
    // Call DHL service
} else if (shipment.shippingMethod.custom.carrierCode === 'FEDEX') {
    // Call FedEx service
}
```

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| Shipping not updating | Hook not registered | Check `hooks.json` registration |
| Service call failing | Invalid credentials | Verify BM service configuration |
| Incorrect rates | Wrong dimensions | Check product weight/dimension attributes |
| Timeout errors | Slow API response | Increase timeout in service profile |
| Circuit breaker open | Too many failures | Check DHL API status, review error logs |

## API Documentation

Refer to DHL API documentation for:
- Endpoint URLs
- Authentication methods
- Request/response schemas
- Rate codes and service types
- Error codes

## Notes

- Service falls back gracefully to standard shipping if DHL is unavailable
- Only first rate from DHL response is used (customize as needed)
- Product dimensions default to 10x10x10 cm if not set
- Product weight defaults to 1.0 kg if not set
- Service logs are stored when communication logging is enabled
- Circuit breaker prevents excessive API calls during outages
