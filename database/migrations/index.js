/**
 * NEXUSDIST - Database Migrations Index
 */

'use strict';

const MigrationRunner = require('./migration-runner');
const m001 = require('./001_create_core_tables');
const m002 = require('./002_add_secondary_indexes');
const m003 = require('./003_add_distributed_partitions');

function createMigrationRunner(database) {
  const runner = new MigrationRunner(database);
  runner.register(m001);
  runner.register(m002);
  runner.register(m003);
  return runner;
}

module.exports = {
  MigrationRunner,
  createMigrationRunner
};
