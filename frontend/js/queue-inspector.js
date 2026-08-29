/**
 * NEXUSDIST Message Queue Inspector Frontend Actions
 */

class QueueInspector {
  static async loadQueuesOverview() {
    try {
      return await window.api.get('/gateway/queues');
    } catch (err) {
      console.error('Failed to load queues:', err);
      return null;
    }
  }

  static async publishMessage(queueName, payload) {
    try {
      await window.api.post('/api/tasks', {
        title: `Manual Queue Message -> ${queueName}`,
        type: 'DATA_PROCESSING',
        payload
      });
      Utils.showToast(`Published message to queue '${queueName}'`, 'success');
    } catch (err) {
      Utils.showToast(`Publish error: ${err.message}`, 'danger');
    }
  }
}

window.QueueInspector = QueueInspector;
