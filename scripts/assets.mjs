import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const sourceRoot = new URL('../src/', import.meta.url);

async function bundleBrowserModule(contents) {
  const result = await build({
    stdin: { contents, resolveDir: fileURLToPath(sourceRoot) },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['chrome120', 'safari17', 'firefox120'],
    minify: true,
    legalComments: 'inline',
    write: false,
  });
  return result.outputFiles[0].text;
}

let pinyin;
let elevenLabs;
export async function loadAssets() {
  const files = ['index.html', 'app.mjs', 'realtime.mjs', 'style.css', 'lessons.json', 'tutor.txt'];
  const assets = Object.fromEntries(await Promise.all(files.map(async (name) => [
    name === 'index.html' ? '/' : '/' + name,
    await readFile(new URL(name, sourceRoot), 'utf8'),
  ])));
  pinyin ??= bundleBrowserModule("export { pinyin } from 'pinyin-pro';");
  elevenLabs ??= bundleBrowserModule("export { elevenLabs } from './elevenlabs.mjs';");
  [assets['/pinyin.mjs'], assets['/elevenlabs.mjs']] = await Promise.all([pinyin, elevenLabs]);
  return assets;
}
