const fs = require('node:fs');
const path = require('node:path');

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');

function explain({ action: move, control }) {
  const { action, value, id, text, expectation } = move;
  const target = control ? `"${control}"` : id || '';
  if (action === 'fill') return `fill ${target} with "${value}"`;
  if (action === 'check') return `check ${expectation}: look for "${text}"`;
  return `${action} ${target} ${value ? `"${value}"` : ''}`.trim();
}

async function saveReport(result, page, dir = 'reports') {
  const file = result.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'test';
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${file}.png`) }).catch(() => {});
  const md = [
    `# ${result.verdict}: ${result.name}`, '',
    ...(result.reason ? [result.reason, ''] : []),
    '## Expectations', '', '| Expected | Result | Words looked for | Tries |', '| --- | --- | --- | --- |',
    ...result.checks.map((c) => `| ${cell(c.expectation)} | ${c.result} | ${cell(c.evidence)} | ${c.tries} |`), '',
    'Read the "Words looked for" column. If those words do not prove the expectation, do not trust the result.', '',
    '## What the agent did', '', '| # | Action | Why | Result |', '| --- | --- | --- | --- |',
    ...result.steps.map((s, i) => `| ${i + 1} | ${cell(explain(s))} | ${cell(s.action.why)} | ${cell(s.result)} |`), '',
    `![The page at the end](${file}.png)`, '',
  ].join('\n');
  const out = path.join(dir, `${file}.md`);
  fs.writeFileSync(out, md);
  return out;
}

module.exports = { saveReport, explain };
