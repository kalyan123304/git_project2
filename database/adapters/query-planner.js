/**
 * NEXUSDIST - Database Query Planner and Cost Optimizer
 * Implements SQL/AST Parsing, Filter Pushdown, Hash Join, Index Scan vs Table Scan
 * Cost Estimations, Projection Pruning, and Query Execution Tree.
 */

'use strict';

class PlanNode {
  constructor(type, cost = 0, estimatedRows = 0) {
    this.type = type; // 'SeqScan', 'IndexScan', 'HashJoin', 'Filter', 'Project', 'Sort', 'Limit'
    this.cost = cost;
    this.estimatedRows = estimatedRows;
    this.children = [];
  }

  addChild(node) {
    this.children.push(node);
  }
}

class QueryPlanner {
  constructor(indexManager) {
    this.indexManager = indexManager;
    this.stats = new Map(); // table -> { totalRows, columnCardinalities }
  }

  updateTableStats(tableName, rowCount, columnCardinalities = {}) {
    this.stats.set(tableName, {
      totalRows: Math.max(1, rowCount),
      columnCardinalities
    });
  }

  createPlan(query = {}) {
    const { from, where = {}, select = ['*'], join, orderBy, limit, offset } = query;
    const tableStats = this.stats.get(from) || { totalRows: 100, columnCardinalities: {} };

    let scanNode = null;
    const whereKeys = Object.keys(where);

    // 1. Choose Scan Method: Index Scan vs Full Table Scan
    let chosenIndex = null;
    for (const key of whereKeys) {
      if (this.indexManager && this.indexManager.hasIndex && this.indexManager.hasIndex(from, key)) {
        chosenIndex = key;
        break;
      }
    }

    if (chosenIndex) {
      const selectivity = 0.05; // 5% selectivity for indexed search
      const estRows = Math.max(1, Math.ceil(tableStats.totalRows * selectivity));
      const cost = Math.log2(tableStats.totalRows) * 1.2 + estRows * 0.1;
      scanNode = new PlanNode('IndexScan', Number(cost.toFixed(2)), estRows);
      scanNode.indexName = `idx_${from}_${chosenIndex}`;
      scanNode.key = chosenIndex;
      scanNode.value = where[chosenIndex];
    } else {
      const cost = tableStats.totalRows * 1.0;
      scanNode = new PlanNode('SeqScan', Number(cost.toFixed(2)), tableStats.totalRows);
    }
    scanNode.table = from;

    let rootNode = scanNode;

    // 2. Filter Node
    if (whereKeys.length > 0) {
      const filterNode = new PlanNode('Filter', Number((rootNode.cost * 1.05).toFixed(2)), Math.max(1, Math.ceil(rootNode.estimatedRows * 0.4)));
      filterNode.conditions = where;
      filterNode.addChild(rootNode);
      rootNode = filterNode;
    }

    // 3. Join Node
    if (join && join.table && join.on) {
      const rightStats = this.stats.get(join.table) || { totalRows: 50, columnCardinalities: {} };
      const rightScan = new PlanNode('SeqScan', rightStats.totalRows * 1.0, rightStats.totalRows);
      rightScan.table = join.table;

      const joinCost = rootNode.cost + rightScan.cost + (rootNode.estimatedRows * 0.2);
      const joinNode = new PlanNode('HashJoin', Number(joinCost.toFixed(2)), rootNode.estimatedRows);
      joinNode.on = join.on;
      joinNode.joinType = join.type || 'INNER';
      joinNode.addChild(rootNode);
      joinNode.addChild(rightScan);
      rootNode = joinNode;
    }

    // 4. Sort Node
    if (orderBy) {
      const sortCost = rootNode.cost + (rootNode.estimatedRows * Math.log2(Math.max(2, rootNode.estimatedRows)) * 0.1);
      const sortNode = new PlanNode('Sort', Number(sortCost.toFixed(2)), rootNode.estimatedRows);
      sortNode.orderBy = orderBy;
      sortNode.addChild(rootNode);
      rootNode = sortNode;
    }

    // 5. Projection & Limit
    const projNode = new PlanNode('Project', rootNode.cost, rootNode.estimatedRows);
    projNode.columns = select;
    projNode.limit = limit;
    projNode.offset = offset || 0;
    projNode.addChild(rootNode);
    rootNode = projNode;

    return {
      query,
      rootPlan: rootNode,
      totalEstimatedCost: rootNode.cost,
      estimatedRows: rootNode.estimatedRows,
      executionStrategy: chosenIndex ? 'INDEX_OPTIMIZED' : 'FULL_SCAN'
    };
  }

  executePlan(plan, database) {
    const query = plan.query;
    const tableData = database.getTableData ? database.getTableData(query.from) : [];
    let results = [...tableData];

    // Filter
    if (query.where) {
      results = results.filter(row => {
        for (const [k, v] of Object.entries(query.where)) {
          if (typeof v === 'object' && v !== null) {
            if (v.$gt !== undefined && !(row[k] > v.$gt)) return false;
            if (v.$gte !== undefined && !(row[k] >= v.$gte)) return false;
            if (v.$lt !== undefined && !(row[k] < v.$lt)) return false;
            if (v.$lte !== undefined && !(row[k] <= v.$lte)) return false;
            if (v.$ne !== undefined && row[k] === v.$ne) return false;
            if (v.$in !== undefined && !v.$in.includes(row[k])) return false;
          } else {
            if (row[k] !== v) return false;
          }
        }
        return true;
      });
    }

    // Sort
    if (query.orderBy) {
      const [field, direction] = Array.isArray(query.orderBy) ? query.orderBy : [query.orderBy, 'ASC'];
      const dir = String(direction).toUpperCase() === 'DESC' ? -1 : 1;
      results.sort((a, b) => {
        if (a[field] < b[field]) return -1 * dir;
        if (a[field] > b[field]) return 1 * dir;
        return 0;
      });
    }

    // Offset & Limit
    if (query.offset) {
      results = results.slice(query.offset);
    }
    if (query.limit) {
      results = results.slice(0, query.limit);
    }

    // Projection
    if (query.select && !query.select.includes('*')) {
      results = results.map(row => {
        const projected = {};
        for (const col of query.select) {
          projected[col] = row[col];
        }
        return projected;
      });
    }

    return results;
  }
}

module.exports = {
  PlanNode,
  QueryPlanner
};
