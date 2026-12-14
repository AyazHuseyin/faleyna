const http = require('http');
const server = http.createServer((request, response) => {
  if (request.method !== 'POST' || request.headers['x-faleyna-internal'] !== 'test-only-secret') {
    response.writeHead(401).end();
    return;
  }
  let body = '';
  request.on('data', chunk => { body += chunk; });
  request.on('end', () => {
    const { question } = JSON.parse(body);
    if (question === 'TEST_FAIL') { response.writeHead(503).end(); return; }
    if (question === 'TEST_REJECT') {
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ answer: 'KAPSAM_DISI', guidance: 'Bu konuda yardımcı olamıyorum.' }));
      return;
    }
    const result = question
      ? { answer: 'Evet', guidance: 'İş görüşmen için sakin ve hazırlıklı bir adım atabilirsin.' }
      : { answer: 'Niyet', guidance: 'Bugün kendine küçük bir iyilik yapmaya niyet et.' };
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
  });
});
server.listen(Number(process.argv[2]), '127.0.0.1');
