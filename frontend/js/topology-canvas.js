/**
 * NEXUSDIST - Interactive Canvas Network Topology Engine
 * Implements physics-based node layout, animated packet flows, link health indicators,
 * circuit breaker visual trips, zoom/pan navigation, and interactive node inspector.
 */

'use strict';

class TopologyCanvas {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.nodes = [];
    this.links = [];
    this.particles = [];
    this.selectedNode = null;
    this.draggedNode = null;
    this.dragOffset = { x: 0, y: 0 };
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.isPanning = false;
    this.panStart = { x: 0, y: 0 };
    this.animationFrameId = null;

    this.init();
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.buildTopologyGraph();
    this.bindEvents();
    this.startAnimationLoop();
    this.startParticleGenerator();
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio;
    this.canvas.height = (rect.height || 600) * window.devicePixelRatio;
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height || 600}px`;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  }

  buildTopologyGraph() {
    const width = this.canvas.width / window.devicePixelRatio;
    const height = this.canvas.height / window.devicePixelRatio;
    const cx = width / 2;
    const cy = height / 2;

    this.nodes = [
      // Gateway Layer
      { id: 'gateway', label: 'API Gateway', type: 'gateway', x: cx, y: 90, radius: 28, status: 'HEALTHY', rps: 1450, latency: '4ms' },

      // Microservices Layer
      { id: 'auth-service', label: 'Auth Service', type: 'service', x: cx - 280, y: 220, radius: 22, status: 'HEALTHY', rps: 320, latency: '6ms' },
      { id: 'user-service', label: 'User Service', type: 'service', x: cx - 140, y: 220, radius: 22, status: 'HEALTHY', rps: 280, latency: '5ms' },
      { id: 'task-service', label: 'Task Service', type: 'service', x: cx, y: 220, radius: 22, status: 'HEALTHY', rps: 450, latency: '12ms' },
      { id: 'notification-service', label: 'Notification Service', type: 'service', x: cx + 140, y: 220, radius: 22, status: 'HEALTHY', rps: 180, latency: '8ms' },
      { id: 'analytics-service', label: 'Analytics Service', type: 'service', x: cx + 280, y: 220, radius: 22, status: 'HEALTHY', rps: 220, latency: '15ms' },

      // Infrastructure Layer (Message Queues & Consensus)
      { id: 'message-broker', label: 'Event Bus / Broker', type: 'queue', x: cx - 120, y: 350, radius: 24, status: 'HEALTHY', queueDepth: 12, rate: '450 msg/s' },
      { id: 'raft-cluster', label: 'Raft Consensus', type: 'consensus', x: cx + 120, y: 350, radius: 24, status: 'HEALTHY', leader: 'Node-1', term: 4 },

      // Database Layer
      { id: 'db-master', label: 'Database (Master)', type: 'database', x: cx - 140, y: 470, radius: 25, status: 'HEALTHY', pool: '12/25 conns' },
      { id: 'db-replica', label: 'Database (Replica)', type: 'database', x: cx + 140, y: 470, radius: 25, status: 'HEALTHY', lag: '12ms' }
    ];

    this.links = [
      { source: 'gateway', target: 'auth-service', status: 'HEALTHY', latency: 4 },
      { source: 'gateway', target: 'user-service', status: 'HEALTHY', latency: 5 },
      { source: 'gateway', target: 'task-service', status: 'HEALTHY', latency: 12 },
      { source: 'gateway', target: 'notification-service', status: 'HEALTHY', latency: 8 },
      { source: 'gateway', target: 'analytics-service', status: 'HEALTHY', latency: 15 },

      { source: 'task-service', target: 'message-broker', status: 'HEALTHY', latency: 2 },
      { source: 'user-service', target: 'message-broker', status: 'HEALTHY', latency: 2 },
      { source: 'notification-service', target: 'message-broker', status: 'HEALTHY', latency: 3 },
      { source: 'analytics-service', target: 'message-broker', status: 'HEALTHY', latency: 4 },

      { source: 'auth-service', target: 'db-master', status: 'HEALTHY', latency: 3 },
      { source: 'user-service', target: 'db-master', status: 'HEALTHY', latency: 3 },
      { source: 'task-service', target: 'db-master', status: 'HEALTHY', latency: 4 },
      { source: 'db-master', target: 'db-replica', status: 'HEALTHY', latency: 12, label: 'Replication' }
    ];
  }

  startParticleGenerator() {
    setInterval(() => {
      this.links.forEach(link => {
        if (Math.random() > 0.4) {
          const sourceNode = this.nodes.find(n => n.id === link.source);
          const targetNode = this.nodes.find(n => n.id === link.target);
          if (sourceNode && targetNode) {
            this.particles.push({
              source: sourceNode,
              target: targetNode,
              progress: 0,
              speed: 0.015 + Math.random() * 0.01,
              color: link.status === 'ERROR' ? '#ef4444' : '#6366f1',
              size: 3 + Math.random() * 2
            });
          }
        }
      });
    }, 250);
  }

  startAnimationLoop() {
    const loop = () => {
      this.update();
      this.render();
      this.animationFrameId = requestAnimationFrame(loop);
    };
    loop();
  }

  update() {
    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.progress += p.speed;
      if (p.progress >= 1) {
        this.particles.splice(i, 1);
      }
    }
  }

  render() {
    const width = this.canvas.width / window.devicePixelRatio;
    const height = this.canvas.height / window.devicePixelRatio;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(this.camera.x, this.camera.y);
    ctx.scale(this.camera.zoom, this.camera.zoom);

    // 1. Draw Links
    this.links.forEach(link => {
      const src = this.nodes.find(n => n.id === link.source);
      const tgt = this.nodes.find(n => n.id === link.target);
      if (!src || !tgt) return;

      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = link.status === 'ERROR' ? 'rgba(239, 68, 68, 0.6)' : 'rgba(99, 102, 241, 0.25)';
      ctx.lineWidth = link.status === 'ERROR' ? 2.5 : 1.5;
      if (link.status === 'ERROR') {
        ctx.setLineDash([6, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();

      // Latency label
      if (link.latency) {
        const mx = (src.x + tgt.x) / 2;
        const my = (src.y + tgt.y) / 2;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
        ctx.font = '10px Inter, sans-serif';
        ctx.fillText(`${link.latency}ms`, mx + 5, my - 5);
      }
    });

    // 2. Draw Animated Particles
    this.particles.forEach(p => {
      const curX = p.source.x + (p.target.x - p.source.x) * p.progress;
      const curY = p.source.y + (p.target.y - p.source.y) * p.progress;

      ctx.beginPath();
      ctx.arc(curX, curY, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // 3. Draw Nodes
    this.nodes.forEach(node => {
      const isSelected = this.selectedNode === node;
      const typeColors = {
        gateway: { fill: '#3b82f6', stroke: '#60a5fa' },
        service: { fill: '#6366f1', stroke: '#818cf8' },
        queue: { fill: '#8b5cf6', stroke: '#a78bfa' },
        consensus: { fill: '#ec4899', stroke: '#f472b6' },
        database: { fill: '#10b981', stroke: '#34d399' }
      };

      const color = typeColors[node.type] || typeColors.service;

      // Glow if selected
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(99, 102, 241, 0.2)';
        ctx.fill();
      }

      // Outer Ring
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = node.status === 'CRITICAL' ? '#ef4444' : (node.status === 'WARNING' ? '#f59e0b' : color.fill);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = color.stroke;
      ctx.stroke();

      // Node Label
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(node.label, node.x, node.y + node.radius + 18);

      // Status indicator dot
      ctx.beginPath();
      ctx.arc(node.x + node.radius - 4, node.y - node.radius + 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = node.status === 'HEALTHY' ? '#10b981' : (node.status === 'WARNING' ? '#f59e0b' : '#ef4444');
      ctx.fill();
    });

    ctx.restore();
  }

  bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const clickX = (e.clientX - rect.left - this.camera.x) / this.camera.zoom;
      const clickY = (e.clientY - rect.top - this.camera.y) / this.camera.zoom;

      // Find clicked node
      const clicked = this.nodes.find(n => {
        const dx = n.x - clickX;
        const dy = n.y - clickY;
        return Math.sqrt(dx * dx + dy * dy) <= n.radius;
      });

      if (clicked) {
        this.selectedNode = clicked;
        this.draggedNode = clicked;
        this.dragOffset = { x: clickX - clicked.x, y: clickY - clicked.y };
        this.renderNodeInspector(clicked);
      } else {
        this.isPanning = true;
        this.panStart = { x: e.clientX - this.camera.x, y: e.clientY - this.camera.y };
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.draggedNode) {
        const rect = this.canvas.getBoundingClientRect();
        this.draggedNode.x = (e.clientX - rect.left - this.camera.x) / this.camera.zoom - this.dragOffset.x;
        this.draggedNode.y = (e.clientY - rect.top - this.camera.y) / this.camera.zoom - this.dragOffset.y;
      } else if (this.isPanning) {
        this.camera.x = e.clientX - this.panStart.x;
        this.camera.y = e.clientY - this.panStart.y;
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggedNode = null;
      this.isPanning = false;
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      this.camera.zoom = Math.max(0.4, Math.min(2.5, this.camera.zoom * zoomFactor));
    });
  }

  renderNodeInspector(node) {
    const panel = document.getElementById('topology-inspector-panel');
    if (!panel) return;

    panel.innerHTML = `
      <div class="inspector-card card animate-fade-in">
        <div class="inspector-header">
          <h3>${node.label}</h3>
          <span class="badge ${node.status === 'HEALTHY' ? 'badge-healthy' : 'badge-danger'}">${node.status}</span>
        </div>
        <div class="inspector-details">
          <div class="detail-row"><span class="lbl">Type:</span> <span>${node.type.toUpperCase()}</span></div>
          <div class="detail-row"><span class="lbl">Throughput:</span> <span>${node.rps || 0} req/s</span></div>
          <div class="detail-row"><span class="lbl">Latency:</span> <span>${node.latency || '5ms'}</span></div>
          ${node.pool ? `<div class="detail-row"><span class="lbl">Conn Pool:</span> <span>${node.pool}</span></div>` : ''}
          ${node.queueDepth !== undefined ? `<div class="detail-row"><span class="lbl">Queue Depth:</span> <span>${node.queueDepth}</span></div>` : ''}
        </div>
        <div class="inspector-actions">
          <button class="btn btn-primary btn-sm" onclick="Topology.injectLatency('${node.id}')">Inject Latency</button>
          <button class="btn btn-danger btn-sm" onclick="Topology.tripBreaker('${node.id}')">Trip Breaker</button>
        </div>
      </div>
    `;
  }

  async injectLatency(nodeId) {
    try {
      Notifications.warning(`Injecting 2000ms latency on ${nodeId}...`);
      await ApiClient.post('/api/monitoring/chaos', { type: 'LATENCY', serviceName: nodeId, latencyMs: 2000 });
      Notifications.success(`Latency injection active on ${nodeId}`);
    } catch (e) {
      Notifications.error(`Fault injection failed: ${e.message}`);
    }
  }

  async tripBreaker(nodeId) {
    try {
      Notifications.error(`Tripping Circuit Breaker on ${nodeId}...`);
      await ApiClient.post('/api/monitoring/chaos', { type: 'CIRCUIT_TRIP', serviceName: nodeId });
      const node = this.nodes.find(n => n.id === nodeId);
      if (node) node.status = 'CRITICAL';
    } catch (e) {
      Notifications.error(`Circuit trip failed: ${e.message}`);
    }
  }
}

let Topology = null;
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('topology-canvas')) {
    Topology = new TopologyCanvas('topology-canvas');
  }
});
