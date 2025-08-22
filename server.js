// WCIA Data Exchange API Server
// Open-source Node.js HTTP API server for cannabis industry data interoperability
// Supports WCIA v2.1.0 transfer manifests and v2.2.0 lab results

const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const { v4: uuidv4 } = require('uuid');

const app = express();

// Global configuration and API key storage
let config = {};      // Loaded from config.json
let apiKeys = [];     // Loaded from api-keys.json

/**
 * Loads application configuration from config.json
 * Config includes server settings, data paths, SSL configuration
 */
async function loadConfig() {
  try {
    const configData = await fs.readFile('./config.json', 'utf8');
    config = JSON.parse(configData);
  } catch (error) {
    console.error('Failed to load config.json. Please run setup wizard first.');
    process.exit(1);
  }
}

/**
 * Loads API keys from api-keys.json
 * Each key includes name, permissions, and the actual key value
 * Creates empty file if none exists
 */
async function loadApiKeys() {
  try {
    const apiKeyData = await fs.readFile('./api-keys.json', 'utf8');
    apiKeys = JSON.parse(apiKeyData);
  } catch (error) {
    console.warn('No API keys file found. Creating empty api-keys.json');
    apiKeys = [];
    await fs.writeFile('./api-keys.json', JSON.stringify([], null, 2));
  }
}

/**
 * Middleware to authenticate API key from Bearer token
 * Validates Authorization header and looks up API key in loaded keys
 * Attaches apiKey object to request for downstream middleware
 */
function authenticateApiKey(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  
  const token = authHeader.substring(7);
  const apiKey = apiKeys.find(key => key.key === token);
  
  if (!apiKey) {
    return res.status(401).json({ error: 'Invalid API key' });
  }
  
  req.apiKey = apiKey;
  next();
}

/**
 * Middleware factory to validate API key has required permission
 * Returns middleware function that checks if apiKey.permissions includes required permission
 * @param {string} permission - Required permission (e.g., 'transfers', 'lab-results')
 */
function validatePermission(permission) {
  return (req, res, next) => {
    if (!req.apiKey.permissions.includes(permission)) {
      return res.status(403).json({ error: `Insufficient permissions for ${permission}` });
    }
    next();
  };
}

/**
 * Utility function to ensure a directory exists
 * Creates directory recursively if it doesn't exist
 * @param {string} dirPath - Directory path to create
 */
async function ensureDirectoryExists(dirPath) {
  try {
    await fs.access(dirPath);
  } catch {
    await fs.mkdir(dirPath, { recursive: true });
  }
}

/**
 * Saves transfer manifest data to organized file structure
 * File naming: YYYYMMDD_HHMMSS_integratorName_transfer_SEQUENCE_wcia.json
 * Stored in: data/transfers/YYYY-MM-DD/
 * @param {Object} data - Transfer manifest data (WCIA v2.1.0 format)
 * @param {string} integratorName - Name of integrator submitting data
 * @returns {string} Full file path where data was saved
 */
async function saveTransferManifest(data, integratorName) {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0].replace(/-/g, '');
  const timeStr = now.toISOString().split('T')[1].substring(0, 8).replace(/:/g, '');
  const sequence = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  
  const dirPath = path.join(config.dataPath, 'transfers', dateStr.substring(0, 4) + '-' + dateStr.substring(4, 6) + '-' + dateStr.substring(6, 8));
  await ensureDirectoryExists(dirPath);
  
  const fileName = `${dateStr}_${timeStr}_${integratorName}_transfer_${sequence}_wcia.json`;
  const filePath = path.join(dirPath, fileName);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  
  return filePath;
}

/**
 * Saves lab results data to organized file structure
 * File naming: YYYYMMDD_HHMMSS_integratorName_lab_result_SEQUENCE_wcia.json
 * Stored in: data/lab-results/YYYY-MM-DD/
 * @param {Object} data - Lab results data (WCIA v2.2.0 format)
 * @param {string} integratorName - Name of integrator submitting data
 * @returns {string} Full file path where data was saved
 */
async function saveLabResults(data, integratorName) {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0].replace(/-/g, '');
  const timeStr = now.toISOString().split('T')[1].substring(0, 8).replace(/:/g, '');
  const sequence = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  
  const dirPath = path.join(config.dataPath, 'lab-results', dateStr.substring(0, 4) + '-' + dateStr.substring(4, 6) + '-' + dateStr.substring(6, 8));
  await ensureDirectoryExists(dirPath);
  
  const fileName = `${dateStr}_${timeStr}_${integratorName}_lab_result_${sequence}_wcia.json`;
  const filePath = path.join(dirPath, fileName);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  
  return filePath;
}

/**
 * Saves custody gap notification data
 * File naming: gap-{messageId}.json
 * Stored in: data/custody-gaps/YYYY-MM-DD/
 * @param {Object} data - Custody gap notification data
 * @param {string} messageId - Unique message identifier
 * @returns {string} Full file path where data was saved
 */
async function saveCustodyGap(data, messageId) {
  const dateStr = new Date().toISOString().split('T')[0];
  const dirPath = path.join(config.dataPath, 'custody-gaps', dateStr);
  await ensureDirectoryExists(dirPath);
  
  const fileName = `gap-${messageId}.json`;
  const filePath = path.join(dirPath, fileName);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  
  return filePath;
}

/**
 * Validates transfer manifest data structure
 * Supports both WCIA v2.1.0 and legacy formats
 * @param {Object} data - Transfer manifest data to validate
 * @returns {string|null} Error message if validation fails, null if valid
 */
function validateTransferManifest(data) {
  // Support both WCIA v2.1.0 and legacy formats
  const isWCIA210 = data.document_schema_version === '2.1.0';
  
  if (isWCIA210) {
    // WCIA v2.1.0 format validation
    const required = ['document_name', 'document_schema_version', 'from_license_number', 'to_license_number', 'transfer_id', 'inventory_transfer_items'];
    
    for (const field of required) {
      if (!data[field]) {
        return `Missing required field: ${field}`;
      }
    }
    
    if (!Array.isArray(data.inventory_transfer_items) || data.inventory_transfer_items.length === 0) {
      return 'inventory_transfer_items must be a non-empty array';
    }
  } else {
    // Legacy format validation
    const required = ['manifestId', 'fromLicense', 'toLicense', 'transferDate', 'items'];
    
    for (const field of required) {
      if (!data[field]) {
        return `Missing required field: ${field}`;
      }
    }
    
    if (!Array.isArray(data.items) || data.items.length === 0) {
      return 'Items must be a non-empty array';
    }
  }
  
  return null;
}

/**
 * Validates lab results data structure
 * Supports both WCIA v2.2.0 and legacy formats
 * @param {Object} data - Lab results data to validate
 * @returns {string|null} Error message if validation fails, null if valid
 */
function validateLabResults(data) {
  // Support both WCIA v2.2.0 and legacy formats
  const isWCIA220 = data.document_schema_version === '2.2.0';
  
  if (isWCIA220) {
    // WCIA v2.2.0 format validation
    const required = ['document_name', 'document_schema_version', 'lab_name', 'labresult_id', 'sample', 'metric_list'];
    
    for (const field of required) {
      if (!data[field]) {
        return `Missing required field: ${field}`;
      }
    }
    
    if (!data.sample.id || !data.sample.sample_source_id) {
      return 'Sample must have id and sample_source_id';
    }
    
    if (!Array.isArray(data.metric_list) || data.metric_list.length === 0) {
      return 'metric_list must be a non-empty array';
    }
  } else {
    // Legacy format validation
    const required = ['labResultId', 'sampleId', 'testingLab', 'testDate', 'results'];
    
    for (const field of required) {
      if (!data[field]) {
        return `Missing required field: ${field}`;
      }
    }
    
    if (!data.testingLab.name || !data.testingLab.license) {
      return 'Testing lab must have name and license';
    }
  }
  
  return null;
}

/**
 * Validates custody gap notification data structure
 * Used when cannabis items are received but not yet in CCRS tracking system
 * @param {Object} data - Custody gap notification data to validate
 * @returns {string|null} Error message if validation fails, null if valid
 */
function validateCustodyGap(data) {
  const required = ['requestingLicense', 'targetLicense', 'urgency', 'items', 'timestamp'];
  
  for (const field of required) {
    if (!data[field]) {
      return `Missing required field: ${field}`;
    }
  }
  
  // Validate urgency level
  if (!['HIGH', 'MEDIUM', 'LOW'].includes(data.urgency)) {
    return 'Urgency must be one of: HIGH, MEDIUM, LOW';
  }
  
  // Validate items array
  if (!Array.isArray(data.items) || data.items.length === 0) {
    return 'Items must be a non-empty array';
  }
  
  // Validate each item in the array
  for (let i = 0; i < data.items.length; i++) {
    const item = data.items[i];
    if (!item.type || !item.identifier) {
      return `Item at index ${i} missing required fields: type, identifier`;
    }
    if (!['INVENTORY', 'PLANT'].includes(item.type)) {
      return `Item at index ${i} has invalid type. Must be INVENTORY or PLANT`;
    }
  }
  
  return null;
}

/**
 * Logs API requests to daily log files for audit and monitoring
 * Creates JSON log entries with request details, authentication info, and status
 * @param {Object} req - Express request object
 * @param {string} endpoint - API endpoint being accessed
 * @param {number} status - HTTP status code
 * @param {string} message - Additional log message (optional)
 */
async function logRequest(req, endpoint, status, message = '') {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    endpoint,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    apiKey: req.apiKey ? req.apiKey.name : 'unauthenticated',
    status,
    message
  };
  
  const logPath = path.join(config.dataPath, 'logs', `${new Date().toISOString().split('T')[0]}.log`);
  await ensureDirectoryExists(path.dirname(logPath));
  await fs.appendFile(logPath, JSON.stringify(logEntry) + '\n');
}

/**
 * Fetches JSON content from a URL for URL-based document submission
 * Supports both HTTP and HTTPS with 30-second timeout
 * @param {string} url - URL to fetch JSON data from
 * @returns {Promise<Object>} Parsed JSON data from the URL
 * @throws {Error} If URL is unreachable, returns non-200 status, or contains invalid JSON
 */
async function fetchUrlContent(url) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const client = parsedUrl.protocol === 'https:' ? https : http;
    
    const request = client.get(url, (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
        return;
      }
      
      let data = '';
      response.on('data', (chunk) => {
        data += chunk;
      });
      
      response.on('end', () => {
        try {
          const jsonData = JSON.parse(data);
          resolve(jsonData);
        } catch (error) {
          reject(new Error(`Invalid JSON: ${error.message}`));
        }
      });
    });
    
    request.on('error', (error) => {
      reject(error);
    });
    
    // 30-second timeout for URL fetching
    request.setTimeout(30000, () => {
      request.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

/**
 * Saves acknowledgment response data to organized file structure
 * File naming: YYYYMMDD_HHMMSS_integratorName_ack_SEQUENCE_wcia.json
 * Stored in: data/acks/YYYY-MM-DD/
 * @param {Object} data - Acknowledgment response data
 * @param {string} integratorName - Name of integrator sending the ACK
 * @returns {string} Full file path where data was saved
 */
async function saveAckResponse(data, integratorName) {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0].replace(/-/g, '');
  const timeStr = now.toISOString().split('T')[1].substring(0, 8).replace(/:/g, '');
  const sequence = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  
  const dirPath = path.join(config.dataPath, 'acks', dateStr.substring(0, 4) + '-' + dateStr.substring(4, 6) + '-' + dateStr.substring(6, 8));
  await ensureDirectoryExists(dirPath);
  
  const fileName = `${dateStr}_${timeStr}_${integratorName}_ack_${sequence}_wcia.json`;
  const filePath = path.join(dirPath, fileName);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  
  return filePath;
}

// Security and middleware configuration
app.use(helmet());                          // Security headers
app.use(express.json({ limit: '10mb' }));   // JSON parsing with 10MB limit

// Rate limiting: 100 requests per 15-minute window
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,                 // 15 minutes
  max: 100,                                 // Max 100 requests per window
  message: { error: 'Too many requests, please try again later' }
});
app.use(limiter);

// === PUBLIC HEALTH CHECK ENDPOINTS ===

// Basic connectivity test - no authentication required
app.get('/ping', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Public health status - no authentication required
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Authenticated health check with detailed information
app.get('/api/v1/health', authenticateApiKey, (req, res) => {
  res.json({
    status: 'healthy',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    authenticated: true,
    apiKey: req.apiKey.name,
    permissions: req.apiKey.permissions,
    custodyGapSupported: true
  });
});

// === TRANSFER MANIFEST ENDPOINTS ===

// Submit transfer manifest data (WCIA v2.1.0 or legacy format)
app.post('/api/v1/transfers/manifest', authenticateApiKey, validatePermission('transfers'), async (req, res) => {
  try {
    const validationError = validateTransferManifest(req.body);
    if (validationError) {
      await logRequest(req, '/api/v1/transfers/manifest', 400, validationError);
      return res.status(400).json({ error: validationError });
    }
    
    const enrichedData = {
      ...req.body,
      receivedAt: new Date().toISOString(),
      receivedFrom: req.apiKey.name,
      integrator_name: req.apiKey.name,
      id: uuidv4()
    };
    
    const filePath = await saveTransferManifest(enrichedData, req.apiKey.name);
    await logRequest(req, '/api/v1/transfers/manifest', 200, `Saved to ${filePath}`);
    
    const transferId = req.body.transfer_id || req.body.manifestId;
    res.status(200).json({
      success: true,
      message: 'Transfer manifest received successfully',
      id: enrichedData.id,
      transfer_id: transferId,
      manifestId: req.body.manifestId,
      integrator_name: req.apiKey.name,
      note: 'Document received but not yet imported by receiving licensee'
    });
  } catch (error) {
    console.error('Error processing transfer manifest:', error);
    await logRequest(req, '/api/v1/transfers/manifest', 500, error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === LAB RESULTS ENDPOINTS ===

// Submit lab results data (WCIA v2.2.0 or legacy format)
app.post('/api/v1/lab-results', authenticateApiKey, validatePermission('lab-results'), async (req, res) => {
  try {
    const validationError = validateLabResults(req.body);
    if (validationError) {
      await logRequest(req, '/api/v1/lab-results', 400, validationError);
      return res.status(400).json({ error: validationError });
    }
    
    const enrichedData = {
      ...req.body,
      receivedAt: new Date().toISOString(),
      receivedFrom: req.apiKey.name,
      integrator_name: req.apiKey.name,
      id: uuidv4()
    };
    
    const filePath = await saveLabResults(enrichedData, req.apiKey.name);
    await logRequest(req, '/api/v1/lab-results', 200, `Saved to ${filePath}`);
    
    const labResultId = req.body.labresult_id || req.body.labResultId;
    res.status(200).json({
      success: true,
      message: 'Lab results received successfully',
      id: enrichedData.id,
      labresult_id: labResultId,
      labResultId: req.body.labResultId,
      integrator_name: req.apiKey.name,
      note: 'Document received but not yet imported by receiving licensee'
    });
  } catch (error) {
    console.error('Error processing lab results:', error);
    await logRequest(req, '/api/v1/lab-results', 500, error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === COMPLIANCE ENDPOINTS ===

// Submit custody gap notification when items aren't found in CCRS
app.post('/api/v1/compliance/custody-gap', authenticateApiKey, async (req, res) => {
  try {
    const validationError = validateCustodyGap(req.body);
    if (validationError) {
      await logRequest(req, '/api/v1/compliance/custody-gap', 400, validationError);
      return res.status(400).json({ error: validationError });
    }
    
    const messageId = uuidv4();
    const enrichedData = {
      ...req.body,
      receivedAt: new Date().toISOString(),
      receivedFrom: req.apiKey.name,
      integrator_name: req.apiKey.name,
      messageId
    };
    
    const filePath = await saveCustodyGap(enrichedData, messageId);
    await logRequest(req, '/api/v1/compliance/custody-gap', 200, `Saved to ${filePath}`);
    
    const inventoryCount = req.body.items.filter(item => item.type === 'INVENTORY').length;
    const plantCount = req.body.items.filter(item => item.type === 'PLANT').length;
    
    res.status(200).json({
      status: 'success',
      messageId,
      timestamp: new Date().toISOString(),
      acknowledged: true,
      summary: {
        totalItems: req.body.items.length,
        inventoryCount,
        plantCount
      }
    });
  } catch (error) {
    console.error('Error processing custody gap notification:', error);
    await logRequest(req, '/api/v1/compliance/custody-gap', 500, error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === URL-BASED DOCUMENT SUBMISSION ENDPOINTS ===

// Submit transfer manifest via URL reference for large documents
app.post('/api/v1/transfers/manifest-url', authenticateApiKey, validatePermission('transfers'), async (req, res) => {
  try {
    if (!req.body.url) {
      await logRequest(req, '/api/v1/transfers/manifest-url', 400, 'Missing URL');
      return res.status(400).json({ error: 'URL is required' });
    }
    
    console.log(`Fetching transfer manifest from URL: ${req.body.url}`);
    const data = await fetchUrlContent(req.body.url);
    
    const validationError = validateTransferManifest(data);
    if (validationError) {
      await logRequest(req, '/api/v1/transfers/manifest-url', 400, validationError);
      return res.status(400).json({ error: validationError });
    }
    
    const enrichedData = {
      ...data,
      receivedAt: new Date().toISOString(),
      receivedFrom: req.apiKey.name,
      integrator_name: req.apiKey.name,
      sourceUrl: req.body.url,
      id: uuidv4()
    };
    
    const filePath = await saveTransferManifest(enrichedData, req.apiKey.name);
    await logRequest(req, '/api/v1/transfers/manifest-url', 200, `Saved URL content to ${filePath}`);
    
    const transferId = data.transfer_id || data.manifestId;
    res.status(200).json({
      success: true,
      message: 'Transfer manifest URL received and processed successfully',
      id: enrichedData.id,
      transfer_id: transferId,
      manifestId: data.manifestId,
      integrator_name: req.apiKey.name,
      note: 'Document received but not yet imported by receiving licensee'
    });
  } catch (error) {
    console.error('Error processing transfer manifest URL:', error);
    await logRequest(req, '/api/v1/transfers/manifest-url', 500, error.message);
    res.status(500).json({ error: 'Failed to fetch or process document from URL', details: error.message });
  }
});

// Submit lab results via URL reference for large documents
app.post('/api/v1/lab-results-url', authenticateApiKey, validatePermission('lab-results'), async (req, res) => {
  try {
    if (!req.body.url) {
      await logRequest(req, '/api/v1/lab-results-url', 400, 'Missing URL');
      return res.status(400).json({ error: 'URL is required' });
    }
    
    console.log(`Fetching lab results from URL: ${req.body.url}`);
    const data = await fetchUrlContent(req.body.url);
    
    const validationError = validateLabResults(data);
    if (validationError) {
      await logRequest(req, '/api/v1/lab-results-url', 400, validationError);
      return res.status(400).json({ error: validationError });
    }
    
    const enrichedData = {
      ...data,
      receivedAt: new Date().toISOString(),
      receivedFrom: req.apiKey.name,
      integrator_name: req.apiKey.name,
      sourceUrl: req.body.url,
      id: uuidv4()
    };
    
    const filePath = await saveLabResults(enrichedData, req.apiKey.name);
    await logRequest(req, '/api/v1/lab-results-url', 200, `Saved URL content to ${filePath}`);
    
    const labResultId = data.labresult_id || data.labResultId;
    res.status(200).json({
      success: true,
      message: 'Lab results URL received and processed successfully',
      id: enrichedData.id,
      labresult_id: labResultId,
      labResultId: data.labResultId,
      integrator_name: req.apiKey.name,
      note: 'Document received but not yet imported by receiving licensee'
    });
  } catch (error) {
    console.error('Error processing lab results URL:', error);
    await logRequest(req, '/api/v1/lab-results-url', 500, error.message);
    res.status(500).json({ error: 'Failed to fetch or process document from URL', details: error.message });
  }
});

// === ACKNOWLEDGMENT ENDPOINTS ===

// Send acknowledgment of successful or failed document import
app.post('/api/v1/ack', authenticateApiKey, async (req, res) => {
  try {
    const required = ['transaction_id', 'status', 'message'];
    
    for (const field of required) {
      if (!req.body[field]) {
        await logRequest(req, '/api/v1/ack', 400, `Missing required field: ${field}`);
        return res.status(400).json({ error: `Missing required field: ${field}` });
      }
    }
    
    if (!['success', 'failure'].includes(req.body.status)) {
      await logRequest(req, '/api/v1/ack', 400, 'Invalid status value');
      return res.status(400).json({ error: 'Status must be either "success" or "failure"' });
    }
    
    const enrichedData = {
      ...req.body,
      ackReceivedAt: new Date().toISOString(),
      ackFrom: req.apiKey.name,
      integrator_name: req.apiKey.name,
      id: uuidv4()
    };
    
    const filePath = await saveAckResponse(enrichedData, req.apiKey.name);
    await logRequest(req, '/api/v1/ack', 200, `ACK saved to ${filePath}`);
    
    res.status(200).json({
      success: true,
      message: 'ACK received successfully',
      id: enrichedData.id,
      transaction_id: req.body.transaction_id,
      status: req.body.status,
      integrator_name: req.apiKey.name
    });
  } catch (error) {
    console.error('Error processing ACK:', error);
    await logRequest(req, '/api/v1/ack', 500, error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// === API DOCUMENTATION ENDPOINT ===

// Return API documentation and endpoint information
app.get('/api/v1/docs', (req, res) => {
  res.json({
    name: 'WCIA Data Exchange API',
    version: '1.0.0',
    description: 'Open-source Node.js HTTP API server for cannabis industry data interoperability',
    endpoints: [
      {
        path: '/ping',
        method: 'GET',
        description: 'Basic health check endpoint',
        authentication: false
      },
      {
        path: '/health',
        method: 'GET',
        description: 'Health check endpoint',
        authentication: false
      },
      {
        path: '/api/v1/health',
        method: 'GET',
        description: 'Authenticated health check with API key details',
        authentication: true
      },
      {
        path: '/api/v1/transfers/manifest',
        method: 'POST',
        description: 'Submit transfer manifest data',
        authentication: true,
        permissions: ['transfers']
      },
      {
        path: '/api/v1/transfers/manifest-url',
        method: 'POST',
        description: 'Submit transfer manifest via URL',
        authentication: true,
        permissions: ['transfers']
      },
      {
        path: '/api/v1/lab-results',
        method: 'POST',
        description: 'Submit lab results data',
        authentication: true,
        permissions: ['lab-results']
      },
      {
        path: '/api/v1/lab-results-url',
        method: 'POST',
        description: 'Submit lab results via URL',
        authentication: true,
        permissions: ['lab-results']
      },
      {
        path: '/api/v1/compliance/custody-gap',
        method: 'POST',
        description: 'Submit custody gap notification when received items are not found in CCRS',
        authentication: true,
        permissions: []
      },
      {
        path: '/api/v1/ack',
        method: 'POST',
        description: 'Submit acknowledgment response for transfer confirmation',
        authentication: true,
        permissions: []
      }
    ],
    features: {
      custodyGapSupported: true,
      transferManifests: true,
      labResults: true,
      acknowledgments: true
    }
  });
});

// === ERROR HANDLING MIDDLEWARE ===

// 404 handler for unknown endpoints
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// === SERVER STARTUP ===

/**
 * Starts the WCIA Data Exchange server
 * Loads configuration and API keys, then starts HTTP or HTTPS server
 * Supports both SSL and non-SSL configurations
 */
async function startServer() {
  try {
    // Load configuration and API keys
    await loadConfig();
    await loadApiKeys();
    
    const port = config.port || 3000;
    const host = config.host || '0.0.0.0';
    
    // Start HTTPS server if SSL is configured
    if (config.ssl && config.ssl.enabled) {
      const https = require('https');
      const sslOptions = {
        key: await fs.readFile(config.ssl.keyPath),
        cert: await fs.readFile(config.ssl.certPath)
      };
      
      https.createServer(sslOptions, app).listen(port, host, () => {
        console.log(`WCIA Data Exchange Server running on https://${host}:${port}`);
        console.log(`API Keys loaded: ${apiKeys.length}`);
        console.log(`Data path: ${config.dataPath}`);
      });
    } else {
      // Start HTTP server
      app.listen(port, host, () => {
        console.log(`WCIA Data Exchange Server running on http://${host}:${port}`);
        console.log(`API Keys loaded: ${apiKeys.length}`);
        console.log(`Data path: ${config.dataPath}`);
      });
    }
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start server if this file is run directly (not imported as module)
if (require.main === module) {
  startServer();
}

// Export app for testing and external use
module.exports = app;