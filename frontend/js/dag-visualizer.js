/**
 * NEXUSDIST - Directed Acyclic Graph (DAG) Task Visualizer
 * Implements interactive SVG graph layouts, node dependencies, execution states,
 * and live progress animations for distributed workflow tasks.
 */

'use strict';

class DAGVisualizer {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.nodes = [];
    this.edges = [];
    this.svg = null;
  }

  render(dagData) {
    if (!this.container) return;
    this.nodes = dagData.nodes || [];
    this.edges = dagData.edges || [];

    this.container.innerHTML = '';
    const width = this.container.clientWidth || 800;
    const height = 400;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', `${height}px`);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.classList.add('dag-svg');

    // Add marker defs for arrow heads
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = `
      <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="28" refY="3.5" orient="auto">
        <polygon points="0 0, 10 3.5, 0 7" fill="#6366f1" />
      </marker>
    `;
    svg.appendChild(defs);

    // Calculate layout coordinates
    const levels = this._calculateLevels();
    const levelWidth = width / (levels.length + 1);

    const nodeCoords = new Map();
    levels.forEach((levelNodes, levelIdx) => {
      const x = (levelIdx + 1) * levelWidth;
      const levelHeight = height / (levelNodes.length + 1);
      levelNodes.forEach((node, nodeIdx) => {
        const y = (nodeIdx + 1) * levelHeight;
        nodeCoords.set(node.id, { x, y, node });
      });
    });

    // Draw Edges
    this.edges.forEach(edge => {
      const from = nodeCoords.get(edge.from);
      const to = nodeCoords.get(edge.to);
      if (from && to) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const d = `M ${from.x} ${from.y} C ${(from.x + to.x) / 2} ${from.y}, ${(from.x + to.x) / 2} ${to.y}, ${to.x} ${to.y}`;
        path.setAttribute('d', d);
        path.setAttribute('stroke', '#6366f1');
        path.setAttribute('stroke-width', '2');
        path.setAttribute('fill', 'none');
        path.setAttribute('marker-end', 'url(#arrowhead)');
        svg.appendChild(path);
      }
    });

    // Draw Nodes
    nodeCoords.forEach((coord, id) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.classList.add('dag-node-group');

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', coord.x);
      circle.setAttribute('cy', coord.y);
      circle.setAttribute('r', '20');
      circle.setAttribute('fill', '#1e293b');
      circle.setAttribute('stroke', '#6366f1');
      circle.setAttribute('stroke-width', '2.5');

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', coord.x);
      text.setAttribute('y', coord.y + 35);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', '#f8fafc');
      text.setAttribute('font-size', '12px');
      text.setAttribute('font-weight', '500');
      text.textContent = coord.node.name || id;

      g.appendChild(circle);
      g.appendChild(text);
      svg.appendChild(g);
    });

    this.container.appendChild(svg);
    this.svg = svg;
  }

  _calculateLevels() {
    const inDegree = new Map();
    this.nodes.forEach(n => inDegree.set(n.id, 0));
    this.edges.forEach(e => inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1));

    let currentLevel = this.nodes.filter(n => inDegree.get(n.id) === 0);
    const levels = [];

    const visited = new Set();
    while (currentLevel.length > 0) {
      levels.push(currentLevel);
      currentLevel.forEach(n => visited.add(n.id));

      const nextLevel = [];
      this.nodes.forEach(n => {
        if (!visited.has(n.id)) {
          const incoming = this.edges.filter(e => e.to === n.id);
          const allParentsVisited = incoming.every(e => visited.has(e.from));
          if (allParentsVisited) {
            nextLevel.push(n);
          }
        }
      });
      currentLevel = nextLevel;
    }

    return levels.length > 0 ? levels : [this.nodes];
  }
}

window.DAGVisualizer = DAGVisualizer;
