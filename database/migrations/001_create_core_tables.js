/**
 * Migration 001: Create Core Tables (Users, Tasks, Services, Events, Metrics, Alerts, Traces, Logs)
 */

'use strict';

const { Schemas } = require('../schemas');

module.exports = {
  id: '001_create_core_tables',
  name: 'Create initial core database tables',
  async up(database) {
    for (const [name, schema] of Object.entries(Schemas)) {
      if (!database.hasTable(name)) {
        database.createTable(name, schema);
      }
    }
  },
  async down(database) {
    for (const name of Object.keys(Schemas)) {
      if (database.hasTable(name)) {
        database.dropTable(name);
      }
    }
  }
};
