/**
 * NEXUSDIST IP Hash Load Balancer
 * Deterministically routes requests from the same client IP to the same backend instance (Session Affinity)
 */

const LoadBalancer = require('./load-balancer');
const crypto = require('crypto');

class IPHashBalancer extends LoadBalancer {
  select(context = {}) {
    const healthy = this.getHealthyInstances();
    if (healthy.length === 0) return null;
    if (healthy.length === 1) return healthy[0];

    const clientIp = context.clientIp || context.ip || '127.0.0.1';
    const hash = crypto.createHash('md5').update(clientIp).digest('hex');
    const hashInt = parseInt(hash.substring(0, 8), 16);

    const index = hashInt % healthy.length;
    return healthy[index];
  }
}

module.exports = IPHashBalancer;
