/**
 * NEXUSDIST Synthetic Load & Metric Stream Generator
 * Simulates active cluster fluctuations, request traffic, CPU load, and memory usage
 */

const { database } = require('../../../database');
const { serviceRegistry } = require('../../../shared/service-discovery/service-registry');
const alertEvaluator = require('./alert-evaluator');

class SyntheticLoadGenerator {
  constructor() {
    this.timer = null;
    this.tick = 0;
  }

  start() {
    this.timer = setInterval(() => this._generateCycle(), 3000);
    if (this.timer.unref) this.timer.unref();
  }

  _generateCycle() {
    this.tick++;
    const metricTable = database.getTable('metrics');

    // Cluster overall metrics
    const cpu = Math.round((20 + Math.sin(this.tick / 5) * 12 + Math.random() * 8) * 10) / 10;
    const memory = Math.round((45 + Math.cos(this.tick / 6) * 10 + Math.random() * 5) * 10) / 10;
    const rps = Math.floor(140 + Math.sin(this.tick / 4) * 50 + Math.random() * 25);
    const errors = Math.max(0, Math.round((Math.random() < 0.1 ? Math.random() * 1.5 : 0.05) * 100) / 100);
    const latency = Math.floor(15 + Math.sin(this.tick / 3) * 6 + Math.random() * 10);

    metricTable.insert({
      timestamp: new Date().toISOString(),
      cpuUsage: cpu,
      memoryUsage: memory,
      requestRate: rps,
      errorRate: errors,
      avgLatency: latency
    });

    // Update service registry instance heartbeats with dynamic telemetry
    const services = serviceRegistry.getAllServices();
    for (const [svcName, svcData] of Object.entries(services)) {
      for (const inst of svcData.instances) {
        const instCpu = Math.round((cpu + (Math.random() * 6 - 3)) * 10) / 10;
        const instMemory = Math.round(80 + Math.random() * 60);
        const instActive = Math.floor(Math.random() * 15) + 1;

        serviceRegistry.heartbeat(svcName, inst.id, {
          cpuPercent: instCpu,
          memoryMb: instMemory,
          activeRequests: instActive
        });

        alertEvaluator.evaluateTelemetry(svcName, {
          cpu: instCpu,
          errorRate: errors
        });
      }
    }
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = new SyntheticLoadGenerator();
