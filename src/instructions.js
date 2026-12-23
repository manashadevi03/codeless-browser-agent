// Reads a plain English test file.
function parseInstructions(text) {
  const test = { name: '', script: [], expectations: [] };
  let section = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const name = line.match(/^test:\s*(.+)$/i);
    if (name) { test.name = name[1]; continue; }
    const heading = line.match(/^(steps|expect):$/i);
    if (heading) { section = heading[1].toLowerCase(); continue; }
    const item = line.replace(/^([-*]|\d+[.)])\s+/, '');
    if (section === 'steps') test.script.push(`DO: ${item}`);
    else if (section === 'expect') {
      test.expectations.push(item);
      test.script.push(`CHECK ${test.expectations.length}: ${item}`);
    } else throw new Error(`Put this line under "Steps:" or "Expect:": ${line}`);
  }
  if (!test.name) throw new Error('The file needs a "Test:" line with a name.');
  if (!test.expectations.length) throw new Error('The file needs at least one line under "Expect:". Without it, nothing is tested.');
  return test;
}

module.exports = { parseInstructions };
