// Run: node tools/progress.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const { parseSave, buy, nextGoal, UPGRADES, SKINS } = new Function(
  fs.readFileSync(path.join(__dirname, '../src/progress.js'), 'utf8') + ';return { parseSave, buy, nextGoal, UPGRADES, SKINS }')();

const fresh = { buttons: 0, owned: ['cherry'], skin: 'cherry', up: { thread: 0, time: 0, speed: 0 } };
for (const bad of [null, '', '{oops', '5', 'null', '{"buttons":-3,"owned":"x","skin":"nope","up":{"speed":"9"}}']) assert.deepEqual(parseSave(bad), fresh);
assert.equal(parseSave('{"up":{"time":99}}').up.time, 5);

const s = parseSave('{"buttons":100}');
assert(!buy(s, 'candy') && s.buttons === 100, 'too expensive changes nothing');
assert(buy(s, 'mint') && s.skin === 'mint' && s.buttons === 40);
assert(buy(s, 'cherry') && buy(s, 'mint') && s.buttons === 40, 'switching owned skins is free');
assert(buy(s, 'thread') && s.up.thread === 1 && s.buttons === 0);
assert.deepEqual(parseSave(JSON.stringify(s)), s, 'survives saving');
assert.deepEqual(nextGoal(s), { name: 'Extra time', cost: 40 });
s.buttons = 1e6;
for (const k of SKINS) buy(s, k.id);
for (const u of UPGRADES) while (buy(s, u.id));
assert.deepEqual(s.up, { thread: 5, time: 5, speed: 5 });
assert.equal(nextGoal(s), null);
console.log('ok');
