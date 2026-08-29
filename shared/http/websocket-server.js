/**
 * NEXUSDIST High-Performance Lightweight WebSocket Server
 * Handles RFC6455 framing, handshake, heartbeats, channel subscriptions, and broadcasting
 */

const crypto = require('crypto');
const EventEmitter = require('events');
const { getLogger } = require('../utils/logger');
const { prefixedId } = require('../utils/id-generator');

class WebSocketClient extends EventEmitter {
  constructor(socket, req) {
    super();
    this.id = prefixedId('ws_client');
    this.socket = socket;
    this.req = req;
    this.channels = new Set(['global']);
    this.isAlive = true;
    this.authenticatedUser = null;

    this.socket.on('data', buffer => this._handleData(buffer));
    this.socket.on('close', () => this.emit('close'));
    this.socket.on('error', (err) => this.emit('error', err));
  }

  send(data) {
    if (this.socket.destroyed) return;
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    const frame = this._encodeFrame(payload);
    this.socket.write(frame);
  }

  sendEvent(eventName, data = {}) {
    this.send({
      type: 'EVENT',
      event: eventName,
      data,
      timestamp: new Date().toISOString()
    });
  }

  subscribe(channel) {
    this.channels.add(channel);
  }

  unsubscribe(channel) {
    this.channels.delete(channel);
  }

  _encodeFrame(payload) {
    const payloadBuffer = Buffer.from(payload, 'utf8');
    const length = payloadBuffer.length;
    let header;

    if (length < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x81; // FIN + text opcode (0x1)
      header[1] = length;
    } else if (length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(length), 2);
    }

    return Buffer.concat([header, payloadBuffer]);
  }

  _handleData(buffer) {
    if (buffer.length < 2) return;

    const firstByte = buffer[0];
    const opcode = firstByte & 0x0f;

    // Handle ping/pong/close
    if (opcode === 0x8) { // Close
      this.socket.end();
      return;
    }
    if (opcode === 0x9) { // Ping
      const pongFrame = Buffer.alloc(2);
      pongFrame[0] = 0x8a;
      pongFrame[1] = 0;
      this.socket.write(pongFrame);
      return;
    }
    if (opcode === 0xa) { // Pong
      this.isAlive = true;
      return;
    }

    // Decode masked client text frame
    const secondByte = buffer[1];
    const isMasked = (secondByte & 0x80) !== 0;
    let length = secondByte & 0x7f;
    let offset = 2;

    if (length === 126) {
      length = buffer.readUInt16BE(offset);
      offset += 2;
    } else if (length === 127) {
      length = Number(buffer.readBigUInt64BE(offset));
      offset += 8;
    }

    let maskingKey = null;
    if (isMasked) {
      maskingKey = buffer.slice(offset, offset + 4);
      offset += 4;
    }

    const payload = buffer.slice(offset, offset + length);
    if (isMasked && maskingKey) {
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= maskingKey[i % 4];
      }
    }

    const text = payload.toString('utf8');
    try {
      const parsed = JSON.parse(text);
      this._handleClientMessage(parsed);
    } catch {
      this.emit('message', text);
    }
  }

  _handleClientMessage(msg) {
    if (msg.action === 'subscribe' && msg.channel) {
      this.subscribe(msg.channel);
      this.send({ type: 'SUBSCRIBED', channel: msg.channel });
    } else if (msg.action === 'unsubscribe' && msg.channel) {
      this.unsubscribe(msg.channel);
      this.send({ type: 'UNSUBSCRIBED', channel: msg.channel });
    } else if (msg.action === 'ping') {
      this.send({ type: 'PONG', timestamp: Date.now() });
    } else {
      this.emit('message', msg);
    }
  }

  close() {
    this.socket.destroy();
  }
}

class WebSocketServer extends EventEmitter {
  constructor(server) {
    super();
    this.logger = getLogger('websocket-server');
    this.clients = new Map();

    if (server) {
      this.attach(server);
    }

    // Heartbeat ping interval
    this.pingInterval = setInterval(() => this._pingClients(), 30000);
    if (this.pingInterval.unref) this.pingInterval.unref();
  }

  attach(server) {
    server.on('upgrade', (req, socket, head) => {
      this.handleUpgrade(req, socket, head);
    });
  }

  handleUpgrade(req, socket, head) {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
    const acceptKey = crypto.createHash('sha1').update(key + GUID).digest('base64');

    const responseHeaders = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '\r\n'
    ];

    socket.write(responseHeaders.join('\r\n'));

    const client = new WebSocketClient(socket, req);
    this.clients.set(client.id, client);
    this.logger.info(`WebSocket client connected: ${client.id} (Total: ${this.clients.size})`);

    client.on('close', () => {
      this.clients.delete(client.id);
      this.logger.info(`WebSocket client disconnected: ${client.id} (Total: ${this.clients.size})`);
      this.emit('disconnect', client);
    });

    client.send({
      type: 'CONNECTED',
      clientId: client.id,
      timestamp: new Date().toISOString()
    });

    this.emit('connection', client);
  }

  broadcast(eventName, data = {}, channel = 'global') {
    const message = {
      type: 'BROADCAST',
      channel,
      event: eventName,
      data,
      timestamp: new Date().toISOString()
    };

    for (const client of this.clients.values()) {
      if (channel === 'global' || client.channels.has(channel)) {
        client.send(message);
      }
    }
  }

  _pingClients() {
    for (const client of this.clients.values()) {
      if (!client.isAlive) {
        client.close();
        continue;
      }
      client.isAlive = false;
      const pingFrame = Buffer.alloc(2);
      pingFrame[0] = 0x89;
      pingFrame[1] = 0;
      client.socket.write(pingFrame);
    }
  }

  get connectedCount() {
    return this.clients.size;
  }
}

module.exports = WebSocketServer;
