// One interface over the CrazyGames SDK, the Poki SDK, or neither (local play).
const Portal = (() => {
  let cg = null, poki = null, running = false;
  const attempt = fn => { try { return fn(); } catch (e) { return undefined; } };
  const local = {
    getItem: k => attempt(() => localStorage.getItem(k)) ?? null,
    setItem: (k, v) => attempt(() => localStorage.setItem(k, v)),
  };
  const api = {
    muted: false,
    onMute() {},
    async init() {
      const limit = new Promise(r => setTimeout(r, 8000));
      if (window.CrazyGames) {
        const sdk = window.CrazyGames.SDK;
        const ok = await Promise.race([sdk.init().then(() => sdk.environment !== 'disabled', () => false), limit]);
        if (!ok) return;
        cg = sdk;
        const apply = s => { api.muted = !!(s && s.muteAudio); api.onMute(); };
        attempt(() => { apply(cg.game.settings); cg.game.addSettingsChangeListener(apply); });
      } else if (window.PokiSDK) {
        const ok = await Promise.race([PokiSDK.init().then(() => true, () => false), limit]);
        if (ok) poki = PokiSDK;
      }
    },
    loaded() { attempt(() => cg && cg.game.loadingStop()); attempt(() => poki && poki.gameLoadingFinished()); },
    start() {
      if (running) return;
      running = true;
      attempt(() => cg && cg.game.gameplayStart()); attempt(() => poki && poki.gameplayStart());
    },
    stop() {
      if (!running) return;
      running = false;
      attempt(() => cg && cg.game.gameplayStop()); attempt(() => poki && poki.gameplayStop());
    },
    // Resolves when play may go on, whether or not an ad was shown.
    ad(onStart) {
      if (poki) return Promise.resolve(attempt(() => poki.commercialBreak(onStart))).catch(() => {});
      if (cg) return new Promise(done => {
        try { cg.ad.requestAd('midgame', { adStarted: onStart, adFinished: done, adError: done }); } catch (e) { done(); }
      });
      return Promise.resolve();
    },
    // CrazyGames' data module throws unless "Progress Save" is ticked at submission.
    get: k => (cg && attempt(() => cg.data.getItem(k))) ?? local.getItem(k),
    set(k, v) { attempt(() => cg && cg.data.setItem(k, v)); local.setItem(k, v); },
  };
  return api;
})();
