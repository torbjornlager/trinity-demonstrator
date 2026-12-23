// North is +Z. One shared coordinate system from the Skywalk to the library.
export const stations = [54, 84],
  upper = 24,
  lower = -6;
export const books = [
  { x: -8, id: 105651399, label: 'Memory' },
  { x: 0, id: 105611302, label: 'Mind' },
  { x: 8, id: 105768806, label: 'Dream' },
];
export const canopy = { x: 10.55, z: 161, r: 17, y: 32, foot: 94, top: 108 };
export const specimens = [
  ['Tree', 113104059],
  ['Bird', 101503061],
  ['Orchid', 112041446],
  ['Fern', 111545714],
  ['Butterfly', 102274259],
].map(([label, id], i) => {
  const a = ((i - 2) * Math.PI) / 3;
  return { label, id, a, x: canopy.x + 13.2 * Math.sin(a), z: canopy.z + 13.2 * Math.cos(a) };
});
export const lands = [
  ['Island', 109316454],
  ['River', 109411430],
  ['Mountain', 109359803],
  ['Desert', 108505573],
  ['Volcano', 109472597],
].map(([label, id], i) => {
  const a = Math.PI / 2 + ((i - 2) * Math.PI) / 3;
  return { label, id, a, x: 113 + 12 * Math.sin(a), z: 161 + 12 * Math.cos(a) };
});
export const channel = (x) => 161 + 5 * Math.sin((Math.PI * (x - 34)) / 60) ** 2;
export const machines = [
  ['Tool', 104451818],
  ['Engine', 103287733],
  ['Locomotive', 103684823],
  ['Machine', 103699975],
  ['Computer', 103082979],
].map(([label, id], i) => {
  const a = ((i - 2) * Math.PI) / 3;
  return { label, id, a, x: 113 + 12 * Math.sin(a), z: 289 + 12 * Math.cos(a) };
});
export function district(atStation = false) {
  const train = { z: 181, running: false, speed: 0, closed: 0 };
  let time = 0,
    from = 181,
    disembark = false,
    lateral = 0,
    longitudinal = 0;
  const boat = { x: atStation ? 94 : 34, z: 161, heading: 0, sailing: false };
  let offsetX = 0,
    offsetZ = 0,
    elapsed = 0,
    direction = atStation ? -1 : 1,
    aboard = false;
  const cars = stations.map((z) => ({ z, y: upper }));
  let ride = null,
    locked = false;
  function surface(x, z, y) {
    const u = x - canopy.x;
    if (y === 32) {
      if (
        z >= 175 &&
        Math.abs(x - 113) < 1.02 &&
        (z <= 177 || (z >= 273 && z <= 275) || Math.abs(z - train.z) <= 4)
      )
        return 32;
      if (z >= 274 && z <= 304 && Math.abs(x - 113) <= 15 && Math.hypot(x - 113, z - 289) > 3.6) {
        for (const g of machines)
          if (
            Math.hypot(x - g.x, z - g.z) < 2.4 &&
            Math.abs((x - g.x) * Math.cos(g.a) - (z - g.z) * Math.sin(g.a)) > 1.3
          )
            return;
        return 32;
      }
      if (x >= 98 && x <= 128 && Math.abs(z - 161) <= 15 && Math.hypot(x - 113, z - 161) > 4) {
        for (const g of lands)
          if (
            Math.hypot(x - g.x, z - g.z) < 2.2 &&
            Math.abs((x - g.x) * Math.cos(g.a) - (z - g.z) * Math.sin(g.a)) > 1.3
          )
            return;
        return 32;
      }
      if (
        Math.abs(z - 161) < 1.17 &&
        ((x >= 25 && x <= 31) || (x >= 97 && x <= 99) || Math.abs(x - boat.x) <= 3)
      )
        return 32;
    }
    // Sample the flat floor on the final step down. The collision check
    // limits changes in height between consecutive samples.
    if (z < canopy.foot && y > upper) y = upper;
    if (z >= canopy.foot && y >= upper) {
      if (z >= canopy.z - canopy.r) {
        const radius = Math.hypot(u, z - canopy.z);
        if (radius >= 5.6 && radius <= 15.65) {
          for (const g of specimens) {
            const dx = x - g.x,
              dz = z - g.z,
              c = Math.cos(g.a),
              s = Math.sin(g.a);
            if (Math.abs(dx * s + dz * c) < 0.5 && Math.abs(Math.abs(dx * c - dz * s) - 1.75) < 0.52)
              return;
          }
          return canopy.y;
        }
      }
      if (Math.abs(u) <= (z < 112 ? 1.06 : 1.88) && z <= 146) {
        return upper + (canopy.y - upper) * Math.min(1, (z - canopy.foot) / (canopy.top - canopy.foot));
      }
      if (Math.abs(u) < 1.48 && z <= 111) return;
    }
    if (y !== upper && y !== lower) return;
    if (z >= 50.6 && z <= 87.4 && Math.abs(x) <= 2.47) return y;
    for (const c of cars)
      if (Math.abs(z - c.z) <= 1.83 && x > 2.45 && x <= 7.35) {
        if (x <= 3 || c.y === y) return y;
      }
    if (y === lower) return;
    if (z >= 46 && z <= 89.5 && Math.abs(x) <= 2.4) return y;
    if (z >= 89.45 && z <= 110.6 && Math.abs(x) <= 13.35) {
      if (Math.abs(Math.abs(x) - 12.38) < 0.65 && Math.abs(z - Math.round(z / 5) * 5) < 0.65) return;
      if (Math.abs(Math.abs(x) - 7) < 2.1 && Math.abs(z - 99) < 4.1) return;
      if (z > 108.3 && books.some((b) => Math.abs(Math.abs(x - b.x) - 1.75) < 0.55)) return;
      return y;
    }
  }
  function update(p, height, dt) {
    if (height >= upper && p.z >= canopy.foot && Math.abs(p.x - canopy.x) < 2 && p.z < 144) return;
    if (train.running) {
      time = Math.min(14, time + dt);
      train.closed = Math.min(1, time, 14 - time);
      const t = Math.max(0, Math.min(1, (time - 1) / 12));
      train.z = 225 + (from - 225) * Math.cos(Math.PI * t);
      train.speed = Math.sin(Math.PI * t);
      const blend = Math.max(0, 1 - time / 2) ** 2;
      p.z = train.z + longitudinal * blend;
      p.x = 113 + lateral * blend;
      if (time === 14) {
        train.running = false;
        train.speed = 0;
        return 'station';
      }
      return;
    }
    if (height === 32 && p.x > 95) {
      if (Math.abs(p.z - train.z) > 4.1) disembark = false;
      if (!disembark && Math.abs(p.z - train.z) < 0.35 && Math.abs(p.x - 113) < 1.1) {
        time = 0;
        from = train.z;
        lateral = p.x - 113;
        longitudinal = p.z - from;
        disembark = true;
        train.running = true;
        return 'rail';
      }
      if (p.z > 176) return machines.find((g) => Math.hypot(p.x - g.x, p.z - g.z) < 1.05)?.id;
    }
    if (boat.sailing) {
      elapsed = Math.min(16, elapsed + dt);
      const t = elapsed / 16,
        x = 34 + (60 * (direction === 1 ? 1 - Math.cos(t * Math.PI) : 1 + Math.cos(t * Math.PI))) / 2;
      boat.x = x;
      boat.z = channel(x);
      boat.heading = -Math.atan((Math.PI / 12) * Math.sin((Math.PI * (x - 34)) / 30));
      const ease = Math.max(0, 1 - elapsed / 2) ** 2;
      p.x = x + offsetX * ease;
      p.z = boat.z + offsetZ * ease;
      if (t === 1) {
        boat.sailing = false;
        direction *= -1;
        return 'moored';
      }
      return;
    }
    if (height === 32 && p.x >= 25) {
      if (Math.abs(p.x - boat.x) > 3.2) aboard = false;
      if (!aboard && Math.abs(p.x - boat.x) < 0.42 && Math.abs(p.z - 161) < 1.2) {
        offsetX = p.x - boat.x;
        offsetZ = p.z - boat.z;
        elapsed = 0;
        aboard = true;
        boat.sailing = true;
        return 'sail';
      }
      return lands.find((g) => Math.hypot(p.x - g.x, p.z - g.z) < 1.05)?.id;
    }
    if (height === canopy.y) return specimens.find((g) => Math.hypot(p.x - g.x, p.z - g.z) < 1.05)?.id;
    if (ride) {
      const { car, from, to } = ride;
      ride.t = Math.min(1, ride.t + dt / 7);
      const t = ride.t;
      car.y = from + (to - from) * t * t * (3 - 2 * t);
      if (t === 1) {
        ride = null;
        locked = true;
        return 'arrived';
      }
      return;
    }
    if (p.x < 2.8) locked = false;
    for (const car of cars) {
      if (Math.abs(p.z - car.z) > 14) continue;
      if (car.y !== height) {
        car.y += Math.sign(height - car.y) * Math.min(dt * 10, Math.abs(height - car.y));
      } else if (!locked && p.x >= 5 && Math.abs(p.z - car.z) <= 1.85) {
        ride = { car, t: 0, from: height, to: height === upper ? lower : upper };
        return 'depart';
      }
    }
    if (height === upper && p.z >= 108.95) return books.find((b) => Math.abs(b.x - p.x) < 1.22)?.id;
  }
  return {
    surface,
    update,
    cars,
    boat,
    train,
    get moving() {
      return ride?.car;
    },
  };
}
export function districtPlan(c, s, height, mini) {
  const below = height < 0;
  function area(x, z, w, d, color) {
    c.fillStyle = color;
    c.fillRect((x - w / 2) * s, -(z + d / 2) * s, w * s, d * s);
  }
  function label(text, x, z) {
    c.fillStyle = '#ffedbd';
    c.font = '19px Source';
    c.textAlign = 'center';
    c.fillText(text, x * s, -z * s);
  }
  area(0, 68, 5, below ? 37 : 44, below ? '#9e7148' : '#c3ab78');
  if (!below) {
    area(0, 100, 28, 22, '#864131');
    for (const x of [-7, 7]) area(x, 99, 4, 8, '#428c95');
    area(canopy.x, 101, 2.7, 14, '#96edba');
    area(canopy.x, 127, 4, 38, '#5ebf96');
    c.beginPath();
    c.arc(canopy.x * s, -canopy.z * s, canopy.r * s, 0, Math.PI * 2);
    c.fillStyle = '#386247';
    c.fill();
    c.beginPath();
    c.arc(canopy.x * s, -canopy.z * s, 5.6 * s, 0, Math.PI * 2);
    c.fillStyle = '#378894';
    c.fill();
    for (let x = 34; x <= 94; x++) area(x, channel(x), 1.2, 9, '#248aab');
    area(113, 161, 32, 32, '#bc7444');
    for (const x of [30, 98]) area(x, 161, 10, 3, '#e1ba79');
    if (!mini) {
      label('Geography', 113, 181);
      label('Ferry', 64, 173);
    }
    area(113, 225, 4, 98, '#475967');
    for (const x of [112, 114]) area(x, 225, 0.4, 98, '#ffb647');
    area(113, 289, 32, 32, '#486674');
    if (!mini) {
      label('Technology', 113, 309);
      label('Railway', 124, 225);
    }
    for (const g of [...specimens, ...lands, ...machines]) {
      area(g.x, g.z, 2, 2, '#ffecb4');
      if (!mini) label(g.label, g.x, g.z + 2);
    }
    if (!mini) label('Natural History', canopy.x, 181);
    for (const b of books) area(b.x, 109, 3, 1.5, '#ffecb4');
  }
  for (const z of stations) {
    area(5, z, 5, 4.4, '#70e1e3');
    if (!mini) label('Lift', 12, z - 0.8);
  }
  if (!mini) {
    label(below ? 'Passage' : 'Bridge', -10, 69);
    label('Abstraction', -13, 51);
    label('Mind', 0, below ? 89 : 101);
  }
}
