/**
 * NEXUSDIST Distributed Task Manager Frontend Actions
 */

class TaskManager {
  static async submitTask(taskData) {
    try {
      const result = await window.api.post('/api/tasks', taskData);
      Utils.showToast(`Task '${result.title}' queued successfully`, 'success');
      return result;
    } catch (err) {
      Utils.showToast(`Failed to create task: ${err.message}`, 'danger');
      throw err;
    }
  }

  static async cancelTask(taskId) {
    try {
      await window.api.post(`/api/tasks/${taskId}/cancel`, {});
      Utils.showToast(`Task ${taskId} cancelled`, 'info');
    } catch (err) {
      Utils.showToast(`Failed to cancel task: ${err.message}`, 'danger');
    }
  }

  static async retryTask(taskId) {
    try {
      await window.api.post(`/api/tasks/${taskId}/retry`, {});
      Utils.showToast(`Task ${taskId} re-queued`, 'success');
    } catch (err) {
      Utils.showToast(`Failed to retry task: ${err.message}`, 'danger');
    }
  }

  static async scaleWorkers(targetCount) {
    try {
      const result = await window.api.post('/api/tasks/workers/scale', { targetWorkers: targetCount });
      Utils.showToast(`Worker pool scaled to ${result.totalWorkers} workers`, 'success');
      return result;
    } catch (err) {
      Utils.showToast(`Failed to scale workers: ${err.message}`, 'danger');
    }
  }
}

window.TaskManager = TaskManager;
