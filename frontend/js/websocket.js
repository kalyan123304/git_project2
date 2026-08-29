/**
 * NEXUSDIST Frontend WebSocket Client
 * Real-time event subscription, auto-reconnect, and health status indicators
 */

class WebSocketClient {
  constructor() {
    this.socket = null;
    this.handlers = new Map(); // eventName -> Array of callbacks
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 20;
    this.reconnectDelay = 2000;
    this.isConnected = false;
  }

  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host || 'localhost:4000';
    const wsUrl = `${protocol}//${host}`;

    try {
      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        console.log('[WS] Connected to NEXUSDIST cluster stream');

        const pill = document.querySelector('.cluster-status-pill');
        if (pill) {
          pill.style.display = 'flex';
        }
      };

      this.socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          this._dispatch(parsed);
        } catch (err) {
          console.error('[WS] Parse error:', err);
        }
      };

      this.socket.onclose = () => {
        this.isConnected = false;
        console.warn('[WS] Disconnected, scheduling reconnect...');
        this._scheduleReconnect();
      };

      this.socket.onerror = (err) => {
        this.socket.close();
      };
    } catch (err) {
      this._scheduleReconnect();
    }
  }

  _scheduleReconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      setTimeout(() => this.connect(), this.reconnectDelay);
    }
  }

  on(eventName, callback) {
    if (!this.handlers.has(eventName)) {
      this.handlers.set(eventName, []);
    }
    this.handlers.get(eventName).push(callback);
  }

  _dispatch(message) {
    // Dispatch to specific event listeners
    if (message.event && this.handlers.has(message.event)) {
      for (const cb of this.handlers.get(message.event)) {
        cb(message.data);
      }
    }

    // Dispatch to generic message type listeners (e.g. 'CLUSTER_EVENT', 'TRACE_SPAN')
    if (message.type && this.handlers.has(message.type)) {
      for (const cb of this.handlers.get(message.type)) {
        cb(message);
      }
    }

    // Global wildcard listeners
    if (this.handlers.has('*')) {
      for (const cb of this.handlers.get('*')) {
        cb(message);
      }
    }
  }
}

window.ws = new WebSocketClient();
