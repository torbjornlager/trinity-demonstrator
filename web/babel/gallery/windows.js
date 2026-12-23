import { direction, fetchRoom, layout } from './explore.js';
const B = BABYLON;
// Each eye projects the real chamber through the opening. Compress depth
// along the sightline into the empty reveal, leaving screen x/y and the
// perspective interpolation of the original triangles unchanged.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world, view, viewProjection;
uniform vec3 opening, normal;
varying vec4 tint;
varying vec2 tex;
varying vec4 aperture;
void main(){
  vec3 eye = -view[3].xyz * mat3(view);
  vec3 p = (world*vec4(position,1.)).xyz;
  vec3 ray = p-eye;
  float r=dot(ray,normal);
  float d=max(.085,dot(opening-eye,normal));
  vec3 hit=(eye-opening)*r+ray*d;
  aperture=vec4(dot(hit,vec3(normal.z,0.,-normal.x)),hit.y,r,r-d);
  float w=r+.48;
  gl_Position=viewProjection*vec4(eye*w+ray*(d+.48),w);
  tint=color;
  tex=uv;
}`;
const fragmentSource = `
precision highp float;
varying vec4 tint;
varying vec2 tex;
varying vec4 aperture;
#ifdef PAINT
uniform sampler2D paint;
#endif
uniform vec2 archSize;
void main(){
  vec2 q=aperture.xy/aperture.z;
  if(aperture.w<0. || q.y<0. || length(vec2(q.x,max(0.,q.y-archSize.y)))>archSize.x) discard;
  vec4 c=tint;
  #ifdef PAINT
  c*=texture2D(paint,tex);
  #endif
  if(c.a<.5)discard;
  gl_FragColor=vec4(c.rgb,1.);
}`;
function chamber(scene, makeHall, view, arch, data) {
  const next = layout(data, [{ room: view.room, arch, direction: arch.direction }]);
  const hall = makeHall({
    stair: (i, e) => i === arch.direction && (e.relation === 'up' || e.relation === 'down') && !e.escalator,
  });
  const meshes = hall.build(null, next);
  hall.position(arch.centre.add(arch.normal.scale(next.radius + 1.22)));
  return project(
    scene,
    hall,
    meshes,
    data.name,
    arch.centre.add(arch.normal.scale(1.58)),
    arch.normal,
    false,
  );
}
function arcade(scene, makeHall, view) {
  const { arch, slots } = view.back;
  const axis = (i) => new B.Vector3([0, 1, 0, -1][i], 0, [1, 0, -1, 0][i]);
  const normal = axis((arch.direction + 2) % 4);
  const hall = makeHall({ corridor: slots[arch.slot], angle: (arch.slot * Math.PI) / 2 });
  const meshes = hall.build(null, null);
  // Align the centre of the original bay with the return doorway.
  hall.position(normal.scale(view.radius + 1.22).subtract(axis(arch.slot).scale(5 + 2 * arch.bay)));
  return project(scene, hall, meshes, 'Stone arcade', normal.scale(view.radius + 0.62), normal, true);
}
function project(scene, hall, meshes, name, opening, normal, reverse) {
  const surfaces = new Map();
  for (const mesh of meshes) {
    const original = mesh.material;
    if (original.name === 'halo') {
      mesh.isVisible = false;
      continue;
    }
    const texture = original.diffuseTexture;
    if (!surfaces.has(original)) {
      const mat = new B.ShaderMaterial(
        'Through ' + name,
        scene,
        { vertexSource, fragmentSource },
        {
          attributes: ['position', 'color', 'uv'],
          uniforms: ['world', 'view', 'viewProjection', 'opening', 'normal', 'archSize'],
          samplers: texture ? ['paint'] : [],
          defines: texture ? ['#define PAINT'] : [],
        },
      );
      mat.backFaceCulling = false;
      mat.setVector3('opening', opening);
      mat.setVector2('archSize', reverse ? new B.Vector2(1.08, 2.24) : new B.Vector2(0.557, 1.49));
      mat.setVector3('normal', normal);
      if (texture) mat.setTexture('paint', texture);
      surfaces.set(original, mat);
    }
    mesh.material = surfaces.get(original);
    mesh.isPickable = false;
    mesh.name = reverse ? 'Return view' : 'Arch view · ' + name;
  }
  let enabled = true;
  return {
    show(flag) {
      if (flag === enabled) return;
      enabled = flag;
      for (const m of meshes) m.setEnabled(flag);
    },
    dispose() {
      hall.clear();
      for (const m of surfaces.values()) m.dispose();
    },
  };
}
export function archViews(scene, makeHall) {
  const cache = new Map();
  let current, returnView, returnEdge;
  const failures = new Map();
  function clear() {
    for (const item of cache.values()) item.room?.dispose();
    cache.clear();
  }
  return (view) => {
    const camera = scene.activeCamera,
      p = camera.position;
    const back = view.back?.arch;
    const entrance = back && (back.direction + 2) % 4;
    const source =
      back && view.slots[entrance]?.relation === 'arcade' && !(view.lift && entrance === 0) ? view : null;
    if (source !== returnEdge) {
      returnView?.dispose();
      returnEdge = source;
      returnView = source ? arcade(scene, makeHall, view) : null;
    }
    const slot = direction(p.x, p.z);
    const edge = view?.slots[slot];
    const along = Math.max(Math.abs(p.x), Math.abs(p.z)) - (view?.radius || 0);
    if (!edge?.arches || along < -1.7 || (view.lift && slot === 0)) {
      clear();
      current = null;
      return;
    }
    if (current !== edge) {
      clear();
      current = edge;
    }
    const forward = camera.getForwardRay().direction;
    const spread =
      camera.isRigCamera || camera.rigCameras?.length
        ? 1.3
        : Math.atan(Math.tan(camera.fov * 0.5) * scene.getEngine().getAspectRatio(camera)) + 0.09;
    const cosLimit = Math.cos(spread);
    const horizontal = Math.hypot(forward.x, forward.z);
    const candidates = [];
    for (const [index, word] of edge.arches.entries()) {
      const side = index < edge.arches.length / 2 ? -1 : 1;
      const bay = index % (edge.arches.length / 2);
      const dir = (slot + side + 4) % 4;
      const normal = new B.Vector3([0, 1, 0, -1][dir], 0, [1, 0, -1, 0][dir]);
      const centre = new B.Vector3([0, 1, 0, -1][slot], 0, [1, 0, -1, 0][slot]).scale(
        view.radius + 1 + 2 * bay,
      );
      const to = centre.add(normal.scale(1.58)).subtract(p);
      const distance = Math.hypot(to.x, to.z);
      const front = to.x * forward.x + to.z * forward.z;
      const depth = B.Vector3.Dot(to, normal);
      // The jamb hides distant bays, especially close to the side wall.
      const visible =
        depth > -0.72 &&
        Math.abs(1 + 2 * bay - along) < 3.05 * Math.max(depth, 0) + 0.58 &&
        front + 0.6 >= distance * horizontal * cosLimit;
      candidates.push({
        index,
        word,
        normal,
        centre,
        direction: dir,
        score: distance - 0.65 * front,
        visible,
        along: Math.abs(1 + 2 * bay - along),
      });
    }
    // Keep both sides of three bays warm when the visitor turns around.
    const nearby = candidates.sort((a, b) => a.along - b.along).slice(0, 6);
    nearby.sort((a, b) => a.score - b.score);
    for (const [i, item] of cache)
      if (!nearby.some((a) => a.index === i)) {
        item.room?.dispose();
        cache.delete(i);
      }
    let built = false,
      shown = 0;
    for (const arch of nearby) {
      let item = cache.get(arch.index);
      if (!item) {
        if (performance.now() < (failures.get(arch.word.id) || 0)) continue;
        item = {};
        cache.set(arch.index, item);
        fetchRoom(arch.word.id)
          .then((data) => (item.data = data))
          .catch(() => {
            failures.set(arch.word.id, performance.now() + 15000);
            if (cache.get(arch.index) === item) cache.delete(arch.index);
          });
      }
      const show = arch.visible && shown++ < 3;
      if (item.data && !item.room && !built && show) {
        item.room = chamber(scene, makeHall, view, arch, item.data);
        built = true;
      }
      item.room?.show(show);
    }
  };
}
