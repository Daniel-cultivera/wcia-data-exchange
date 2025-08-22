# WCIA Data Exchange

🌿 **Open-source Node.js HTTP API server for cannabis industry data interoperability**

## Introduction

WCIA Data Exchange solves critical data interoperability challenges in the cannabis industry by replacing manual, error-prone JSON file exchange processes with secure, automated API-based data transfers.

### The Problem with Current Manual Processes

The current method of JSON file exchange in the cannabis industry is **tedious and prone to data loss** with multiple points of failure:

1. **Manual File Distribution**: While WCIA documents are generated automatically by systems, licensees must manually distribute these files to intended recipients through email attachments or shared download links
2. **Email/URL Sharing**: Files are shared via email attachments or download URLs, creating security vulnerabilities and delivery failures
3. **Multiple Failure Points**: Each step in the manual distribution process introduces potential for data loss, corruption, or delivery to wrong recipients
4. **No Central Authority**: Without a centralized system for license custody verification, protecting customer data becomes a significant risk
5. **Verification Challenges**: Integrators struggle to verify license custody at the time of transfer

### The WCIA Data Exchange Solution

WCIA Data Exchange addresses these challenges through a **decentralized yet standardized approach**:

**How It Works:**

**For Integrators (Participation Requirements):**
1. **Each integrator that wishes to participate** must host or implement the WCIA Data Exchange specification - using this Node.js implementation or integrating the specification into their existing systems
2. **Bilateral API Key Exchange**: Integrators create API keys for ALL other integrators they wish to exchange data with
3. **Private Key Sharing**: Each integrator privately shares their API keys and host addresses with their partner integrators
4. **No Central Directory Required**: Integrators don't need to know which integrator serves which licensee

**For Data Exchange:**
1. **Licensee-Driven Selection**: The integrator provides their licensees with options to push transfer data to other integrators, but the **licensee chooses** where to send the data
2. **Optional Association Building**: Integrators can optionally create associations between receivers and integrators for future convenience, but this is not required
3. **Secure Data Push**: Instead of sending emails, licensees push transfer schemas directly to the chosen integrator via API
4. **License Custody Verification**: The receiving integrator validates that the receiver license in the WCIA document is under their custody before importing data
5. **Automated Import**: Upon successful validation, data is automatically imported into the licensee's system or presented as an import option
6. **Optional Acknowledgment**: Receivers can send ACK responses back to the sender's WCIA Data Exchange host for confirmation

**Key Benefits:**
- ✅ **No Central Directory Required**: Integrators don't need to maintain databases of which licensees use which integrators
- ✅ **Licensee-Controlled Routing**: Licensees choose where their data goes, eliminating integrator guesswork
- ✅ **Eliminates email-based file sharing** and associated security risks
- ✅ **Reduces data loss** through automated, validated transfers
- ✅ **Maintains decentralization** while ensuring standardization
- ✅ **Preserves license custody control** at the integrator level
- ✅ **Provides audit trails** for compliance and troubleshooting
- ✅ **Enables real-time data exchange** between cannabis businesses

WCIA Data Exchange enables cannabis tracking systems to exchange transfer manifests and lab results directly via secure API calls, replacing manual JSON export/import processes with automated, reliable data transfers.

## Features

- ✅ **HTTP/HTTPS server** with SSL support
- 🔐 **API key authentication** using Bearer tokens
- 📦 **Transfer manifest handling** with organized file storage
- 🧪 **Lab results processing** with validation
- ⚠️ **Custody gap notifications** for compliance issues
- 🏥 **Health check endpoints** for monitoring
- 🐳 **Docker support** for easy deployment
- 🎯 **Rate limiting** and security hardening
- 📝 **Comprehensive audit logging**

## Quick Start

### 1. Installation

```bash
git clone https://github.com/cultivera/wcia-data-exchange.git
cd wcia-data-exchange
npm install
```

### 2. Setup

Run the interactive setup wizard:

```bash
npm run setup
```

This will guide you through:
- Server configuration (port, host)
- Data storage path setup
- SSL certificate configuration
- API key generation

### 3. Start the Server

```bash
npm start
```

## API Endpoints

### Health Checks

- `GET /ping` - Basic connectivity test
- `GET /health` - Public health status
- `GET /api/v1/health` - Authenticated health check with detailed info

### Data Exchange

- `POST /api/v1/transfers/manifest` - Submit cannabis transfer manifest (JSON body)
- `POST /api/v1/transfers/manifest-url` - Submit cannabis transfer manifest (URL reference)
- `POST /api/v1/lab-results` - Submit lab testing results (JSON body)
- `POST /api/v1/lab-results-url` - Submit lab testing results (URL reference)
- `POST /api/v1/compliance/custody-gap` - Submit custody gap notification for missing CCRS items
- `POST /api/v1/ack` - Send acknowledgment of successful/failed document import

All data endpoints require authentication via Bearer token.

**URL-Based Submission**: For large documents, submit a publicly accessible URL instead of the JSON payload. The server will fetch and validate the document from the provided URL.

## Authentication

Include your API key in the Authorization header:

```bash
curl -H "Authorization: Bearer your-api-key-here" \
     -H "Content-Type: application/json" \
     -X POST \
     http://localhost:3000/api/v1/transfers/manifest \
     -d @examples/transfer-manifest.json
```

## File Organization

Data is automatically organized using WCIA standard schemas with integrator identification:

```
data/
├── transfers/
│   └── {date}/
│       └── 20240101_143022_sender-integrator_transfer_0001_wcia.json
├── lab-results/
│   └── {date}/
│       └── 20240101_143022_sender-integrator_lab_result_0001_wcia.json
├── custody-gaps/
│   └── {date}/
│       └── gap-{messageId}.json
├── acks/
│   └── {date}/
│       └── 20240101_153000_receiver-integrator_ack_0001_wcia.json
└── logs/
    └── {date}.log
```

**File Naming Convention:**
`yyyyMMDD_HHMMSS_<sender_integrator_name>_<data_type>_<sequence>_wcia.json`

- **Date/Time**: Precise timestamp of receipt
- **Sender Integrator**: Name from API key mapping for traceability
- **Data Type**: "transfer", "lab_result", or "ack"
- **Sequence**: Random 4-digit identifier for uniqueness
- **WCIA Extension**: Standard cannabis industry file extension

**Schema Compliance:**
- **Transfer Manifests**: [WCIA v2.1.0 Transfer Data Schema](https://github.com/conflabs/wcia-transfer-data-schema/tree/main/v2.1.0)
- **Lab Results**: [WCIA v2.2.0 Lab Result Schema](https://github.com/conflabs/wcia-lab-result-schema/tree/main/v2.2.0)

**Enhanced Data Fields:**
Each saved file includes additional metadata:
- `receivedAt`: ISO timestamp of receipt
- `receivedFrom`: API key name (sender integrator)
- `integrator_name`: Sender integrator identifier
- `id`: Unique UUID for this transaction

## Implementation Workflow

### For Integrators

1. **Deploy WCIA Data Exchange**:
   - Use this Node.js implementation or integrate the specification into your existing system
   - Configure SSL certificates for production deployment
   - Set up file monitoring for automated data processing

2. **Establish Bilateral API Key Exchange**:
   - Generate API keys for ALL other integrators you wish to exchange data with
   - Share keys and host addresses privately with each partner integrator
   - Set appropriate permissions (transfers, lab-results)

3. **Configure Data Processing**:
   - Set up file watchers to monitor incoming data files
   - Implement license custody validation for incoming transfers
   - Create import workflows for your licensees

4. **Provide Licensee Options**:
   - Create interface options for licensees to push data to other integrators
   - **Important**: Don't maintain central directory of licensee-to-integrator mappings
   - Optionally allow licensees to create associations for future convenience

### For Licensees and Labs

1. **Choose Destination Integrator**:
   - **You decide** which integrator to send your data to (not your integrator)
   - Work with your integrator to identify available destination options
   - No need to manually research integrator-licensee relationships

2. **Submit Data via Your Integrator**:
   - Use your integrator's interface to select destination integrator
   - Create WCIA-compliant transfer manifests or lab results
   - Data is pushed directly to chosen integrator's API endpoint
   - Receive confirmation and tracking information

3. **Automated Processing**:
   - Data is automatically validated and stored by receiving integrator
   - **Important**: HTTP 200 response only confirms receipt, not import
   - Receiver can import data into their system with confidence
   - Audit trails maintain compliance and traceability

4. **Acknowledgment Process**:
   - After successful import, receiving licensee sends ACK to sender's integrator
   - ACK includes success/failure status and details
   - Provides confirmation that data was actually imported into destination system
   - Enables complete audit trail from send to final import

### **Large Document Handling:**

For large JSON documents that may exceed size limits:

1. **Host Document Publicly**: Make WCIA document accessible via HTTPS URL without authentication
2. **Submit URL Instead**: Use `/manifest-url` or `/lab-results-url` endpoints with document URL
3. **Automatic Fetch**: Receiving integrator fetches and validates document automatically
4. **Same Workflow**: ACK process remains the same for URL-based submissions

### **Custody Gap Notifications:**

When cannabis businesses receive items through WCIA data exchange faster than CCRS reporting, custody gaps can create compliance issues. The custody gap endpoint addresses this scenario:

**Example Scenario:**
1. Producer creates transfer manifest in their system and sends to retailer via WCIA
2. Retailer receives the manifest but cannot process sales because items aren't in CCRS yet
3. Retailer sends custody gap notification to producer requesting immediate CCRS reporting
4. Producer receives notification and prioritizes CCRS reporting for those specific items

**API Usage Example:**

```bash
curl -H "Authorization: Bearer your-api-key" \
     -H "Content-Type: application/json" \
     -X POST \
     http://localhost:3000/api/v1/compliance/custody-gap \
     -d '{
       "requestingLicense": "WA-RETAIL-123",
       "targetLicense": "WA-PRODUCER-456",
       "urgency": "HIGH",
       "items": [
         {"type": "INVENTORY", "identifier": "INV-2025-001234"},
         {"type": "PLANT", "identifier": "PLANT-2025-005678"}
       ],
       "timestamp": "2025-08-14T10:30:00Z"
     }'
```

This enables rapid resolution of compliance gaps while maintaining automated workflows.

## Docker Deployment

### Basic Deployment

```bash
# Build and run with Docker Compose
docker-compose up -d

# Or build manually
docker build -t wcia-data-exchange .
docker run -p 3000:3000 -v ./data:/app/data wcia-data-exchange
```

### SSL Deployment

For SSL deployment with nginx proxy:

```bash
docker-compose --profile ssl up -d
```

## Configuration

Configuration is stored in `config.json`:

```json
{
  "port": 3000,
  "host": "0.0.0.0",
  "dataPath": "./data",
  "ssl": {
    "enabled": false,
    "keyPath": "./ssl/private.key",
    "certPath": "./ssl/certificate.crt"
  }
}
```

## API Key Management

API keys are stored in `api-keys.json`:

```json
[
  {
    "name": "producer-abc",
    "key": "32-character-hex-string",
    "created": "2024-01-01T00:00:00.000Z",
    "permissions": ["transfers", "lab-results"]
  }
]
```

## Security Features

- 🔒 **Helmet.js** security headers
- 🚦 **Rate limiting** (100 requests per 15 minutes)
- 🔑 **Bearer token authentication**
- 📊 **Permission-based access control**
- 📝 **Comprehensive audit logging**
- 🐳 **Non-root Docker containers**

## Development

### Adding New API Keys

Re-run the setup wizard or manually edit `api-keys.json`:

```bash
npm run setup
```

### Testing Connectivity

Use the included test script:

```bash
chmod +x tools/test-connectivity.sh
./tools/test-connectivity.sh http://localhost:3000 your-api-key
```

## Contributing

1. Fork the [repository](https://github.com/cultivera/wcia-data-exchange)
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions, please open an issue on the [project repository](https://github.com/cultivera/wcia-data-exchange).