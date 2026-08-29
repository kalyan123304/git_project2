/**
 * NEXUSDIST Custom Canvas Charting Engine
 * Zero-dependency, lightweight, high-performance rendering for Line, Area, Bar, Gauge, and Donut charts
 */

class NexusCharts {
  static getCanvasContext(canvasId) {
    const canvas = typeof canvasId === 'string' ? document.getElementById(canvasId) : canvasId;
    if (!canvas) return null;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.resetTransform();
    ctx.scale(dpr, dpr);
    return { ctx, width: rect.width, height: rect.height };
  }

  /**
   * Smooth Bezier Line & Area Chart
   */
  static renderLineChart(canvasId, series = [], options = {}) {
    const res = this.getCanvasContext(canvasId);
    if (!res) return;
    const { ctx, width, height } = res;

    ctx.clearRect(0, 0, width, height);

    const padding = options.padding || { top: 20, right: 20, bottom: 30, left: 40 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    if (!series || series.length === 0 || !series[0].data || series[0].data.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No data available', width / 2, height / 2);
      return;
    }

    // Determine min and max
    let allValues = [];
    series.forEach(s => { allValues.push(...s.data); });
    const minVal = options.min !== undefined ? options.min : Math.min(0, ...allValues);
    const maxVal = options.max !== undefined ? options.max : Math.max(10, Math.max(...allValues) * 1.15);
    const range = maxVal - minVal || 1;

    // Draw Grid Lines & Y-Axis Labels
    const gridLines = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'right';

    for (let i = 0; i <= gridLines; i++) {
      const y = padding.top + (chartH / gridLines) * i;
      const val = Math.round(maxVal - (range / gridLines) * i);

      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + chartW, y);
      ctx.stroke();

      ctx.fillText(val, padding.left - 8, y + 3);
    }

    // Render Each Series
    series.forEach((s) => {
      const data = s.data;
      const color = s.color || '#6366f1';
      const stepX = chartW / (data.length - 1 || 1);

      const points = data.map((val, idx) => ({
        x: padding.left + idx * stepX,
        y: padding.top + chartH - ((val - minVal) / range) * chartH
      }));

      // Draw Gradient Fill Area
      if (s.fill !== false) {
        const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartH);
        gradient.addColorStop(0, s.fillColor || 'rgba(99, 102, 241, 0.25)');
        gradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

        ctx.beginPath();
        ctx.moveTo(points[0].x, padding.top + chartH);
        ctx.lineTo(points[0].x, points[0].y);

        for (let i = 0; i < points.length - 1; i++) {
          const xc = (points[i].x + points[i + 1].x) / 2;
          const yc = (points[i].y + points[i + 1].y) / 2;
          ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
        }
        ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
        ctx.lineTo(points[points.length - 1].x, padding.top + chartH);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Draw Smooth Line
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = s.lineWidth || 2;
      ctx.moveTo(points[0].x, points[0].y);

      for (let i = 0; i < points.length - 1; i++) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        const yc = (points[i].y + points[i + 1].y) / 2;
        ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
      }
      ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
      ctx.stroke();
    });
  }

  /**
   * Circular Gauge Meter
   */
  static renderGauge(canvasId, value, min = 0, max = 100, options = {}) {
    const res = this.getCanvasContext(canvasId);
    if (!res) return;
    const { ctx, width, height } = res;

    ctx.clearRect(0, 0, width, height);

    const centerX = width / 2;
    const centerY = height / 2 + 10;
    const radius = Math.min(width, height) / 2 - 15;

    const startAngle = 0.8 * Math.PI;
    const endAngle = 2.2 * Math.PI;
    const totalAngle = endAngle - startAngle;

    const normalizedVal = Math.min(Math.max((value - min) / (max - min), 0), 1);
    const currentAngle = startAngle + normalizedVal * totalAngle;

    // Background Arc Track
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, startAngle, endAngle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Value Arc
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, startAngle, currentAngle);

    let color = '#10b981'; // Green
    if (normalizedVal > 0.75) color = '#ef4444'; // Red
    else if (normalizedVal > 0.5) color = '#f59e0b'; // Yellow

    ctx.strokeStyle = options.color || color;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  /**
   * Multi-Slice Donut Chart
   */
  static renderDonut(canvasId, slices = [], options = {}) {
    const res = this.getCanvasContext(canvasId);
    if (!res) return;
    const { ctx, width, height } = res;

    ctx.clearRect(0, 0, width, height);

    const centerX = width / 2;
    const centerY = height / 2;
    const outerRadius = Math.min(width, height) / 2 - 10;
    const innerRadius = outerRadius * 0.65;

    const total = slices.reduce((sum, s) => sum + s.value, 0) || 1;
    let currentAngle = -0.5 * Math.PI;

    slices.forEach((slice) => {
      const sliceAngle = (slice.value / total) * 2 * Math.PI;

      ctx.beginPath();
      ctx.arc(centerX, centerY, outerRadius, currentAngle, currentAngle + sliceAngle);
      ctx.arc(centerX, centerY, innerRadius, currentAngle + sliceAngle, currentAngle, true);
      ctx.closePath();
      ctx.fillStyle = slice.color || '#6366f1';
      ctx.fill();

      currentAngle += sliceAngle;
    });
  }
}

window.NexusCharts = NexusCharts;
