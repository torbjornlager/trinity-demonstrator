// The reflected visitor faces -Z and has a slightly larger face.
export function speakingMouth(head, oval, mirror = false) {
  const y = mirror ? -0.102 : -0.091,
    z = mirror ? -0.153 : 0.125,
    sign = mirror ? -1 : 1;
  const lips = [];
  const n = mirror ? 4 : 3;
  for (let i = -n; i <= n; i++) {
    const curve = 0.001 * i * i;
    const lip = oval(head, i * (mirror ? 0.011 : 0.01), y + curve, z, 0.015, 0.009, 0.012, '#713e32');
    lips.push({ lip, curve, weight: 1 - (i / n) ** 2 });
  }
  const opening = oval(head, 0, y, z + sign * 0.003, 0.064, 0.042, 0.014, '#431f23');
  opening.name = 'Speaking mouth';
  const teeth = oval(head, 0, y, z + sign * 0.009, 0.046, 0.008, 0.006, '#f3d9b3');
  let amount = 0;
  function animate(level, dt) {
    amount += (level - amount) * (1 - Math.exp(-dt * (level > amount ? 32 : 15)));
    if (amount < 0.015) amount = 0;
    opening.isVisible = amount > 0;
    teeth.isVisible = amount > 0.3;
    opening.scaling.y = amount;
    opening.scaling.x = (mirror ? 1.15 : 1) * (0.78 + 0.22 * amount);
    opening.position.y = y - 0.009 * amount;
    teeth.position.y = y + 0.006 * amount;
    for (const { lip, curve, weight } of lips) lip.position.y = y + curve - 0.026 * amount * weight;
  }
  animate(0, 0);
  return animate;
}

// A glance is an offset from the authored pose. It never rotates the camera.
export function attention() {
  let yaw = 0,
    tilt = 0;
  return (head, root, target, dt, pitch = 0) => {
    let turn = 0,
      nod = 0;
    if (target) {
      const x = target.x - root.position.x,
        z = target.z - root.position.z;
      const a = Math.atan2(x, z) - root.rotation.y;
      let side = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(side) > 2.85 && Math.abs(yaw) > 0.2) side = Math.sign(yaw) * Math.abs(side);
      turn = Math.max(-1.04, Math.min(1.04, side));
      nod = Math.max(-0.35, Math.min(0.35, Math.atan2(root.position.y - target.y, Math.hypot(x, z)))) - pitch;
    }
    const t = 1 - Math.exp(-dt * (target ? 6 : 4));
    yaw += (turn - yaw) * t;
    tilt += (nod - tilt) * t;
    head.rotation.y = yaw;
    head.rotation.x = pitch + tilt;
  };
}
