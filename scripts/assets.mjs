import { readFile } from 'node:fs/promises';

export async function loadAssets() {
  const files = ['index.html', 'app.mjs', 'realtime.mjs', 'style.css', 'lessons.json', 'tutor.txt'];
  return Object.fromEntries(await Promise.all(files.map(async (name) => [
    name === 'index.html' ? '/' : '/' + name,
    await readFile(new URL('../src/' + name, import.meta.url), 'utf8'),
  ])));
}
