// npm run agent -- instructions/account-lockout.txt [--url http://localhost:3000] [--headed]
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const { startDemo } = require('../demo-app/server');
const { parseInstructions } = require('./instructions');
const { connectModel } = require('./model');
const { openBrowser } = require('./browser');
const { runTest } = require('./agent');
const { saveReport, explain } = require('./report');

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { url: { type: 'string' }, headed: { type: 'boolean' } } });
  if (!positionals.length) throw new Error('Say which file to run, for example: npm run agent -- instructions/account-lockout.txt');

  const tests = positionals.map((file) => parseInstructions(fs.readFileSync(file, 'utf8')));
  const model = connectModel();
  const secrets = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('SECRET_')).map(([k, v]) => [k.slice(7), v]));
  const demo = values.url ? null : await startDemo();
  let allPassed = true;
  try {
    for (const test of tests) {
      console.log(`\n${test.name}`);
      const browser = await openBrowser(values.url || demo.url, { headed: values.headed });
      try {
        const result = await runTest({ test, page: browser.page, model, secrets, onStep: (s, n) => console.log(`  ${n}. ${explain(s)} -> ${s.result}`) });
        console.log(`${result.verdict}${result.reason ? `: ${result.reason}` : ''}`);
        console.log(`Report: ${await saveReport(result, browser.page)}`);
        if (result.verdict !== 'PASS') allPassed = false;
      } finally { await browser.close(); }
    }
  } finally { demo?.stop(); }
  process.exitCode = allPassed ? 0 : 1;
}

main().catch((err) => { console.error(`ERROR: ${err.message}`); process.exitCode = 1; });
