// Race-start cue controller. It animates the game's actual racer objects; it does not create or draw substitute racers.
window.PreRaceCutscene = (() => {
  const state = { active:false, paused:false, time:0, released:false, goWaiting:false, done:false };
  let racers = [], origins = [], callbacks = {};
  const RELEASE_AT = 0.52;
  const ALIGN_AT = 1.35;
  const GO_AT = 4.55;
  const END_AT = 5.2;
  const COUNTDOWN_AT = [2.55, 3.22, 3.88];
  const easeOut = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

  function start(options = {}) {
    racers = Array.from(options.racers || []);
    callbacks = options.callbacks || {};
    const centerY = racers.length ? racers.reduce((sum, r) => sum + r.y, 0) / racers.length : 0;
    origins = racers.map((r, index) => ({ racer:r, x:r.x, y:r.y, centerY, index }));
    Object.assign(state, { active:true, paused:false, time:0, released:false, goWaiting:false, done:false });
    document.body.classList.add('pre-race');
    callbacks.onStart?.(racers);
  }

  function update(dt) {
    if (!state.active || state.paused || state.done) return state.time;
    const previous = state.time;
    state.time = Math.min(END_AT, state.time + Math.min(Math.max(dt, 0), 0.05));
    const t = state.time;

    // Squeeze the real line of racers toward its center, then release them into the canal.
    if (t < RELEASE_AT) {
      const squeeze = easeOut(t / RELEASE_AT);
      for (const o of origins) {
        o.racer.x = o.x - 2 * squeeze;
        o.racer.y = o.centerY + (o.y - o.centerY) * (1 - 0.3 * squeeze);
        o.racer.tx = o.racer.x; o.racer.ty = o.racer.y;
      }
    } else if (t < ALIGN_AT) {
      const release = easeOut((t - RELEASE_AT) / (ALIGN_AT - RELEASE_AT));
      for (const o of origins) {
        o.racer.x = o.x + 72 * release;
        o.racer.y = o.centerY + (o.y - o.centerY) * (0.7 + 0.3 * release);
        o.racer.tx = o.racer.x; o.racer.ty = o.racer.y;
      }
    } else if (!state.released) {
      for (const o of origins) {
        o.racer.x = o.x + 72;
        o.racer.y = o.y;
        o.racer.tx = o.racer.x; o.racer.ty = o.racer.y;
      }
    }

    if (previous < RELEASE_AT && t >= RELEASE_AT) {
      state.released = true;
      callbacks.onRelease?.(racers);
    }
    COUNTDOWN_AT.forEach((at, index) => {
      if (previous < at && t >= at) callbacks.onCountdown?.(index + 1);
    });
    if (previous < GO_AT && t >= GO_AT) {
      state.goWaiting = true;
      if (callbacks.onGo?.() === false) {
        state.time = GO_AT;
        state.paused = true;
        return state.time;
      }
      state.goWaiting = false;
    }
    if (state.time >= END_AT) state.done = true;
    return state.time;
  }

  function resume() {
    if (!state.active) return;
    const wasPaused = state.paused;
    state.paused = false;
    state.goWaiting = false;
    // The host's race-go is authoritative; re-run the local handoff callback next frame.
    state.time = wasPaused ? GO_AT - 0.001 : Math.max(state.time, GO_AT - 0.001);
  }

  function stop() {
    document.body.classList.remove('pre-race');
    Object.assign(state, { active:false, paused:false, done:false, goWaiting:false });
    racers = [];
    origins = [];
    callbacks = {};
  }

  return { start, update, resume, stop, isDone:() => state.done, isActive:() => state.active };
})();
