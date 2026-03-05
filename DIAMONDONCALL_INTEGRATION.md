# DiamondOnCall Integration

This document describes the DiamondOnCall API integration for displaying lab-grown diamond products from an external feed.

## Overview

The DiamondOnCall integration allows rendering Product Detail Pages (PDP) for lab-grown diamonds sourced from an external API, without requiring the products to exist in the SFCC catalog.

## Architecture

### Components

1. **Service Layer** (`DiamondOnCallService.js`)
   - Handles authentication and diamond detail API calls
   - Two services: Auth and Detail
   - Bearer token-based authentication

2. **Helper Layer** (`diamondOnCallHelper.js`)
   - Transforms API response to SFCC product model
   - Generates product names, descriptions, SEO data
   - Creates breadcrumbs and pricing information

3. **Controller** (`Product.js`)
   - `ShowDiamond` route: Renders diamond PDP
   - `AddDiamondToCart` route: Adds diamond to cart (placeholder)

4. **Template** (`diamondProductDetail.isml`)
   - Custom PDP template for diamond products
   - Displays specifications, images, video, certificate info

## API Endpoints

### Authentication
- **URL**: `https://api.testrun3.diamondsoncall.com/TESTMODE/testAPILogin`
- **Method**: POST
- **Request Body**:
  ```json
  {
    "apikey": "9c0730c475df4862c0062db91327a697"
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "token": "bearer_token_here"
  }
  ```

### Diamond Detail
- **URL**: `https://api.testrun3.diamondsoncall.com/feed/diamonddetail`
- **Method**: POST
- **Headers**: `Authorization: Bearer {token}`
- **Request Body**:
  ```json
  {
    "stock_id": 7105440
  }
  ```
- **Response**: Diamond specifications (see sample below)

## Configuration

### 1. Service Configuration (`services.xml`)

```xml
<service-credential service-credential-id="int.diamondoncall.credential">
    <url>https://api.testrun3.diamondsoncall.com</url>
    <custom-attributes>
        <custom-attribute attribute-id="apiKey">9c0730c475df4862c0062db91327a697</custom-attribute>
    </custom-attributes>
</service-credential>

<service service-id="int.diamondoncall.auth">
    <service-type>HTTP</service-type>
    <enabled>true</enabled>
    <credential-id>int.diamondoncall.credential</credential-id>
</service>

<service service-id="int.diamondoncall.detail">
    <service-type>HTTP</service-type>
    <enabled>true</enabled>
    <credential-id>int.diamondoncall.credential</credential-id>
</service>
```

### 2. Site Preference

**Business Manager > Merchant Tools > Site Preferences > Custom Preferences > DiamondOnCall Integration**

- `diamondOnCallAPIKey`: API key for authentication (default: `9c0730c475df4862c0062db91327a697`)

## Usage

### Display Diamond PDP

Access the diamond product page using the stock ID:

```
https://your-site.com/Product-ShowDiamond?stockId=7105440
```

### URL Parameters

- `stockId` (required): DiamondOnCall stock ID number

### Product Data Mapping

The API response is transformed to SFCC product model:

| API Field | Product Model | Description |
|-----------|---------------|-------------|
| `STOCK_ID` | `id` | Prefixed with "DOC-" |
| `SHAPE` | `diamondSpecs.shape` | Diamond shape |
| `CARAT` | `diamondSpecs.carat` | Carat weight |
| `FANCY_COLOR` | `diamondSpecs.color` | Color grade |
| `CLARITY` | `diamondSpecs.clarity` | Clarity grade |
| `TOTAL_PRICE` | `price.sales.value` | Total price |
| `PRICE_PER_CTS` | `pricePerCarat.value` | Price per carat |
| `IMAGE` | `images.large[0].url` | Product image |
| `VIDEO` | `video.url` | 360° view video |
| `CERTIFICATE_LINK` | `diamondSpecs.certificateLink` | Lab certificate |

## Sample API Response

```json
{
    "success": true,
    "data": {
        "STOCK_ID": 7105440,
        "Shipping_Days": 7,
        "SHAPE": "PEAR",
        "CARAT": 0.33,
        "CLARITY": "VS2",
        "CUT": "",
        "POLISH": "VG",
        "SYMMETRY": "VG",
        "FLUORESCENCE": "NON",
        "LAB": "IGI",
        "CERTIFICATE_LINK": "https://www.igi.org/verify-your-report/?r=LG600381082",
        "WIDTH": 3.86,
        "LENGTH": 6.49,
        "DEPTH": 2.33,
        "DEPTH_PER": 60.4,
        "TABLE_PER": 63,
        "CERTIFICATE_NO": "600381082",
        "PRICE_PER_CTS": 58723,
        "TOTAL_PRICE": 19379,
        "TREATMENT": "Treated",
        "COUNTRY": "INDIA",
        "CURRENCY": "INR",
        "IMAGE": "https://s3.us-east-2.amazonaws.com/docstone/644482581.jpg",
        "VIDEO": "https://dia360.cloud/videoplayerdoc360/NjAwMzgxMDgy/MzU5",
        "FANCY_INTENSITY": "FANCY VIVID",
        "FANCY_COLOR": "YELLOW",
        "Growth_Type": "CVD"
    }
}
```

## Template Features

The `diamondProductDetail.isml` template includes:

- **Product Images**: Main product image display
- **360° Video**: Embedded iframe for diamond rotation view
- **Key Specifications**: Grid display of critical diamond attributes
- **Certificate Info**: Lab certification details with link
- **Detailed Specs**: Comprehensive table of all measurements
- **Add to Cart**: Button to add diamond to basket
- **Breadcrumbs**: Navigation trail
- **SEO**: Page title, description, keywords

## Error Handling

### Invalid Stock ID
- Validates stock ID format (numeric)
- Redirects to homepage if invalid

### Authentication Failure
- Displays error page: "Unable to authenticate with diamond service"

### Diamond Not Found
- Displays error page: "Diamond not found"

## Isolation from Catalog Products

This integration is completely isolated from standard SFCC catalog products:

1. **Separate Route**: Uses `Product-ShowDiamond` instead of `Product-Show`
2. **Virtual Products**: Products flagged as `isVirtual: true` and `isDiamondOnCall: true`
3. **No Catalog Impact**: Does not query or modify SFCC product catalog
4. **Custom Template**: Uses dedicated `diamondProductDetail.isml` template
5. **Unique Product IDs**: All diamond products prefixed with "DOC-"

## Future Enhancements

### Cart Integration
The `AddDiamondToCart` route is currently a placeholder. To fully implement:

1. Create a placeholder product in SFCC catalog for DiamondOnCall items
2. Or use custom line items with all diamond data stored in custom attributes
3. Store stock ID, specs, and pricing in basket custom attributes
4. Handle checkout and order placement with external system integration

### Search Integration
- Index DiamondOnCall products for search
- Create feed job to import diamonds to catalog
- Enable filtering by shape, carat, color, clarity

### Wishlist Support
- Store stock IDs in customer wishlist
- Re-fetch current pricing when displaying wishlist

## Logging

All service calls are logged with prefix:
- Auth: `diamondoncall-auth`
- Detail: `diamondoncall-detail`

Enable communication logs in Business Manager for debugging.

## Testing

### Test Stock IDs
- Use stock ID `7105440` for testing
- Verify authentication token generation
- Check API response transformation
- Test error scenarios (invalid stock ID, API failures)

### Test URLs
```
# Valid diamond
/Product-ShowDiamond?stockId=7105440

# Invalid stock ID (should redirect to home)
/Product-ShowDiamond?stockId=invalid
/Product-ShowDiamond

# Test authentication
/Product-ShowDiamond?stockId=99999999
```

## Troubleshooting

### Issue: Authentication Failed
- Verify API key in site preferences
- Check service configuration in Business Manager
- Review service credentials URL
- Check communication logs

### Issue: Diamond Not Found
- Verify stock ID is valid
- Check API response in logs
- Confirm token is being passed to detail endpoint

### Issue: Template Rendering Issues
- Verify template exists in correct path
- Check ISML syntax
- Review viewData being passed to template
- Check JavaScript console for client-side errors

## Files Modified/Created

### Created Files
- `cartridges/app_custom_ckc/cartridge/scripts/services/DiamondOnCallService.js`
- `cartridges/app_custom_ckc/cartridge/scripts/helpers/diamondOnCallHelper.js`
- `cartridges/app_custom_ckc/cartridge/templates/default/product/diamondProductDetail.isml`

### Modified Files
- `cartridges/app_custom_ckc/cartridge/controllers/Product.js` (added ShowDiamond and AddDiamondToCart routes)
- `data/common/site_template/services.xml` (added service configurations)
- `data/common/site_template/meta/system-objecttype-extensions.xml` (added site preference)

## Security Considerations

- API key stored in site preferences (configurable per site)
- Bearer token refreshed on each request (not cached)
- Service calls timeout after 30 seconds
- Circuit breaker enabled (5 failures in 30 seconds)
- Input validation on stock ID parameter
- XSS protection via ISML encoding

## Performance

- API calls made synchronously during page render
- Consider caching diamond data if performance issues arise
- Token generation adds ~1-2 seconds per request
- Consider token caching with expiration for production

---

**Version**: 1.0  
**Last Updated**: December 4, 2025  
**Contact**: Development Team