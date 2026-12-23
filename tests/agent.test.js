const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { startDemo } = require('../demo-app/server');
const { parseInstructions } = require('../src/instructions');
const { openBrowser } = require('../src/browser');
const { runTest, MAX_STEPS } = require('../src/agent');
const { connectModel } = require('../src/model');
const { explain } = require('../src/report');
const { scripted, login } = require('./scripted-model');

const read = (name) => parseInstructions(fs.readFileSync(path.join(__dirname, '..', 'instructions', name), 'utf8'));
const lockout = read('account-lockout.txt');
const wrongThreeTimes = [...login('demo', 'nope1'), ...login('demo', 'nope2'), ...login('demo', 'nope3')];
const checkLocked = { action: 'check', expectation: 1, text: 'Account locked' };

let good, buggy;
before(async () => { good = await startDemo({ port: 0, bugs: false }); buggy = await startDemo({ port: 0, bugs: true }); });
after(() => { good.stop(); buggy.stop(); });

async function run(testCase, moves, { site = good, secrets } = {}) {
  const browser = await openBrowser(site.url);
  const { model, seen } = scripted(moves);
  try { return { ...(await runTest({ test: testCase, page: browser.page, model, secrets })), seen, url: browser.page.url() }; } finally { await browser.close(); }
}

test('reads steps and expectations in order', () => {
  const t = read('login-logout.txt');
  assert.deepEqual(t.script.map((l) => l.split(':')[0]), ['DO', 'CHECK 1', 'DO', 'CHECK 2']);
});

test('refuses a test that expects nothing', () => {
  assert.throws(() => parseInstructions('Test: x\nSteps:\n- Log in'), /at least one line under "Expect:"/);
});

test('lockout passes when the site locks the account', async () => {
  const r = await run(lockout, [...wrongThreeTimes, checkLocked, { action: 'done' }]);
  assert.equal(r.verdict, 'PASS', r.reason);
  assert.equal(r.steps.filter((s) => s.action.action === 'click').length, 3);
  assert.equal(explain(r.steps[0]), 'fill "Username" with "demo"');
});

test('lockout fails when the lock is broken', async () => {
  const r = await run(lockout, [...wrongThreeTimes, checkLocked, { action: 'done' }], { site: buggy });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.checks[0].result, 'not found');
});

test('login and logout pass, and the AI never sees the password', async () => {
  const r = await run(read('login-logout.txt'), [
    ...login('demo', '{{DEMO_PASSWORD}}'),
    { action: 'check', expectation: 1, text: 'Welcome, demo' },
    { action: 'click', on: 'Log out' },
    { action: 'check', expectation: 2, text: 'You are logged out' },
    { action: 'done' },
  ], { secrets: { DEMO_PASSWORD: 'demo123' } });
  assert.equal(r.verdict, 'PASS', r.reason);
  assert.ok(!r.seen.join().includes('demo123'));
  assert.ok(!JSON.stringify(r.steps).includes('demo123'));
});

test('a secret typed into a visible field is hidden from the AI', async () => {
  const r = await run(lockout, [{ action: 'fill', on: 'Username', value: '{{TOKEN}}' }, { action: 'stuck', why: 'end' }], { secrets: { TOKEN: 's3cret-value' } });
  assert.ok(r.seen[1].includes('(value: "{{TOKEN}}")'));
  assert.ok(!r.seen.join().includes('s3cret-value'));
});

test('the AI cannot claim a pass without checking', async () => {
  const r = await run(lockout, [{ action: 'done' }]);
  assert.equal(r.verdict, 'ERROR');
  assert.match(r.reason, /CHECK 1 has not been done/);
});

test('the AI cannot keep guessing words until one matches', async () => {
  const guess = (text) => ({ action: 'check', expectation: 1, text });
  const r = await run(lockout, [guess('Account locked'), guess('is locked'), guess('Username'), { action: 'done' }]);
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.checks[0].tries, 2);
});

test('recovers from one wrong id and one unreadable answer', async () => {
  const r = await run(lockout, [{ action: 'click', id: 'e42' }, 'I will click it!', ...wrongThreeTimes, checkLocked, { action: 'done' }]);
  assert.equal(r.verdict, 'PASS', r.reason);
});

test('stops after 3 mistakes in a row', async () => {
  const r = await run(lockout, ['nonsense']);
  assert.equal(r.verdict, 'ERROR');
  assert.equal(r.steps.length, 3);
});

test('stops an endless loop', async () => {
  const r = await run(lockout, [{ action: 'fill', on: 'Username', value: 'a' }]);
  assert.equal(r.verdict, 'ERROR');
  assert.equal(r.steps.length, MAX_STEPS);
});

test('stays on the site under test', async () => {
  let visits = 0;
  const other = http.createServer((q, s) => { visits++; s.end('other site'); }).listen(0, '127.0.0.1');
  await new Promise((r) => other.once('listening', r));
  const start = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(`<a href="http://127.0.0.1:${other.address().port}/">Leave</a>`); }).listen(0, '127.0.0.1');
  await new Promise((r) => start.once('listening', r));
  try {
    await run(lockout, [{ action: 'click', on: 'Leave' }, { action: 'stuck', why: 'end' }], { site: { url: `http://127.0.0.1:${start.address().port}` } });
    assert.equal(visits, 0);
  } finally { other.close(); start.close(); }
});

test('explains when the AI service is missing or offline', async () => {
  assert.throws(() => connectModel({}), /Set AI_BASE_URL/);
  await assert.rejects(connectModel({ AI_BASE_URL: 'http://127.0.0.1:9', AI_MODEL: 'm' })([]), /Could not reach the AI service/);
});
