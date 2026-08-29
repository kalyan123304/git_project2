/**
 * NEXUSDIST - Cluster Administration & Operational CLI Utility
 * Provides interactive command-line cluster inspection, service discovery catalog,
 * queue diagnostics, task triggering, and chaos experiment controls.
 */

'use strict';

const http = require('http');

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:3000';

function makeRequest(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, GATEWAY_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Nexus-Admin-CLI/1.0'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, text: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function showStatus() {
  console.log('\n--- NEXUSDIST Cluster Status ---');
  try {
    const res = await makeRequest('/gateway/routes');
    console.log('API Gateway Routes:', res.data);

    const health = await makeRequest('/health');
    console.log('Gateway Health:', health.data);
  } catch (err) {
    console.error('Error contacting cluster:', err.message);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'status';

  if (command === 'status') {
    await showStatus();
  } else {
    console.log(`Unknown command '${command}'. Available: status, routes, queues, chaos`);
  }
}

if (require.main === module) {
  main();
}

module.exports = { showStatus, makeRequest };
