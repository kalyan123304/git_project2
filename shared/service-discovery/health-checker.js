/**
 * NEXUSDIST Active HTTP Health Checker
 * Probes registered service instances periodically to detect offline/degraded nodes
 */

const http = require('http');
const { ServiceStatus } = require('../constants/service-status');
const { getLogger } = require('../utils/logger');

class HealthChecker {
  constructor(registry, options = {}) {
    this.registry = registry;
    this.logger = getLogger('health-checker');
    this.intervalMs = options.intervalMs || 5000;
    this.timeoutMs = options.timeoutMs || 2000;
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => this.checkAll(), this.intervalMs);
    if (this.timer.unref) this.timer.unref();
    this.logger.info(`Health Checker started (interval: ${this.intervalMs}ms)`);
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async checkAll() {
    const services = this.registry.getAllServices();
    for (const [svcName, svcData] of Object.entries(services)) {
      for (const inst of svcData.instances) {
        await this.checkInstance(svcName, inst);
      }
    }
  }

  async checkInstance(serviceName, instance) {
    const healthUrl = `${instance.url}/health`;
    const startTime = Date.now();

    try {
      const response = await this._httpGet(healthUrl, this.timeoutMs);
      const latency = Date.now() - startTime;

      if (response.statusCode >= 200 && response.statusCode < 300) {
        let status = ServiceStatus.HEALTHY;
        if (latency > 500) {
          status = ServiceStatus.WARNING;
        }
        this.registry.heartbeat(serviceName, instance.id, {
          status,
          latencyEMA: latency,
          cpuPercent: response.data ? response.data.cpuPercent : undefined,
          memoryMb: response.data ? response.data.memoryMb : undefined
        });
      } else {
        this.registry.heartbeat(serviceName, instance.id, {
          status: ServiceStatus.CRITICAL
        });
      }
    } catch (err) {
      this.registry.heartbeat(serviceName, instance.id, {
        status: ServiceStatus.OFFLINE
      });
    }
  }

  _httpGet(urlStr, timeoutMs) {
    return new Promise((resolve, reject) => {
      try {
        const urlObj = new URL(urlStr);
        const req = http.request(
          {
            hostname: urlObj.hostname,
            port: urlObj.port,
            path: urlObj.pathname,
            method: 'GET',
            timeout: timeoutMs
          },
          (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
              let parsed = null;
              try { parsed = JSON.parse(data); } catch { parsed = data; }
              resolve({ statusCode: res.statusCode, data: parsed });
            });
          }
        );

        req.on('timeout', () => {
          req.destroy(new Error(`Health probe timeout after ${timeoutMs}ms`));
        });

        req.on('error', err => reject(err));
        req.end();
      } catch (err) {
        reject(err);
      }
    });
  }
}

module.exports = HealthChecker;
