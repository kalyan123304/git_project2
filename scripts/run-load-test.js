/**
 * NEXUSDIST - High-Throughput Load Test & Concurrency Benchmark
 * Generates parallel synthetic requests to benchmark API Gateway throughput (RPS),
 * latency percentiles (p50, p99), error rates, and load balancing distribution.
 */

'use strict';

const http = require('http');

async function runLoadTest(totalRequests = 1000, concurrency = 20) {
  console.log('\n' + '='.repeat(70));
  console.log('  ⚡ NEXUSDIST – CLUSTER LOAD & BENCHMARK HARNESS');
  console.log(`  Requests: ${totalRequests} | Concurrency: ${concurrency}`);
  console.log('='.repeat(70) + '\n');

  const startTime = Date.now();
  const latencies = [];
  let successful = 0;
  let failed = 0;

  let requestIndex = 0;

  async function worker() {
    while (requestIndex < totalRequests) {
      requestIndex++;
      const reqStart = Date.now();

      try {
        await makeSingleRequest('/health');
        const dur = Date.now() - reqStart;
        latencies.push(dur);
        successful++;
      } catch (e) {
        failed++;
      }
    }
  }

  function makeSingleRequest(path) {
    return new Promise((resolve, reject) => {
      const req = http.get({
        hostname: 'localhost',
        port: 3000,
        path
      }, (res) => {
        res.resume();
        if (res.statusCode >= 200 && res.statusCode < 400) {
          resolve();
        } else {
          reject(new Error(`Status ${res.statusCode}`));
        }
      });

      req.on('error', reject);
      req.setTimeout(3000, () => {
        req.destroy();
        reject(new Error('Timeout'));
      });
    });
  }

  // Launch workers
  const workers = [];
  for (let i = 0; i < concurrency; i++) {
    workers.push(worker());
  }

  await Promise.all(workers);

  const totalTimeMs = Date.now() - startTime;
  const rps = Math.round((successful / (totalTimeMs / 1000)) * 10) / 10;

  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p90 = latencies[Math.floor(latencies.length * 0.9)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;

  console.log('--- BENCHMARK RESULTS ---');
  console.log(`Total Duration:       ${totalTimeMs}ms`);
  console.log(`Throughput:           ${rps} requests/sec`);
  console.log(`Successful Requests:  ${successful}`);
  console.log(`Failed Requests:      ${failed}`);
  console.log(`p50 Latency:          ${p50}ms`);
  console.log(`p90 Latency:          ${p90}ms`);
  console.log(`p99 Latency:          ${p99}ms`);
  console.log('='.repeat(70) + '\n');
}

if (require.main === module) {
  runLoadTest(500, 10);
}

module.exports = { runLoadTest };
