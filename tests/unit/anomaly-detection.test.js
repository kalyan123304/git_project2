/**
 * Unit Tests - Real-Time Telemetry Anomaly Detection
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { AnomalyDetector, WelfordAccumulator, EWMA, HoltWintersDoubleSmoothing } = require('../../shared/anomaly-detection');

describe('Anomaly Detection Engine Tests', () => {
  it('Welford Accumulator should compute accurate online mean and standard deviation', () => {
    const acc = new WelfordAccumulator();
    const values = [10, 12, 14, 16, 18];
    values.forEach(v => acc.update(v));

    expect(acc.mean).toBe(14);
    expect(acc.getStandardDeviation()).toBeGreaterThan(3.1);
  });

  it('EWMA should smooth noisy data points', () => {
    const ewma = new EWMA(0.2);
    ewma.update(100);
    ewma.update(200);

    expect(ewma.get()).toBe(120); // 0.2*200 + 0.8*100 = 120
  });

  it('AnomalyDetector should detect sudden latency spike anomalies', () => {
    const detector = new AnomalyDetector({ zThreshold: 2.5, minSamples: 10 });

    // Feed normal baseline data around 20ms
    for (let i = 0; i < 20; i++) {
      const normalValue = 20 + (Math.sin(i) * 2);
      const res = detector.evaluate('api.latency', normalValue);
      expect(res.isAnomaly).toBe(false);
    }

    // Sudden extreme spike: 250ms
    const spikeResult = detector.evaluate('api.latency', 250);
    expect(spikeResult.isAnomaly).toBe(true);
    expect(spikeResult.anomalyScore).toBeGreaterThan(2.5);
  });
});
