/**
 * NEXUSDIST - Multi-Service Orchestrator & Launcher
 * Starts all microservices in separate child processes or unified in-process cluster,
 * routes console logs with colored prefixes, and handles graceful cluster shutdown.
 */

'use strict';

const path = require('path');
const { spawn } = require('child_process');

const SERVICES = [
  { name: 'auth-service', script: 'services/auth-service/server.js', port: 3001, color: '\x1b[32m' },
  { name: 'user-service', script: 'services/user-service/server.js', port: 3002, color: '\x1b[34m' },
  { name: 'task-service', script: 'services/task-service/server.js', port: 3003, color: '\x1b[35m' },
  { name: 'notification-service', script: 'services/notification-service/server.js', port: 3004, color: '\x1b[36m' },
  { name: 'analytics-service', script: 'services/analytics-service/server.js', port: 3005, color: '\x1b[33m' },
  { name: 'monitoring-service', script: 'services/monitoring-service/server.js', port: 3006, color: '\x1b[31m' },
  { name: 'api-gateway', script: 'services/api-gateway/server.js', port: 3000, color: '\x1b[37m\x1b[1m' }
];

const RESET_COLOR = '\x1b[0m';
const runningProcesses = [];

console.log('\n' + '='.repeat(70));
console.log('  🪐 NEXUSDIST – Enterprise Distributed Systems Platform');
console.log('  Launching 7 Microservices Mesh + Web Console...');
console.log('='.repeat(70) + '\n');

function launchService(svc) {
  const fullPath = path.resolve(__dirname, '..', svc.script);
  const child = spawn(process.execPath, [fullPath], {
    env: Object.assign({}, process.env, { PORT: svc.port, SERVICE_NAME: svc.name }),
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const prefix = `${svc.color}[${svc.name.padEnd(20)}]${RESET_COLOR} `;

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach(line => {
      if (line.trim()) console.log(`${prefix} ${line}`);
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach(line => {
      if (line.trim()) console.error(`${prefix} \x1b[31m${line}${RESET_COLOR}`);
    });
  });

  child.on('exit', (code, signal) => {
    console.log(`${prefix} Process exited with code ${code || signal}`);
  });

  runningProcesses.push({ name: svc.name, child });
}

// Sequential startup with small delay to let discovery initialize
async function startCluster() {
  for (const svc of SERVICES) {
    launchService(svc);
    await new Promise(r => setTimeout(r, 400));
  }

  console.log('\n' + '='.repeat(70));
  console.log('  🚀 NEXUSDIST Cluster Online!');
  console.log('  🌐 Web Console:       http://localhost:3000');
  console.log('  📊 API Gateway:       http://localhost:3000/api');
  console.log('  📈 Prometheus Scrape: http://localhost:3000/metrics');
  console.log('='.repeat(70) + '\n');
}

function shutdown() {
  console.log('\nShutting down NEXUSDIST cluster gracefully...');
  for (const p of runningProcesses) {
    p.child.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startCluster();
