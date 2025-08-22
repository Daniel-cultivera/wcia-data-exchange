#!/usr/bin/env node

const fs = require('fs').promises;
const crypto = require('crypto');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function generateApiKey() {
  return crypto.randomBytes(16).toString('hex');
}

async function loadApiKeys() {
  try {
    const data = await fs.readFile('./api-keys.json', 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.log('No existing api-keys.json found. Creating new file.');
    return [];
  }
}

async function saveApiKeys(apiKeys) {
  await fs.writeFile('./api-keys.json', JSON.stringify(apiKeys, null, 2));
}

async function main() {
  console.log('🔑 WCIA Data Exchange API Key Generator\n');
  
  try {
    const apiKeys = await loadApiKeys();
    
    const name = await question('Enter a name for this API key (e.g., "producer-abc"): ');
    
    if (!name) {
      console.log('❌ API key name is required.');
      rl.close();
      return;
    }
    
    // Check if name already exists
    const existingKey = apiKeys.find(key => key.name === name);
    if (existingKey) {
      const overwrite = await question(`⚠️  API key "${name}" already exists. Overwrite? (y/N): `);
      if (overwrite.toLowerCase() !== 'y' && overwrite.toLowerCase() !== 'yes') {
        console.log('Operation cancelled.');
        rl.close();
        return;
      }
      
      // Remove existing key
      const index = apiKeys.findIndex(key => key.name === name);
      apiKeys.splice(index, 1);
    }
    
    console.log('\nSelect permissions (comma-separated):');
    console.log('  transfers - Allow posting transfer manifests');
    console.log('  lab-results - Allow posting lab results');
    console.log('  all - Both permissions (default)');
    
    const permissionsInput = await question('Permissions (default: all): ');
    let permissions;
    
    if (permissionsInput === 'transfers') {
      permissions = ['transfers'];
    } else if (permissionsInput === 'lab-results') {
      permissions = ['lab-results'];
    } else {
      permissions = ['transfers', 'lab-results'];
    }
    
    const key = generateApiKey();
    
    const apiKey = {
      name,
      key,
      created: new Date().toISOString(),
      permissions
    };
    
    apiKeys.push(apiKey);
    
    await saveApiKeys(apiKeys);
    
    console.log('\n✅ API Key Generated Successfully!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`Name: ${name}`);
    console.log(`Key:  ${key}`);
    console.log(`Permissions: ${permissions.join(', ')}`);
    console.log(`Created: ${apiKey.created}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n⚠️  IMPORTANT: Save this API key securely.');
    console.log('   It will be needed for API authentication.');
    
    console.log('\nExample usage:');
    console.log(`curl -H "Authorization: Bearer ${key}" \\`);
    console.log('     -H "Content-Type: application/json" \\');
    console.log('     -X GET \\');
    console.log('     http://localhost:3000/api/v1/health');
    
    console.log(`\nTotal API keys: ${apiKeys.length}`);
    
  } catch (error) {
    console.error('❌ Error generating API key:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  main();
}