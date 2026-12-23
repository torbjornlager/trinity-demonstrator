// Use the same offset reference space as the XR camera, including stair height.
// Draw a lightweight articulated hand without fetching external hand models.
export function trackedHand(scene, source) {
  const B = BABYLON;
  const names = ['wrist'];
  const bones = [];
  for (const finger of ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
    let parent = 0;
    for (const joint of ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']) {
      if (finger === 'thumb' && joint === 'phalanx-intermediate') continue;
      bones.push([parent, names.length]);
      parent = names.length;
      names.push(finger + '-' + joint);
    }
  }
  const joints = names.map((name) => source.hand.get(name));
  const points = names.map(() => new B.Vector3());
  const thumb = points[4],
    index = points[9],
    middle = points[14];
  const mesh = B.MeshBuilder.CreateSphere(
    'Tracked ' + source.handedness,
    { diameter: 2, segments: 5 },
    scene,
  );
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const material = (mesh.material = new B.StandardMaterial('Hand ivory', scene));
  material.specularColor.set(0.12, 0.12, 0.12);
  const buffer = new Float32Array(16 * bones.length);
  const scale = new B.Vector3(),
    mid = new B.Vector3(),
    axis = new B.Vector3();
  const rotation = new B.Quaternion(),
    matrix = new B.Matrix();
  let pressed = true,
    ready = false;
  // Require an open hand before each turn, including after tracking loss.
  let turnArmed = false,
    since = null;
  function hide() {
    turnArmed = false;
    since = null;
    mesh.setEnabled(false);
    pressed = true;
    ready = false;
  }
  hide();
  function update(manager, blocked, interact) {
    const frame = manager.currentFrame;
    for (let i = 0; i < points.length; i++) {
      const pose = joints[i] && frame?.getJointPose?.(joints[i], manager.referenceSpace);
      if (!pose) {
        hide();
        return null;
      }
      const p = pose.transform.position;
      points[i].set(p.x, p.y, -p.z);
    }
    const distance = B.Vector3.Distance(thumb, index);
    const pinch = distance < (pressed ? 0.036 : 0.021);
    const contact = interact?.(source, index);
    const key = contact?.key;
    const touch = contact === 'touch' || !!key;
    const gap = B.Vector3.Distance(thumb, middle);
    let turn = 0;
    if (gap > 0.038) {
      turnArmed = true;
      since = null;
    } else if (blocked || touch || pinch || distance < 0.033) {
      turnArmed = false;
      since = null;
    } else if (turnArmed) {
      if (gap < 0.022) since ??= performance.now();
      if (gap > 0.029) since = null;
      if (since !== null && performance.now() - since >= 140) {
        turn = source.handedness === 'left' ? -1 : source.handedness === 'right' ? 1 : 0;
        turnArmed = false;
        since = null;
      }
    }
    const start = ready && !pressed && pinch && !touch && distance < gap;
    pressed = pinch;
    if (!pinch) ready = true;
    mesh.setEnabled(true);
    if (touch) material.diffuseColor.set(0.22, 1, 0.6);
    else if (since !== null) material.diffuseColor.set(0.4, 0.8, 1);
    else if (pinch) material.diffuseColor.set(1, 0.63, 0.18);
    else material.diffuseColor.set(0.94, 0.83, 0.62);
    for (let i = 0; i < bones.length; i++) {
      const [a, b] = bones[i];
      points[b].subtractToRef(points[a], axis);
      const length = axis.length();
      const palm = b > 4 && (b - 5) % 5 < 2;
      const r = palm ? 0.014 : 0.009;
      scale.set(r, length * 0.5 + r * 0.78, r);
      B.Vector3.CenterToRef(points[a], points[b], mid);
      B.Quaternion.FromUnitVectorsToRef(B.Axis.Y, axis.normalize(), rotation);
      B.Matrix.ComposeToRef(scale, rotation, mid, matrix);
      matrix.copyToArray(buffer, 16 * i);
    }
    if (!mesh.thinInstanceCount) mesh.thinInstanceSetBuffer('matrix', buffer, 16, false);
    else mesh.thinInstanceBufferUpdated('matrix');
    return { start, touch, turn, pinch, key };
  }
  return {
    update,
    hide,
    dispose() {
      mesh.dispose(false, true);
    },
  };
}
