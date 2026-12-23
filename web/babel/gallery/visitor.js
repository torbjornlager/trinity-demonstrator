import { attention } from './expression.js';
import { reachingArm } from './reach.js';
import { direction, passageLength } from './explore.js';
import { tread, staircaseAt, contactShadow, stairTargets } from './footing.js';
// A small over-the-shoulder view of the same wooden visitor as the lift mirror.
// Keep locomotion, head tracking and interaction rays on the original camera.
export function visitor(scene) {
  const B = BABYLON,
    storage = 'babel.walkingView';
  const labels = ['None', 'Upper body', 'Full body', 'Hybrid'];
  let choice = 0;
  try {
    choice = Math.max(0, labels.indexOf(localStorage.getItem(storage)));
  } catch {}
  const { root, head, coat, lower, arms, legs, oval } = visitorModel(scene, '#195557', choice >= 2 ? 0 : 1);
  const look = attention();
  const reach = reachingArm(scene, root, oval);
  let railSide = 0;
  function restHand(stairs, dx, dz, upper = false, rider = root.position) {
    if (!stairs) {
      railSide = 0;
      return;
    }
    const { nx, nz, u, steps, base, side } = stairs;
    const facing = dx * nx + dz * nz;
    const length = steps * tread.run;
    const smooth = (t) => B.Scalar.SmoothStep(0, 1, B.Scalar.Clamp(t, 0, 1));
    const endDistance = Math.min(u, length - u);
    const contact = stairs.moving ? smooth(endDistance / 0.32) : smooth((endDistance + 0.45) / 0.53);
    const amount = contact * smooth((Math.abs(facing) - 0.72) / 0.22);
    if (!amount) return;
    // Keep the same rail through small changes in walking direction.
    if (stairs.moving) railSide = rider.x * nz - rider.z * nx < 0 ? -1 : 1;
    else if (!railSide || side * railSide < -0.12) railSide = Math.sign(side) || Math.sign(facing);
    const hand = railSide * Math.sign(facing);
    const stance = stairs.moving ? 0.54 : B.Scalar.Clamp(Math.abs(side), 0.33, 0.58);
    const shift = (railSide * stance - side) * amount;
    root.position.x += nz * shift;
    root.position.z -= nx * shift;
    // The upper-body view floats ahead of the eye. Bring the shoulder
    // toward the rail height and let the hand trail slightly on the slope.
    let lead = 0.065;
    if (upper) {
      const railY = base + 0.986 + (u * tread.rise) / tread.run;
      root.position.y += B.Scalar.Clamp(railY + 0.5 - root.position.y, -0.12, 0.34) * amount;
      lead = B.Scalar.Clamp(((root.position.y - 0.5 - railY) * tread.run) / tread.rise, -0.27, 0.27);
    }
    const along = B.Scalar.Clamp(u + lead, 0.065, length - 0.065);
    const across = railSide * ((stairs.moving ? 1.08 : 0.94) - 0.014) - side - shift;
    const x = nz * across + nx * (along - u),
      z = -nx * across + nz * (along - u);
    const height = base + 0.94 + (along * tread.rise) / tread.run + 0.046;
    const local = new B.Vector3(hand * (x * dz - z * dx), height - root.position.y, x * dx + z * dz);
    const angle = Math.atan2(hand * (nz * dz + nx * dx) * railSide, railSide * (nz * dx - nx * dz));
    const slope = Math.sign(facing) * Math.atan2(tread.rise, tread.run);
    reach.rig.setEnabled(true);
    arms[hand > 0 ? 1 : 0].setEnabled(false);
    reach.pose(local, false, amount, 0, { side: hand, yaw: angle, slope });
  }
  let action = null;
  function interact(target, press, onContact) {
    if (!target) {
      onContact?.();
      return Promise.resolve();
    }
    if (!choice) {
      onContact?.();
      const start = performance.now();
      const observer = scene.onBeforeRenderObservable.add(() => {
        const t = Math.min(1, (performance.now() - start) / 300);
        target.turn(Math.sin(t * Math.PI));
        if (t === 1) scene.onBeforeRenderObservable.remove(observer);
      });
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      action = {
        target,
        press,
        onContact,
        resolve,
        start: performance.now(),
        origin: target.point(),
        contact: false,
      };
    });
  }
  function perform(now, immersive) {
    const { target, press, start, origin, onContact, resolve } = action;
    const ease = (at, ms) => B.Scalar.SmoothStep(0, 1, B.Scalar.Clamp((now - start - at) / ms, 0, 1));
    const yaw = target.yaw,
      dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    const local = (x, y, z) => new B.Vector3(origin.x + dz * x + dx * z, y, origin.z + dz * z - dx * x);
    const extend = ease(0, 490) - ease(press ? 670 : 820, 380);
    const turn = ease(480, press ? 80 : 210) - ease(press ? 620 : 795, 140);
    target.turn(turn);
    const floor = press ? 0 : origin.y - 1.24 + 0.012;
    const crouch = press ? Math.max(0, 1.03 - origin.y) * extend : 0;
    root.scaling.setAll(1);
    root.position.copyFrom(local(-0.46, floor + 1.55 - crouch, -0.53));
    root.rotation.set(0, yaw, 0);
    head.rotation.set(Math.atan2(root.position.y - origin.y, 0.6) * 0.6, 0.33, 0);
    head.position.y = coat.position.y = coat.rotation.y = arms[0].rotation.x = 0;
    for (const { hip, knee, foot } of legs) {
      const bend = Math.acos((0.701 - crouch) / 0.72);
      hip.rotation.x = -bend;
      knee.rotation.x = 2 * bend;
      foot.rotation.x = -bend;
    }
    const contact = target.point().subtract(root.position);
    const hit = new B.Vector3(contact.x * dz - contact.z * dx, contact.y, contact.x * dx + contact.z * dz);
    reach.pose(hit, press, extend, turn);
    if (!immersive) {
      usingFollow = true;
      follow.position.copyFrom(
        local(press ? 0.26 : 0.1, press ? Math.max(1.05, origin.y + 0.47) : floor + 1.52, -1.69),
      );
      follow.fov = 0.88;
      follow.setTarget(local(-0.2, origin.y + 0.04, -0.22));
    }
    if (!action.contact && now - start >= (press ? 545 : 680)) {
      action.contact = true;
      onContact?.();
    }
    if (now - start >= (press ? 1060 : 1210)) {
      target.turn(0);
      action = null;
      resolve();
    }
  }
  const shadow = contactShadow(scene);
  const follow = new B.FreeCamera('Walking camera', B.Vector3.Zero(), scene);
  follow.minZ = 0.03;
  follow.maxZ = 40;
  let usingFollow = false;
  // In XR the visible boots are ahead of the tracked eye.
  let offsetX = 0,
    offsetZ = 0;
  // Hybrid keeps a travel heading and foot anchor separate from the headset.
  let heading,
    facing,
    anchor,
    glance = 0;
  function resetHeading(yaw) {
    heading = facing = choice === 3 ? yaw : undefined;
    anchor = undefined;
    glance = 0;
  }
  const floorStep = 0.61;
  function stepLength(view, p, dx, dz) {
    if (view.lift || choice < 2) return floorStep;
    const stair = staircaseAt(
      view,
      {
        x: p.x + offsetX + dx / 2,
        z: p.z + offsetZ + dz / 2,
      },
      0,
    );
    if (!stair || stair.moving || stair.u < 0 || stair.u >= stair.steps * tread.run) return floorStep;
    return Math.abs(dx * stair.nx + dz * stair.nz) > 0.65 * Math.hypot(dx, dz) ? tread.run : floorStep;
  }
  const footer = document.querySelector('footer');
  let previous,
    phase = 0,
    lastWalk = -Infinity;
  root.setEnabled(false);
  return {
    listen(target, dt) {
      if (!action && root.isEnabled() && (heading === undefined || target)) look(head, root, target, dt);
    },
    interact,
    stepLength,
    floorStep,
    label: () => labels[choice],
    get full() {
      return choice >= 2;
    },
    get heading() {
      return heading;
    },
    get bodyYaw() {
      return facing;
    },
    resetHeading,
    turn(angle) {
      if (heading !== undefined) heading += angle;
    },
    moved(dx, dz) {
      if (anchor) {
        anchor.x += dx;
        anchor.z += dz;
      }
    },
    cycle(yaw) {
      choice = (choice + 1) % labels.length;
      resetHeading(yaw);
      for (const part of root.getChildMeshes()) part.renderingGroupId = choice >= 2 ? 0 : 1;
      try {
        localStorage.setItem(storage, labels[choice]);
      } catch {}
    },
    get camera() {
      return usingFollow ? follow : null;
    },
    update(blocked, rideX, rideZ, view, beltDistance, immersive, atFloor, inside, doorway, cabin) {
      usingFollow = false;
      const eye = scene.activeCamera,
        eyePos = eye.position,
        now = performance.now();
      const dir = eye.getForwardRay().direction;
      const gaze = Math.atan2(dir.x, dir.z);
      const hybrid = immersive && choice === 3;
      let p = eyePos,
        turnStep = 0;
      if (hybrid) {
        if (heading === undefined) resetHeading(gaze);
        // Ignore small shifts from a head turn. Intentional room-scale
        // movement, teleportation and doorway rebasing still move the PC.
        const drift = anchor ? Math.hypot(eyePos.x - anchor.x, eyePos.z - anchor.z) : Infinity;
        if (drift > 0.5) anchor = eyePos.clone();
        else if (drift > 0.13) {
          const catchUp = (drift - 0.13) / drift;
          anchor.x += (eyePos.x - anchor.x) * catchUp;
          anchor.z += (eyePos.z - anchor.z) * catchUp;
        }
        p = anchor;
        const maxTurn = Math.min(0.08, scene.getEngine().getDeltaTime() / 1000) * 1.45;
        turnStep = B.Scalar.Clamp(heading - facing, -maxTurn, maxTurn);
        facing += turnStep;
      }
      const stride = previous ? Math.hypot(p.x - previous.x - rideX, p.z - previous.z - rideZ) : 0;
      previous ??= new B.Vector3();
      const length =
        stride > 0 && choice >= 2
          ? stepLength(view, previous, p.x - previous.x, p.z - previous.z)
          : floorStep;
      const reverse =
        hybrid && (p.x - previous.x) * Math.sin(facing) + (p.z - previous.z) * Math.cos(facing) < 0;
      previous.copyFrom(p);
      offsetX = offsetZ = 0;
      // Leave the mirror and controls unobstructed until we face the exit.
      const visible = !!choice && (action !== null || (!blocked && (!view.lift || (cabin && dir.z < 0))));
      reach.rig.setEnabled(!!action);
      arms[0].setEnabled(true);
      arms[1].setEnabled(!action);
      if (root.isEnabled() !== visible) {
        root.setEnabled(visible);
        footer.style.width = visible ? '51%' : '';
        footer.style.right = visible ? '0' : '';
        if (!visible) footer.style.opacity = '';
      }
      if (!visible) {
        lastWalk = -Infinity;
        shadow(null);
        return;
      }
      if (action) {
        lower.setEnabled(choice >= 2);
        shadow(null);
        footer.style.opacity = '0';
        perform(now, immersive);
        return;
      }
      head.rotation.setAll(0);
      if (hybrid) {
        const angle = Math.atan2(Math.sin(gaze - facing), Math.cos(gaze - facing));
        const goal = Math.abs(angle) > 2.6 ? 0 : B.Scalar.Clamp(angle * 0.6, -0.85, 0.85);
        glance += (goal - glance) * (1 - Math.exp(-scene.getEngine().getDeltaTime() * 0.005));
        head.rotation.y = glance;
      }
      if (stride > 0.32) lastWalk = -Infinity;
      else if (stride > 0.0015 || turnStep) {
        lastWalk = now;
        phase += ((stride * (reverse ? -1 : 1) + Math.abs(turnStep) * 1.9) * Math.PI) / length;
      }
      const opacity = now - lastWalk < 350 || innerWidth < 640 ? '0' : '';
      if (footer.style.opacity !== opacity) footer.style.opacity = opacity;
      const full = choice >= 2;
      lower.setEnabled(full);
      const yaw = hybrid ? facing : gaze;
      const pitch = Math.asin(B.Scalar.Clamp(dir.y, -1, 1));
      const gait = 1 - B.Scalar.SmoothStep(0, 1, B.Scalar.Clamp((now - lastWalk - 40) / 185, 0, 1));
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      let swing = Math.sin(phase) * gait;
      let targets;
      if (full) {
        const feet = p.clone();
        function hasSpace(x, z) {
          if (!inside(x, z)) return false;
          if (cabin) return true;
          const slot = direction(x, z),
            edge = view.slots[slot];
          const limit = edge?.relation === 'arcade' ? 0.54 : passageLength(edge);
          return (
            !edge || doorway?.slot === slot || Math.max(Math.abs(x), Math.abs(z)) < view.radius + limit - 0.27
          );
        }
        if (!immersive) {
          // The logical player stays at the walkable point. Only the rendered
          // view pulls back; turning, door crossings and picking use world units.
          usingFollow = true;
          let back = 0;
          for (let d = 0.05; d <= 2.46; d += 0.05) {
            const x = p.x - dx * d,
              z = p.z - dz * d;
            if (!hasSpace(x, z)) break;
            back = d;
          }
          if (cabin && back < 1.45) {
            // Near the panel, make room for the camera without moving the player.
            for (let d = 0.05; d <= 1.45 - back; d += 0.05) {
              if (!hasSpace(p.x + dx * d, p.z + dz * d)) break;
              feet.x = p.x + dx * d;
              feet.z = p.z + dz * d;
            }
            back += Math.hypot(feet.x - p.x, feet.z - p.z);
          }
          back = Math.max(0.35, back - 0.08);

          const shoulder = 0.12 * back;
          const eyeX = feet.x - dx * back + dz * shoulder,
            eyeZ = feet.z - dz * back - dx * shoulder;
          if (inside(eyeX, eyeZ)) follow.position.set(eyeX, 0, eyeZ);
          else follow.position.set(feet.x - dx * back, 0, feet.z - dz * back);
          const base = atFloor(p),
            rear = atFloor(follow.position);
          // A wall behind the visitor shortens the boom. Look down more
          // steeply there instead of shrinking the stride or the shoe.
          const close = B.Scalar.Clamp((2.3 - back) / 1.4, 0, 1);
          const height = Math.max(1.93 + Math.max(-0.55, rear - base), 1.38 + close * 1.03);
          follow.position.y = base + height;
          const top = Math.atan2(height - 1.83, back),
            bottom = Math.atan2(height + 0.22, back);
          follow.fov = Math.max(eye.fov, bottom - top + 0.08);
          follow.rotation.set((top + bottom) / 2 - pitch - 0.055, yaw, 0);
        } else {
          // Stop the full-size figure at the obstruction. The tracked eye
          // and heading remain under the user's control, including in reverse.
          let distance = 0;
          for (let i = 1; i <= 42; i++) {
            const r = i * 0.05;
            if (!hasSpace(p.x + dx * r, p.z + dz * r)) break;
            distance = Math.max(0, r - 0.2);
          }
          feet.x += dx * distance;
          feet.z += dz * distance;
          // Keep the shoulder offset where space permits, including when
          // looking at a wall from very close range.
          if (!view.slots[direction(feet.x, feet.z)]?.escalator) {
            for (let i = 1; i <= 9; i++) {
              if (!hasSpace(feet.x - dz * 0.04, feet.z + dx * 0.04)) break;
              feet.x -= dz * 0.04;
              feet.z += dx * 0.04;
            }
          }
        }
        offsetX = feet.x - p.x;
        offsetZ = feet.z - p.z;
        const stairs = cabin ? null : staircaseAt(view, feet, beltDistance);

        const floor = atFloor(feet) + 0.019;
        const facing = stairs ? dx * stairs.nx + dz * stairs.nz : 0;
        if (stairs && Math.abs(facing) > 0.65) {
          targets = stairTargets(stairs, gait, Math.sign(facing));
          swing = (targets[1].z - targets[0].z) * 1.95;
        } else {
          targets = legs.map(({ s }) => ({
            y:
              (stairs
                ? stairs.top(
                    Math.floor(
                      (stairs.u - stairs.shift + s * 0.096 * (dz * stairs.nx - dx * stairs.nz)) / 0.36,
                    ),
                  )
                : floor) +
              0.126 * Math.max(0, s * Math.cos(phase)) * gait,
            z: s * 0.256 * swing - 0.05,
          }));
        }
        // Keep both ankles in reach by letting the hips settle over the
        // lower supporting leg. The camera height stays on the smooth ramp.
        let y = Infinity;
        for (const target of targets) {
          target.z = B.Scalar.Clamp(target.z, -0.44, 0.44);
          y = Math.min(y, target.y + 0.849 + Math.sqrt(0.713 ** 2 - target.z ** 2));
        }
        root.position.set(feet.x, y, feet.z);
        root.scaling.setAll(1);
        root.rotation.set(0, yaw, 0);
        restHand(stairs, dx, dz, false, p);
        shadow(root.position, stairs, floor, 1);
      } else {
        shadow(null);
        const distance = 1.42;
        const halfHeight = Math.tan(Math.min(1.35, eye.fov) * 0.5) * distance;
        const low = 0.145 * distance;
        const side = -Math.min(0.235 * distance, 0.44 * halfHeight * scene.getEngine().getAspectRatio(eye));
        const ahead = distance * Math.cos(pitch) + low * Math.sin(pitch);
        root.scaling.setAll(1);
        root.position.set(
          p.x + ahead * dx + side * dz,
          p.y + distance * Math.sin(pitch) - low * Math.cos(pitch),
          p.z + ahead * dz - side * dx,
        );
        root.rotation.set(-pitch, yaw, 0);
        if (!cabin && Math.abs(pitch) < 0.35) {
          const rail = staircaseAt(view, root.position, beltDistance);
          if (rail && (rail.moving || Math.abs(rail.side) < 0.8)) {
            root.rotation.x = 0;
            restHand(rail, dx, dz, true, p);
          }
        }
      }
      coat.rotation.y = 0.08 * swing;
      head.rotation.z = 0.03 * swing;
      head.position.y = coat.position.y = 0.018 * swing * swing;
      arms[0].rotation.x = 0.42 * swing;
      arms[1].rotation.x = -arms[0].rotation.x;
      if (!full) return;
      legs.forEach(({ hip, knee, foot }, i) => {
        const { y, z } = targets[i];
        const drop = (root.position.y - y) / root.scaling.y - 0.849;
        const bend = Math.acos(Math.min(1, Math.hypot(drop, z) / 0.72));
        hip.rotation.x = -Math.atan2(z, drop) - bend;
        knee.rotation.x = 2 * bend;
        foot.rotation.x = -hip.rotation.x - knee.rotation.x;
      });
    },
  };
}

export function visitorModel(scene, color, group = 0) {
  const B = BABYLON;
  const root = new B.TransformNode('Walking visitor', scene);
  const head = new B.TransformNode('Visitor head', scene),
    coat = new B.TransformNode('Upper body', scene);
  head.parent = coat.parent = root;
  const materials = new Map();
  function oval(parent, x, y, z, w, h, d, color) {
    const part = B.MeshBuilder.CreateSphere(
      'Visitor detail',
      { diameterX: w, diameterY: h, diameterZ: d, segments: 10 },
      scene,
    );
    if (!materials.has(color)) {
      const mat = new B.StandardMaterial('Visitor finish', scene);
      mat.diffuseColor = B.Color3.FromHexString(color);
      mat.specularColor.set(0.11, 0.09, 0.07);
      materials.set(color, mat);
    }
    part.material = materials.get(color);
    part.isPickable = false;
    // Keep the camera-relative figure visible when facing a nearby wall.
    part.renderingGroupId = group;
    part.parent = parent;
    part.position.set(x, y, z);
    return part;
  }
  const hair = '#4c3025',
    skin = '#ce905e',
    teal = color,
    gold = '#d9ad64';
  oval(head, 0, 0, 0, 0.29, 0.338, 0.29, skin);
  oval(head, 0, 0.047, -0.023, 0.309, 0.295, 0.308, hair);
  for (let i = -3; i <= 3; i++)
    oval(head, i * 0.037, 0.011, -0.14 + i * i * 0.005, 0.09, 0.186, 0.078, '#543326').rotation.z =
      -0.16 + i * 0.06;
  oval(coat, 0, -0.17, 0, 0.146, 0.19, 0.15, skin);
  oval(coat, 0, -0.54, 0, 0.39, 0.68, 0.244, teal);
  oval(coat, 0, -0.318, 0, 0.458, 0.24, 0.25, teal);
  oval(coat, 0, -0.215, 0, 0.27, 0.11, 0.235, '#153e42');
  oval(coat, 0, -0.196, 0, 0.26, 0.025, 0.236, gold);
  const lower = new B.TransformNode('Legs and boots', scene);
  lower.parent = root;
  const legs = [];
  const arms = [];
  for (const s of [-1, 1]) {
    oval(head, s * 0.144, -0.027, 0, 0.052, 0.086, 0.055, skin);
    oval(head, s * 0.149, 0.004, 0.058, 0.015, 0.017, 0.155, gold);
    const arm = new B.TransformNode('Sleeve', scene);
    arm.parent = coat;
    arm.position.set(s * 0.199, -0.33, 0);
    oval(arm, 0, -0.18, 0, 0.122, 0.51, 0.147, teal);
    oval(arm, 0, 0.002, 0, 0.145, 0.038, 0.18, gold);
    arms.push(arm);
    oval(arm, 0, -0.38, 0, 0.127, 0.047, 0.145, gold);
    oval(arm, 0, -0.455, 0.01, 0.095, 0.15, 0.117, skin);
    const hip = new B.TransformNode('Hip', scene);
    hip.parent = lower;
    hip.position.set(0.096 * s, -0.745, 0);
    const knee = new B.TransformNode('Knee', scene);
    knee.parent = hip;
    knee.position.y = -0.36;
    const foot = new B.TransformNode(s < 0 ? 'Left boot' : 'Right boot', scene);
    foot.parent = knee;
    foot.position.y = -0.36;
    oval(hip, 0, -0.17, 0, 0.172, 0.496, 0.197, '#343c49');
    oval(knee, 0, -0.16, 0, 0.155, 0.456, 0.17, '#303846');
    oval(knee, 0, -0.301, 0, 0.163, 0.149, 0.18, '#4e3025');
    oval(foot, 0, -0.019, 0.051, 0.172, 0.143, 0.301, '#995932');
    oval(foot, 0, -0.076, 0.05, 0.18, 0.056, 0.309, '#241e1a');
    legs.push({ hip, knee, foot, s });
  }
  return { root, head, coat, lower, arms, legs, oval };
}
