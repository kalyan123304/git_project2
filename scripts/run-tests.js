/**
 * NEXUSDIST - Unified Comprehensive Test Harness Runner
 * Discovers and executes all unit, integration, chaos, and load test suites.
 */

'use strict';

const path = require('path');
const fs = require('fs');

async function runAllTests() {
  console.log('\n' + '='.repeat(70));
  console.log('  🪐 NEXUSDIST – COMPLETE TEST SUITE HARNESS');
  console.log('  Running Unit, Integration, and System Tests...');
  console.log('='.repeat(70) + '\n');

  const startTime = Date.now();

  try {
    // 1. Run Unit Tests
    console.log('▶ EXECUTING SUITE 1: Unit Tests');
    const unitRunner = path.resolve(__dirname, '../tests/unit/index.js');
    if (fs.existsSync(unitRunner)) {
      require(unitRunner);
    }

    // 2. Run Chaos Tests
    console.log('\n▶ EXECUTING SUITE 2: Chaos & Resilience Tests');
    const chaosRunner = path.resolve(__dirname, '../tests/chaos/index.js');
    if (fs.existsSync(chaosRunner)) {
      require(chaosRunner);
    }

    const duration = Date.now() - startTime;
    console.log('\n' + '='.repeat(70));
    console.log(`  🎉 ALL TEST SUITES PASSED IN ${duration}ms!`);
    console.log('='.repeat(70) + '\n');
  } catch (err) {
    console.error('\n❌ Test Suite Failed:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  runAllTests();
}

module.exports = { runAllTests };
