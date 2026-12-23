// The server owns the noun graph. The client owns the visitor's trail and
// the small set of stairways that fit around the current room.
export const puppy = 101322604,
  entity = 100001740;
const cache = new Map();
const title = (s) => s[0].toUpperCase() + s.slice(1);
const relations = { up: '↑ Broader term', down: '↓ More specific', sense: 'Other meaning' };
export async function fetchRoom(id) {
  if (cache.has(id)) return cache.get(id);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const r = await fetch('/babel/api/room/' + id + '?v=2', { signal: controller.signal });
    if (!r.ok) throw Error('Room unavailable');
    const room = await r.json();
    if (room.synset_id !== id || !Array.isArray(room.exits)) throw Error('Invalid room');
    room.name = title(room.name);
    room.art = { 101322604: 0, 102084071: 1, 102112826: 2, 102083346: 3 }[id];
    const priority = { up: 0, down: 1, sense: 2 };
    room.exits = room.exits
      .map((e) => ({
        ...e,
        name: title(e.name),
        label: relations[e.relation],
      }))
      .sort((a, b) => priority[a.relation] - priority[b.relation] || a.name.localeCompare(b.name, 'en'));
    // A transport link spans two WordNet edges via Dog. Leave the regular
    // Puppy–Pup staircase available and the original right arcade in place.
    const domestic = 101317541;
    if (id === puppy || id === domestic) {
      const up = id === puppy;
      if (up) room.exits.push(room.exits.splice(1, 1)[0]);
      room.exits.splice(1, 0, {
        escalator: true,
        relation: up ? 'up' : 'down',
        target: up ? domestic : puppy,
        name: up ? 'Domestic animal' : 'Puppy',
        label: 'Escalator · 2 floors',
      });
    }
    if (cache.size >= 80) cache.delete(cache.keys().next().value);
    cache.set(id, room);
    return room;
  } finally {
    clearTimeout(timer);
  }
}
export function layout(room, trail, page = 0) {
  const back = trail.at(-1),
    slots = Array(4).fill(null);
  const choices = room.exits.slice();
  const order = [0, 3, 1, 2];
  if (back?.arch) {
    const slot = (back.direction + 2) % 4;
    slots[slot] = {
      name: 'Stone arcade',
      label: 'Return · ' + back.room.name,
      relation: 'arcade',
      target: back.room.synset_id,
      returning: true,
    };
    order.splice(order.indexOf(slot), 1);
  } else if (back) {
    const i = choices.findIndex((e) => e.target === back.room.synset_id);
    if (i >= 0) {
      const slot = (back.direction + 2) % 4;
      slots[slot] = { ...choices.splice(i, 1)[0], returning: true };
      order.splice(order.indexOf(slot), 1);
    }
  }
  const pages = Math.max(1, Math.ceil(choices.length / order.length));
  page = ((page % pages) + pages) % pages;
  order.forEach((slot, i) => (slots[slot] = choices[page * order.length + i] || null));
  const radius =
    room.synset_id === puppy
      ? 4
      : room.depth <= 2 || room.exits.length >= 70
        ? 5.5
        : room.exits.length >= 15
          ? 4.7
          : room.exits.length <= 3
            ? 3.55
            : 4;
  // Store the exact synsets on the edge so the reverse traversal sees
  // the same inscriptions as the geometry on the far side of the door.
  for (const [i, edge] of slots.entries()) {
    if (edge?.relation === 'sense') slots[i] = arcadeEdge(edge, room);
  }
  return { radius, room, slots, back, page, pages, choices, order };
}
export function direction(x, z) {
  return Math.abs(x) > Math.abs(z) ? (x > 0 ? 1 : 3) : z > 0 ? 0 : 2;
}
export const flight = { bottom: 0.84, run: 8.64, height: 3.84, top: 3 };
export const passageLength = (edge) =>
  edge?.escalator ? flight.bottom + flight.run + flight.top : edge?.relation === 'sense' ? 12 : 6;
export function elevation(view, x, z) {
  const edge = view.slots[direction(x, z)];
  const up = edge?.relation === 'up';
  if (!up && edge?.relation !== 'down') return 0;
  const start = edge.escalator && !up ? flight.top : flight.bottom;
  const distance = Math.max(Math.abs(x), Math.abs(z)) - view.radius - start;
  return (
    (up ? 1 : -1) *
    Math.max(0, Math.min(edge.escalator ? flight.height : 1.92, (distance * flight.height) / flight.run))
  );
}

export function arcadeEdge(edge, room) {
  return {
    ...edge,
    arches: Array.from({ length: passageLength(edge) }, (_, i) => room.ancestry[i % room.ancestry.length]),
  };
}
export function archAt(view, p) {
  const slot = direction(p.x, p.z),
    edge = view.slots[slot];
  if (!edge?.arches) return;
  const along = [p.z, p.x, -p.z, -p.x][slot] - view.radius;
  const cross = [p.x, -p.z, -p.x, p.z][slot];
  const bay = Math.floor(along / 2),
    side = Math.sign(cross);
  if (
    bay < 0 ||
    bay >= edge.arches.length / 2 ||
    Math.abs(along - 2 * bay - 1) > 0.38 ||
    Math.abs(cross) < 0.8
  )
    return;
  const index = bay + (side > 0 ? edge.arches.length / 2 : 0);
  return {
    slot,
    bay,
    side,
    depth: Math.abs(cross),
    direction: (slot + side + 4) % 4,
    word: edge.arches[index],
  };
}
