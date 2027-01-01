// Run: node tools/portal.test.js. Checks the SDK call order against fakes.
const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../src/portal.js'), 'utf8');
const store = {}, localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
const load = window => new Function('window', 'PokiSDK', 'localStorage', src + ';return Portal')(window, window.PokiSDK, localStorage);
const round = async p => { await p.init(); p.loaded(); p.start(); p.start(); p.stop(); p.stop(); await p.ad(() => log.push('mute')); p.start(); };
let log = [];
const rec = name => () => { log.push(name); };
const order = ['loaded', 'start', 'stop', 'ad', 'mute', 'start'];

(async () => {
  await round(load({ PokiSDK: {
    init: async () => {}, gameLoadingFinished: rec('loaded'), gameplayStart: rec('start'), gameplayStop: rec('stop'),
    commercialBreak: async cb => { log.push('ad'); cb(); },
  } }));
  assert.deepEqual(log, order);

  log = [];
  const fake = ad => ({ CrazyGames: { SDK: {
    environment: 'crazygames', init: async () => {}, ad: { requestAd: ad },
    game: { settings: { muteAudio: true }, addSettingsChangeListener() {}, loadingStop: rec('loaded'), gameplayStart: rec('start'), gameplayStop: rec('stop') },
    data: { getItem() { throw new Error('dataModuleDisabled'); }, setItem() { throw new Error('dataModuleDisabled'); } },
  } } });
  const cg = load(fake((type, cb) => { log.push('ad'); cb.adStarted(); cb.adFinished(); }));
  await round(cg);
  assert.deepEqual(log, order);
  assert.equal(cg.muted, true);
  cg.set('k', '5');
  assert.equal(cg.get('k'), '5', 'falls back to localStorage');

  await round(load(fake((type, cb) => cb.adError({ code: 'adblock' }))));
  await round(load({}));
  console.log('ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
