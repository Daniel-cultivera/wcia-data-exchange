# WCIA Data Exchange API Specification

## Overview

The WCIA Data Exchange API specification defines standardized endpoints for cannabis industry data interoperability, focusing on transfer manifests and lab results. This specification can be implemented in any programming language as long as the implementation follows the contracts and schemas defined herein.

## Implementation Notes

- **Reference Implementation**: The provided Node.js source code serves as an example implementation, though it is production-ready
- **Language Agnostic**: This specification can be implemented in any programming language (Python, Java, C#, Go, etc.)
- **File Storage**: The reference implementation saves received files to a data folder with the expectation that file watchers or data pipelines will import the received files into the integrator system's licensee database
- **Data Processing**: Implementations should provide mechanisms for processing received data files according to their specific database and business logic requirements

## Base URL

- HTTP: `http://your-domain:3000`
- HTTPS: `https://your-domain:3000`

## Authentication

All protected endpoints require Bearer token authentication:

```
Authorization: Bearer {api-key}
```

## Content Type

All requests must use JSON content type:

```
Content-Type: application/json
```

## Rate Limiting

- **Limit**: 100 requests per 15-minute window
- **Response**: HTTP 429 when exceeded
- **Headers**: Rate limit info included in responses

## Endpoints

### Health Checks

#### GET /ping

Basic connectivity test - no authentication required.

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```

#### GET /health

Public health status - no authentication required.

**Response:**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "uptime": 3600.5
}
```

#### GET /api/v1/health

Authenticated health check with detailed information.

**Headers Required:**
- `Authorization: Bearer {api-key}`

**Response:**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "uptime": 3600.5,
  "authenticated": true,
  "apiKey": "producer-abc",
  "permissions": ["transfers", "lab-results"],
  "custodyGapSupported": true
}
```

### Transfer Manifests

#### POST /api/v1/transfers/manifest

Submit a cannabis transfer manifest using the WCIA v2.1.0 schema format.

**Headers Required:**
- `Authorization: Bearer {api-key}`
- `Content-Type: application/json`

**Permissions Required:** `transfers`

**Schema Reference:** [WCIA Transfer Data Schema v2.1.0](https://github.com/conflabs/wcia-transfer-data-schema/tree/main/v2.1.0)

**Request Body (WCIA v2.1.0 Format):**
```json
{
  "document_name": "Transfer Manifest",
  "document_schema_version": "2.1.0",
  "document_origin": "Producer System",
  "from_license_number": "LICENSE-123",
  "from_license_name": "Blue Dream Farms LLC",
  "to_license_number": "LICENSE-456",
  "to_license_name": "Green Retail Store",
  "to_license_type": "retailer",
  "transporter_name": "Cannabis Transport Co",
  "transporter_license": "TRANSPORT-789",
  "manifest_type": "delivery",
  "created_at": "2024-01-01T09:00:00.000Z",
  "updated_at": "2024-01-01T09:30:00.000Z",
  "transferred_at": "2024-01-01T10:00:00.000Z",
  "integrator_data": "MANIFEST-2024-001",
  "transfer_id": "TXN-2024-001",
  "est_departed_at": "2024-01-01T10:00:00.000Z",
  "est_arrival_at": "2024-01-01T12:00:00.000Z",
  "route": "Highway 99 to I-5 South",
  "inventory_transfer_items": [

  ]
}
```

**Required Fields (WCIA v2.1.0):**
- `document_name` (string): Document name
- `document_schema_version` (string): Schema version (should be "2.1.0")
- `from_license_number` (string): Source facility license number
- `to_license_number` (string): Destination facility license number
- `transfer_id` (string): Unique transfer identifier
- `inventory_transfer_items` (array): Non-empty array of transfer items


**Response Success (200):**
```json
{
  "success": true,
  "message": "Transfer manifest received successfully",
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "transfer_id": "TXN-2024-001",
  "integrator_name": "receiver-integrator",
  "note": "Document received but not yet imported by receiving licensee"
}
```

### Lab Results

#### POST /api/v1/lab-results

Submit lab testing results using the WCIA v2.2.0 schema format.

**Headers Required:**
- `Authorization: Bearer {api-key}`
- `Content-Type: application/json`

**Permissions Required:** `lab-results`

**Schema Reference:** [WCIA Lab Result Schema v2.2.0](https://github.com/conflabs/wcia-lab-result-schema/tree/main/v2.2.0)

**Request Body (WCIA v2.2.0 Format):**
```json
{
  "document_name": "string",
  "document_schema_version": "2.2.0",
  "document_origin": "string",
  "lab_name": "Cannabis Testing Labs Inc",
  "lab_ubi_license": "LAB-UBI-123",
  "lab_ccrs_license": "LAB-CCRS-456",
  "labresult_id": "LAB-2024-001",
  "sample": {
    "id": "SAMPLE-456",
    "sample_source_id": "SOURCE-123"
  },
  "coa": "COA-2024-001",
  "release_date": "2024-01-01",
  "amended_date": "2024-01-04",
  "expire_date": "2025-01-04",
  "status": "final",
  "is_medical": false,
  "metric_list": []
  ,
  "meta": {
    "additional_info": "Any additional metadata"
  }
}
```

**Required Fields (WCIA v2.2.0):**
- `document_name` (string): Document name
- `document_schema_version` (string): Schema version (should be "2.2.0")
- `lab_name` (string): Laboratory name
- `labresult_id` (string): Unique lab result identifier
- `sample` (object): Sample information with id and sample_source_id
- `metric_list` (array): Array of test results



**Response Success (200):**
```json
{
  "success": true,
  "message": "Lab results received successfully",
  "id": "550e8400-e29b-41d4-a716-446655440001",
  "labresult_id": "LAB-2024-001",
  "integrator_name": "receiver-integrator",
  "note": "Document received but not yet imported by receiving licensee"
}
```

### Compliance Notifications

#### POST /api/v1/compliance/custody-gap

Submit a custody gap notification when cannabis items are received by a system but haven't been reported to CCRS yet, creating compliance issues.

**Headers Required:**
- `Authorization: Bearer {api-key}`
- `Content-Type: application/json`

**Use Case:**
When cannabis businesses receive items through the WCIA data exchange that move faster than CCRS reporting, this endpoint allows the receiving party to notify the sender that specific items are not found in the state tracking system and need to be reported.

**Request Body:**
```json
{
  "requestingLicense": "WA-RETAIL-123",
  "targetLicense": "WA-PRODUCER-456",
  "urgency": "HIGH",
  "items": [
    {
      "type": "INVENTORY",
      "identifier": "INV-2025-001234"
    },
    {
      "type": "PLANT",
      "identifier": "PLANT-2025-005678"
    }
  ],
  "timestamp": "2025-08-14T10:30:00Z"
}
```

**Required Fields:**
- `requestingLicense` (string): License number of the business requesting the gap be filled
- `targetLicense` (string): License number of the business that needs to report the items
- `urgency` (enum): Priority level - "HIGH", "MEDIUM", or "LOW"
- `items` (array): Non-empty array of items that need to be reported
  - `type` (enum): Either "INVENTORY" or "PLANT"
  - `identifier` (string): Unique identifier for the item in question
- `timestamp` (string): ISO 8601 timestamp when the gap was detected

**Response Success (200):**
```json
{
  "status": "success",
  "messageId": "550e8400-e29b-41d4-a716-446655440003",
  "timestamp": "2025-08-14T10:30:00Z",
  "acknowledged": true,
  "summary": {
    "totalItems": 2,
    "inventoryCount": 1,
    "plantCount": 1
  }
}
```

### URL-Based Document Submission

#### POST /api/v1/transfers/manifest-url

Submit a cannabis transfer manifest via URL reference for large documents.

**Headers Required:**
- `Authorization: Bearer {api-key}`
- `Content-Type: application/json`

**Permissions Required:** `transfers`

**Request Body:**
```json
{
  "url": "https://sender-system.example.com/documents/transfer-manifest-001.json"
}
```

**Required Fields:**
- `url` (string): Publicly accessible URL to WCIA v2.1.0 compliant transfer manifest

**URL Requirements:**
- Must be accessible without authentication
- Must return valid JSON with Content-Type: application/json
- Must contain WCIA v2.1.0 compliant transfer manifest
- URL must be HTTPS for production environments
- Response timeout: 30 seconds

**Response Success (200):**
```json
{
  "success": true,
  "message": "Transfer manifest URL received and processed successfully",
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "transfer_id": "TXN-2024-001",
  "integrator_name": "receiver-integrator",
  "note": "Document received but not yet imported by receiving licensee"
}
```

#### POST /api/v1/lab-results-url

Submit lab testing results via URL reference for large documents.

**Headers Required:**
- `Authorization: Bearer {api-key}`
- `Content-Type: application/json`

**Permissions Required:** `lab-results`

**Request Body:**
```json
{
  "url": "https://lab-system.example.com/results/lab-result-001.json"
}
```

**Required Fields:**
- `url` (string): Publicly accessible URL to WCIA v2.2.0 compliant lab results

**Response Success (200):**
```json
{
  "success": true,
  "message": "Lab results URL received and processed successfully",
  "id": "550e8400-e29b-41d4-a716-446655440001",
  "labresult_id": "LAB-2024-001",
  "integrator_name": "receiver-integrator",
  "note": "Document received but not yet imported by receiving licensee"
}
```

### Acknowledgment Endpoint

#### POST /api/v1/ack

Send acknowledgment of successful or failed document import to the sending integrator.

**Headers Required:**
- `Authorization: Bearer {api-key}`
- `Content-Type: application/json`

**Request Body:**
```json
{
  "transaction_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "success",
  "message": "Transfer manifest imported successfully into LICENSE-456 system",
  "details": {
    "imported_at": "2024-01-01T15:30:00.000Z",
    "imported_by": "user@example.com",
    "license_number": "LICENSE-456",
    "items_imported": 8
  }
}
```

**Required Fields:**
- `transaction_id` (string): The transaction ID from the original submission response
- `status` (enum): Either "success" or "failure"
- `message` (string): Human-readable description of the result

**Optional Fields:**
- `details` (object): Additional information about the import process
- `error_code` (string): System error code for failed imports
- `retry_possible` (boolean): Whether the sender can retry this transaction

**Response Success (200):**
```json
{
  "success": true,
  "message": "ACK received successfully",
  "id": "550e8400-e29b-41d4-a716-446655440002",
  "transaction_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "success",
  "integrator_name": "sender-integrator"
}
```

**Example Failure ACK:**
```json
{
  "transaction_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "failure",
  "message": "Transfer manifest rejected: receiving license not under our custody",
  "error_code": "INVALID_RECEIVER_LICENSE",
  "retry_possible": false,
  "details": {
    "rejected_at": "2024-01-01T15:30:00.000Z",
    "license_number": "LICENSE-789",
    "reason": "License not managed by this integrator"
  }
}
```

## Error Responses

### Authentication Errors

**401 Unauthorized:**
```json
{
  "error": "Missing or invalid Authorization header"
}
```

```json
{
  "error": "Invalid API key"
}
```

**403 Forbidden:**
```json
{
  "error": "Insufficient permissions for transfers"
}
```

### Validation Errors

**400 Bad Request:**
```json
{
  "error": "Missing required field: manifestId"
}
```

```json
{
  "error": "Items must be a non-empty array"
}
```

### Rate Limiting

**429 Too Many Requests:**
```json
{
  "error": "Too many requests, please try again later"
}
```

### Server Errors

**500 Internal Server Error:**
```json
{
  "error": "Internal server error"
}
```

**404 Not Found:**
```json
{
  "error": "Endpoint not found"
}
```

## Data Storage and Integration

The specification defines a file-based data exchange pattern. Implementations should store received data in organized file structures for subsequent processing by file watchers, data pipelines, or batch import processes.

### File Storage Structure

Files are stored using a standardized naming convention that includes integrator identification:

**File Naming Convention:**
`yyyyMMDD_HHMMSS_<sender_integrator_name>_<data_type>_<sequence>_wcia.json`

**Transfer Manifests (WCIA v2.1.0):**
- Path: `data/transfers/{YYYY-MM-DD}/`
- File: `20240101_143022_sender-integrator_transfer_0001_wcia.json`
- Enhanced with: `receivedAt`, `receivedFrom`, `integrator_name`, `id`

**Lab Results (WCIA v2.2.0):**
- Path: `data/lab-results/{YYYY-MM-DD}/`
- File: `20240101_143022_sender-integrator_lab_result_0001_wcia.json`
- Enhanced with: `receivedAt`, `receivedFrom`, `integrator_name`, `id`

**Acknowledgments:**
- Path: `data/acks/{YYYY-MM-DD}/`
- File: `20240101_153000_receiver-integrator_ack_0001_wcia.json`
- Enhanced with: `ackReceivedAt`, `ackFrom`, `integrator_name`, `id`

**Custody Gap Notifications:**
- Path: `data/custody-gaps/{YYYY-MM-DD}/`
- File: `gap-{messageId}.json`
- Enhanced with: `receivedAt`, `receivedFrom`, `integrator_name`, `messageId`

**File Name Components:**
- `yyyyMMDD`: Date in YYYYMMDD format
- `HHMMSS`: Time in HHMMSS format (24-hour)
- `sender_integrator_name`: Name from API key mapping
- `data_type`: Either "transfer", "lab_result", or "ack"
- `sequence`: 4-digit random sequence number (0001-9999)
- `wcia.json`: Standard WCIA file extension

### Integration Patterns

**File Watcher Integration:**
- Monitor data directories for new files
- Process files as they arrive
- Import data into licensee database/system
- Archive or move processed files

**Batch Processing:**
- Scheduled import jobs
- Bulk processing of accumulated files
- Error handling and retry logic
- Data validation before database import

**Database Integration:**
- Parse JSON files according to schema
- Transform data to match internal database schema
- Handle duplicate detection and resolution
- Maintain audit trails and data lineage

## Audit Logging

All API requests are logged to:
- Path: `data/logs/{YYYY-MM-DD}.log`
- Format: JSON lines with timestamp, endpoint, method, IP, user agent, API key name, status, and message

## Security Considerations

1. **API Keys**: Store securely, rotate regularly
2. **SSL/TLS**: Use HTTPS in production
3. **Network**: Restrict access via firewall rules
4. **Data**: Implement backup strategies for stored data
5. **Monitoring**: Monitor logs for suspicious activity

## Schema Compliance

### WCIA Lab Result Schema v2.2.0
- All lab result submissions must conform to the [WCIA v2.2.0 schema](https://github.com/conflabs/wcia-lab-result-schema/tree/main/v2.2.0)
- Implementations should validate incoming lab results against this schema
- The schema ensures standardization across different laboratory systems

### WCIA Transfer Data Schema v2.1.0
- All transfer manifest submissions must conform to the [WCIA v2.1.0 schema](https://github.com/conflabs/wcia-transfer-data-schema/tree/main/v2.1.0)
- Implementations should validate incoming transfer manifests against this schema
- The schema ensures standardization across different tracking systems
- Comprehensive inventory transfer item tracking with lab result integration

## Implementation Requirements

### API Contract Compliance
- All implementations must support the defined HTTP endpoints
- Response formats must match the specified JSON structures
- Error codes and messages should follow the defined patterns
- Authentication mechanisms must be compatible with Bearer token format

### Data Processing
- File-based storage pattern enables flexible integration approaches
- Implementations should handle concurrent file writes safely
- Error handling should prevent data loss during processing
- Audit logging provides traceability for compliance requirements

### Security Standards
- HTTPS/TLS encryption for production deployments
- API key management and rotation capabilities
- Rate limiting to prevent abuse
- Input validation and sanitization

## Compliance

This specification is designed to facilitate compliance with cannabis regulations while maintaining data integrity and traceability across different systems and jurisdictions.