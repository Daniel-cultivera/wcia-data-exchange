#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');

function validateTransferManifest(data) {
  const errors = [];
  const required = ['manifestId', 'fromLicense', 'toLicense', 'transferDate', 'items'];
  
  for (const field of required) {
    if (!data[field]) {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  if (data.items && (!Array.isArray(data.items) || data.items.length === 0)) {
    errors.push('Items must be a non-empty array');
  }
  
  if (data.transferDate) {
    const date = new Date(data.transferDate);
    if (isNaN(date.getTime())) {
      errors.push('transferDate must be a valid ISO 8601 date');
    }
  }
  
  if (data.items && Array.isArray(data.items)) {
    data.items.forEach((item, index) => {
      if (!item.productName) {
        errors.push(`Item ${index + 1}: Missing productName`);
      }
      if (!item.category) {
        errors.push(`Item ${index + 1}: Missing category`);
      }
      if (typeof item.weight !== 'number' || item.weight <= 0) {
        errors.push(`Item ${index + 1}: Weight must be a positive number`);
      }
    });
  }
  
  return errors;
}

function validateLabResults(data) {
  const errors = [];
  const required = ['labResultId', 'sampleId', 'testingLab', 'testDate', 'results'];
  
  for (const field of required) {
    if (!data[field]) {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  if (data.testingLab) {
    if (!data.testingLab.name) {
      errors.push('testingLab.name is required');
    }
    if (!data.testingLab.license) {
      errors.push('testingLab.license is required');
    }
  }
  
  if (data.testDate) {
    const date = new Date(data.testDate);
    if (isNaN(date.getTime())) {
      errors.push('testDate must be a valid ISO 8601 date');
    }
  }
  
  if (data.results && typeof data.results !== 'object') {
    errors.push('results must be an object');
  }
  
  return errors;
}

async function validateJsonFile(filePath, type) {
  try {
    const data = await fs.readFile(filePath, 'utf8');
    const jsonData = JSON.parse(data);
    
    let errors = [];
    
    if (type === 'transfer' || type === 'manifest') {
      errors = validateTransferManifest(jsonData);
    } else if (type === 'lab' || type === 'lab-results') {
      errors = validateLabResults(jsonData);
    } else {
      // Auto-detect based on content
      if (jsonData.manifestId && jsonData.fromLicense) {
        errors = validateTransferManifest(jsonData);
        type = 'transfer manifest';
      } else if (jsonData.labResultId && jsonData.testingLab) {
        errors = validateLabResults(jsonData);
        type = 'lab results';
      } else {
        errors = ['Unknown JSON type. Cannot determine validation rules.'];
      }
    }
    
    return { valid: errors.length === 0, errors, type };
    
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { valid: false, errors: ['Invalid JSON syntax: ' + error.message], type: 'unknown' };
    } else {
      return { valid: false, errors: ['File error: ' + error.message], type: 'unknown' };
    }
  }
}

function printHelp() {
  console.log('📋 WCIA Data Exchange JSON Validator\n');
  console.log('Usage:');
  console.log('  node validate-json.js <file-path> [type]');
  console.log('  node validate-json.js <file-path> transfer');
  console.log('  node validate-json.js <file-path> lab-results\n');
  console.log('Parameters:');
  console.log('  file-path  Path to JSON file to validate');
  console.log('  type       Optional: "transfer" or "lab-results" (auto-detected if omitted)\n');
  console.log('Examples:');
  console.log('  node validate-json.js examples/transfer-manifest.json');
  console.log('  node validate-json.js examples/lab-results.json lab-results');
  console.log('  node validate-json.js my-data.json transfer');
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printHelp();
    return;
  }
  
  const filePath = args[0];
  const type = args[1];
  
  if (!filePath) {
    console.error('❌ Error: File path is required');
    printHelp();
    process.exit(1);
  }
  
  try {
    await fs.access(filePath);
  } catch (error) {
    console.error(`❌ Error: File not found: ${filePath}`);
    process.exit(1);
  }
  
  console.log(`🔍 Validating: ${path.basename(filePath)}`);
  console.log(`📁 Path: ${filePath}`);
  
  const result = await validateJsonFile(filePath, type);
  
  console.log(`📋 Type: ${result.type}`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  if (result.valid) {
    console.log('✅ Validation: PASSED');
    console.log('🎉 JSON is valid and ready for submission!');
  } else {
    console.log('❌ Validation: FAILED');
    console.log('\n🚨 Errors found:');
    result.errors.forEach((error, index) => {
      console.log(`   ${index + 1}. ${error}`);
    });
    
    console.log('\n💡 Tips:');
    console.log('   - Check required fields are present');
    console.log('   - Verify date formats are ISO 8601 (YYYY-MM-DDTHH:mm:ss.sssZ)');
    console.log('   - Ensure arrays are not empty where required');
    console.log('   - Check numeric values are positive numbers');
  }
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  process.exit(result.valid ? 0 : 1);
}

if (require.main === module) {
  main();
}