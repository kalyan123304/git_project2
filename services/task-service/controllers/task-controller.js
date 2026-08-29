/**
 * NEXUSDIST Task Service - Controller
 * Handles task dispatch, worker assignment, priority scheduling, and DAG workflows
 */

const { database } = require('../../../database');
const { messageBroker } = require('../../../shared/message-queue');
const { eventBus } = require('../../../shared/events/event-bus');
const { SystemEvents } = require('../../../shared/constants/events');
const { TaskStatus, TaskPriority, TaskType } = require('../../../shared/constants/task-status');
const Validator = require('../../../shared/utils/validator');
const { NotFoundError, ValidationError } = require('../../../shared/constants/errors');
const WorkerPool = require('../workers/worker-pool');
const dagEngine = require('../services/dag-engine');

class TaskController {
  constructor() {
    this.workerPool = new WorkerPool(4, 16);
    this.priorityQueue = messageBroker.getPriorityQueue('tasks.priority');

    // Start background task dispatcher loop
    this.dispatcherTimer = setInterval(() => this._dispatchLoop(), 400);
    if (this.dispatcherTimer.unref) this.dispatcherTimer.unref();
  }

  async listTasks(req, res) {
    const {
      page = 1,
      limit = 20,
      status = null,
      priority = null,
      type = null,
      search = null,
      sortBy = '_createdAt',
      sortDir = 'desc'
    } = req.query;

    const taskTable = database.getTable('tasks');
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const take = parseInt(limit, 10);

    const predicate = (t) => {
      if (status && t.status !== status.toUpperCase()) return false;
      if (priority && t.priority !== priority.toUpperCase()) return false;
      if (type && t.type !== type.toUpperCase()) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!t.title?.toLowerCase().includes(q) && !t.id.toLowerCase().includes(q)) return false;
      }
      return true;
    };

    const sortOptions = {
      sort: { [sortBy]: sortDir === 'desc' ? -1 : 1 },
      skip,
      limit: take
    };

    const result = taskTable.find(predicate, sortOptions);

    res.success({
      tasks: result.data,
      pagination: {
        page: parseInt(page, 10),
        limit: take,
        total: result.total,
        totalPages: Math.ceil(result.total / take)
      }
    });
  }

  async getTaskById(req, res) {
    const { id } = req.params;
    const taskTable = database.getTable('tasks');
    const task = taskTable.findById(id);

    if (!task) {
      throw new NotFoundError('Task', id);
    }

    res.success(task);
  }

  async createTask(req, res) {
    const {
      title,
      type = TaskType.DATA_PROCESSING,
      priority = TaskPriority.NORMAL,
      payload = {},
      maxRetries = 3
    } = req.body;

    Validator.validate(req.body, {
      title: { type: 'string', required: true, minLength: 3 }
    });

    const taskTable = database.getTable('tasks');
    const newTask = taskTable.insert({
      title,
      type: type.toUpperCase(),
      priority: priority.toUpperCase(),
      status: TaskStatus.QUEUED,
      progress: 0,
      assignedWorker: null,
      attempts: 0,
      maxRetries: parseInt(maxRetries, 10) || 3,
      payload,
      error: null,
      createdAt: new Date().toISOString(),
      completedAt: null
    });

    // Enqueue in priority queue
    this.priorityQueue.enqueue({
      id: newTask.id,
      priority: newTask.priority,
      payload: newTask
    });

    eventBus.emit(SystemEvents.TASK_CREATED, {
      taskId: newTask.id,
      type: newTask.type,
      priority: newTask.priority,
      userId: req.user?.userId || 'system'
    }, { sourceService: 'task-service' });

    res.success(newTask, 201, { message: 'Task queued for execution' });
  }

  async cancelTask(req, res) {
    const { id } = req.params;
    const taskTable = database.getTable('tasks');
    const task = taskTable.findById(id);

    if (!task) throw new NotFoundError('Task', id);

    if (task.status === TaskStatus.COMPLETED || task.status === TaskStatus.CANCELLED) {
      throw new ValidationError(`Cannot cancel task in status '${task.status}'`);
    }

    const updated = taskTable.update(id, {
      status: TaskStatus.CANCELLED,
      completedAt: new Date().toISOString()
    });

    eventBus.emit(SystemEvents.TASK_CANCELLED, { taskId: id }, { sourceService: 'task-service' });
    res.success(updated, 200, { message: 'Task cancelled successfully' });
  }

  async retryTask(req, res) {
    const { id } = req.params;
    const taskTable = database.getTable('tasks');
    const task = taskTable.findById(id);

    if (!task) throw new NotFoundError('Task', id);

    const updated = taskTable.update(id, {
      status: TaskStatus.QUEUED,
      progress: 0,
      attempts: 0,
      error: null,
      completedAt: null
    });

    this.priorityQueue.enqueue({
      id: updated.id,
      priority: updated.priority,
      payload: updated
    });

    res.success(updated, 200, { message: 'Task re-queued for execution' });
  }

  async submitDAG(req, res) {
    const { name, nodes = [], edges = [] } = req.body;

    if (!Array.isArray(nodes) || nodes.length === 0) {
      throw new ValidationError('DAG must contain at least one node');
    }

    const executionOrder = dagEngine.validateDAG(nodes, edges);

    // Queue first wave of nodes
    const taskTable = database.getTable('tasks');
    const createdTasks = [];

    for (const node of nodes) {
      const task = taskTable.insert({
        title: `[DAG: ${name}] ${node.name || node.id}`,
        type: node.type || TaskType.DATA_PROCESSING,
        priority: TaskPriority.HIGH,
        status: TaskStatus.QUEUED,
        progress: 0,
        payload: node.payload || {}
      });
      createdTasks.push(task);

      this.priorityQueue.enqueue({
        id: task.id,
        priority: task.priority,
        payload: task
      });
    }

    res.success({
      dagName: name,
      executionOrder,
      tasks: createdTasks
    }, 201, { message: 'DAG submitted and initial wave dispatched' });
  }

  async scaleWorkers(req, res) {
    const { targetWorkers } = req.body;
    if (!targetWorkers || typeof targetWorkers !== 'number') {
      throw new ValidationError('targetWorkers integer is required');
    }

    const result = this.workerPool.scale(targetWorkers);
    res.success(result, 200, { message: `Worker pool adjusted to ${result.totalWorkers} workers` });
  }

  getWorkerStats(req, res) {
    res.success(this.workerPool.getSnapshot());
  }

  async getTaskStats(req, res) {
    const taskTable = database.getTable('tasks');
    const allTasks = taskTable.find().data;

    const statusCounts = {};
    const priorityCounts = {};
    const typeCounts = {};

    for (const t of allTasks) {
      statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
      priorityCounts[t.priority] = (priorityCounts[t.priority] || 0) + 1;
      typeCounts[t.type] = (typeCounts[t.type] || 0) + 1;
    }

    res.success({
      totalTasks: allTasks.length,
      queueDepth: this.priorityQueue.length,
      workers: this.workerPool.getSnapshot(),
      statuses: statusCounts,
      priorities: priorityCounts,
      types: typeCounts
    });
  }

  _dispatchLoop() {
    if (this.priorityQueue.length === 0) return;

    const worker = this.workerPool.getIdleWorker();
    if (!worker) return;

    const queuedMsg = this.priorityQueue.dequeue();
    if (!queuedMsg) return;

    const taskData = queuedMsg.payload;
    const taskTable = database.getTable('tasks');

    const currentTask = taskTable.findById(taskData.id);
    if (!currentTask || currentTask.status === TaskStatus.CANCELLED) {
      return;
    }

    // Mark task as processing
    taskTable.update(taskData.id, {
      status: TaskStatus.PROCESSING,
      assignedWorker: worker.workerId,
      attempts: (currentTask.attempts || 0) + 1
    });

    eventBus.emit(SystemEvents.TASK_STARTED, {
      taskId: taskData.id,
      workerId: worker.workerId
    }, { sourceService: 'task-service' });

    // Execute in background
    setImmediate(async () => {
      try {
        const result = await worker.executeTask(currentTask, (progress) => {
          taskTable.update(taskData.id, { progress });
        });

        taskTable.update(taskData.id, {
          status: TaskStatus.COMPLETED,
          progress: 100,
          completedAt: new Date().toISOString(),
          output: result.output
        });

        eventBus.emit(SystemEvents.TASK_COMPLETED, {
          taskId: taskData.id,
          durationMs: result.durationMs,
          workerId: worker.workerId
        }, { sourceService: 'task-service' });
      } catch (err) {
        const updatedTask = taskTable.findById(taskData.id);
        const canRetryTask = updatedTask.attempts < updatedTask.maxRetries;

        if (canRetryTask) {
          taskTable.update(taskData.id, {
            status: TaskStatus.RETRYING,
            error: err.message
          });

          // Re-queue with delay
          setTimeout(() => {
            this.priorityQueue.enqueue({
              id: taskData.id,
              priority: currentTask.priority,
              payload: taskData
            });
          }, 1500);

          eventBus.emit(SystemEvents.TASK_RETRIED, {
            taskId: taskData.id,
            attempt: updatedTask.attempts
          }, { sourceService: 'task-service' });
        } else {
          taskTable.update(taskData.id, {
            status: TaskStatus.FAILED,
            error: err.message,
            completedAt: new Date().toISOString()
          });

          eventBus.emit(SystemEvents.TASK_FAILED, {
            taskId: taskData.id,
            error: err.message,
            attempts: updatedTask.attempts
          }, { sourceService: 'task-service' });
        }
      }
    });
  }
}

module.exports = new TaskController();
