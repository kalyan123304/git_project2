/**
 * NEXUSDIST - Standalone Database Seeder Script
 * Populates tables with realistic sample users, tasks, services, logs, metrics, and alerts.
 */

'use strict';

const DataSeeder = require('../database/seeders/seed-generator');

console.log('🌱 Starting NEXUSDIST Database Seed Operation...');
const start = Date.now();

try {
  DataSeeder.seedAll();
  const duration = Date.now() - start;
  console.log(`✅ Database successfully seeded in ${duration}ms!`);
  process.exit(0);
} catch (err) {
  console.error('❌ Seeding failed:', err);
  process.exit(1);
}
