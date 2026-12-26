// Anonymous first-party gameplay counters. Session state stays on this tab;
// no client identifier, user input, URL, referrer, puzzle digits or answers are sent.
const KEY = 'lceb:analytics-session-v1';
const IDLE = 30 * 60 * 1000;
const EVENTS = new Set(['puzzle_start', 'puzzle_solve_independent', 'puzzle_solve_assisted', 'hint_request']);
const GRADES = [3, 4, 5, 6];
const MODES = ['practice', 'timed'];
const LANGUAGES = ['fr', 'en'];
const CONTENT = GRADES.flatMap(g => MODES.map(m => g + ':' + m));

export function productionAnalyticsEnabled(location, navigator) {
  return location.protocol === 'https:' && location.hostname === 'lecompteestbon.wissamkazan.ai'
    && navigator.globalPrivacyControl !== true && !['1', 'yes'].includes(navigator.doNotTrack);
}

export function createAnalytics({ enabled, storage, now = Date.now, send }) {
  let lastActivity = null, seen = new Set();
  if (enabled) {
    try {
      const state = JSON.parse(storage?.getItem(KEY));
      if (Number.isFinite(state?.lastActivity)) lastActivity = state.lastActivity;
      if (Array.isArray(state?.seen)) seen = new Set(state.seen.filter(key => CONTENT.includes(key)));
    } catch {}
  }
  function emit(event, { grade, mode, language }) {
    // Constrained values only, with no query parameters or body.
    try { Promise.resolve(send('/_analytics/' + event + '/' + grade + '/' + mode + '/' + language)).catch(() => {}); } catch {}
  }
  return {
    activity(context, events = []) {
      if (!enabled || !GRADES.includes(context?.grade) || !MODES.includes(context.mode) || !LANGUAGES.includes(context.language)) return;
      const t = now();
      if (lastActivity === null || t < lastActivity || t - lastActivity >= IDLE) {
        seen.clear();
        emit('session_start', context);
      }
      lastActivity = t;
      const key = context.grade + ':' + context.mode;
      if (!seen.has(key)) {
        seen.add(key);
        emit('content_session', context);
      }
      try { storage?.setItem(KEY, JSON.stringify({ lastActivity, seen: [...seen] })); } catch {}
      for (const event of events) if (EVENTS.has(event)) emit(event, context);
    },
  };
}

export function browserAnalytics() {
  const enabled = productionAnalyticsEnabled(window.location, window.navigator);
  let storage;
  if (enabled) { try { storage = window.sessionStorage; } catch {} }
  return createAnalytics({
    enabled, storage,
    send: path => fetch(path, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'strict-origin', referrer: '',
      cache: 'no-store', keepalive: true,
    }),
  });
}
