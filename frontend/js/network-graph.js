/**
 * NEXUSDIST Interactive Force-Directed Network Graph Visualizer
 * Simulates real-time RPC packet flows, service nodes, queues, and databases
 */

class NetworkGraphVisualizer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.nodes = [];
    this.edges = [];
    this.particles = [];
    this.draggedNode = null;
    this.hoveredNode = null;

    this._setupTopology();
    this._initEvents();
    this._startAnimation();
  }

  _setupTopology() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    // Node definitions
    this.nodes = [
      { id: 'gateway', label: 'API Gateway', type: 'gateway', x: w * 0.15, y: h * 0.5, radius: 24, color: '#6366f1' },
      { id: 'auth', label: 'Auth Service', type: 'service', x: w * 0.4, y: h * 0.25, radius: 20, color: '#10b981' },
      { id: 'user', label: 'User Service', type: 'service', x: w * 0.4, y: h * 0.45, radius: 20, color: '#10b981' },
      { id: 'task', label: 'Task Service', type: 'service', x: w * 0.4, y: h * 0.65, radius: 20, color: '#10b981' },
      { id: 'notif', label: 'Notif Service', type: 'service', x: w * 0.4, y: h * 0.85, radius: 20, color: '#10b981' },
      { id: 'queue', label: 'Message Broker', type: 'queue', x: w * 0.65, y: h * 0.6, radius: 22, color: '#f59e0b' },
      { id: 'analytics', label: 'Analytics Service', type: 'service', x: w * 0.65, y: h * 0.3, radius: 20, color: '#10b981' },
      { id: 'monitoring', label: 'Monitoring Svc', type: 'service', x: w * 0.65, y: h * 0.85, radius: 20, color: '#10b981' },
      { id: 'database', label: 'Distributed DB', type: 'database', x: w * 0.88, y: h * 0.5, radius: 26, color: '#0ea5e9' }
    ];

    // Edge definitions
    this.edges = [
      { from: 'gateway', to: 'auth' },
      { from: 'gateway', to: 'user' },
      { from: 'gateway', to: 'task' },
      { from: 'gateway', to: 'notif' },
      { from: 'auth', to: 'database' },
      { from: 'user', to: 'database' },
      { from: 'task', to: 'queue' },
      { from: 'queue', to: 'notif' },
      { from: 'queue', to: 'analytics' },
      { from: 'task', to: 'database' },
      { from: 'monitoring', to: 'gateway' }
    ];

    // Spawn animated packet particles
    for (let i = 0; i < 15; i++) {
      this._spawnParticle();
    }
  }

  _spawnParticle() {
    const edge = this.edges[Math.floor(Math.random() * this.edges.length)];
    this.particles.push({
      edge,
      progress: Math.random(),
      speed: 0.005 + Math.random() * 0.01,
      color: '#00f0ff'
    });
  }

  _initEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      for (const node of this.nodes) {
        const dist = Math.hypot(node.x - x, node.y - y);
        if (dist <= node.radius) {
          this.draggedNode = node;
          break;
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.draggedNode) {
        const rect = this.canvas.getBoundingClientRect();
        this.draggedNode.x = e.clientX - rect.left;
        this.draggedNode.y = e.clientY - rect.top;
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggedNode = null;
    });
  }

  _startAnimation() {
    const render = () => {
      const rect = this.canvas.getBoundingClientRect();
      this.ctx.clearRect(0, 0, rect.width, rect.height);

      // Draw Edges
      this.edges.forEach((edge) => {
        const fromNode = this.nodes.find(n => n.id === edge.from);
        const toNode = this.nodes.find(n => n.id === edge.to);
        if (!fromNode || !toNode) return;

        this.ctx.beginPath();
        this.ctx.moveTo(fromNode.x, fromNode.y);
        this.ctx.lineTo(toNode.x, toNode.y);
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
      });

      // Update & Draw Flow Particles
      this.particles.forEach((p) => {
        p.progress += p.speed;
        if (p.progress >= 1) p.progress = 0;

        const fromNode = this.nodes.find(n => n.id === p.edge.from);
        const toNode = this.nodes.find(n => n.id === p.edge.to);
        if (!fromNode || !toNode) return;

        const px = fromNode.x + (toNode.x - fromNode.x) * p.progress;
        const py = fromNode.y + (toNode.y - fromNode.y) * p.progress;

        this.ctx.beginPath();
        this.ctx.arc(px, py, 3, 0, Math.PI * 2);
        this.ctx.fillStyle = p.color;
        this.ctx.shadowColor = p.color;
        this.ctx.shadowBlur = 8;
        this.ctx.fill();
        this.ctx.shadowBlur = 0;
      });

      // Draw Nodes
      this.nodes.forEach((node) => {
        this.ctx.beginPath();
        this.ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        this.ctx.fillStyle = node.color;
        this.ctx.shadowColor = node.color;
        this.ctx.shadowBlur = 12;
        this.ctx.fill();
        this.ctx.shadowBlur = 0;

        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        // Node Label
        this.ctx.fillStyle = '#f8fafc';
        this.ctx.font = '11px Inter, sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(node.label, node.x, node.y + node.radius + 14);
      });

      requestAnimationFrame(render);
    };

    requestAnimationFrame(render);
  }
}

window.NetworkGraphVisualizer = NetworkGraphVisualizer;
