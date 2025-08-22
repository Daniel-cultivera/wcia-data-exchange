#!/usr/bin/env node

const fs = require('fs').promises;
const https = require('https');
const http = require('http');
const { URL } = require('url');

async function submitData(serverUrl, apiKey, endpoint, filePath) {
  try {
    // Read and parse the JSON file
    const data = await fs.readFile(filePath, 'utf8');
    const jsonData = JSON.parse(data);
    
    // Parse the server URL
    const url = new URL(endpoint, serverUrl);
    const isHttps = url.protocol === 'https:';
    
    // Prepare request options
    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(data)
      }
    };
    
    return new Promise((resolve, reject) => {
      const client = isHttps ? https : http;
      
      const req = client.request(options, (res) => {
        let responseData = '';
        
        res.on('data', (chunk) => {
          responseData += chunk;
        });
        
        res.on('end', () => {
          try {
            const response = JSON.parse(responseData);
            resolve({
              statusCode: res.statusCode,
              headers: res.headers,
              data: response
            });
          } catch (error) {
            resolve({
              statusCode: res.statusCode,
              headers: res.headers,
              data: responseData
            });
          }
        });
      });
      
      req.on('error', (error) => {
        reject(error);
      });
      
      req.write(data);
      req.end();
    });
    
  } catch (error) {
    throw new Error(`Failed to submit data: ${error.message}`);
  }
}

function printHelp() {
  console.log('📤 WCIA Data Exchange Data Submission Tool\n');
  console.log('Usage:');
  console.log('  node submit-data.js <server-url> <api-key> <endpoint> <file-path>\n');
  console.log('Parameters:');
  console.log('  server-url  Base URL of the WCIA Data Exchange server');
  console.log('  api-key     Your API key for authentication');
  console.log('  endpoint    API endpoint path');
  console.log('  file-path   Path to JSON file to submit\n');
  console.log('Endpoints:');
  console.log('  /api/v1/transfers/manifest  - Submit transfer manifest');
  console.log('  /api/v1/lab-results        - Submit lab results\n');
  console.log('Examples:');
  console.log('  node submit-data.js http://localhost:3000 abc123def456 /api/v1/transfers/manifest examples/transfer-manifest.json');
  console.log('  node submit-data.js https://api.example.com abc123def456 /api/v1/lab-results examples/lab-results.json');
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printHelp();
    return;
  }
  
  if (args.length < 4) {
    console.error('❌ Error: All parameters are required');
    printHelp();
    process.exit(1);
  }
  
  const [serverUrl, apiKey, endpoint, filePath] = args;
  
  // Validate file exists
  try {
    await fs.access(filePath);
  } catch (error) {
    console.error(`❌ Error: File not found: ${filePath}`);
    process.exit(1);
  }
  
  // Validate endpoint
  const validEndpoints = ['/api/v1/transfers/manifest', '/api/v1/lab-results'];
  if (!validEndpoints.includes(endpoint)) {
    console.warn(`⚠️  Warning: '${endpoint}' is not a standard endpoint`);
    console.log(`   Valid endpoints: ${validEndpoints.join(', ')}`);
  }
  
  console.log('📤 WCIA Data Exchange Submission');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`Server:   ${serverUrl}`);
  console.log(`Endpoint: ${endpoint}`);
  console.log(`File:     ${filePath}`);
  console.log(`API Key:  ${apiKey.substring(0, 8)}...`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  try {
    console.log('📋 Reading file...');
    const fileStats = await fs.stat(filePath);
    console.log(`📊 File size: ${(fileStats.size / 1024).toFixed(2)} KB`);
    
    console.log('🚀 Submitting data...');
    const startTime = Date.now();
    
    const response = await submitData(serverUrl, apiKey, endpoint, filePath);
    
    const duration = Date.now() - startTime;
    console.log(`⏱️  Request duration: ${duration}ms`);
    
    console.log('\n📥 Response:');
    console.log(`Status: ${response.statusCode}`);
    
    if (response.statusCode >= 200 && response.statusCode < 300) {
      console.log('✅ SUCCESS!');
      
      if (typeof response.data === 'object') {
        if (response.data.success) {
          console.log(`✨ ${response.data.message}`);
          if (response.data.id) {
            console.log(`🆔 Internal ID: ${response.data.id}`);
          }
          if (response.data.manifestId) {
            console.log(`📦 Manifest ID: ${response.data.manifestId}`);
          }
          if (response.data.labResultId) {
            console.log(`🧪 Lab Result ID: ${response.data.labResultId}`);
          }
        }
      }
      
    } else if (response.statusCode === 400) {
      console.log('❌ VALIDATION ERROR');
      if (response.data.error) {
        console.log(`   ${response.data.error}`);
      }
      
    } else if (response.statusCode === 401) {
      console.log('🔐 AUTHENTICATION ERROR');
      console.log('   Check your API key');
      
    } else if (response.statusCode === 403) {
      console.log('🚫 PERMISSION ERROR');
      console.log('   Your API key does not have permission for this endpoint');
      
    } else if (response.statusCode === 429) {
      console.log('🚦 RATE LIMIT EXCEEDED');
      console.log('   Too many requests, please try again later');
      
    } else if (response.statusCode >= 500) {
      console.log('💥 SERVER ERROR');
      console.log('   The server encountered an internal error');
      
    } else {
      console.log(`❓ UNEXPECTED RESPONSE (${response.statusCode})`);
    }
    
    if (typeof response.data === 'object' && Object.keys(response.data).length > 0) {
      console.log('\n📋 Full Response:');
      console.log(JSON.stringify(response.data, null, 2));
    } else if (typeof response.data === 'string' && response.data.length > 0) {
      console.log('\n📋 Response Body:');
      console.log(response.data);
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    // Exit with error code if not successful
    if (response.statusCode < 200 || response.statusCode >= 300) {
      process.exit(1);
    }
    
  } catch (error) {
    console.error('💥 SUBMISSION FAILED');
    console.error(`   ${error.message}`);
    
    if (error.code === 'ECONNREFUSED') {
      console.error('   💡 Check that the server is running and accessible');
    } else if (error.code === 'ENOTFOUND') {
      console.error('   💡 Check the server URL is correct');
    } else if (error.code === 'ECONNRESET') {
      console.error('   💡 Network connection was reset');
    }
    
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}