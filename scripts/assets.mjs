import { readFile } from 'node:fs/promises';

export async function loadAssets() {
  const files = await Promise.all(['index.html', 'app.mjs', 'realtime.mjs'].map(async (name) => [
    name === 'index.html' ? '/' : '/' + name,
    await readFile(new URL('../src/' + name, import.meta.url), 'utf8'),
  ]));
  return Object.fromEntries(files);
}
