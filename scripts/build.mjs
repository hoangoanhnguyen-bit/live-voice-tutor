import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { loadAssets } from './assets.mjs';

const root = new URL('../', import.meta.url);
const [source, assets, manifest] = await Promise.all([
  readFile(new URL('src/worker.mjs', root), 'utf8'),
  loadAssets(),
  readFile(new URL('.openai/hosting.json', root), 'utf8'),
]);
const code = source + '\nexport default createWorker(' + JSON.stringify(assets) + ');\n';
const artifact = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
if (typeof artifact.default?.fetch !== 'function' || !JSON.parse(manifest).project_id) {
  throw new Error('Invalid Sites build');
}
await Promise.all(['dist/server/', 'dist/.openai/'].map((path) => mkdir(new URL(path, root), { recursive: true })));
await Promise.all([
  writeFile(new URL('dist/server/index.js', root), code),
  writeFile(new URL('dist/.openai/hosting.json', root), manifest),
]);
