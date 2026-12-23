// Floor plans, the compass and the headset panel share the collision geometry.
export function drawMap(canvas, level, p, yaw, range, small = false) {
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height,
    scale = h / (range * 2);
  c.fillStyle = '#0c2029';
  c.fillRect(0, 0, w, h);
  const { l, r, s, n } = level.limit;
  c.strokeStyle = '#e3b973';
  c.lineWidth = 4;
  c.strokeRect(w / 2 + (l - p.x) * scale, h / 2 + (p.z - n) * scale, (r - l) * scale, (n - s) * scale);
  const current = level.inside(p.x, p.z);
  for (const q of level.near(p.x, p.z, range * 1.35)) {
    const x = w / 2 + (q.l - p.x) * scale,
      y = h / 2 + (p.z - q.n) * scale;
    const a = q.w * scale,
      b = q.h * scale;
    c.fillStyle = q === current ? '#713c37' : '#244349';
    c.fillRect(x, y, a, b);
    c.strokeStyle = q === current ? '#f68c69' : '#91b7aa';
    c.lineWidth = small ? 3 : 2;
    c.strokeRect(x, y, a, b);
    c.fillStyle = '#0c2029';
    c.fillRect(x + a / 2 - q.door * scale, y - 2, 2 * q.door * scale, 4);
    if (!small && a > 40 && b > 28) {
      c.fillStyle = '#f8edd3';
      c.font = Math.min(24, b / 3) + 'px Source';
      c.textAlign = 'center';
      c.fillText(q.name, x + a / 2, y + b * 0.5, a - 10);
    }
  }
  for (const f of level.flights || []) {
    const a = level === f.low ? f.foot : f.cut;
    const x = w / 2 + (f.x - p.x) * scale,
      y = h / 2 + (p.z - a) * scale,
      end = h / 2 + (p.z - f.top) * scale;
    const half = Math.max(6, scale * 0.92);
    c.fillStyle = f.low.music ? '#2869a0' : '#775228';
    c.fillRect(x - half, y, 2 * half, end - y);
    c.strokeStyle = '#ffcf80';
    c.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const t = y + ((end - y) * i) / 8;
      c.beginPath();
      c.moveTo(x - half, t);
      c.lineTo(x + half, t);
      c.stroke();
    }
    if (!small) {
      c.font = '19px Source';
      c.textAlign = 'left';
      const name = level === f.low ? '↑ ' + f.parent.name : '↓ ' + f.child.name;
      c.fillStyle = '#0c2029';
      c.fillRect(x + half, (y + end) / 2 - 16, c.measureText(name).width + 14, 29);
      c.fillStyle = '#ffcf80';
      c.fillText(name, x + half + 6, (y + end) / 2 + 5);
    }
  }
  if (level.route.length) {
    c.beginPath();
    for (const [x, z] of level.route) c.lineTo(w / 2 + (x - p.x) * scale, h / 2 + (p.z - z) * scale);
    c.strokeStyle = '#ffcb74';
    c.setLineDash([6, 5]);
    c.lineWidth = 4;
    c.stroke();
    c.setLineDash([]);
  }
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(yaw);
  c.fillStyle = '#ff604d';
  c.strokeStyle = '#fff5d8';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, -22);
  c.lineTo(13, 14);
  c.lineTo(0, 9);
  c.lineTo(-13, 14);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  c.textAlign = 'center';
  c.font = '24px Source';
  c.fillStyle = '#0c2029';
  c.fillRect(w / 2 - 19, 0, 38, 38);
  c.fillStyle = '#ffde9e';
  c.fillText('N', w / 2, 28);
}
