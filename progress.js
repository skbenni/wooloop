// What players keep between rounds. No DOM, tested by tools/progress.test.js.
const SKINS = [
  { id: 'cherry', name: 'Cherry', cost: 0, colors: ['#ff5263', '#a81f3c', '#ffa0a0'] },
  { id: 'mint', name: 'Mint', cost: 60, colors: ['#4fe0b0', '#11775c', '#d2fff0'] },
  { id: 'candy', name: 'Candy cane', cost: 150, colors: ['#fffaf2', '#8f2338', '#ff3b55'] },
  { id: 'honey', name: 'Honey bee', cost: 300, colors: ['#ffc22e', '#4a3005', '#3a2604'] },
  { id: 'galaxy', name: 'Galaxy', cost: 550, colors: ['#7b3ff2', '#1f0d4d', '#5cf0ff'] },
  { id: 'rainbow', name: 'Rainbow', cost: 1000, colors: ['#ff5263', '#3b2250', '#ffffff'] },
];
const UPGRADES = [
  { id: 'thread', name: 'Longer yarn', info: 'Draw bigger loops' },
  { id: 'time', name: 'Extra time', info: 'Each catch gives more yarn' },
  { id: 'speed', name: 'Faster ball', info: 'Roll around quicker' },
];
const UPGRADE_COSTS = [40, 90, 170, 280, 450];

// Saved data may be missing, damaged or edited, so only known values get through.
function parseSave(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { /* start fresh */ }
  d = d && typeof d === 'object' ? d : {};
  const whole = (v, max) => Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0;
  const owned = SKINS.filter(k => !k.cost || Array.isArray(d.owned) && d.owned.includes(k.id)).map(k => k.id);
  const up = {};
  for (const u of UPGRADES) up[u.id] = whole(d.up && d.up[u.id], UPGRADE_COSTS.length);
  return { buttons: whole(d.buttons, 1e9), owned, skin: owned.includes(d.skin) ? d.skin : SKINS[0].id, up };
}

// Buys a skin or the next upgrade level; picks the skin if already owned. False if it cannot.
function buy(save, id) {
  const skin = SKINS.find(k => k.id === id);
  if (skin && save.owned.includes(id)) { save.skin = id; return true; }
  const cost = skin ? skin.cost : UPGRADE_COSTS[save.up[id]];
  if (cost === undefined || save.buttons < cost) return false;
  save.buttons -= cost;
  if (skin) { save.owned.push(id); save.skin = id; } else save.up[id]++;
  return true;
}

// The cheapest thing left to buy, for the nudge after a round.
function nextGoal(save) {
  return [
    ...SKINS.filter(k => !save.owned.includes(k.id)).map(k => ({ name: k.name + ' yarn', cost: k.cost })),
    ...UPGRADES.filter(u => save.up[u.id] < UPGRADE_COSTS.length).map(u => ({ name: u.name, cost: UPGRADE_COSTS[save.up[u.id]] })),
  ].sort((a, b) => a.cost - b.cost)[0] || null;
}
