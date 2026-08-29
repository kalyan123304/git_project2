/**
 * NEXUSDIST Analytics Service - Complete Routes Definition
 * Mounts Traffic Analytics, Percentiles, SLO/SLA Trackers, Funnels, and Reports.
 */

'use strict';

const { Router } = require('../../../shared/http');
const analyticsController = require('../controllers/analytics-controller');
const PercentileCalculator = require('../processors/percentile-calculator');
const SLACalculator = require('../processors/sla-calculator');
const FunnelAnalyzer = require('../processors/funnel-analyzer');
const ReportGenerator = require('../reports/report-generator');
const { getDatabase } = require('../../../database');

const router = new Router();
const percentileCalc = new PercentileCalculator();
const defaultFunnel = new FunnelAnalyzer();

// Seed initial percentiles
for (let i = 0; i < 500; i++) {
  percentileCalc.record(Math.floor(Math.random() * 80) + 15);
}
// Add 5 tail latency spikes
[350, 480, 720, 1100, 1450].forEach(spk => percentileCalc.record(spk));

// 1. Core Analytics Summary & Timeseries
router.get('/summary', (req, res) => analyticsController.getSummary(req, res));
router.get('/timeseries', (req, res) => analyticsController.getTimeSeries(req, res));
router.get('/services', (req, res) => analyticsController.getServiceAnalytics(req, res));

// 2. High-Precision Latency Percentiles (p50 to p99.9)
router.get('/percentiles', (req, res) => {
  res.success(percentileCalc.getPercentiles());
});

// 3. Google SRE SLO / SLA & Error Budget Burn Rate
router.get('/slo', (req, res) => {
  const db = getDatabase();
  const services = db.getStore('services').getAll() || [];
  const report = SLACalculator.evaluateClusterSLOs(services);
  res.success({ totalServices: services.length, slos: report });
});

// 4. Workflow Conversion Funnel
router.get('/funnel', (req, res) => {
  // Simulate funnel samples
  for (let i = 0; i < 200; i++) {
    const id = `ent_${i}`;
    defaultFunnel.recordStage(id, 'INGEST');
    if (i < 190) defaultFunnel.recordStage(id, 'VALIDATE');
    if (i < 175) defaultFunnel.recordStage(id, 'PROCESS');
    if (i < 168) defaultFunnel.recordStage(id, 'STORE');
    if (i < 165) defaultFunnel.recordStage(id, 'NOTIFY');
  }
  res.success(defaultFunnel.getFunnelReport());
});

// 5. Automated Executive Reports & CSV Export
router.get('/reports/executive', (req, res) => {
  const db = getDatabase();
  const services = db.getStore('services').getAll() || [];
  const tasks = db.getStore('tasks').getAll() || [];
  const report = ReportGenerator.generateExecutiveReport(services, tasks);
  res.success(report);
});

router.get('/reports/slo-csv', (req, res) => {
  const db = getDatabase();
  const services = db.getStore('services').getAll() || [];
  const csv = ReportGenerator.exportSLOCSV(services);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="nexusdist-slo-report.csv"');
  res.send(csv);
});

module.exports = router;
