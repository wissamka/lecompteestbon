import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';

async function exercise(page) {
  const origin = 'https://lecompteestbon.wissamkazan.ai';
  const events = [];
  const assert = (value, message) => { if (!value) throw Error(message); };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // All event requests are intercepted; nothing reaches the production server.
  await page.route(origin + '/_analytics/**', async route => {
    const request = route.request();
    assert(request.method() === 'POST', 'Counters must use POST');
    assert(request.postData() === null, 'No request body');
    assert(!new URL(request.url()).search, 'No query parameters');
    assert(!request.headers().referer || request.headers().referer === origin + '/', 'No full referrer URL');
    assert(!request.headers().cookie, 'No cookies');
    events.push(new URL(request.url()).pathname);
    await route.fulfill({ status: 204 });
  });
  await page.route('**/src/puzzles.json', async route => {
    const data = JSON.parse(readFileSync('dist/src/puzzles.json', 'utf8'));
    data[3] = [{id: 'test-42', numbers: [3,4,6,8], target: 42, minimum: 2}];
    await route.fulfill({ json: data });
  });
  await page.goto(origin + '/');
  await page.locator('#level-3').waitFor();
  assert(events.length === 0, 'Page views alone are not gameplay sessions');
  await page.locator('#lang-en').click();
  await page.locator('#level-3').click();
  const move = async (a, o, b) => {
    await page.locator('#tile-' + a).click();
    await page.locator('#op-' + o).click();
    await page.locator('#tile-' + b).click();
    await page.locator('[data-action="confirm"]').click();
  };
  await move('n0', '0', 'n1');
  await move('r0', '2', 'n2');
  await page.locator('.win').waitFor();
  await page.waitForTimeout(300);
  assert(JSON.stringify([...events].sort()) === JSON.stringify([
    '/_analytics/session_start/3/practice/en',
    '/_analytics/content_session/3/practice/en',
    '/_analytics/puzzle_start/3/practice/en',
    '/_analytics/puzzle_solve_independent/3/practice/en',
  ].sort()), 'One session, one content session, one start, one solve on first round');
  await page.reload();
  await page.locator('#level-3').waitFor();
  await page.locator('[data-action="hint"]').click();
  await page.waitForTimeout(300);
  assert(events.filter(e => e.includes('session_start')).length === 1, 'Reload does not duplicate session');
  assert(events.filter(e => e.includes('content_session')).length === 1, 'Reload does not duplicate content session');
  assert(events.includes('/_analytics/hint_request/3/practice/en'), 'Hint tracked');
  await page.locator('#mode-timed').click();
  await move('n0', '0', 'n1');
  await move('r0', '2', 'n2');
  await page.locator('.win').waitFor();
  await page.waitForTimeout(300);
  assert(events.includes('/_analytics/content_session/3/timed/en'), 'New content session in timed mode');
  assert(events.includes('/_analytics/puzzle_solve_assisted/3/timed/en'), 'Assisted solve tracked');
  assert(errors.length === 0, 'No exceptions: ' + errors.join('; '));
  return { events, errors };
}

// Run from the repository root after npm run build, with Playwright/Chromium
// installed as development tools. Intercept the entire network.
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const root = resolve('dist');
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://lecompteestbon.wissamkazan.ai') return route.abort();
    const file = resolve(root, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    if (!file.startsWith(root + '/') || !existsSync(file)) return route.fulfill({ status: 404 });
    await route.fulfill({ path: file, contentType: mime[extname(file)] ?? 'text/plain' });
  });
  console.log(await exercise(await context.newPage()));
} finally {
  await browser.close();
}
