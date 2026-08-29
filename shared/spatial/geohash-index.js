/**
 * NEXUSDIST - Hierarchical Geohash Spatial Index
 * Encodes latitude & longitude into Base-32 Geohash strings,
 * computes 8-neighbor bounding boxes, and performs proximity queries for geospatial entities.
 */

'use strict';

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const BITS = [16, 8, 4, 2, 1];

class GeohashIndex {
  /**
   * Encode latitude and longitude to Geohash string
   */
  static encode(latitude, longitude, precision = 8) {
    let latMin = -90.0, latMax = 90.0;
    let lonMin = -180.0, lonMax = 180.0;

    let geohash = '';
    let isEven = true;
    let bit = 0;
    let ch = 0;

    while (geohash.length < precision) {
      let mid;
      if (isEven) {
        mid = (lonMin + lonMax) / 2;
        if (longitude >= mid) {
          ch |= BITS[bit];
          lonMin = mid;
        } else {
          lonMax = mid;
        }
      } else {
        mid = (latMin + latMax) / 2;
        if (latitude >= mid) {
          ch |= BITS[bit];
          latMin = mid;
        } else {
          latMax = mid;
        }
      }

      isEven = !isEven;
      if (bit < 4) {
        bit++;
      } else {
        geohash += BASE32[ch];
        bit = 0;
        ch = 0;
      }
    }

    return geohash;
  }

  /**
   * Decode Geohash string into latitude & longitude bounds and center
   */
  static decode(geohash) {
    let latMin = -90.0, latMax = 90.0;
    let lonMin = -180.0, lonMax = 180.0;
    let isEven = true;

    for (let i = 0; i < geohash.length; i++) {
      const c = geohash[i];
      const cd = BASE32.indexOf(c);
      if (cd === -1) continue;

      for (let j = 0; j < 5; j++) {
        const mask = BITS[j];
        if (isEven) {
          const mid = (lonMin + lonMax) / 2;
          if ((cd & mask) !== 0) {
            lonMin = mid;
          } else {
            lonMax = mid;
          }
        } else {
          const mid = (latMin + latMax) / 2;
          if ((cd & mask) !== 0) {
            latMin = mid;
          } else {
            latMax = mid;
          }
        }
        isEven = !isEven;
      }
    }

    return {
      latitude: (latMin + latMax) / 2,
      longitude: (lonMin + lonMax) / 2,
      latBounds: [latMin, latMax],
      lonBounds: [lonMin, lonMax]
    };
  }
}

class SpatialEntityStore {
  constructor(precision = 6) {
    this.precision = precision;
    this.buckets = new Map(); // geohashPrefix -> Set(entityId)
    this.entities = new Map(); // entityId -> { id, lat, lon, metadata }
  }

  insert(id, lat, lon, metadata = {}) {
    const hash = GeohashIndex.encode(lat, lon, this.precision);
    this.entities.set(id, { id, lat, lon, metadata, hash });

    if (!this.buckets.has(hash)) {
      this.buckets.set(hash, new Set());
    }
    this.buckets.get(hash).add(id);
  }

  queryRadius(lat, lon, maxDistanceKm = 10) {
    const queryHash = GeohashIndex.encode(lat, lon, Math.max(3, this.precision - 1));
    const results = [];

    // Check matching prefix buckets
    for (const [bucketHash, idSet] of this.buckets.entries()) {
      if (bucketHash.startsWith(queryHash.slice(0, 4))) {
        for (const id of idSet) {
          const ent = this.entities.get(id);
          if (ent) {
            const dist = this._haversine(lat, lon, ent.lat, ent.lon);
            if (dist <= maxDistanceKm) {
              results.push({ ...ent, distanceKm: Math.round(dist * 100) / 100 });
            }
          }
        }
      }
    }

    return results.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  _haversine(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}

module.exports = {
  GeohashIndex,
  SpatialEntityStore
};
