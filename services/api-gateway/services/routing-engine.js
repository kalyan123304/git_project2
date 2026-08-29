/**
 * NEXUSDIST API Gateway - Dynamic Routing & Load Balancing Engine
 */

const { serviceRegistry } = require('../../../shared/service-discovery/service-registry');
const { LoadBalancerFactory, LoadBalancerAlgorithm } = require('../../../shared/load-balancer');
const { circuitBreakerManager } = require('../../../shared/circuit-breaker/circuit-breaker-manager');
const { getLogger } = require('../../../shared/utils/logger');
const { ServiceUnavailableError } = require('../../../shared/constants/errors');

class RoutingEngine {
  constructor() {
    this.logger = getLogger('gateway:routing');
    this.balancers = new Map(); // serviceName -> LoadBalancer instance
    this.currentAlgorithm = LoadBalancerAlgorithm.ROUND_ROBIN;

    // Route map configuration
    this.routeTable = [
      { prefix: '/api/auth', service: 'auth-service', rewrite: path => path.replace('/api/auth', '/auth') },
      { prefix: '/api/users', service: 'user-service', rewrite: path => path.replace('/api/users', '/users') },
      { prefix: '/api/tasks', service: 'task-service', rewrite: path => path.replace('/api/tasks', '/tasks') },
      { prefix: '/api/notifications', service: 'notification-service', rewrite: path => path.replace('/api/notifications', '/notifications') },
      { prefix: '/api/analytics', service: 'analytics-service', rewrite: path => path.replace('/api/analytics', '/analytics') },
      { prefix: '/api/monitoring', service: 'monitoring-service', rewrite: path => path.replace('/api/monitoring', '/monitoring') }
    ];

    // Sync load balancers with service registry
    this._syncRegistry();
    serviceRegistry.onRegistryChange(() => this._syncRegistry());
  }

  setAlgorithm(algorithm) {
    this.currentAlgorithm = algorithm;
    this.balancers.clear();
    this._syncRegistry();
    this.logger.info(`Gateway Load Balancing Algorithm updated to: ${algorithm}`);
  }

  _syncRegistry() {
    const services = serviceRegistry.getAllServices();
    for (const [svcName, svcData] of Object.entries(services)) {
      let balancer = this.balancers.get(svcName);
      if (!balancer) {
        balancer = LoadBalancerFactory.create(this.currentAlgorithm, svcName);
        this.balancers.set(svcName, balancer);
      }

      for (const inst of svcData.instances) {
        if (!balancer.instances.has(inst.id)) {
          balancer.addInstance(inst);
        } else {
          balancer.updateInstanceStatus(inst.id, inst.status);
        }
      }
    }
  }

  matchRoute(pathname) {
    for (const entry of this.routeTable) {
      if (pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)) {
        return {
          serviceName: entry.service,
          targetPath: entry.rewrite(pathname)
        };
      }
    }
    return null;
  }

  resolveTargetInstance(serviceName, context = {}) {
    this._syncRegistry();
    let balancer = this.balancers.get(serviceName);

    if (!balancer) {
      balancer = LoadBalancerFactory.create(this.currentAlgorithm, serviceName);
      this.balancers.set(serviceName, balancer);
      this._syncRegistry();
    }

    const selectedInstance = balancer.select(context);
    if (!selectedInstance) {
      throw new ServiceUnavailableError(serviceName, 'No healthy instances available in cluster');
    }

    return selectedInstance;
  }

  getRouteTableSnapshot() {
    return this.routeTable.map(r => ({
      prefix: r.prefix,
      targetService: r.service,
      loadBalancer: this.balancers.get(r.service)?.getSnapshot() || null
    }));
  }
}

module.exports = new RoutingEngine();
