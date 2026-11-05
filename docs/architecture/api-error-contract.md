# API Error Contract

The backend should return a single normalized error envelope so the Angular app can map errors to form fields and alerts consistently.

## Error envelope

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Restaurant not found",
    "details": {}
  },
  "requestId": "req-123"
}
```

## Common codes

- `VALIDATION_ERROR`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`
- `CONFLICT`
- `BUSINESS_RULE_VIOLATION`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

## Validation format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": {
      "name": ["Name is required"],
      "email": ["Invalid email"]
    }
  }
}
```

## Frontend expectation

The Angular client should be able to surface the top-level message, correlate the request by `requestId`, and map field errors back into form controls without requiring resource-specific exception handling.