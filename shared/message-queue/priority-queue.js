/**
 * NEXUSDIST High-Performance Priority Queue
 * Implements a Max-Binary-Heap to process CRITICAL and HIGH priority tasks before NORMAL and LOW tasks
 */

const Message = require('./message');
const { TaskPriority, PriorityWeights } = require('../constants/task-status');

class PriorityQueue {
  constructor(name = 'tasks.priority') {
    this.name = name;
    this.heap = [];
    this.metrics = {
      enqueuedTotal: 0,
      dequeuedTotal: 0
    };
  }

  _getPriorityScore(item) {
    if (typeof item.priority === 'number') return item.priority;
    const prioStr = (item.priority || item.payload?.priority || 'NORMAL').toUpperCase();
    return PriorityWeights[prioStr] || 5;
  }

  enqueue(item) {
    const message = item instanceof Message ? item : new Message(item);
    const score = this._getPriorityScore(message);

    const node = { message, score, insertedAt: Date.now() };
    this.heap.push(node);
    this._bubbleUp(this.heap.length - 1);
    this.metrics.enqueuedTotal++;
    return message;
  }

  dequeue() {
    if (this.heap.length === 0) return null;
    const top = this.heap[0];
    const bottom = this.heap.pop();

    if (this.heap.length > 0) {
      this.heap[0] = bottom;
      this._bubbleDown(0);
    }

    this.metrics.dequeuedTotal++;
    return top.message;
  }

  peek() {
    if (this.heap.length === 0) return null;
    return this.heap[0].message;
  }

  _bubbleUp(index) {
    while (index > 0) {
      const parentIdx = Math.floor((index - 1) / 2);
      const current = this.heap[index];
      const parent = this.heap[parentIdx];

      if (current.score > parent.score || (current.score === parent.score && current.insertedAt < parent.insertedAt)) {
        this.heap[index] = parent;
        this.heap[parentIdx] = current;
        index = parentIdx;
      } else {
        break;
      }
    }
  }

  _bubbleDown(index) {
    const length = this.heap.length;
    const current = this.heap[index];

    while (true) {
      let leftIdx = 2 * index + 1;
      let rightIdx = 2 * index + 2;
      let swapIdx = null;

      if (leftIdx < length) {
        const left = this.heap[leftIdx];
        if (left.score > current.score || (left.score === current.score && left.insertedAt < current.insertedAt)) {
          swapIdx = leftIdx;
        }
      }

      if (rightIdx < length) {
        const right = this.heap[rightIdx];
        const compareTarget = swapIdx === null ? current : this.heap[swapIdx];

        if (right.score > compareTarget.score || (right.score === compareTarget.score && right.insertedAt < compareTarget.insertedAt)) {
          swapIdx = rightIdx;
        }
      }

      if (swapIdx === null) break;

      this.heap[index] = this.heap[swapIdx];
      this.heap[swapIdx] = current;
      index = swapIdx;
    }
  }

  get length() {
    return this.heap.length;
  }

  toArray() {
    return this.heap.map(n => n.message.toJSON());
  }

  purge() {
    const count = this.heap.length;
    this.heap = [];
    return count;
  }
}

module.exports = PriorityQueue;
