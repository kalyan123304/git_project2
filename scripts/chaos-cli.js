/**
 * NEXUSDIST - Chaos Engineering Command-Line Utility
 * Injects latency, packet drops, or kills microservices from the terminal.
 */

'use strict';

const http = require('http');

async function triggerChaos(targetService, faultType, durationSec = 15) {
  console.log(`\n💥 Injecting ${faultType} into service '${targetService}' for ${durationSec}s...`);

  const payload = JSON.stringify({
    targetService,
    faultType,
    params: { durationMs: durationSec * 1000 }
  });

  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/monitoring/chaos/experiments/run',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    }
  };

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log(`Response [${res.statusCode}]:`, data);
    });
  });

  req.on('error', (err) => {
    console.error('Chaos Injection Error:', err.message);
  });

  req.write(payload);
  req.end();
}

if (require.main === module) {
  const service = process.argv[2] || 'auth-service';
  const fault = process.argv[3] || 'LATENCY_INJECTION';
  triggerChaos(service, fault);
}

module.exports = { triggerChaos };
