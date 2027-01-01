const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const STEP = 1 / 120, TIME_MAX = 30, TOP = 58, EDGE = 34;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let W = 1131, H = 636, scale = 1, fabric, oldFabric, wipe = null;
let mode = 'loading', clock = 0, best = 0, soundOn = true, adRunning = false, overAt = 0;
let s; // current round
let save = parseSave(null), shopFrom = 'title';

/* ---------- sound ---------- */
let audio = null, master = null;
function wakeAudio() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = new AC(); master = audio.createGain(); master.connect(audio.destination); applyMute();
  }
  if (audio.state !== 'running' && !adRunning) audio.resume().catch(() => {});
}
function applyMute() {
  if (master) master.gain.value = soundOn && !Portal.muted && !adRunning ? .35 : 0;
  const on = soundOn && !Portal.muted;
  $('mute').setAttribute('aria-pressed', on);
  $('mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z${on ? 'M17 9q2 3 0 6' : 'M17 9l5 6M22 9l-5 6'}"/></svg>`;
}
function note(freq, delay = 0, len = .25, type = 'triangle', slide = 1, vol = .5) {
  if (!audio || mode === 'title') return;
  const t = audio.currentTime + delay, o = audio.createOscillator(), v = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(v).connect(master); o.start(t); o.stop(t + len);
}
const SCALE = [0, 2, 4, 7, 9];
const pluck = i => 330 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);

/* ---------- layout ---------- */
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  if (!w || !h) return;
  // Same playing area on every screen shape, so scores stay comparable.
  const unit = Math.sqrt(w * h / 720000), oldW = W, oldH = H;
  W = w / unit; H = h / unit; scale = unit * dpr;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  fabric = makeFabric(W, H, scale, s ? s.level - 1 : 0); wipe = null;
  if (s) for (const o of [s.ball, ...s.trail, ...s.poms, ...s.scissors]) { o.x *= W / oldW; o.y *= H / oldH; }
}

/* ---------- round ---------- */
function newRound() {
  s = {
    score: 0, shown: 0, time: TIME_MAX, level: 1, caught: 0, need: 18, bestLoop: 0, started: false,
    ball: { x: W / 2 - 190, y: H / 2, vx: 0, vy: 0, roll: 0, safe: 0 },
    trail: [], poms: [], scissors: [], nextScissors: 0, pulls: [], bits: [], texts: [], shake: 0, slow: 0,
  };
  for (const [x, y] of [[-26, 16], [26, 16], [0, -28]]) s.poms.push(pom(W / 2 + x, H / 2 + y, 0));
  fabric = makeFabric(W, H, scale, 0); wipe = null;
}
function pom(x, y, kind) {
  return { x, y, kind, size: 0, dir: rand(0, 7), turn: rand(.5, 2), bob: rand(0, 7), fear: 0 };
}
function spawnGroup() {
  const kinds = Math.min(4, 2 + s.level), kind = Math.floor(rand(0, kinds));
  let x, y, tries = 0;
  do { x = rand(90, W - 90); y = rand(TOP + 60, H - 90); } while (Math.hypot(x - s.ball.x, y - s.ball.y) < 190 && ++tries < 20);
  for (let i = Math.floor(rand(1, 4)); i > 0; i--)
    s.poms.push(pom(x + rand(-45, 45), y + rand(-45, 45), Math.random() < .75 ? kind : Math.floor(rand(0, kinds))));
}
const scissorLimit = () => s.level < 2 ? 0 : Math.min(5, 1 + Math.floor((s.level - 2) / 2));

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) s.bits.push({ x, y, vx: rand(-260, 260), vy: rand(-320, 120), life: rand(.4, .8), color, spin: rand(0, 7) });
}
function say(x, y, text, big, color = '#fff6e9') {
  s.texts.push({ x: clamp(x, 110, W - 110), y: clamp(y, TOP + 50, H - 30), text, size: big, color, life: 1.1 });
}

function closeLoop(poly) {
  const cx = poly.reduce((a, p) => a + p.x, 0) / poly.length, cy = poly.reduce((a, p) => a + p.y, 0) / poly.length;
  const got = s.poms.filter(p => p.size > .5 && inside(p, poly)), blades = s.scissors.filter(b => b.age > 1 && inside(b, poly));
  s.pulls.push({ poly, cx, cy, got, blades, t: 0 });
  s.trail = [{ x: s.ball.x, y: s.ball.y }];
  if (!got.length && !blades.length) { note(200, 0, .12, 'sine', .7, .25); return; }
  s.poms = s.poms.filter(p => !got.includes(p));
  s.scissors = s.scissors.filter(b => !blades.includes(b));
  const n = got.length, matching = n >= 3 && got.every(p => p.kind === got[0].kind);
  const gain = points(n, matching) + blades.length * 100;
  if (mode === 'play') save.buttons += n;
  s.score += gain; s.caught += n; s.bestLoop = Math.max(s.bestLoop, n);
  s.time = Math.min(TIME_MAX, s.time + n * (1.3 + save.up.time * .07) + blades.length * 3);
  s.started = true;
  say(cx, cy - 14, '+' + gain, 34 + Math.min(n, 8) * 5, matching ? '#ffd65c' : undefined);
  if (matching) say(cx, cy + 26, 'All matching, double!', 24, '#ffd65c');
  else if (blades.length) say(cx, cy + 26, 'Scissors tied up!', 24);
  got.forEach((_, i) => note(pluck(i), .06 * i, .3));
  if (matching) [0, 4, 7, 12].forEach((k, i) => note(660 * 2 ** (k / 12), .06 * n + i * .05, .3, 'sine'));
  if (n >= 5) { s.slow = .25; s.shake = .25; }
  if (blades.length) s.nextScissors = clock + 4;
  if (s.caught >= s.need && mode === 'play') levelUp();
}

function levelUp() {
  store(); s.level++; s.need += 15 + s.level * 5;
  s.time = Math.min(TIME_MAX, s.time + 6);
  oldFabric = fabric; fabric = makeFabric(W, H, scale, s.level - 1);
  wipe = { x: s.ball.x, y: s.ball.y, r: 0 };
  say(W / 2, H * .3, 'Level ' + s.level, 60);
  if (s.level === 2) say(W / 2, H * .3 + 46, 'Watch out for scissors', 28);
  [0, 4, 7, 12, 16].forEach((k, i) => note(392 * 2 ** (k / 12), .1 + i * .07, .35));
}

/* ---------- input ---------- */
const keys = new Set();
const input = { kind: 'none', x: 0, y: 0, ax: 0, ay: 0, id: null };
const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };

function wantedVelocity(speed) {
  const b = s.ball;
  if (mode === 'title') {
    const a = clock * 1.9, r = Math.min(W, H) * .3;
    const tx = W / 2 + Math.cos(a) * r + Math.sin(clock * .5) * W * .22, ty = H / 2 + Math.sin(a) * r;
    return [clamp((tx - b.x) * 8, -speed, speed), clamp((ty - b.y) * 8, -speed, speed)];
  }
  let dx = 0, dy = 0, gain = speed;
  if (input.kind === 'keys') for (const k of keys) { dx += DIRS[k][0]; dy += DIRS[k][1]; }
  if (input.kind === 'mouse') { dx = input.x - b.x; dy = input.y - b.y; gain = Math.min(speed, Math.hypot(dx, dy) * 9); }
  // Touch steers from where the thumb landed, so the finger never hides the ball.
  if (input.kind === 'touch') { dx = input.x - input.ax; dy = input.y - input.ay; gain = speed * clamp(Math.hypot(dx, dy) / 26, 0, 1); }
  const d = Math.hypot(dx, dy);
  return d < .01 ? [0, 0] : [dx / d * gain, dy / d * gain];
}

function point(e) {
  const k = W / innerWidth;
  input.x = e.clientX * k; input.y = e.clientY * k;
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') { input.kind = 'mouse'; point(e); return; }
  if (input.id !== null) return;
  input.id = e.pointerId; input.kind = 'touch'; point(e); input.ax = input.x; input.ay = input.y;
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { input.kind = 'mouse'; point(e); return; }
  if (e.pointerId !== input.id) return;
  point(e);
  const dx = input.x - input.ax, dy = input.y - input.ay, d = Math.hypot(dx, dy), max = 46;
  if (d > max) { input.ax = input.x - dx / d * max; input.ay = input.y - dy / d * max; }
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
  if (e.pointerId === input.id) { input.id = null; input.kind = 'none'; }
});
for (const type of ['pointerdown', 'touchend', 'keydown']) addEventListener(type, wakeAudio);
addEventListener('keydown', e => {
  if (DIRS[e.code] || e.code === 'Space') { if (!(e.code === 'Space' && e.target.tagName === 'BUTTON')) e.preventDefault(); }
  if (adRunning || mode === 'ad') return;
  if (DIRS[e.code]) { keys.add(e.code); input.kind = 'keys'; }
  if (e.repeat) return;
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'Escape' && mode === 'shop') { closeShop(); return; }
  if (['Escape', 'KeyP', 'Space'].includes(e.code)) {
    if (mode === 'play') { e.preventDefault(); pause(true); }
    else if (mode === 'pause' && e.target.tagName !== 'BUTTON' || mode === 'pause' && e.code !== 'Space') resume();
  }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('wheel', e => { if (mode !== 'shop') e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', e => e.preventDefault());

/* ---------- simulation ---------- */
function step(dt) {
  clock += dt;
  const b = s.ball, play = mode === 'play';
  if (mode !== 'over') {
    const [wx, wy] = wantedVelocity(430 + save.up.speed * 18), ease = 1 - Math.exp(-14 * dt);
    b.vx += (wx - b.vx) * ease; b.vy += (wy - b.vy) * ease;
    b.x = clamp(b.x + b.vx * dt, EDGE, W - EDGE); b.y = clamp(b.y + b.vy * dt, TOP + 10, H - EDGE);
    b.roll += Math.hypot(b.vx, b.vy) * dt / 20 * (b.vx < 0 ? -1 : 1);
    b.safe -= dt;
    extendTrail(b);
  }

  for (const p of s.poms) {
    p.size = Math.min(1, p.size + dt * 3);
    const dx = p.x - b.x, dy = p.y - b.y, near = Math.hypot(dx, dy) < 95 && s.started;
    p.fear = clamp(p.fear + (near ? 5 : -2) * dt, 0, 1);
    p.dir += near ? Math.sin(Math.atan2(dy, dx) - p.dir) * 8 * dt : Math.sin(clock * p.turn + p.bob) * 1.5 * dt;
    const v = s.started ? 28 + p.fear * (50 + s.level * 7) : 0;
    p.x += Math.cos(p.dir) * v * dt; p.y += Math.sin(p.dir) * v * dt;
    p.bob += dt * (5 + p.fear * 12);
    if (p.x < 45 || p.x > W - 45 || p.y < TOP + 30 || p.y > H - 45) p.dir = Math.atan2(H / 2 - p.y, W / 2 - p.x) + rand(-.6, .6);
    p.x = clamp(p.x, 40, W - 40); p.y = clamp(p.y, TOP + 25, H - 40);
  }
  if (s.started || mode === 'title') while (s.poms.length < Math.min(17, 9 + s.level)) spawnGroup();

  if (play) {
    stepScissors(dt);
    if (s.started) s.time -= dt * (1 + (s.level - 1) * .14);
    if (s.time <= 0) gameOver();
  }

  for (const p of s.pulls) {
    p.t += dt / .32;
    if (p.t >= 1) {
      for (const o of p.got) burst(p.cx, p.cy, KINDS[o.kind], 7);
      for (const _ of p.blades) burst(p.cx, p.cy, '#eef3ff', 14);
    }
  }
  s.pulls = s.pulls.filter(p => p.t < 1);
  for (const o of s.bits) { o.life -= dt; o.vy += 700 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.spin += dt * 9; }
  s.bits = s.bits.filter(o => o.life > 0);
  for (const t of s.texts) { t.life -= dt; t.y -= 34 * dt; }
  s.texts = s.texts.filter(t => t.life > 0);
  s.shake = Math.max(0, s.shake - dt); s.slow = Math.max(0, s.slow - dt);
}

function extendTrail(b) {
  const t = s.trail, last = t[t.length - 1];
  if (last && Math.hypot(b.x - last.x, b.y - last.y) < 8) return;
  t.push({ x: b.x, y: b.y });
  let len = 0, i = t.length - 1;
  const max = 1150 + Math.min(s.level - 1, 8) * 50 + save.up.thread * 80;
  while (i > 0 && len < max) { len += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y); i--; }
  if (i > 0) t.splice(0, i);
  const poly = findLoop(t);
  if (poly) closeLoop(poly);
}

function stepScissors(dt) {
  const b = s.ball;
  if (s.scissors.length < scissorLimit() && clock > s.nextScissors) {
    const left = b.x > W / 2;
    s.scissors.push({ x: left ? 70 : W - 70, y: rand(TOP + 60, H - 80), dir: left ? 0 : Math.PI, age: 0, rest: 0 });
    s.nextScissors = clock + 3;
  }
  for (const c of s.scissors) {
    c.age += dt; c.rest -= dt;
    if (c.age < 1) continue; // fades in harmlessly first
    c.dir += Math.sin(Math.atan2(b.y - c.y, b.x - c.x) - c.dir) * .9 * dt;
    const v = 85 + s.level * 7;
    c.x += Math.cos(c.dir) * v * dt; c.y += Math.sin(c.dir) * v * dt;
    if (c.x < 45 || c.x > W - 45) { c.dir = Math.PI - c.dir; c.x = clamp(c.x, 45, W - 45); }
    if (c.y < TOP + 25 || c.y > H - 45) { c.dir = -c.dir; c.y = clamp(c.y, TOP + 25, H - 45); }
    if (Math.hypot(c.x - b.x, c.y - b.y) < 42) {
      if (b.safe > 0) continue;
      b.safe = 1.5; s.time -= 5; s.shake = .35; s.trail = []; c.rest = 1;
      const a = Math.atan2(b.y - c.y, b.x - c.x);
      b.vx = Math.cos(a) * 900; b.vy = Math.sin(a) * 900; c.dir = a + Math.PI;
      burst(b.x, b.y, THREAD, 16); say(b.x, b.y - 30, 'Ouch!', 40, '#ffb3b3');
      note(180, 0, .35, 'sawtooth', .4, .4);
    } else if (c.rest <= 0) {
      for (let i = s.trail.length - 2; i >= 0; i--) if (segDist(c, s.trail[i], s.trail[i + 1]) < 15) {
        burst(s.trail[i].x, s.trail[i].y, THREAD, 8); say(s.trail[i].x, s.trail[i].y, 'Snip!', 28);
        s.trail.splice(0, i + 1); c.rest = 1;
        note(1500, 0, .06, 'square', .6, .2); note(1100, .07, .06, 'square', .6, .2);
        break;
      }
    }
  }
}

/* ---------- drawing ---------- */
function draw() {
  const g = ctx, b = s.ball;
  wearSkin();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (wipe) {
    g.drawImage(oldFabric, 0, 0, canvas.width, canvas.height);
    g.save(); g.beginPath(); g.arc(wipe.x * scale, wipe.y * scale, wipe.r * scale, 0, 7); g.clip();
    g.drawImage(fabric, 0, 0); g.restore();
  } else g.drawImage(fabric, 0, 0);
  const k = calm.matches ? 0 : s.shake * 26;
  g.setTransform(scale, 0, 0, scale, rand(-k, k) * scale, rand(-k, k) * scale);

  if (!s.started && mode === 'play') {
    g.strokeStyle = '#fff6e9'; g.lineWidth = 4; g.lineCap = 'round'; g.setLineDash([12, 14]); g.lineDashOffset = -clock * 60;
    g.beginPath(); g.arc(W / 2, H / 2, 105, 0, 7); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
    label('Roll a loop around them', W / 2, H / 2 - 135, 30);
    label(input.kind === 'touch' || matchMedia('(pointer: coarse)').matches ? 'Drag anywhere to steer' : 'Steer with the mouse or arrow keys', W / 2, H / 2 + 155, 22);
  }

  if (s.trail.length) strokeYarn(g, smoothPath([...s.trail, b]));
  for (const p of s.poms) drawPompom(g, p.x, p.y - Math.abs(Math.sin(p.bob)) * (3 + p.fear * 5), p.kind, p.size, Math.sin(p.bob) * .1);
  for (const c of s.scissors) drawScissors(g, c.x, c.y, c.dir, .12 + Math.abs(Math.sin(clock * 6)) * .35, 1, Math.min(1, c.age) * (c.age < 1 ? .6 : 1));
  for (const p of s.pulls) {
    const e = p.t * p.t, q = o => ({ x: o.x + (p.cx - o.x) * e, y: o.y + (p.cy - o.y) * e });
    for (const o of p.got) { const c = q(o); drawPompom(g, c.x, c.y, o.kind, 1 - e * .5); }
    for (const o of p.blades) { const c = q(o); drawScissors(g, c.x, c.y, o.dir + e * 5, .1, 1 - e * .6); }
    g.globalAlpha = p.got.length || p.blades.length ? 1 : 1 - p.t;
    strokeYarn(g, smoothPath(p.poly.map(q), true)); g.globalAlpha = 1;
  }
  if (!(b.safe > 0 && Math.sin(clock * 40) > .3)) drawBall(g, b.x, b.y, 21, b.roll);

  for (const o of s.bits) {
    g.globalAlpha = Math.min(1, o.life * 3); g.strokeStyle = o.color; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x + Math.cos(o.spin) * 11, o.y + Math.sin(o.spin) * 11); g.stroke();
  }
  for (const t of s.texts) { g.globalAlpha = Math.min(1, t.life * 2.5); label(t.text, t.x, t.y, t.size * (1 + Math.max(0, t.life - .95) * 3), t.color); }
  g.globalAlpha = 1;
  if (mode !== 'title' && mode !== 'loading') drawTimer(g);
}

function label(text, x, y, size, color = '#fff6e9') {
  const g = ctx;
  g.font = `700 ${size}px ui-rounded, "Trebuchet MS", Verdana, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size * .22; g.strokeStyle = INK; g.strokeText(text, x, y);
  g.fillStyle = color; g.fillText(text, x, y);
}

// Remaining time is a length of yarn with a needle on its end.
function drawTimer(g) {
  const x0 = 30, full = W - 100, x = x0 + full * clamp(s.time / TIME_MAX, 0, 1), low = s.time < 7 && s.started;
  const y = 26, wave = low ? Math.sin(clock * 22) * 4 : 0, p = new Path2D();
  g.strokeStyle = '#0005'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + full + 40, y); g.stroke();
  p.moveTo(x0, y); p.quadraticCurveTo((x0 + x) / 2, y + wave, x, y);
  strokeYarn(g, p, 9);
  g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 38, y); g.stroke();
  g.strokeStyle = low ? '#ffd65c' : '#eef3ff'; g.lineWidth = 4; g.stroke();
}

/* ---------- screens ---------- */
function show(id) {
  for (const n of ['title', 'paused', 'over', 'shop']) $(n).hidden = n !== id;
  $('hud').hidden = id === 'title' || id === 'shop';
}
function begin() {
  newRound(); keys.clear(); input.kind = 'none'; input.id = null;
  mode = 'play'; show(null); document.activeElement.blur(); Portal.start();
}
function pause(byPlayer) {
  if (mode !== 'play') return;
  mode = 'pause'; show('paused'); $('resume').focus({ preventScroll: true });
  if (byPlayer) Portal.stop(); // portals do not want a stop event for lost focus
}
function resume() {
  if (mode !== 'pause') return;
  mode = 'play'; show(null); document.activeElement.blur(); Portal.start();
}
function gameOver() {
  mode = 'over'; overAt = performance.now(); Portal.stop();
  const record = s.score > best;
  if (record) { best = s.score; Portal.set('wooloop-best', String(best)); }
  store();
  $('final').textContent = s.score;
  $('stats').textContent = `${record ? 'New best!' : 'Best ' + best + '.'} Biggest loop: ${s.bestLoop} ${s.bestLoop === 1 ? 'pompom' : 'pompoms'}.`;
  showEarned();
  show('over'); $('again').focus({ preventScroll: true });
  [7, 4, 0].forEach((k, i) => note(294 * 2 ** (k / 12), i * .16, .4));
}
async function again() {
  if (mode !== 'over' || performance.now() - overAt < 500) return; // ignore clicks left over from play
  mode = 'ad';
  await Portal.ad(() => { adRunning = true; applyMute(); });
  adRunning = false; applyMute(); wakeAudio(); begin();
}

/* ---------- shop ---------- */
const COIN = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><use href="#coin"/></svg>';
const store = () => Portal.set('wooloop-save', JSON.stringify(save));
function wearSkin() {
  const [main, dark, light] = SKINS.find(k => k.id === save.skin).colors;
  setYarn([save.skin === 'rainbow' ? `hsl(${clock * 90 % 360} 90% 65%)` : main, dark, light]);
}
function showEarned() {
  const goal = nextGoal(save), left = goal && goal.cost - save.buttons;
  $('earned').innerHTML = `${COIN}+${s.caught}. ` + (!goal ? 'You own everything!' : left > 0 ? `${left} more for ${goal.name}.` : `You can buy ${goal.name}!`);
}
function openShop() {
  if (mode !== 'title' && mode !== 'over') return;
  shopFrom = mode; mode = 'shop'; renderShop(); show('shop'); $('shop').scrollTop = 0; $('back').focus({ preventScroll: true });
}
function closeShop() {
  if (mode !== 'shop') return;
  mode = shopFrom;
  if (mode === 'over') showEarned();
  show(mode); $(mode === 'over' ? 'overShop' : 'titleShop').focus({ preventScroll: true });
}
function renderShop() {
  $('wallet').lastElementChild.textContent = save.buttons;
  $('skins').innerHTML = SKINS.map(k => {
    const own = save.owned.includes(k.id), on = save.skin === k.id;
    return `<button class="skin" data-buy="${k.id}" aria-pressed="${on}" ${own || save.buttons >= k.cost ? '' : 'disabled'}>
      <canvas width="128" height="128"></canvas><span>${k.name}</span><span>${on ? 'In use' : own ? 'Use' : COIN + k.cost}</span></button>`;
  }).join('');
  $('skins').querySelectorAll('canvas').forEach((c, i) => {
    const g = c.getContext('2d'); g.scale(2, 2);
    setYarn(SKINS[i].colors);
    if (SKINS[i].id === 'rainbow') {
      THREAD = g.createLinearGradient(-25, 0, 25, 0);
      for (let n = 0; n <= 5; n++) THREAD.addColorStop(n / 5, `hsl(${n * 60} 90% 65%)`);
    }
    drawBall(g, 32, 29, 25, .5);
  });
  $('upgrades').innerHTML = UPGRADES.map(u => {
    const level = save.up[u.id], cost = UPGRADE_COSTS[level];
    return `<div class="upgrade"><div>${u.name}<small>${u.info}</small><span class="stitches" role="img" aria-label="Level ${level} of ${UPGRADE_COSTS.length}">${
      UPGRADE_COSTS.map((_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span></div>
      <button class="patch small" data-buy="${u.id}" aria-label="${u.name}, ${cost ? cost + ' buttons' : 'maxed out'}" ${save.buttons >= cost ? '' : 'disabled'}>${cost ? COIN + cost : 'Max'}</button></div>`;
  }).join('');
}
$('shop').addEventListener('click', e => {
  const id = e.target.closest('[data-buy]')?.dataset.buy;
  if (!id || !buy(save, id)) return;
  store(); renderShop();
  [0, 7, 12].forEach((k, i) => note(523 * 2 ** (k / 12), i * .06, .25));
  const again = document.querySelector(`[data-buy="${id}"]`);
  (again.disabled ? $('back') : again).focus({ preventScroll: true });
});
$('titleShop').onclick = $('overShop').onclick = openShop;
$('back').onclick = closeShop;

function toggleSound() { soundOn = !soundOn; applyMute(); Portal.set('wooloop-sound', soundOn ? '1' : '0'); }

$('play').onclick = () => { if (mode === 'title') begin(); };
$('resume').onclick = resume;
$('again').onclick = again;
$('pause').onclick = () => pause(true);
$('mute').onclick = e => { toggleSound(); e.currentTarget.blur(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play') store(); pause(false); } });
addEventListener('resize', resize);

let lastFrame = 0, pending = 0, shownScore = -1;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - lastFrame) / 1000 || 0);
  lastFrame = now;
  if (mode !== 'pause' && mode !== 'ad' && mode !== 'shop') {
    pending += dt * (s.slow > 0 ? .35 : 1);
    while (pending >= STEP) { pending -= STEP; step(STEP); }
    if (wipe) { wipe.r += dt * 1700; if (wipe.r > W + H) wipe = null; }
    s.shown += (s.score - s.shown) * Math.min(1, dt * 12);
  }
  const n = Math.round(s.shown);
  if (n !== shownScore) $('score').textContent = shownScore = n;
  draw();
}

$('logo').innerHTML = [['#0f1a3d', 32, 5], [THREAD_DARK, 27, 0], [THREAD, 21, 0], [THREAD_LIGHT, 5, 0]].map(([c, w, y], i) =>
  `<path d="${LOGO}" stroke="${c}" stroke-width="${w}" transform="translate(0 ${y})"${i === 3 ? ' stroke-dasharray="12 20"' : ''}/>`).join('');
resize(); newRound(); s.started = true; applyMute(); mode = 'title';
requestAnimationFrame(frame);
Portal.onMute = applyMute;
Portal.init().catch(() => {}).then(() => {
  save = parseSave(Portal.get('wooloop-save'));
  best = Number(Portal.get('wooloop-best')) || 0;
  soundOn = Portal.get('wooloop-sound') !== '0'; applyMute();
  if (best) $('titleBest').textContent = 'Your best: ' + best;
  Portal.loaded();
  $('titleShop').hidden = false;
  $('play').disabled = false; $('play').textContent = 'Play'; $('play').focus({ preventScroll: true });
});
