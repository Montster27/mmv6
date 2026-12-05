/*
 * MMV mini-game bridge (protocol v1).
 *
 * Loaded by every embedded (Pillowfort-exported) game after its own bundle.
 * It reads the game's `window.game` handle (state + pause), applies the
 * win/lose rules MMV sends in `mmv:init`, and reports one `mmv:result` back to
 * the parent frame. The game's own code is never modified.
 *
 * Messages (all carry `v: 1`):
 *   frame  → parent  { type: 'mmv:ready' }                      (repeated until init arrives)
 *   parent → frame   { type: 'mmv:init', rules }                 (see Rules below)
 *   frame  → parent  { type: 'mmv:attempt', attempt, attemptsLeft }
 *   frame  → parent  { type: 'mmv:result', won, score }          (exactly once)
 *
 * Rules:
 *   metric        state field compared to target (e.g. 'score', 'stars')
 *   metricLabel   text shown in the HUD chip (e.g. 'SCORE', 'STARS')
 *   target        number the metric must reach
 *   winWhen       'reach'  → win the moment metric >= target while playing
 *                 'finish' → judged when the game enters its 'gameover' screen
 *   failOn        'gameover' → entering 'gameover' is a failed attempt
 *                 <field>    → any increase of state[field] is a failed attempt
 *   timeLimitSec  seconds of active play; running out of time is a loss
 *   attempts      failed attempts allowed before the round is lost
 *
 * Opened directly (no parent / no init) the game simply plays as normal.
 */
(function () {
  'use strict';

  var V = 1;
  var parentWin = window.parent !== window ? window.parent : null;
  var rules = null;
  var done = false;
  var attemptsUsed = 0;
  var playSec = 0;
  var prev = null;
  var lastTs = 0;
  var readyTimer = 0;
  var chip = null;

  function post(msg) {
    if (!parentWin) return;
    msg.v = V;
    parentWin.postMessage(msg, window.location.origin);
  }

  function num(x) {
    return typeof x === 'number' && isFinite(x) ? x : 0;
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function fmtMetric(x) {
    return Math.round(x) === x ? String(x) : x.toFixed(1);
  }

  function ensureChip() {
    if (chip) return chip;
    chip = document.createElement('div');
    chip.setAttribute('aria-live', 'polite');
    chip.style.cssText = [
      'position:fixed', 'left:50%', 'bottom:10px', 'transform:translateX(-50%)',
      'z-index:2147483647', 'pointer-events:none',
      'font:600 12px/1.2 "Courier New",monospace', 'letter-spacing:0.12em',
      'color:#33ff33', 'background:rgba(0,0,0,0.78)',
      'border:1px solid #33ff33', 'padding:5px 10px', 'white-space:nowrap',
      'text-shadow:0 0 6px rgba(51,255,51,0.6)',
    ].join(';');
    document.body.appendChild(chip);
    return chip;
  }

  function renderChip(state, finalText) {
    if (!rules) return;
    var el = ensureChip();
    if (finalText) {
      el.textContent = finalText;
      return;
    }
    var left = Math.max(0, rules.attempts - attemptsUsed);
    el.textContent =
      'TARGET ' + rules.metricLabel + ' ' + fmtMetric(rules.target) +
      '  ·  ' + fmtTime(rules.timeLimitSec - playSec) +
      '  ·  TRIES ' + left;
  }

  function finish(won, state) {
    if (done) return;
    done = true;
    try {
      if (window.game && typeof window.game.pause === 'function') window.game.pause();
    } catch {
      /* game may not support pausing in this screen */
    }
    renderChip(state, won ? '>> TARGET MET <<' : '>> SIGNAL LOST <<');
    post({ type: 'mmv:result', won: won, score: Math.round(num(state && state.score)) });
  }

  function failAttempt(state) {
    attemptsUsed += 1;
    var left = Math.max(0, rules.attempts - attemptsUsed);
    post({ type: 'mmv:attempt', attempt: attemptsUsed, attemptsLeft: left });
    if (left <= 0) finish(false, state);
  }

  function metricOf(state) {
    return num(state[rules.metric]);
  }

  function tick(ts) {
    if (done) return;
    var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;

    var game = window.game;
    var state = game && game.state;
    if (rules && state) {
      var playing = state.screen === 'playing' && state.paused !== true;
      if (playing) playSec += dt;

      // Win as soon as the target is reached (reach mode).
      if (rules.winWhen === 'reach' && state.screen === 'playing' && metricOf(state) >= rules.target) {
        finish(true, state);
        return;
      }

      // Screen transition into 'gameover'.
      if (prev && prev.screen !== 'gameover' && state.screen === 'gameover') {
        if (rules.winWhen === 'finish') {
          if (metricOf(state) >= rules.target) {
            finish(true, state);
            return;
          }
          failAttempt(state);
        } else if (rules.failOn === 'gameover') {
          failAttempt(state);
        }
      }

      // Counter-based failure (e.g. an automatic routine restart).
      if (prev && rules.failOn !== 'gameover') {
        var before = num(prev[rules.failOn]);
        var now = num(state[rules.failOn]);
        if (now > before) failAttempt(state);
      }

      // Out of time is always a loss: 'reach' games have already won if the
      // target was met, and 'finish' games must complete the round to win.
      if (!done && playSec >= rules.timeLimitSec) {
        finish(false, state);
        return;
      }

      if (!done) renderChip(state);
      prev = { screen: state.screen };
      prev[rules.failOn] = state[rules.failOn];
    }
    requestAnimationFrame(tick);
  }

  function validRules(r) {
    return (
      r && typeof r === 'object' &&
      typeof r.metric === 'string' &&
      typeof r.metricLabel === 'string' &&
      typeof r.target === 'number' && isFinite(r.target) &&
      (r.winWhen === 'reach' || r.winWhen === 'finish') &&
      typeof r.failOn === 'string' &&
      typeof r.timeLimitSec === 'number' && r.timeLimitSec > 0 &&
      typeof r.attempts === 'number' && r.attempts >= 1
    );
  }

  window.addEventListener('message', function (event) {
    if (!parentWin || event.source !== parentWin) return;
    if (event.origin !== window.location.origin) return;
    var data = event.data;
    if (!data || data.v !== V || data.type !== 'mmv:init' || rules) return;
    if (!validRules(data.rules)) return;
    rules = data.rules;
    window.clearInterval(readyTimer);
    requestAnimationFrame(tick);
  });

  // Announce readiness once the game's handle exists; repeat until init arrives
  // so a parent that attached its listener late still hears it.
  readyTimer = window.setInterval(function () {
    if (rules) {
      window.clearInterval(readyTimer);
      return;
    }
    if (window.game && window.game.state) post({ type: 'mmv:ready' });
  }, 250);
})();
