// Pure geometry: no DOM, tested by tools/loop.test.js.
function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function area(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  return Math.abs(s / 2);
}

function inside(p, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

// Returns the closed polygon when the head touches its own trail, else null.
// The minimum area keeps doubling straight back from counting as a loop.
function findLoop(trail, reach = 18, minPath = 110, minArea = 1500) {
  const head = trail[trail.length - 1];
  let path = 0;
  for (let i = trail.length - 2; i >= 0; i--) {
    path += Math.hypot(trail[i + 1].x - trail[i].x, trail[i + 1].y - trail[i].y);
    if (path < minPath || segDist(head, trail[i], trail[i + 1]) > reach) continue;
    const poly = trail.slice(i);
    if (area(poly) >= minArea) return poly;
  }
  return null;
}

const points = (n, matching) => n * n * 10 * (matching ? 2 : 1);
