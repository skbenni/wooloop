// All artwork is drawn in code. Shared by the game and tools/cover.html.
const INK = '#1c2647';
let THREAD, THREAD_DARK, THREAD_LIGHT;
function setYarn([main, dark, light]) { THREAD = main; THREAD_DARK = dark; THREAD_LIGHT = light; }
setYarn(['#ff5263', '#a81f3c', '#ffa0a0']);
const KINDS = ['#ffd65c', '#8fe8b4', '#d9b0ff', '#fff6e9']; // chick, frog, bunny, lamb
const FABRICS = [['#35508f', 'twill'], ['#1b6b5d', 'gingham'], ['#5d3276', 'dots'], ['#1f6682', 'gingham'], ['#454a66', 'twill'], ['#2c6a3f', 'dots']];
const LOGO = 'M10 60C10 120 20 150 45 150C70 150 75 110 75 65C75 120 85 150 110 150C140 150 146 100 140 62C160 84 190 80 215 62C190 62 172 80 172 106C172 132 190 150 215 150C240 150 258 132 258 106C258 80 240 62 215 62C240 86 290 86 325 62C300 62 282 80 282 106C282 132 300 150 325 150C350 150 368 132 368 106C368 80 350 62 325 62C345 92 375 100 400 88C445 65 462 -22 432 -22C405 -22 403 60 407 105C410 140 425 152 445 146C478 136 480 78 520 62C495 62 477 80 477 106C477 132 495 150 520 150C545 150 563 132 563 106C563 80 545 62 520 62C545 86 595 86 630 62C605 62 587 80 587 106C587 132 605 150 630 150C655 150 673 132 673 106C673 80 655 62 630 62C655 86 690 84 715 62L715 235L715 106C715 78 734 62 757 62C782 62 800 80 800 106C800 132 782 150 757 150C740 150 726 143 716 130';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

function makeFabric(w, h, scale, index) {
  const [color, weave] = FABRICS[index % FABRICS.length];
  const c = makeCanvas(w * scale, h * scale), g = c.getContext('2d');
  g.scale(scale, scale);
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  if (weave === 'twill') {
    g.lineWidth = 2; g.strokeStyle = '#ffffff12'; g.beginPath();
    for (let x = -h; x < w; x += 7) { g.moveTo(x, h); g.lineTo(x + h, 0); }
    g.stroke();
  } else if (weave === 'gingham') {
    g.fillStyle = '#ffffff10';
    for (let x = 0; x < w; x += 80) g.fillRect(x, 0, 40, h);
    for (let y = 0; y < h; y += 80) g.fillRect(0, y, w, 40);
  } else {
    g.fillStyle = '#ffffff16';
    for (let y = 20, r = 0; y < h + 20; y += 44, r++) for (let x = r % 2 * 38 + 10; x < w + 20; x += 76) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  }
  g.strokeStyle = '#00000038'; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  g.strokeStyle = '#ffffff70'; g.lineWidth = 3; g.setLineDash([14, 9]); g.lineCap = 'round';
  g.strokeRect(13, 13, w - 26, h - 26);
  return c;
}

const sprites = {};
function pompomSprite(kind) {
  if (sprites[kind]) return sprites[kind];
  const c = makeCanvas(240, 240), g = c.getContext('2d'), color = KINDS[kind];
  g.scale(3, 3); g.translate(40, 42); g.lineCap = 'round';
  const blob = (x, y, rx, ry, fill, rot = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); };
  if (kind === 2) for (const s of [-1, 1]) { blob(s * 9, -24, 6, 15, color, s * .2); blob(s * 9, -23, 2.6, 10, '#a877d8', s * .2); }
  if (kind === 3) for (const s of [-1, 1]) blob(s * 23, -5, 9, 5, '#c9a99a', s * .5);
  for (let ring = 0; ring < 3; ring++) {
    const n = 46 - ring * 10, r = 24 - ring * 6;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + ring, len = r + (i * 7 % 5) - 2;
      g.strokeStyle = color; g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
      g.strokeStyle = i % 2 ? '#00000020' : '#ffffff50'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(Math.cos(a) * len * .6, Math.sin(a) * len * .6); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
    }
  }
  let ex = 8, ey = -3;
  if (kind === 1) { ex = 11; ey = -19; for (const s of [-1, 1]) blob(s * 11, -18, 8.5, 8.5, color); }
  for (const s of [-1, 1]) { blob(s * ex, ey, 4.6, 5.4, INK); blob(s * ex + 1.4, ey - 2, 1.6, 1.6, '#fff'); blob(s * 14, 5, 3.6, 2.4, '#ff7b8a99'); }
  if (kind === 0) { g.fillStyle = '#f0802e'; g.beginPath(); g.moveTo(-5, 3); g.lineTo(5, 3); g.lineTo(0, 10); g.fill(); }
  else { g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(0, 3, kind === 1 ? 7 : 4, .3, Math.PI - .3); g.stroke(); }
  return sprites[kind] = c;
}

function drawPompom(g, x, y, kind, size = 1, tilt = 0) {
  if (size <= 0) return;
  g.fillStyle = '#0003'; g.beginPath(); g.ellipse(x + 3, y + 21 * size, 21 * size, 8 * size, 0, 0, 7); g.fill();
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(size, size);
  g.drawImage(pompomSprite(kind), -40, -42, 80, 80);
  g.restore();
}

function strokeYarn(g, path, width = 7) {
  g.lineCap = g.lineJoin = 'round';
  g.save(); g.translate(2, 4); g.strokeStyle = '#0003'; g.lineWidth = width + 2; g.stroke(path); g.restore();
  g.strokeStyle = THREAD_DARK; g.lineWidth = width + 2; g.stroke(path);
  g.strokeStyle = THREAD; g.lineWidth = width; g.stroke(path);
  g.strokeStyle = THREAD_LIGHT; g.lineWidth = width * .3; g.setLineDash([width * .7, width * 1.2]); g.stroke(path); g.setLineDash([]);
}

function smoothPath(pts, closed) {
  const p = new Path2D();
  if (!pts.length) return p;
  p.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) p.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  p.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  if (closed) p.closePath();
  return p;
}

function drawBall(g, x, y, r, roll) {
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(x + 4, y + r * .85, r, r * .4, 0, 0, 7); g.fill();
  g.save(); g.translate(x, y); g.rotate(roll);
  g.fillStyle = THREAD; g.strokeStyle = THREAD_DARK; g.lineWidth = 2.5;
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke(); g.clip();
  g.lineWidth = r * .09;
  for (let k = 0; k < 3; k++) {
    g.rotate(Math.PI * 2 / 3);
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = i % 2 ? THREAD_LIGHT : THREAD_DARK;
      g.beginPath(); g.arc(r * 1.25, 0, r * (.55 + i * .2), 0, 7); g.stroke();
    }
  }
  g.restore();
  g.fillStyle = '#ffffff40'; g.beginPath(); g.ellipse(x - r * .35, y - r * .45, r * .3, r * .18, -.6, 0, 7); g.fill();
}

function drawScissors(g, x, y, angle, open, size = 1, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.translate(x, y); g.scale(size, size);
  g.fillStyle = '#0003'; g.beginPath(); g.ellipse(4, 20, 28, 9, 0, 0, 7); g.fill();
  g.rotate(angle); g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    g.save(); g.scale(1, s); g.rotate(open);
    g.strokeStyle = INK; g.lineWidth = 11; g.beginPath(); g.ellipse(-23, 8, 10, 7, .3, 0, 7); g.stroke();
    g.strokeStyle = '#ffae2b'; g.lineWidth = 6; g.stroke();
    g.fillStyle = s > 0 ? '#eef3ff' : '#c3cee6'; g.strokeStyle = INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-14, 5); g.lineTo(0, -5); g.lineTo(36, 0); g.lineTo(4, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 3.5, 0, 7); g.fill();
  g.restore();
}
