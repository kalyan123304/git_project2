/**
 * NEXUSDIST - Edge Computing & Geographic Anycast Router
 * Simulates worldwide Points of Presence (PoPs), geo-IP distance calculation (Haversine formula),
 * Anycast BGP routing, and dynamic client traffic dispatching to closest edge nodes.
 */

'use strict';

const { getLogger } = require('../utils/logger');
const logger = getLogger('edge:router');

class EdgePointOfPresence {
  constructor(popId, region, latitude, longitude, capacityRps = 5000) {
    this.popId = popId;
    this.region = region;
    this.latitude = latitude;
    this.longitude = longitude;
    this.capacityRps = capacityRps;
    this.currentRps = 0;
    this.isHealthy = true;
  }
}

class AnycastEdgeRouter {
  constructor() {
    this.pops = new Map([
      ['pop-us-east', new EdgePointOfPresence('pop-us-east', 'us-east-1 (N. Virginia)', 38.9072, -77.0369, 10000)],
      ['pop-us-west', new EdgePointOfPresence('pop-us-west', 'us-west-2 (Oregon)', 45.5152, -122.6784, 8000)],
      ['pop-eu-central', new EdgePointOfPresence('pop-eu-central', 'eu-central-1 (Frankfurt)', 50.1109, 8.6821, 10000)],
      ['pop-eu-west', new EdgePointOfPresence('pop-eu-west', 'eu-west-1 (London)', 51.5074, -0.1278, 9000)],
      ['pop-ap-southeast', new EdgePointOfPresence('pop-ap-southeast', 'ap-southeast-1 (Singapore)', 1.3521, 103.8198, 7000)],
      ['pop-ap-northeast', new EdgePointOfPresence('pop-ap-northeast', 'ap-northeast-1 (Tokyo)', 35.6762, 139.6503, 8000)]
    ]);
  }

  /**
   * Great-Circle Distance via Haversine Formula (in km)
   */
  static calculateDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Route client request to nearest healthy Edge PoP
   */
  routeClient(clientLat, clientLon) {
    let nearestPop = null;
    let minDistance = Infinity;

    for (const pop of this.pops.values()) {
      if (pop.isHealthy) {
        const dist = AnycastEdgeRouter.calculateDistanceKm(clientLat, clientLon, pop.latitude, pop.longitude);
        if (dist < minDistance) {
          minDistance = dist;
          nearestPop = pop;
        }
      }
    }

    if (nearestPop) {
      nearestPop.currentRps++;
      const simulatedRtt = Math.round(5 + (minDistance * 0.015)); // 5ms baseline + light speed fiber delay
      return {
        popId: nearestPop.popId,
        region: nearestPop.region,
        distanceKm: Math.round(minDistance),
        estimatedRttMs: simulatedRtt
      };
    }

    return null;
  }

  getSnapshot() {
    return {
      totalPoPs: this.pops.size,
      pops: Array.from(this.pops.values()).map(p => ({
        popId: p.popId,
        region: p.region,
        location: [p.latitude, p.longitude],
        currentRps: p.currentRps,
        isHealthy: p.isHealthy
      }))
    };
  }
}

module.exports = {
  EdgePointOfPresence,
  AnycastEdgeRouter
};
