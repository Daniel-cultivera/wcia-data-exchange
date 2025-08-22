const readline = require('readline');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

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

async function createDirectoryIfNotExists(dirPath) {
  try {
    await fs.access(dirPath);
  } catch {
    await fs.mkdir(dirPath, { recursive: true });
    console.log(`Created directory: ${dirPath}`);
  }
}

async function setupWizard() {
  console.log('🌿 WCIA Data Exchange Server Setup Wizard 🌿\n');
  console.log('This wizard will help you configure your cannabis data exchange server.\n');
  
  const config = {};
  
  console.log('=== Server Configuration ===');
  const port = await question('Server port (default: 3000): ');
  config.port = parseInt(port) || 3000;
  
  const host = await question('Server host (default: 0.0.0.0): ');
  config.host = host || '0.0.0.0';
  
  console.log('\n=== Data Storage ===');
  const dataPath = await question('Data storage path (default: ./data): ');
  config.dataPath = dataPath || './data';
  
  await createDirectoryIfNotExists(config.dataPath);
  await createDirectoryIfNotExists(path.join(config.dataPath, 'transfers'));
  await createDirectoryIfNotExists(path.join(config.dataPath, 'lab-results'));
  await createDirectoryIfNotExists(path.join(config.dataPath, 'logs'));
  
  console.log('\n=== SSL Configuration ===');
  const enableSsl = await question('Enable SSL/HTTPS? (y/N): ');
  
  if (enableSsl.toLowerCase() === 'y' || enableSsl.toLowerCase() === 'yes') {
    config.ssl = { enabled: true };
    config.ssl.keyPath = await question('SSL private key file path: ');
    config.ssl.certPath = await question('SSL certificate file path: ');
    
    try {
      await fs.access(config.ssl.keyPath);
      await fs.access(config.ssl.certPath);
      console.log('✅ SSL certificate files found');
    } catch (error) {
      console.log('⚠️  Warning: SSL certificate files not found. Please ensure they exist before starting the server.');
    }
  } else {
    config.ssl = { enabled: false };
  }
  
  console.log('\n=== API Key Setup ===');
  const apiKeys = [];
  
  let addMoreKeys = true;
  while (addMoreKeys) {
    console.log(`\n--- API Key ${apiKeys.length + 1} ---`);
    const name = await question('API key name (e.g., "producer-abc"): ');
    
    if (!name) {
      console.log('API key name is required. Skipping...');
      continue;
    }
    
    const key = generateApiKey();
    
    console.log('\nSelect permissions (comma-separated):');
    console.log('  transfers - Allow posting transfer manifests');
    console.log('  lab-results - Allow posting lab results');
    console.log('  all - Both permissions');
    
    const permissionsInput = await question('Permissions (default: all): ');
    let permissions;
    
    if (permissionsInput === 'transfers') {
      permissions = ['transfers'];
    } else if (permissionsInput === 'lab-results') {
      permissions = ['lab-results'];
    } else {
      permissions = ['transfers', 'lab-results'];
    }
    
    const apiKey = {
      name,
      key,
      created: new Date().toISOString(),
      permissions
    };
    
    apiKeys.push(apiKey);
    
    console.log(`\n✅ API Key created:`);
    console.log(`   Name: ${name}`);
    console.log(`   Key: ${key}`);
    console.log(`   Permissions: ${permissions.join(', ')}`);
    console.log(`\n⚠️  IMPORTANT: Save this API key securely. It will be needed for authentication.`);
    
    const continueAdding = await question('\nAdd another API key? (y/N): ');
    addMoreKeys = continueAdding.toLowerCase() === 'y' || continueAdding.toLowerCase() === 'yes';
  }
  
  if (apiKeys.length === 0) {
    console.log('\n⚠️  No API keys created. You can add them later by running the setup wizard again.');
  }
  
  console.log('\n=== Saving Configuration ===');
  
  try {
    await fs.writeFile('./config.json', JSON.stringify(config, null, 2));
    console.log('✅ Configuration saved to config.json');
    
    await fs.writeFile('./api-keys.json', JSON.stringify(apiKeys, null, 2));
    console.log('✅ API keys saved to api-keys.json');
    
    console.log('\n🎉 Setup complete! Your WCIA Data Exchange server is ready to start.\n');
    console.log('To start the server, run:');
    console.log('  npm start\n');
    
    if (config.ssl.enabled) {
      console.log(`Server will be available at: https://${config.host}:${config.port}`);
    } else {
      console.log(`Server will be available at: http://${config.host}:${config.port}`);
    }
    
    console.log('\nEndpoints:');
    console.log('  GET  /ping                     - Basic connectivity test');
    console.log('  GET  /health                   - Health check');
    console.log('  GET  /api/v1/health           - Authenticated health check');
    console.log('  POST /api/v1/transfers/manifest - Submit transfer manifest');
    console.log('  POST /api/v1/lab-results      - Submit lab results');
    
    if (apiKeys.length > 0) {
      console.log('\n📋 API Keys Summary:');
      apiKeys.forEach((key, index) => {
        console.log(`  ${index + 1}. ${key.name}: ${key.key}`);
      });
      console.log('\n⚠️  Store these API keys securely!');
    }
    
  } catch (error) {
    console.error('❌ Error saving configuration:', error.message);
    process.exit(1);
  }
}

async function main() {
  try {
    const configExists = await fs.access('./config.json').then(() => true).catch(() => false);
    const keysExist = await fs.access('./api-keys.json').then(() => true).catch(() => false);
    
    if (configExists || keysExist) {
      console.log('⚠️  Existing configuration detected.');
      const overwrite = await question('Overwrite existing configuration? (y/N): ');
      
      if (overwrite.toLowerCase() !== 'y' && overwrite.toLowerCase() !== 'yes') {
        console.log('Setup cancelled. Existing configuration preserved.');
        rl.close();
        return;
      }
    }
    
    await setupWizard();
  } catch (error) {
    console.error('❌ Setup failed:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  main();
}