import test from 'node:test';
import assert from 'node:assert/strict';
import {inApp, platform, externalUrl} from '../assets/env.js';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const DROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/125.0 Mobile Safari/537.36';
const UA = {
  lineIos: `${IOS} Mobile/15E148 Safari Line/14.1.0`,
  lineAndroid: `${DROID} Line/14.1.0/IAB`,
  igIos: `${IOS} Mobile/15E148 Instagram 330.0.0.0 (iPhone15,2; iOS 18_0)`,
  igAndroid: `${DROID} Instagram 330.0.0.0 Android`,
  threads: `${IOS} Mobile/15E148 Barcelona 330.0.0.0`,
  fbIos: `${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/460.0.0;]`,
  fbAndroid: `${DROID} [FB_IAB/FB4A;FBAV/460.0.0;]`,
  safari: `${IOS} Version/18.0 Mobile/15E148 Safari/604.1`,
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
};
const URL_ = 'https://example.github.io/baby-ledger/';

test('inApp 認得 LINE、IG（含 Threads）、FB，一般瀏覽器是 null', () => {
  assert.equal(inApp(UA.lineIos), 'line');
  assert.equal(inApp(UA.lineAndroid), 'line');
  assert.equal(inApp(UA.igIos), 'instagram');
  assert.equal(inApp(UA.igAndroid), 'instagram');
  assert.equal(inApp(UA.threads), 'instagram');
  assert.equal(inApp(UA.fbIos), 'facebook');
  assert.equal(inApp(UA.fbAndroid), 'facebook');
  for (const ua of [UA.safari, UA.chromeAndroid, UA.mac, '']) assert.equal(inApp(ua), null);
});

test('platform 分 ios / android / desktop', () => {
  assert.equal(platform(UA.safari), 'ios');
  assert.equal(platform(UA.igAndroid), 'android');
  assert.equal(platform(UA.chromeAndroid), 'android');
  assert.equal(platform(UA.mac), 'desktop');
});

test('LINE：網址帶 openExternalBrowser=1，原有參數與子路徑保留', () => {
  assert.equal(externalUrl(URL_, UA.lineIos), `${URL_}?openExternalBrowser=1`);
  assert.equal(externalUrl(`${URL_}?a=2&openExternalBrowser=1`, UA.lineAndroid), `${URL_}?a=2&openExternalBrowser=1`);
});

test('Android 內建瀏覽器：intent:// 指定 Chrome', () => {
  assert.equal(externalUrl(`${URL_}?a=2#x`, UA.igAndroid),
    'intent://example.github.io/baby-ledger/?a=2#Intent;scheme=https;package=com.android.chrome;end');
  assert.match(externalUrl(URL_, UA.fbAndroid), /^intent:\/\/.*package=com\.android\.chrome/);
});

test('iOS 內建瀏覽器：x-safari-https://', () => {
  assert.equal(externalUrl(URL_, UA.igIos), 'x-safari-https://example.github.io/baby-ledger/');
  assert.equal(externalUrl(URL_, UA.fbIos), 'x-safari-https://example.github.io/baby-ledger/');
});

test('一般瀏覽器不需要跳出', () => {
  for (const ua of [UA.safari, UA.chromeAndroid, UA.mac]) assert.equal(externalUrl(URL_, ua), null);
});
