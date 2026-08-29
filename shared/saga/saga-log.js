/**
 * NEXUSDIST Saga Execution Journal & Log Store
 */

class SagaLog {
  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
    this.transactions = new Map();
    this.order = [];
  }

  save(tx) {
    if (!this.transactions.has(tx.id)) {
      this.order.push(tx.id);
      if (this.order.length > this.maxEntries) {
        const oldest = this.order.shift();
        this.transactions.delete(oldest);
      }
    }
    this.transactions.set(tx.id, tx.toJSON ? tx.toJSON() : tx);
  }

  get(txId) {
    return this.transactions.get(txId) || null;
  }

  list(limit = 50, offset = 0) {
    const list = [...this.order].reverse().map(id => this.transactions.get(id)).filter(Boolean);
    return {
      total: this.transactions.size,
      transactions: list.slice(offset, offset + limit)
    };
  }
}

const defaultSagaLog = new SagaLog();

module.exports = {
  SagaLog,
  sagaLog: defaultSagaLog
};
