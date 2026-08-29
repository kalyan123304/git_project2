/**
 * Master Unit Tests Runner
 */

'use strict';

const { runAllSuites } = require('../test-framework');

// Require all unit test suites
require('./vector-clock.test');
require('./consistent-hash.test');
require('./circuit-breaker.test');
require('./rate-limiter.test');
require('./distributed-lock.test');
require('./btree.test');
require('./wal.test');
require('./replication.test');
require('./query-planner.test');
require('./gossip.test');
require('./saga.test');
require('./event-sourcing.test');
require('./bloom-filter.test');
require('./merkle-tree.test');
require('./distributed-cache.test');
require('./anomaly-detection.test');
require('./metrics.test');
require('./security.test');
require('./message-queue.test');
require('./tiered-rate-limiter.test');

if (require.main === module) {
  runAllSuites().then(res => {
    if (!res.success) {
      process.exit(1);
    }
  });
}

module.exports = { runUnitTests: runAllSuites };
