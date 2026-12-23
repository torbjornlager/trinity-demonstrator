// Local +Z points toward the control. Solve the elbow from shoulder and
// wrist, leaving the hand free to rotate with the lever about its spindle.
export function reachingArm(scene, root, oval) {
  const B = BABYLON,
    V = B.Vector3;
  const rig = new B.TransformNode('Reaching arm', scene);
  rig.parent = root;
  const skin = '#ce905e',
    teal = '#195557',
    gold = '#d9ad64';
  const segment = (parent, color, width) => oval(parent, 0, 0, 0, width, 1, width, color);
  const upper = segment(rig, teal, 0.13),
    lower = segment(rig, teal, 0.123);
  const seam = segment(rig, gold, 0.129);
  const hand = new B.TransformNode('Grasp', scene);
  hand.parent = rig;
  const palm = oval(hand, 0, 0, 0, 0.108, 0.086, 0.117, skin);
  const thumb = oval(hand, -0.048, -0.023, 0.014, 0.042, 0.044, 0.089, skin);
  thumb.rotation.x = 0.45;
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const a = segment(hand, skin, 0.027),
      b = segment(hand, skin, 0.025);
    fingers.push([a, b]);
  }
  const tip = oval(hand, 0, 0, 0, 0.025, 0.025, 0.025, skin);
  tip.name = 'Visitor index fingertip';
  function join(m, a, b, extra = 0.012) {
    const d = b.subtract(a),
      len = d.length();
    m.position.copyFrom(a).addInPlace(b).scaleInPlace(0.5);
    m.scaling.y = len + extra;
    m.rotationQuaternion ??= new B.Quaternion();
    B.Quaternion.FromUnitVectorsToRef(B.Axis.Y, d.normalize(), m.rotationQuaternion);
  }
  // Angle the index upward and solve back from the fingertip surface.
  const pitch = -0.55;
  const index = new V(-0.036, 0.018, 0.14);
  const pressOffset = V.TransformCoordinates(index, B.Matrix.RotationX(pitch));
  pressOffset.z += 0.0125;
  function pose(target, press, extension, turn, rail = null) {
    rig.scaling.x = rail?.side ?? 1;
    const shoulder = new V(0.199, -0.33, 0);
    const wrist = V.Lerp(
      new V(0.199, -0.8, 0.015),
      rail ? target : target.subtract(press ? pressOffset : new V(0, 0.012, 0.071)),
      extension,
    );
    const axis = wrist.subtract(shoulder);
    const bend = Math.sqrt(Math.max(0, 0.307 ** 2 - axis.lengthSquared() / 4));
    axis.normalize();
    const pole = new V(0.55, -1, -0.28);
    pole.subtractInPlace(axis.scale(V.Dot(axis, pole))).normalize();
    const elbow = V.Center(shoulder, wrist).add(pole.scale(bend));
    join(upper, shoulder, elbow, 0.092);
    join(lower, elbow, wrist, 0.067);
    join(seam, V.Lerp(elbow, wrist, 0.77), V.Lerp(elbow, wrist, 0.86), 0);
    hand.position.copyFrom(wrist);
    hand.rotation.y = 0;
    if (rail) {
      // Fingers cross the cap and curl down around its far edge.
      hand.rotation.set(1.3 * (1 - extension), rail.yaw * extension, -rail.slope * extension);
      palm.rotation.x = 0;
      thumb.position.z = 0;
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.024;
        const joint = new V(x, -0.018, 0.076);
        const end = new V(x, -0.075, 0.079);
        join(fingers[i][0], new V(x, 0.014, 0.026), joint);
        join(fingers[i][1], joint, end);
        if (!i) tip.position.copyFrom(end);
      }
      return;
    }
    hand.rotation.x = (1 - extension) * 1.3 + (press ? pitch * extension : 0);
    hand.rotation.z = press ? 0 : turn * 0.59;
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.024;
      const start = new V(x, 0.018, 0.028);
      const straight = press && i === 0;
      const joint = straight ? new V(x, 0.018, 0.09) : new V(x, 0.049, 0.075);
      const end = straight ? index : new V(x, press ? -0.01 : -0.002, press ? 0.057 : 0.116);
      join(fingers[i][0], start, joint);
      join(fingers[i][1], joint, end);
      if (!i) tip.position.copyFrom(end);
    }
    palm.rotation.x = press ? 0 : -0.16;
    thumb.position.z = press ? 0.026 : 0.06;
  }
  rig.setEnabled(false);
  return { rig, pose };
}
