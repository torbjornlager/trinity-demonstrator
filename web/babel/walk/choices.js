export function choices(nouns, id) {
  const q = nouns.get(id);
  return [q.up, q.down].flatMap((ids, i) =>
    ids
      .map((key) => nouns.get(key))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((noun) => ({ noun, arrow: i ? '↓' : '↑' })),
  );
}

export function listRoutes(box, rows, choose) {
  const error = document.createElement('p'),
    input = document.createElement('input'),
    list = document.createElement('div');
  input.type = 'search';
  input.id = 'find';
  input.placeholder = 'Filter by word, synonym or room number';
  input.setAttribute('aria-label', input.placeholder);
  list.className = 'routes';
  box.append(input, error, list);
  function show() {
    const term = input.value.trim().toLowerCase();
    list.replaceChildren();
    for (const { noun, arrow } of rows) {
      if (![...noun.names, String(noun.id)].some((s) => s.toLowerCase().includes(term))) continue;
      const button = document.createElement('button'),
        detail = document.createElement('small');
      button.textContent = arrow + '  ' + noun.name;
      detail.textContent = [...noun.names.slice(1), 'Room ' + noun.id].join(' · ');
      button.append(detail);
      button.onclick = () => choose(noun.id);
      list.append(button);
    }
    error.textContent = list.childElementCount ? '' : 'No matching rooms';
    list.scrollTop = 0;
  }
  input.oninput = show;
  show();
  return error;
}

// A short alphabetical tree keeps even hundreds of choices reachable
// without a keyboard, scrolling or aiming a controller ray.
export function routePage(ctx, rows, back, select) {
  const actions = [];
  ctx.fillStyle = '#10242c';
  ctx.fillRect(0, 0, 1000, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '38px Source';
  ctx.fillStyle = '#ffd38b';
  ctx.fillText('Stairs   /   ' + rows.length + ' destinations', 40, 50);
  function button(y, label, fn) {
    ctx.fillStyle = '#20434b';
    ctx.fillRect(30, y, 940, 75);
    ctx.fillStyle = '#fff4d9';
    ctx.font = '34px Source';
    ctx.fillText(label, 56, y + 38, 880);
    actions.push({ y, fn });
  }
  const size = Math.ceil(rows.length / 7);
  for (let i = 0; i < rows.length; i += size) {
    const group = rows.slice(i, i + size),
      first = group[0],
      last = group.at(-1);
    const label = first.arrow + '  ' + first.noun.name;
    button(
      105 + actions.length * 85,
      group.length === 1
        ? label + '   ·   ' + first.noun.id
        : label + '   …   ' + last.arrow + '  ' + last.noun.name,
      () => select(group),
    );
  }
  button(704, '‹   Back', back);
  return (x, y) => {
    if (x > 30 && x < 970) actions.find((a) => y >= a.y && y < a.y + 75)?.fn();
  };
}
