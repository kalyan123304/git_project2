/**
 * Unit Tests - Query Planner & Cost Optimizer
 */

'use strict';

const { describe, it, expect } = require('../test-framework');
const { QueryPlanner } = require('../../database/adapters/query-planner');

describe('Query Planner & Cost Optimizer Tests', () => {
  it('should choose IndexScan when indexed field is queried', () => {
    const mockIndexMgr = {
      hasIndex: (table, field) => table === 'users' && field === 'email'
    };

    const planner = new QueryPlanner(mockIndexMgr);
    planner.updateTableStats('users', 1000);

    const plan = planner.createPlan({
      from: 'users',
      where: { email: 'alice@nexusdist.io' },
      select: ['id', 'email', 'fullName']
    });

    expect(plan.executionStrategy).toBe('INDEX_OPTIMIZED');
    expect(plan.totalEstimatedCost).toBeLessThan(100);
  });

  it('should choose SeqScan when no matching index is found', () => {
    const mockIndexMgr = {
      hasIndex: () => false
    };

    const planner = new QueryPlanner(mockIndexMgr);
    planner.updateTableStats('tasks', 500);

    const plan = planner.createPlan({
      from: 'tasks',
      where: { customField: 'some_value' }
    });

    expect(plan.executionStrategy).toBe('FULL_SCAN');
    expect(plan.totalEstimatedCost).toBeGreaterThanOrEqual(500);
  });

  it('should execute plan with filtering, ordering and limits', () => {
    const planner = new QueryPlanner({});
    const mockDb = {
      getTableData: () => [
        { id: '1', name: 'Task C', priority: 1 },
        { id: '2', name: 'Task A', priority: 3 },
        { id: '3', name: 'Task B', priority: 2 }
      ]
    };

    const plan = planner.createPlan({
      from: 'tasks',
      where: { priority: { $gte: 2 } },
      orderBy: ['priority', 'DESC'],
      limit: 2
    });

    const results = planner.executePlan(plan, mockDb);
    expect(results.length).toBe(2);
    expect(results[0].name).toBe('Task A'); // priority 3
    expect(results[1].name).toBe('Task B'); // priority 2
  });
});
