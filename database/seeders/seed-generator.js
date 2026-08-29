/**
 * NEXUSDIST Realistic Enterprise Data Seeder
 * Populates realistic users, microservices, tasks, logs, metrics, queues, and alerts
 */

const { database } = require('../index');
const CryptoUtils = require('../../shared/utils/crypto');
const { Roles } = require('../../shared/constants/roles');
const { TaskStatus, TaskPriority, TaskType } = require('../../shared/constants/task-status');
const { ServiceStatus } = require('../../shared/constants/service-status');
const { AlertSeverity, AlertStatus, LogLevels } = require('../../shared/constants/alert-severity');
const { getLogger } = require('../../shared/utils/logger');

const logger = getLogger('database:seeder');

class DataSeeder {
  static async seedAll() {
    logger.info('Starting enterprise database seeding...');

    this.seedUsers();
    this.seedServices();
    this.seedTasks();
    this.seedAlerts();
    this.seedLogs();
    this.seedMetrics();

    logger.info('Database seeding completed successfully!');
  }

  static seedUsers() {
    const userTable = database.getTable('users');
    userTable.truncate();

    const users = [
      {
        id: 'usr_admin_001',
        username: 'admin',
        email: 'admin@nexusdist.io',
        passwordHash: CryptoUtils.hashPasswordSync('Admin@12345'),
        fullName: 'Alexander Wright',
        role: Roles.ADMIN,
        department: 'Infrastructure & SRE',
        status: 'ACTIVE',
        lastLoginAt: new Date().toISOString(),
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
      },
      {
        id: 'usr_mgr_001',
        username: 'sarah.manager',
        email: 'sarah.m@nexusdist.io',
        passwordHash: CryptoUtils.hashPasswordSync('Manager@12345'),
        fullName: 'Sarah Chen',
        role: Roles.MANAGER,
        department: 'Platform Engineering',
        status: 'ACTIVE',
        lastLoginAt: new Date(Date.now() - 3600000).toISOString(),
        avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150'
      },
      {
        id: 'usr_dev_001',
        username: 'marcus.dev',
        email: 'marcus.v@nexusdist.io',
        passwordHash: CryptoUtils.hashPasswordSync('Dev@12345'),
        fullName: 'Marcus Vance',
        role: Roles.DEVELOPER,
        department: 'Core Microservices',
        status: 'ACTIVE',
        lastLoginAt: new Date(Date.now() - 7200000).toISOString(),
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'
      },
      {
        id: 'usr_dev_002',
        username: 'elena.rostova',
        email: 'elena.r@nexusdist.io',
        passwordHash: CryptoUtils.hashPasswordSync('Dev@12345'),
        fullName: 'Elena Rostova',
        role: Roles.DEVELOPER,
        department: 'Distributed Systems',
        status: 'ACTIVE',
        lastLoginAt: new Date(Date.now() - 14400000).toISOString(),
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
      },
      {
        id: 'usr_std_001',
        username: 'john.doe',
        email: 'john.doe@nexusdist.io',
        passwordHash: CryptoUtils.hashPasswordSync('User@12345'),
        fullName: 'Johnathan Doe',
        role: Roles.USER,
        department: 'Data Operations',
        status: 'ACTIVE',
        lastLoginAt: new Date(Date.now() - 86400000).toISOString(),
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150'
      }
    ];

    for (const u of users) {
      userTable.insert(u);
    }
    logger.info(`Seeded ${users.length} users`);
  }

  static seedServices() {
    const serviceTable = database.getTable('services');
    serviceTable.truncate();

    const services = [
      {
        id: 'svc_api_gateway',
        serviceName: 'api-gateway',
        port: 4000,
        url: 'http://localhost:4000',
        status: ServiceStatus.HEALTHY,
        version: '1.4.2',
        instances: 2,
        cpuPercent: 18.5,
        memoryMb: 124,
        activeRequests: 14,
        totalRequests: 18450,
        errorRate: 0.12,
        uptimeSeconds: 84200,
        endpoints: ['/api/auth', '/api/users', '/api/tasks', '/api/events', '/api/monitoring']
      },
      {
        id: 'svc_auth_service',
        serviceName: 'auth-service',
        port: 4001,
        url: 'http://localhost:4001',
        status: ServiceStatus.HEALTHY,
        version: '1.2.0',
        instances: 2,
        cpuPercent: 12.3,
        memoryMb: 98,
        activeRequests: 4,
        totalRequests: 9240,
        errorRate: 0.05,
        uptimeSeconds: 84200,
        endpoints: ['/auth/login', '/auth/register', '/auth/refresh', '/auth/verify']
      },
      {
        id: 'svc_user_service',
        serviceName: 'user-service',
        port: 4002,
        url: 'http://localhost:4002',
        status: ServiceStatus.HEALTHY,
        version: '1.1.8',
        instances: 2,
        cpuPercent: 9.8,
        memoryMb: 85,
        activeRequests: 2,
        totalRequests: 6120,
        errorRate: 0.02,
        uptimeSeconds: 84200,
        endpoints: ['/users', '/users/:id', '/users/profile', '/users/activity']
      },
      {
        id: 'svc_task_service',
        serviceName: 'task-service',
        port: 4003,
        url: 'http://localhost:4003',
        status: ServiceStatus.HEALTHY,
        version: '2.0.1',
        instances: 4,
        cpuPercent: 42.1,
        memoryMb: 245,
        activeRequests: 28,
        totalRequests: 34500,
        errorRate: 0.45,
        uptimeSeconds: 84200,
        endpoints: ['/tasks', '/tasks/:id', '/tasks/stats', '/workers']
      },
      {
        id: 'svc_notification_service',
        serviceName: 'notification-service',
        port: 4004,
        url: 'http://localhost:4004',
        status: ServiceStatus.HEALTHY,
        version: '1.0.5',
        instances: 1,
        cpuPercent: 8.4,
        memoryMb: 72,
        activeRequests: 1,
        totalRequests: 4120,
        errorRate: 0.01,
        uptimeSeconds: 84200,
        endpoints: ['/notifications', '/notifications/send', '/templates']
      },
      {
        id: 'svc_analytics_service',
        serviceName: 'analytics-service',
        port: 4005,
        url: 'http://localhost:4005',
        status: ServiceStatus.HEALTHY,
        version: '1.3.4',
        instances: 2,
        cpuPercent: 25.8,
        memoryMb: 198,
        activeRequests: 6,
        totalRequests: 12890,
        errorRate: 0.08,
        uptimeSeconds: 84200,
        endpoints: ['/analytics/overview', '/analytics/timeseries', '/analytics/reports']
      },
      {
        id: 'svc_monitoring_service',
        serviceName: 'monitoring-service',
        port: 4006,
        url: 'http://localhost:4006',
        status: ServiceStatus.HEALTHY,
        version: '1.5.0',
        instances: 1,
        cpuPercent: 15.2,
        memoryMb: 110,
        activeRequests: 5,
        totalRequests: 21400,
        errorRate: 0.01,
        uptimeSeconds: 84200,
        endpoints: ['/monitoring/health', '/monitoring/metrics', '/monitoring/alerts', '/monitoring/chaos']
      }
    ];

    for (const s of services) {
      serviceTable.insert(s);
    }
    logger.info(`Seeded ${services.length} services`);
  }

  static seedTasks() {
    const taskTable = database.getTable('tasks');
    taskTable.truncate();

    const taskTemplates = [
      { title: 'Aggregate Hourly Distributed Telemetry', type: TaskType.METRIC_AGGREGATION, priority: TaskPriority.HIGH, status: TaskStatus.COMPLETED, progress: 100 },
      { title: 'Train Fraud Detection Anomaly Model', type: TaskType.AI_INFERENCE, priority: TaskPriority.CRITICAL, status: TaskStatus.PROCESSING, progress: 68 },
      { title: 'Replicate Postgres Shard Data to Secondary', type: TaskType.DATABASE_BACKUP, priority: TaskPriority.HIGH, status: TaskStatus.COMPLETED, progress: 100 },
      { title: 'Broadcast Weekly SRE Health Digest', type: TaskType.NOTIFICATION_BROADCAST, priority: TaskPriority.NORMAL, status: TaskStatus.QUEUED, progress: 0 },
      { title: 'Warm Distributed Edge Cache Keys', type: TaskType.CACHE_WARMING, priority: TaskPriority.LOW, status: TaskStatus.PENDING, progress: 0 },
      { title: 'Nightly Audit Log Archival (Cold Storage)', type: TaskType.LOG_ARCHIVAL, priority: TaskPriority.NORMAL, status: TaskStatus.COMPLETED, progress: 100 },
      { title: 'Chaos Monkey: Inject 150ms Gateway Jitter', type: TaskType.CHAOS_SIMULATION, priority: TaskPriority.NORMAL, status: TaskStatus.FAILED, progress: 45, error: 'Target instance crashed unexpectedly' },
      { title: 'Rebalance Kafka Partition Offsets', type: TaskType.DATA_PROCESSING, priority: TaskPriority.HIGH, status: TaskStatus.RETRYING, progress: 30, attempts: 2 }
    ];

    for (let i = 0; i < taskTemplates.length; i++) {
      const t = taskTemplates[i];
      taskTable.insert({
        id: `tsk_seed_${String(i + 1).padStart(3, '0')}`,
        title: t.title,
        type: t.type,
        priority: t.priority,
        status: t.status,
        progress: t.progress,
        assignedWorker: t.status === TaskStatus.PROCESSING || t.status === TaskStatus.COMPLETED ? `worker_node_${(i % 4) + 1}` : null,
        attempts: t.attempts || 1,
        maxRetries: 3,
        payload: { batchSize: 5000, targetRegion: 'us-east-1', timeoutMs: 30000 },
        error: t.error || null,
        createdAt: new Date(Date.now() - (i * 1200000)).toISOString(),
        completedAt: t.status === TaskStatus.COMPLETED ? new Date(Date.now() - (i * 600000)).toISOString() : null
      });
    }

    logger.info(`Seeded ${taskTemplates.length} tasks`);
  }

  static seedAlerts() {
    const alertTable = database.getTable('alerts');
    alertTable.truncate();

    const alerts = [
      {
        id: 'alt_001',
        ruleName: 'High Task Service CPU Utilization',
        severity: AlertSeverity.WARNING,
        status: AlertStatus.ACTIVE,
        service: 'task-service',
        metric: 'CPU_USAGE',
        value: '78.4%',
        threshold: '> 75%',
        message: 'Task Service worker pool CPU exceeded 75% for 3 consecutive intervals',
        triggeredAt: new Date(Date.now() - 900000).toISOString()
      },
      {
        id: 'alt_002',
        ruleName: 'Circuit Breaker Tripped on Notification Dispatcher',
        severity: AlertSeverity.CRITICAL,
        status: AlertStatus.ACKNOWLEDGED,
        service: 'notification-service',
        metric: 'CIRCUIT_OPEN',
        value: 'OPEN',
        threshold: '5 Consecutive Failures',
        message: 'External SMS Gateway endpoint unreachable; Circuit Breaker transitioned to OPEN state',
        triggeredAt: new Date(Date.now() - 3600000).toISOString(),
        acknowledgedBy: 'Alexander Wright'
      },
      {
        id: 'alt_003',
        ruleName: 'Database Pool Acquire Timeout Peak',
        severity: AlertSeverity.INFO,
        status: AlertStatus.RESOLVED,
        service: 'api-gateway',
        metric: 'DB_CONNECTION_LEAK',
        value: '480ms',
        threshold: '> 400ms',
        message: 'Transient spike in database pool latency resolved automatically after connection reaper cycle',
        triggeredAt: new Date(Date.now() - 7200000).toISOString(),
        resolvedAt: new Date(Date.now() - 5400000).toISOString()
      }
    ];

    for (const a of alerts) {
      alertTable.insert(a);
    }
    logger.info(`Seeded ${alerts.length} alerts`);
  }

  static seedLogs() {
    const logTable = database.getTable('logs');
    logTable.truncate();

    const sampleLogs = [
      { service: 'api-gateway', level: LogLevels.INFO, message: 'Incoming request POST /api/tasks (traceId: 4bf92f3577b3)' },
      { service: 'auth-service', level: LogLevels.INFO, message: 'JWT token issued for user admin (Role: ADMIN)' },
      { service: 'task-service', level: LogLevels.INFO, message: 'Dispatched task tsk_seed_002 to worker_node_2' },
      { service: 'task-service', level: LogLevels.WARN, message: 'Task queue depth reached 45 messages (Threshold: 50)' },
      { service: 'analytics-service', level: LogLevels.INFO, message: 'Computed p99 latency rollup for cluster: 24.2ms' },
      { service: 'monitoring-service', level: LogLevels.INFO, message: 'Service health check heartbeat sweep passed for 7 services' },
      { service: 'notification-service', level: LogLevels.ERROR, message: 'Webhook delivery failed to https://hooks.slack.com/services/xxx (HTTP 503)' }
    ];

    for (let i = 0; i < sampleLogs.length; i++) {
      const l = sampleLogs[i];
      logTable.insert({
        id: `log_${String(i + 1).padStart(3, '0')}`,
        service: l.service,
        level: l.level,
        message: l.message,
        timestamp: new Date(Date.now() - (i * 300000)).toISOString()
      });
    }

    logger.info(`Seeded ${sampleLogs.length} logs`);
  }

  static seedMetrics() {
    const metricTable = database.getTable('metrics');
    metricTable.truncate();

    const now = Date.now();
    for (let i = 30; i >= 0; i--) {
      const timestamp = new Date(now - (i * 60000)).toISOString();
      metricTable.insert({
        timestamp,
        cpuUsage: 25 + Math.sin(i / 3) * 15 + Math.random() * 5,
        memoryUsage: 45 + Math.cos(i / 4) * 10 + Math.random() * 3,
        requestRate: Math.floor(120 + Math.sin(i / 2) * 40 + Math.random() * 20),
        errorRate: Math.max(0, 0.2 + Math.random() * 0.4),
        avgLatency: Math.floor(18 + Math.random() * 8)
      });
    }

    logger.info('Seeded 30 historical metric time-series points');
  }
}

module.exports = DataSeeder;
