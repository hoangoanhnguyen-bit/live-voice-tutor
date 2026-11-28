import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { loadAssets } from './assets.mjs';
import { createWorker } from '../src/worker.mjs';

const port = Number(process.env.PORT || 3000);
const origin = 'http://localhost:' + port;
createServer(async (incoming, outgoing) => {
  try {
    const init = { method: incoming.method, headers: incoming.headers };
    if (init.method !== 'GET' && init.method !== 'HEAD') {
      init.body = Readable.toWeb(incoming);
      init.duplex = 'half';
    }
    const request = new Request(origin + incoming.url, init);
    const response = await createWorker(await loadAssets()).fetch(request, process.env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(500, { 'content-type': 'text/plain' });
    outgoing.end('Local server error');
  }
}).listen(port, '127.0.0.1', () => console.log('Live Voice Tutor is ready at ' + origin));
