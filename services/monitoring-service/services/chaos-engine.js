/**
 * NEXUSDIST Chaos Engineering Simulation Engine
 * Injects fault scenarios: latency spikes, service crashes, network drops, and circuit trips
 */

const { getLogger } = require('../../../shared/utils/logger');
const { serviceRegistry } = require('../../../shared/service-discovery/service-registry');
const { circuitBreakerManager } = require('../../../shared/circuit-breaker/circuit-breaker-manager');
const { raftCluster } = require('../../../shared/consensus/raft-cluster');
const { eventBus } = require('../../../shared/events/event-bus');
const { SystemEvents } = require('../../../shared/constants/events');
const { ServiceStatus } = require('../../../shared/constants/service-status');

class ChaosEngine {
  constructor() {
    this.logger = getLogger('chaos-engine');
    this.activeFaults = new Map(); // faultId -> fault object
  }

  injectLatency(serviceName, latencyMs = 2000, durationSec = 30) {
    const faultId = `latency_${serviceName}_${Date.now()}`;
    const fault = {
      id: faultId,
      type: 'LATENCY_INJECTION',
      target: serviceName,
      latencyMs,
      durationSec,
      startedAt: new Date().toISOString()
    };

    this.activeFaults.set(faultId, fault);
    this.logger.warn(`Chaos Injected: ${latencyMs}ms latency into service '${serviceName}' for ${durationSec}s`);

    eventBus.emit(SystemEvents.CHAOS_LATENCY_INJECTED, fault, { sourceService: 'monitoring-service' });

    setTimeout(() => {
      this.activeFaults.delete(faultId);
      this.logger.info(`Chaos Recovered: Latency injection ended for '${serviceName}'`);
      eventBus.emit(SystemEvents.CHAOS_RECOVERED, { faultId, serviceName }, { sourceService: 'monitoring-service' });
    }, durationSec * 1000);

    return fault;
  }

  simulateServiceCrash(serviceName) {
    const instances = serviceRegistry.getInstances(serviceName);
    if (instances.length > 0) {
      const target = instances[0];
      serviceRegistry.heartbeat(serviceName, target.id, { status: ServiceStatus.CRITICAL });
      this.logger.warn(`Chaos Injected: Crashed instance ${target.id} of service '${serviceName}'`);

      eventBus.emit(SystemEvents.CHAOS_FAILURE_INJECTED, {
        serviceName,
        instanceId: target.id,
        reason: 'Chaos Monkey simulation crash'
      }, { sourceService: 'monitoring-service' });

      // Auto-recover after 15 seconds
      setTimeout(() => {
        serviceRegistry.heartbeat(serviceName, target.id, { status: ServiceStatus.HEALTHY });
        this.logger.info(`Chaos Recovered: Service instance ${target.id} healthy again`);
        eventBus.emit(SystemEvents.CHAOS_RECOVERED, { serviceName, instanceId: target.id }, { sourceService: 'monitoring-service' });
      }, 15000);

      return { crashed: true, instanceId: target.id, serviceName };
    }
    return { crashed: false, reason: 'No active instances found' };
  }

  tripCircuitBreaker(serviceName) {
    const breaker = circuitBreakerManager.getBreaker(serviceName);
    breaker.trip('Chaos Engineering manual circuit trip');
    return breaker.getSnapshot();
  }

  resetCircuitBreaker(serviceName) {
    const breaker = circuitBreakerManager.getBreaker(serviceName);
    breaker.reset();
    return breaker.getSnapshot();
  }

  simulateRaftPartition(nodeId = 'raft_node_1') {
    raftCluster.isolateNode(nodeId);
    setTimeout(() => {
      raftCluster.reconnectNode(nodeId);
    }, 15000);
    return { isolatedNode: nodeId, durationSec: 15 };
  }

  getActiveFaults() {
    return Array.from(this.activeFaults.values());
  }
}

module.exports = new ChaosEngine();
