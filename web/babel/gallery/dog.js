// A seated hound, built from elliptical cross-sections in metres.
// The chamber batches all facets into its existing vertex-colour material.
export const dogRoom = 102084071;
export const stand = { x: -1.95, z: 1.88, radius: 0.73 };
export function hound(place, quad, finish, home = true) {
  let local = false;
  const facing = -0.39;
  place(stand.x, stand.z, facing);
  const tan = '#d78236',
    cream = '#fff0c8',
    ear = '#7d381c',
    ink = '#24181a',
    gold = '#ffc04a';
  // Each section is [height, half width, half depth, forward offset, lateral offset].
  function shape(color, rows, n = 12) {
    function vertex([y, w, d, z = 0, x = 0], a) {
      return [x + w * Math.sin(a), y, z - d * Math.cos(a)];
    }
    for (let i = 1; i < rows.length; i++) {
      const lo = rows[i - 1],
        hi = rows[i];
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n,
          b = ((j + 1) * 2 * Math.PI) / n;
        const light = 1.13 + 0.23 * Math.cos(a + 0.9) + 0.34 * Math.sign(lo[1] - hi[1]);
        quad(vertex(lo, a), vertex(lo, b), vertex(hi, b), vertex(hi, a), color, light, 'plain', 1, 1, local);
      }
    }
  }
  function oval(color, x, y, z, w, h, d, n = 10) {
    const rows = [];
    for (let i = -3; i <= 3; i++) {
      const a = (i * Math.PI) / 6;
      rows.push([y + h * Math.sin(a), w * Math.cos(a), d * Math.cos(a), z, x]);
    }
    shape(color, rows, n);
  }
  function drum(color, y, h, r, top = r) {
    shape(
      color,
      [
        [y, r, r],
        [y + h, top, top],
        [y + h, 0, 0],
      ],
      24,
    );
  }
  if (home) {
    drum('#172b26', 0, 0.085, 0.565);
    drum(gold, 0.085, 0.025, 0.55);
    drum('#26463e', 0.11, 0.36, 0.51, 0.46);
    drum(gold, 0.47, 0.03, 0.515);
    drum('#152c26', 0.5, 0.055, 0.535);
    finish();
  }
  local = true;
  // The chest is the root. The haunches rise and extend back while the
  // forefeet hold their position. All heights include the 55.5 cm plinth.
  oval(tan, 0, 1.025, -0.05, 0.22, 0.246, 0.21);
  oval(cream, 0, 1.016, -0.198, 0.147, 0.232, 0.097);
  oval(tan, 0, 1.225, -0.082, 0.166, 0.195, 0.164);
  // Collar and tag.
  shape('#a11e20', [
    [1.17, 0.193, 0.195, -0.074],
    [1.258, 0.18, 0.187, -0.082],
  ]);
  oval(gold, 0, 1.157, -0.295, 0.052, 0.059, 0.014, 14);
  const size = 0.7;
  const body = finish('Hound body');
  // Scale about the paws so the plinth and the walking surface stay fixed.
  body.setPivotPoint(new BABYLON.Vector3(0, 0.555, 0));
  body.scaling.setAll(size);
  body.position.set(stand.x, 0, stand.z);
  body.rotation.y = facing;
  function child(name) {
    const mesh = finish(name);
    mesh.parent = body;
    return mesh;
  }
  oval(tan, 0, 0, 0, 0.225, 0.5, 0.195);
  const back = child('Hound back');
  oval(tan, 0, 0, 0, 0.23, 0.195, 0.205);
  const hips = child('Hound hips');
  const legs = [];
  for (const rear of [false, true])
    for (const side of [-1, 1]) {
      oval(tan, 0, 0, 0, rear ? 0.111 : 0.081, 0.5, rear ? 0.134 : 0.089, 8);
      const thigh = child('Hound thigh');
      oval(tan, 0, 0, 0, 0.059, 0.5, 0.063, 8);
      const shin = child('Hound shin');
      oval(cream, 0, 0, -0.038, 0.079, 0.062, 0.123, 8);
      for (const t of [-1, 1]) oval('#b38256', t * 0.027, -0.012, -0.149, 0.005, 0.021, 0.009, 6);
      legs.push({ side, rear, thigh, shin, paw: child('Hound paw') });
    }
  oval('#17110f', 0, 0, 0, 0.31, 0.004, 0.52, 16);
  const shadow = child('Hound shadow');
  // A small parabolic stream in body coordinates, aimed at the column base.
  function arc(t, i) {
    const a = (i * Math.PI) / 3;
    return [
      0.06 + 0.76 * t + 0.007 * Math.cos(a),
      0.84 + 0.24 * t - 0.3 * t * t + 0.007 * Math.sin(a),
      0.305 + 0.52 * t,
    ];
  }
  for (let j = 0; j < 12; j++)
    for (let i = 0; i < 6; i++) {
      const t = j / 12,
        u = (j + 1) / 12;
      quad(arc(t, i), arc(t, i + 1), arc(u, i + 1), arc(u, i), '#f4d080', 1.45, 'plain', 1, 1, true);
    }
  const stream = child('Hound stream');
  stream.setEnabled(false);
  stream.visibility = 0.72;
  // The head stays in world space for hand tracking and spatial audio.
  function joint(name, y, z) {
    const part = finish(name);
    part.setPivotPoint(new BABYLON.Vector3(0, y, z));
    part.position.set(stand.x + z * Math.sin(facing), 0, stand.z + z * (Math.cos(facing) - 1));
    part.rotation.y = facing;
    return part;
  }
  // Head, hanging ears, eyebrow spots and glass eyes.
  oval(tan, 0, 1.473, -0.112, 0.254, 0.255, 0.24, 16);
  for (const s of [-1, 1]) {
    shape(ear, [
      [1.195, 0, 0, -0.076, s * 0.276],
      [1.236, 0.058, 0.094, -0.08, s * 0.282],
      [1.36, 0.083, 0.15, -0.075, s * 0.28],
      [1.56, 0.073, 0.147, -0.082, s * 0.242],
      [1.633, 0.04, 0.088, -0.092, s * 0.183],
      [1.649, 0, 0, -0.1, s * 0.165],
    ]);
    oval('#f5b569', s * 0.109, 1.586, -0.301, 0.052, 0.021, 0.022);
  }
  oval(cream, 0, 1.53, -0.34, 0.04, 0.14, 0.026);
  oval(ink, 0, 1.336, -0.382, 0.098, 0.064, 0.073);
  oval('#ee7875', 0, 1.294, -0.43, 0.054, 0.066, 0.029);
  for (const s of [-1, 1]) oval(cream, s * 0.056, 1.399, -0.375, 0.092, 0.076, 0.109);
  oval(ink, 0, 1.448, -0.477, 0.072, 0.048, 0.045, 12);
  oval('#896863', -0.014, 1.469, -0.516, 0.027, 0.008, 0.006, 8);

  const head = joint('Hound head', 1.33, -0.105);
  head.scaling.setAll(size);
  for (const s of [-1, 1]) {
    oval(ink, s * 0.106, 1.514, -0.325, 0.039, 0.049, 0.032, 12);
    oval('#ffffff', s * 0.106 - 0.009, 1.532, -0.355, 0.011, 0.012, 0.007, 8);
  }
  const eyes = finish('Hound eyes');
  eyes.parent = head;
  eyes.setPivotPoint(new BABYLON.Vector3(0, 1.514, 0));
  // A curved, white-tipped brush growing out from the haunches.
  shape(tan, [
    [0.68, 0.055, 0.075, 0.29],
    [0.76, 0.088, 0.15, 0.424],
    [0.86, 0.081, 0.099, 0.565],
    [0.987, 0.069, 0.073, 0.626],
    [1.08, 0.058, 0.063, 0.629],
  ]);
  shape(cream, [
    [1.08, 0.058, 0.063, 0.629],
    [1.153, 0.047, 0.048, 0.607],
    [1.216, 0.026, 0.034, 0.569],
    [1.251, 0, 0, 0.528],
  ]);
  const tail = joint('Hound tail', 0.735, 0.325);
  tail.parent = body;
  tail.position.setAll(0);
  const scene = head.getScene();
  let time = 0,
    phase = 0,
    joy = 0;
  function smooth(a, b, t) {
    const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  }
  let delight = 0,
    until = 0,
    lean = 0,
    attentionPoint;
  // Measure movement along the crown, not distance pushed into the mesh.
  const centre = new BABYLON.Vector3(0, 1.473, -0.112);
  const worldCentre = new BABYLON.Vector3();
  const strokes = new WeakMap();
  function pet(controller, tip) {
    if (!head.isEnabled() || !head.isVisible) return null;
    BABYLON.Vector3.TransformCoordinatesToRef(centre, head.getWorldMatrix(), worldCentre);
    const r = BABYLON.Vector3.Distance(tip, worldCentre);
    if (r > 0.335 * size || r < 0.155 * size || tip.y < worldCentre.y + 0.065 * size) {
      strokes.delete(controller);
      return r < 0.75 ? 'near' : null;
    }
    const now = performance.now();
    let stroke = strokes.get(controller);
    if (!stroke || now - stroke.last > 180) {
      stroke = { point: tip.clone(), last: now, started: now, length: 0 };
      strokes.set(controller, stroke);
    }
    const step = Math.hypot(tip.x - stroke.point.x, tip.z - stroke.point.z);
    if (step > 0.14 || now - stroke.started > 900) {
      stroke.length = 0;
      stroke.started = now;
    } else if (step > 0.004) stroke.length += step;
    if (step > 0.004) stroke.point.copyFrom(tip);
    stroke.last = now;
    if (!stroke.fired && stroke.length > 0.075 * size && now - stroke.started >= 80) {
      const side = Math.sign(tip.x - worldCentre.x) || 1;
      pet.react(side);
      stroke.fired = true;
      pet.onStroke?.(side);
      stroke.started = now;
      stroke.length = 0;
      if (now - (stroke.pulse ?? -Infinity) > 330) {
        stroke.pulse = now;
        const actuator = controller.inputSource?.gamepad?.hapticActuators?.[0];
        actuator?.pulse?.(0.22, 65)?.catch(() => {});
      }
    }
    return 'touch';
  }
  // Replaying the actor's reaction must never generate another stroke.
  pet.react = (side, point) => {
    lean = side;
    until = time + 1.25;
    attentionPoint = point;
  };
  let target,
    started,
    sit = 0,
    stride = 0,
    pace = 0,
    raised = 0,
    ground = 0;
  pet.show = (visible) => {
    body.setEnabled(visible);
    head.setEnabled(visible);
  };
  pet.follow = (next, floor, entry, homeOffset) => {
    pet.sniffing = next?.[8] === 'sniff';
    pet.show(true);
    ground = floor;
    if (!next) {
      if (target) {
        body.position.set(stand.x, 0, stand.z);
        if (homeOffset) body.position.addInPlace(homeOffset);
        body.rotation.y = facing;
        pace = sit = 0;
      }
      target = undefined;
      return;
    }
    if (!target || entry) {
      started = time;
      sit = next[0] === -1 || next[8] === 'rest' ? 1 : 0;
      if (sit || entry || !home || Math.hypot(next[2] - stand.x, next[4] - stand.z) > 2.7) {
        started -= 2;
        body.position.set(entry?.x ?? next[2], (entry?.y ?? next[3]) - 0.555, entry?.z ?? next[4]);
        body.rotation.y = Math.atan2(body.position.x - next[6], body.position.z - next[7]);
      }
    }
    target = next;
  };
  pet.body = body;
  function bone(mesh, x, y, z, yy, zz, extra, endX = x) {
    mesh.position.set((x + endX) / 2, (y + yy) / 2, (z + zz) / 2);
    mesh.rotation.x = Math.atan2(zz - z, yy - y);
    const span = Math.hypot(yy - y, zz - z);
    mesh.rotation.z = Math.atan2(x - endX, span);
    mesh.scaling.y = Math.hypot(span, endX - x) + extra;
  }
  function animate(dt) {
    const age = target ? time - started : 0;
    const waiting = target?.[0] === -1 || target?.[8] === 'rest';
    sit = Math.max(0, Math.min(1, sit + (waiting && age >= 1.78 ? dt : -dt) / 0.46));
    const rise = smooth(0.68, 1.18, age) * (1 - smooth(0, 1, sit)),
      jump = smooth(1.18, 1.78, age);
    const pos = body.position;
    const marking = target?.[8] === 'mark';
    const tick = marking ? target[11] : 0;
    const ready = marking && Math.hypot(target[2] - pos.x, target[4] - pos.z) < 0.1;
    const lift = ready ? smooth(2, 5, tick) * (1 - smooth(15, 18, tick)) : 0;
    raised += (lift - raised) * (1 - Math.exp(-dt * 12));
    stream.setEnabled(ready && raised > 0.9 && tick >= 6 && tick <= 15);
    stream.scaling.y = 1 + 0.009 * Math.sin(time * 19);
    if (target) {
      let dx = target[2] - pos.x,
        dz = target[4] - pos.z;
      // Move out beside the leader before overtaking, then turn to watch.
      const running = target[8] === 1;
      const searching = target[8] === 'sniff';
      if (running) {
        const along = dx * target[9] + dz * target[10];
        const clearance = Math.max(0, along - 1.3);
        dx -= clearance * target[9];
        dz -= clearance * target[10];
      }
      const dist = Math.hypot(dx, dz);
      const walking = age >= 1.78;
      const travel =
        walking && (waiting || sit < 0.25)
          ? Math.min(
              dist * (1 - Math.exp((searching ? -6 : -14) * dt)),
              dt * (searching ? 2 : running ? 5.2 : 3.6),
            )
          : 0;
      let aimX = pos.x - target[6],
        aimZ = pos.z - target[7];
      if (marking && dist < 0.1) {
        // Put the corner behind the right hip.
        aimX = target[9] - target[10];
        aimZ = target[9] + target[10];
      } else if (searching && dist < 0.09 && target.length >= 11) {
        aimX = -target[9];
        aimZ = -target[10];
      } else if (searching || !walking || dist > 0.12) {
        aimX = -dx;
        aimZ = -dz;
      }
      if (Math.hypot(aimX, aimZ) > 0.04) {
        const diff = Math.atan2(aimX, aimZ) - body.rotation.y;
        body.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 8 * rise));
      }
      if (walking) {
        const scale = travel / Math.max(0.0001, dist);
        pos.x += dx * scale;
        pos.z += dz * scale;
        stride += (travel * 2 * Math.PI) / 0.87;
        pace += (Math.min(1, travel / Math.max(0.001, dt) / 1.2) - pace) * (1 - Math.exp(-12 * dt));
        const surface = ground(pos);
        pos.y = surface - 0.555 + 0.023 * pace * Math.sin(stride * 2);
      } else {
        pos.x = stand.x + 1.12 * jump;
        pos.z = stand.z - 0.44 * jump;
        pos.y = 0.27 * 4 * jump * (1 - jump) - 0.555 * jump - 0.055 * Math.sin(rise * Math.PI);
      }
    }
    const hipY = 0.763 + 0.27 * rise,
      hipZ = 0.145 + 0.31 * rise;
    hips.position.set(0, hipY, hipZ);
    bone(back, 0, hipY, hipZ, 1.035, -0.05, 0.26);
    tail.position.set(0, hipY - 0.763, hipZ - 0.145);
    const bob = jump === 1 ? pos.y + 0.555 - ground(pos) : 0;
    shadow.position.set(0, 0.565 - bob / size, hipZ * 0.4);
    shadow.scaling.z = 0.76 + 0.23 * rise;
    shadow.visibility = 0.31;
    shadow.isVisible = body.isVisible && (jump === 0 || jump === 1);
    const sin = Math.sin(body.rotation.y),
      cos = Math.cos(body.rotation.y);
    for (const { side, rear, thigh, shin, paw } of legs) {
      const cycle = stride + (rear ? Math.PI : 0) + (side < 0 ? Math.PI : 0);
      const x = side * (rear ? 0.212 - 0.076 * rise : 0.125);
      const y = rear ? hipY : 1.04,
        z = rear ? hipZ : -0.106;
      const liftLeg = rear && side === 1 ? raised : 0;
      const footZ = (rear ? -0.01 + 0.48 * rise : -0.18) + 0.21 * pace * Math.sin(cycle);
      const surface =
        jump === 1
          ? ground({ x: pos.x + size * (x * cos + footZ * sin), z: pos.z + size * (footZ * cos - x * sin) }) -
            ground(pos)
          : 0;
      const footY =
        0.617 +
        0.32 * liftLeg +
        (surface - bob) / size +
        0.115 * pace * Math.max(0, -Math.cos(cycle)) +
        0.105 * Math.sin(Math.PI * jump);
      const bend =
        (rear ? -1 : 1) * (0.085 + 0.08 * (1 - rise) + 0.055 * Math.max(0, -Math.cos(cycle)) * pace);
      const kneeY = (y + footY) / 2 + 0.035,
        kneeZ = (z + footZ) / 2 + bend;
      const kneeX = x + 0.215 * liftLeg,
        footX = x + 0.365 * liftLeg;
      bone(thigh, kneeX, kneeY, kneeZ, y, z, rear ? 0.21 : 0.12, x);
      bone(shin, footX, footY, footZ, kneeY, kneeZ, 0.09, kneeX);
      paw.position.set(footX, footY, footZ);
    }
    // This independent pivot must follow the scaled neck.
    head.position.set(
      pos.x - 0.105 * size * sin,
      pos.y - (1 - size) * (1.33 - 0.555),
      pos.z - 0.105 * (size * cos - 1),
    );
  }
  const motion = scene.onBeforeRenderObservable.add(() => {
    if (!body.isEnabled()) return;
    const dt = Math.min(0.08, scene.getEngine().getDeltaTime() / 1000);
    time += dt;
    animate(dt);
    const eye =
      (time < until && attentionPoint) ||
      (target && target[0] !== -1
        ? { x: target[6], y: body.position.y + 2.1, z: target[7] }
        : scene.activeCamera.globalPosition);
    const dx = eye.x - head.position.x,
      dz = eye.z - head.position.z;
    const distance = Math.hypot(dx, dz);
    const bearing = Math.atan2(-dx, -dz) - body.rotation.y;
    const angle = Math.atan2(Math.sin(bearing), Math.cos(bearing));
    // Ease back to centre in the blind spot instead of snapping across the spine.
    const attention = 1 - smooth(1.7, 2.88, Math.abs(angle));
    // Intentions come from the dog actor. Only the animation runs here.
    const sniff = target?.[8] === 'sniff';
    const turn = sniff
      ? 0.45 * Math.sin(time * 2.1) + 0.12 * Math.sin(time * 5)
      : Math.max(-1.28, Math.min(1.28, angle)) * attention;
    const pitch = Math.atan2(eye.y - head.position.y - 1.51, Math.max(0.45, distance - 0.12));
    const follow = 1 - Math.exp(-5 * dt);

    joy += ((time < until ? 1 : 1 - smooth(1.1, 2.8, distance)) - joy) * follow;
    head.rotation.y += (body.rotation.y + turn - head.rotation.y) * follow;
    const nod = sniff
      ? -1.03 + 0.08 * Math.sin(time * 11) + 0.12 * Math.sin(time * 2.1)
      : attention * Math.max(-0.35, Math.min(0.48, pitch));
    head.rotation.x += (nod - head.rotation.x) * follow;
    head.rotation.z += (attention * (0.04 + joy * 0.12) * Math.sin(time * 1.55) - head.rotation.z) * follow;
    delight += ((time < until ? 1 : 0) - delight) * (1 - Math.exp(-dt * 8));
    eyes.scaling.y = 1 - 0.91 * delight;
    head.rotation.x += delight * follow * (0.17 + 0.06 * Math.sin(6 * time));
    head.rotation.z -= delight * follow * lean * 0.15;
    phase += dt * (8 + joy * 6 + delight * 5);
    const wag = Math.sin(phase) * joy;
    tail.rotation.y = -0.94 * (1 - joy) + 1.16 * wag;
    tail.rotation.z = -0.29 * wag;
    tail.rotation.x = 0.37 - 0.1 * joy + 0.085 * joy * Math.cos(phase * 2);
  });
  head.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(motion));
  pet.head = head;
  return pet;
}

// A single room-local wet spot, independent of the animated dog's transform.
export function wetSpot(scene) {
  const B = BABYLON;
  const patch = B.MeshBuilder.CreateGround('Pillar puddle', { width: 0.44, height: 0.36 }, scene);
  patch.isPickable = false;
  patch.setEnabled(false);
  const surface = new B.StandardMaterial('Wet floor', scene);
  const texture = new B.DynamicTexture('Puddle outline', 128, scene, true);
  const ctx = texture.getContext();
  ctx.translate(64, 64);
  ctx.beginPath();
  for (let i = 0; i < 96; i++) {
    const a = (2 * Math.PI * i) / 96;
    const r = 51 + 5 * Math.sin(3 * a) + 3 * Math.cos(5 * a) + 2 * Math.sin(8 * a);
    ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  ctx.closePath();
  const tint = ctx.createRadialGradient(-9, -12, 3, 0, 0, 60);
  tint.addColorStop(0, '#e1b658');
  tint.addColorStop(0.8, '#aa762b');
  tint.addColorStop(1, '#67431f');
  ctx.fillStyle = tint;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = '#ffedb9';
  ctx.lineWidth = 2.6;
  for (const [x, y, w] of [
    [-21, -28, 15],
    [4, -33, 6],
    [24, 24, 9],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, 1.35, -0.24, 0, Math.PI * 2);
    ctx.stroke();
  }
  texture.hasAlpha = true;
  texture.update();
  surface.diffuseTexture = texture;
  surface.useAlphaFromDiffuseTexture = true;
  surface.specularColor.set(0.65, 0.6, 0.48);
  surface.zOffset = -1;
  patch.material = surface;
  return (spot, room, doorway) => {
    const remaining = spot ? (spot.until - performance.now()) / 1000 : 0;
    const adjacent =
      spot && spot.room !== room && doorway?.nextView.room.synset_id === spot.room && doorway.progress !== 0;
    if (remaining <= 0 || (spot.room !== room && !adjacent)) {
      patch.setEnabled(false);
      return;
    }
    patch.position.set(spot.x, 0.011, spot.z);
    if (adjacent) patch.position.addInPlace(doorway.offset);
    const spread = Math.min(1, Math.max(0, (15 - remaining) / 1.8));
    const fade = Math.min(1, remaining / 11);
    patch.scaling.setAll((0.12 + 0.88 * Math.sqrt(spread)) * (0.5 + 0.5 * fade));
    patch.visibility = 0.78 * fade * fade * (3 - 2 * fade);
    patch.setEnabled(true);
  };
}
