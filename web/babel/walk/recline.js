// Babylon turns changes to the XR camera pose into an offset reference space
// for both eyes and tracked inputs. Leave subsequent head poses to WebXR.
export function recliningView(B, scene) {
  let panel,
    texture,
    until = 0,
    previous = 0,
    yaw = 0;
  function clear() {
    panel?.dispose(false, true);
    panel = null;
    texture = null;
  }
  function level(cam, height, direction) {
    cam.rotationQuaternion.copyFrom(B.Quaternion.RotationYawPitchRoll(direction, 0, 0));
    cam.position.y = height + 1.58;
  }
  function begin(direction) {
    clear();
    yaw = direction;
    until = 0;
    previous = 0;
    panel = B.MeshBuilder.CreatePlane('Recline setup', { width: 1.55, height: 0.39 }, scene);
    panel.rotationQuaternion = B.Quaternion.Identity();
    panel.renderingGroupId = 2;
    panel.isPickable = false;
    const m = new B.StandardMaterial('Recline instructions', scene);
    m.disableLighting = true;
    m.backFaceCulling = false;
    texture = new B.DynamicTexture('Recline timer', { width: 1024, height: 256 }, scene, false);
    m.emissiveTexture = texture;
    panel.material = m;
  }
  function tick(cam, height) {
    if (!panel) return false;
    const now = performance.now();
    if (!until) until = now + 3000;
    const seconds = Math.ceil((until - now) / 1000);
    if (seconds <= 0) {
      clear();
      level(cam, height, yaw);
      return true;
    }
    if (seconds !== previous) {
      previous = seconds;
      const c = texture.getContext();
      c.fillStyle = '#102329';
      c.fillRect(0, 0, 1024, 256);
      c.fillStyle = '#a4f6e1';
      c.font = 'bold 34px Source';
      c.textAlign = 'center';
      c.fillText('RECLINING MODE     /     ' + seconds, 512, 56);
      c.fillStyle = '#fff4d9';
      c.font = 'bold 53px Source';
      c.fillText('Rest your head and look straight ahead', 512, 132, 944);
      c.font = '34px Source';
      c.fillText('X to recenter    ·    Right stick to turn or tilt', 512, 207);
      texture.update();
    }
    panel.position.copyFrom(cam.getForwardRay().direction.scale(1.6).add(cam.position));
    panel.rotationQuaternion.copyFrom(cam.rotationQuaternion);
    return true;
  }
  function tilt(cam, dir) {
    const q = cam.rotationQuaternion;
    const angles = q.toEulerAngles();
    const delta = B.Scalar.Clamp(angles.x + (dir * Math.PI) / 18, -Math.PI / 3, Math.PI / 3) - angles.x;
    if (Math.abs(delta) > Math.PI / 18 + 0.0001) return;
    const right = new B.Vector3(Math.cos(angles.y), 0, -Math.sin(angles.y));
    B.Quaternion.RotationAxis(right, delta).multiplyToRef(q, q);
  }
  return { begin, clear, level, tick, tilt };
}
