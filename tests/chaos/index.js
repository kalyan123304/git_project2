/**
 * NEXUSDIST Chaos Engineering Master Suite Runner
 */

'use strict';

const { runAllSuites } = require('../test-framework');

// Load Chaos Test Suites
require('./network-partition.test');
require('./circuit-breaker-recovery.test');

if (require.main === module) {
  runAllSuites().then((res) => {
    if (!res.success) {
      process.exit(1);
    }
  });
}

module.exports = { runChaosTests: runAllSuites };
