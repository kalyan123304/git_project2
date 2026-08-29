/**
 * NEXUSDIST Circuit Breaker Metrics Aggregator
 */

class BreakerMetricsCollector {
  constructor(manager) {
    this.manager = manager;
    this.history = [];
    this.maxHistoryLength = 1000;
  }

  recordTrip(event) {
    this.history.unshift({
      id: `${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      ...event
    });
    if (this.history.length > this.maxHistoryLength) {
      this.history.pop();
    }
  }

  getTripHistory(serviceName = null, limit = 50) {
    let list = this.history;
    if (serviceName) {
      list = list.filter(item => item.service === serviceName);
    }
    return list.slice(0, limit);
  }

  getGlobalHealthSummary() {
    const snapshots = this.manager.getAllSnapshots();
    let totalBreakers = 0;
    let closedCount = 0;
    let openCount = 0;
    let halfOpenCount = 0;

    for (const snap of Object.values(snapshots)) {
      totalBreakers++;
      if (snap.state === 'CLOSED') closedCount++;
      else if (snap.state === 'OPEN') openCount++;
      else if (snap.state === 'HALF_OPEN') halfOpenCount++;
    }

    return {
      totalBreakers,
      closedCount,
      openCount,
      halfOpenCount,
      systemHealth: openCount > 0 ? 'DEGRADED' : 'OPTIMAL',
      breakers: snapshots
    };
  }
}

module.exports = BreakerMetricsCollector;
