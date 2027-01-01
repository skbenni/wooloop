// Run: node tools/loop.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const { findLoop, inside, points } = new Function(
  fs.readFileSync(path.join(__dirname, '../src/loop.js'), 'utf8') + ';return { findLoop, inside, points }')();

const arc = (turn, r = 80) => Array.from({ length: 61 }, (_, i) => {
  const a = i / 60 * Math.PI * 2 * turn;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
});
const loop = findLoop(arc(1));
assert(loop, 'a full circle closes');
assert(inside({ x: 0, y: 0 }, loop) && !inside({ x: 100, y: 0 }, loop));
assert.equal(findLoop(arc(0.8)), null, 'an open arc does not close');
assert.equal(findLoop(arc(1, 12)), null, 'a tiny wiggle does not close');
const back = [];
for (let x = 0; x <= 200; x += 8) back.push({ x, y: 0 });
for (let x = 200; x >= 0; x -= 8) back.push({ x, y: 2 });
assert.equal(findLoop(back), null, 'doubling back does not close');
assert.equal(findLoop([{ x: 0, y: 0 }]), null);
assert.equal(points(3, false), 90);
assert.equal(points(3, true), 180);
console.log('ok');
