/**
 * NEXUSDIST - User & Distributed Workflow Funnel Analyzer
 * Measures stage-by-stage throughput and identifies bottleneck drop-offs
 * across distributed workflows (e.g. Ingest -> Validate -> Process -> Store -> Notify).
 */

'use strict';

class FunnelAnalyzer {
  constructor(stages = ['INGEST', 'VALIDATE', 'PROCESS', 'STORE', 'NOTIFY']) {
    this.stages = stages;
    this.events = []; // Array of { entityId, stage, timestamp }
  }

  recordStage(entityId, stage) {
    if (!this.stages.includes(stage)) return;
    this.events.push({
      entityId,
      stage,
      timestamp: Date.now()
    });
  }

  getFunnelReport() {
    // Collect unique entityIds at each stage
    const stageSets = {};
    this.stages.forEach(s => stageSets[s] = new Set());

    for (const ev of this.events) {
      if (stageSets[ev.stage]) {
        stageSets[ev.stage].add(ev.entityId);
      }
    }

    const report = [];
    let initialCount = stageSets[this.stages[0]] ? stageSets[this.stages[0]].size : 0;
    let prevCount = initialCount;

    for (let i = 0; i < this.stages.length; i++) {
      const stageName = this.stages[i];
      const count = stageSets[stageName] ? stageSets[stageName].size : 0;
      const overallConversion = initialCount > 0 ? ((count / initialCount) * 100).toFixed(1) + '%' : '0%';
      const stepDropoff = prevCount > 0 ? (((prevCount - count) / prevCount) * 100).toFixed(1) + '%' : '0%';

      report.push({
        stepIndex: i + 1,
        stage: stageName,
        entitiesCount: count,
        overallConversion,
        stepDropoff
      });

      prevCount = count;
    }

    return {
      stagesCount: this.stages.length,
      initialVolume: initialCount,
      finalVolume: prevCount,
      overallEfficiency: initialCount > 0 ? ((prevCount / initialCount) * 100).toFixed(1) + '%' : '100%',
      funnel: report
    };
  }
}

module.exports = FunnelAnalyzer;
