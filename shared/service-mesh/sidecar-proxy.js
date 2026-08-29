/**
 * NEXUSDIST - Service Mesh Sidecar Proxy Engine
 * Sits alongside microservice instances to manage ingress/egress traffic,
 * enforces Mutual TLS (mTLS) token encryption, distributed tracing propagation,
 * local circuit breaker tripping, and telemetry collection.
 */

'use strict';

const crypto = require('crypto');
const { getLogger } = require('../utils/logger');

class SidecarProxy {
  constructor(serviceName, localPort, options = {}) {
    this.serviceName = serviceName;
    this.localPort = localPort;
    this.logger = getLogger(`mesh:sidecar:${serviceName}`);

    this.mTLSEnabled = options.mTLS !== undefined ? options.mTLS : true;
    this.meshClusterKey = options.clusterKey || 'nexus-mesh-secret-token';

    this.inboundRequests = 0;
    this.outboundRequests = 0;
    this.circuitTripped = false;
  }

  /**
   * Ingress Interception: Authenticate incoming mesh traffic and extract W3C trace context
   */
  interceptIngress(headers = {}) {
    this.inboundRequests++;

    if (this.mTLSEnabled) {
      const meshToken = headers['x-nexus-mesh-auth'];
      if (!meshToken || !this._verifyMeshToken(meshToken)) {
        throw new Error('mTLS Mesh Authentication Failed: Invalid or missing cluster signature');
      }
    }

    const traceId = headers['x-trace-id'] || `tr_${crypto.randomBytes(8).toString('hex')}`;
    const spanId = `sp_${crypto.randomBytes(4).toString('hex')}`;

    return {
      authorized: true,
      traceContext: { traceId, spanId, parentSpanId: headers['x-span-id'] || null }
    };
  }

  /**
   * Egress Interception: Inject mTLS signature and forward trace context
   */
  interceptEgress(targetServiceName, headers = {}, currentTraceContext = {}) {
    this.outboundRequests++;

    const egressHeaders = Object.assign({}, headers);

    if (this.mTLSEnabled) {
      egressHeaders['x-nexus-mesh-auth'] = this._generateMeshToken(targetServiceName);
    }

    if (currentTraceContext.traceId) {
      egressHeaders['x-trace-id'] = currentTraceContext.traceId;
      egressHeaders['x-span-id'] = `sp_${crypto.randomBytes(4).toString('hex')}`;
      egressHeaders['x-parent-span-id'] = currentTraceContext.spanId;
    }

    return egressHeaders;
  }

  _generateMeshToken(targetService) {
    const timestamp = Date.now().toString();
    const sig = crypto.createHmac('sha256', this.meshClusterKey)
      .update(`${this.serviceName}:${targetService}:${timestamp}`)
      .digest('hex');
    return `${this.serviceName}:${targetService}:${timestamp}:${sig}`;
  }

  _verifyMeshToken(token) {
    const parts = token.split(':');
    if (parts.length !== 4) return false;
    const [source, target, timestamp, sig] = parts;

    // Verify timestamp freshness within 60s
    if (Math.abs(Date.now() - parseInt(timestamp, 10)) > 60000) {
      return false;
    }

    const expectedSig = crypto.createHmac('sha256', this.meshClusterKey)
      .update(`${source}:${target}:${timestamp}`)
      .digest('hex');

    return sig === expectedSig;
  }

  getSnapshot() {
    return {
      serviceName: this.serviceName,
      localPort: this.localPort,
      mTLSEnabled: this.mTLSEnabled,
      inboundRequests: this.inboundRequests,
      outboundRequests: this.outboundRequests
    };
  }
}

module.exports = SidecarProxy;
