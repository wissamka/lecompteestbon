import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnalytics, productionAnalyticsEnabled } from '../src/analytics.js';
const context = { grade: 3, mode: 'practice', language: 'fr' };
function harness() {
  let time = 100000;
  const entries = new Map(), sent = [];
  const options = {
    enabled: true, now: () => time,
    storage: { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) },
    send: path => sent.push(path),
  };
  return { options, sent, entries, advance: ms => time += ms };
}
const names = sent => sent.map(path => path.split('/')[2]);
test('one gameplay session and one content session per grade and mode, not per action', () => {
  const h = harness(), a = createAnalytics(h.options);
  a.activity(context, ['puzzle_start']);
  a.activity(context);
  a.activity(context, ['puzzle_solve_independent']);
  a.activity({ ...context, grade: 4, language: 'en' }, ['puzzle_start', 'hint_request']);
  a.activity({ ...context, mode: 'timed' });
  a.activity(context);
  assert.deepEqual(names(h.sent), ['session_start','content_session','puzzle_start','puzzle_solve_independent','content_session','puzzle_start','hint_request','content_session']);
  assert.equal(h.sent[4], '/_analytics/content_session/4/practice/en');
});
test('session survives a reload in the same tab and expires after 30 minutes of inactivity', () => {
  const h = harness();
  const a = createAnalytics(h.options);
  a.activity(context);
  h.advance(29 * 60 * 1000);
  const b = createAnalytics(h.options);
  b.activity(context);
  assert.deepEqual(names(h.sent), ['session_start', 'content_session']);
  h.advance(30 * 60 * 1000);
  b.activity(context);
  assert.deepEqual(names(h.sent), ['session_start', 'content_session','session_start','content_session']);
  const stored = JSON.parse([...h.entries.values()][0]);
  assert.deepEqual(Object.keys(stored).sort(), ['lastActivity', 'seen']);
});
test('disabled analytics and invalid inputs never send data', () => {
  const h = harness();
  createAnalytics({ ...h.options, enabled: false }).activity(context, ['puzzle_start']);
  const a = createAnalytics(h.options);
  a.activity({ ...context, grade: 'student@example.com' }, ['puzzle_start']);
  a.activity({ ...context, language: 'xx' });
  assert.deepEqual(h.sent, []);
  a.activity(context, ['puzzle_start', 'name=Alice', 'session_start']);
  assert.deepEqual(names(h.sent), ['session_start','content_session','puzzle_start']);
});
test('storage and transport failures do not break the game', () => {
  const a = createAnalytics({ enabled: true, now: () => 1,
    storage: { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } },
    send() { throw Error('offline'); }
  });
  assert.doesNotThrow(() => a.activity(context, ['puzzle_start']));
});
test('only production HTTPS, and respect opt-outs', () => {
  const valid = { protocol: 'https:', hostname: 'lecompteestbon.wissamkazan.ai' };
  assert.equal(productionAnalyticsEnabled(valid, {}), true);
  assert.equal(productionAnalyticsEnabled({ ...valid, hostname: 'localhost' }, {}), false);
  assert.equal(productionAnalyticsEnabled({ ...valid, protocol: 'http:' }, {}), false);
  assert.equal(productionAnalyticsEnabled(valid, { globalPrivacyControl: true }), false);
  assert.equal(productionAnalyticsEnabled(valid, { doNotTrack: '1' }), false);
});
