/**
 * NEXUSDIST - Max-Min Fair Share Resource Allocator
 * Calculates max-min fair allocation of CPU and memory execution slots across multi-tenant services.
 * Dynamically reallocates unused capacity from low-demand tenants to high-demand tenants.
 */

'use strict';

class TenantDemand {
  constructor(tenantId, demandedSlots, weight = 1.0) {
    this.tenantId = tenantId;
    this.demandedSlots = demandedSlots;
    this.weight = weight;
    this.allocatedSlots = 0;
  }
}

class MaxMinFairShareAllocator {
  constructor(totalAvailableCapacity = 100) {
    this.totalCapacity = totalAvailableCapacity;
    this.tenants = new Map(); // tenantId -> TenantDemand
  }

  registerDemand(tenantId, demandedSlots, weight = 1.0) {
    const demand = new TenantDemand(tenantId, demandedSlots, weight);
    this.tenants.set(tenantId, demand);
    return demand;
  }

  /**
   * Compute standard Max-Min Fair Share Allocation
   */
  allocate() {
    const activeDemands = Array.from(this.tenants.values()).map(d => ({
      tenantId: d.tenantId,
      demand: d.demandedSlots,
      allocated: 0
    }));

    let remainingCapacity = this.totalCapacity;
    let unsatisfiedTenants = activeDemands.length;

    while (remainingCapacity > 0 && unsatisfiedTenants > 0) {
      const fairShare = remainingCapacity / unsatisfiedTenants;
      let capacityAllocatedInRound = 0;

      for (const t of activeDemands) {
        if (t.allocated < t.demand) {
          const needed = t.demand - t.allocated;
          const grant = Math.min(needed, fairShare);

          t.allocated += grant;
          capacityAllocatedInRound += grant;

          if (t.allocated >= t.demand) {
            unsatisfiedTenants--;
          }
        }
      }

      if (capacityAllocatedInRound === 0) break;
      remainingCapacity -= capacityAllocatedInRound;
    }

    // Save allocations
    for (const res of activeDemands) {
      const tenant = this.tenants.get(res.tenantId);
      if (tenant) tenant.allocatedSlots = Math.round(res.allocated * 10) / 10;
    }

    return {
      totalCapacity: this.totalCapacity,
      utilizedCapacity: this.totalCapacity - remainingCapacity,
      allocations: activeDemands
    };
  }
}

module.exports = {
  TenantDemand,
  MaxMinFairShareAllocator
};
