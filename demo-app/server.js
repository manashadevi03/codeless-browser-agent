// A small login page to practise on. DEMO_BUGS=on breaks the account lock on purpose.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

function startDemo({ port = 4180, bugs = process.env.DEMO_BUGS === 'on' } = {}) {
  const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('__BUGS__', String(bugs));
  const server = http.createServer((req, res) => {
    if (req.url !== '/') return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() }));
  });
}

module.exports = { startDemo };
if (require.main === module) startDemo().then(({ url }) => console.log(`Demo page on ${url}`));
