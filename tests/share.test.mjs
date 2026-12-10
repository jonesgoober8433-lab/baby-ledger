import test from 'node:test';
import assert from 'node:assert/strict';
import {shareApp} from '../assets/share.js';

const data = {title: '寶寶記帳城', text: '介紹', url: 'https://example.test/app/'};

test('手機支援分享就叫出分享選單', async () => {
  let sent;
  assert.equal(await shareApp({share: async d => { sent = d; }}, data), 'shared');
  assert.deepEqual(sent, data);
});

test('自己按取消：什麼都不做', async () => {
  const abort = Object.assign(new Error('x'), {name: 'AbortError'});
  assert.equal(await shareApp({share: async () => { throw abort; }}, data), 'cancelled');
});

test('不支援分享就複製介紹和網址', async () => {
  let copied;
  assert.equal(await shareApp({clipboard: {writeText: async t => { copied = t; }}}, data), 'copied');
  assert.equal(copied, '介紹\nhttps://example.test/app/');
});

test('分享失敗也退回複製；連複製都不行回報 failed', async () => {
  const broken = async () => { throw new Error('no'); };
  assert.equal(await shareApp({share: broken, clipboard: {writeText: async () => {}}}, data), 'copied');
  assert.equal(await shareApp({share: broken, clipboard: {writeText: broken}}, data), 'failed');
});
