/**
 * NEXUSDIST - Distributed Task State Machine
 * Enforces valid state transitions and triggers lifecycle events across the cluster.
 */

'use strict';

const TaskStatus = {
  PENDING: 'PENDING',
  QUEUED: 'QUEUED',
  ASSIGNED: 'ASSIGNED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  RETRYING: 'RETRYING',
  CANCELLED: 'CANCELLED',
  TIMED_OUT: 'TIMED_OUT'
};

const VALID_TRANSITIONS = {
  [TaskStatus.PENDING]: [TaskStatus.QUEUED, TaskStatus.CANCELLED],
  [TaskStatus.QUEUED]: [TaskStatus.ASSIGNED, TaskStatus.CANCELLED, TaskStatus.TIMED_OUT],
  [TaskStatus.ASSIGNED]: [TaskStatus.PROCESSING, TaskStatus.FAILED, TaskStatus.CANCELLED],
  [TaskStatus.PROCESSING]: [TaskStatus.COMPLETED, TaskStatus.FAILED, TaskStatus.RETRYING, TaskStatus.TIMED_OUT, TaskStatus.CANCELLED],
  [TaskStatus.RETRYING]: [TaskStatus.QUEUED, TaskStatus.FAILED, TaskStatus.CANCELLED],
  [TaskStatus.COMPLETED]: [], // Terminal state
  [TaskStatus.FAILED]: [TaskStatus.QUEUED], // Can be manually re-queued
  [TaskStatus.CANCELLED]: [], // Terminal state
  [TaskStatus.TIMED_OUT]: [TaskStatus.RETRYING, TaskStatus.FAILED]
};

class TaskStateMachine {
  static isValidTransition(currentStatus, nextStatus) {
    const allowed = VALID_TRANSITIONS[currentStatus] || [];
    return allowed.includes(nextStatus);
  }

  static transition(task, nextStatus, reason = '') {
    if (!this.isValidTransition(task.status, nextStatus)) {
      throw new Error(`Illegal task state transition: ${task.status} -> ${nextStatus} for task ${task.id}`);
    }

    const previousStatus = task.status;
    task.status = nextStatus;
    task.updatedAt = new Date().toISOString();

    if (!task.history) task.history = [];
    task.history.push({
      from: previousStatus,
      to: nextStatus,
      timestamp: task.updatedAt,
      reason
    });

    if (nextStatus === TaskStatus.COMPLETED || nextStatus === TaskStatus.FAILED || nextStatus === TaskStatus.CANCELLED) {
      task.completedAt = task.updatedAt;
      if (task.startedAt) {
        task.durationMs = new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime();
      }
    }

    return task;
  }
}

module.exports = {
  TaskStatus,
  TaskStateMachine
};
