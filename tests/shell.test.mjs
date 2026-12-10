// 離線外殼清單、manifest、圖示要跟實際檔案對得上，而且全部是相對路徑（網站放在子路徑）
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const shell = () => [...read('sw.js').toString().match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

test('外殼清單的檔案都存在，且 assets 沒有漏掉', () => {
  const list = shell();
  for (const path of list) {
    assert.ok(path.startsWith('./'), path);
    assert.ok(existsSync(new URL(path === './' ? 'index.html' : path, root)), path);
  }
  for (const name of readdirSync(new URL('assets/', root))) assert.ok(list.includes(`./assets/${name}`), name);
});

test('manifest 全部相對路徑，PNG 圖示尺寸正確', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  const size = path => { const b = read(path); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('/') && !icon.src.includes('://'));
    assert.equal(size(icon.src), icon.sizes);
  }
  assert.equal(size('icons/icon-180.png'), '180x180');
  assert.ok(manifest.icons.some(i => i.sizes === '192x192') && manifest.icons.some(i => i.sizes === '512x512'));
});

test('外殼內容有變就要改 sw.js 的 VERSION（部署時手機才會換整組備份）', () => {
  const hash = createHash('sha256');
  for (const path of shell()) if (path !== './') hash.update(path).update(read(path));
  const expected = hash.digest('hex').slice(0, 8);
  assert.equal(read('sw.js').toString().match(/const VERSION = '([^']*)'/)[1], expected,
    `請把 sw.js 的 VERSION 改成 '${expected}'`);
});

test('兩個頁面都有載入失敗的退路，且排在模組之前', () => {
  for (const page of ['index.html', 'admin.html']) {
    const html = read(page).toString();
    assert.ok(html.indexOf("getElementById('reload')") > 0, page);
    assert.ok(html.indexOf("getElementById('reload')") < html.indexOf('type="module"'), page);
  }
});
