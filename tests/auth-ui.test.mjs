import test from 'node:test';
import assert from 'node:assert/strict';
import {emailFix, passwordProblem, watchAway, RELOCK_MS} from '../assets/auth-ui.js';

test('Email 常見打錯字：給建議寫法，其他一律不吵', () => {
  assert.deepEqual(['a@gmial.com', 'a@gamil.com', ' A@Yaho.com.tw ', 'a@hotmial.com'].map(emailFix),
    ['a@gmail.com', 'a@gmail.com', 'a@yahoo.com.tw', 'a@hotmail.com']);
  for (const ok of ['', 'gmial', 'gmial@x.tw', 'a@gmail.com', 'a@yahoo.com.tw', 'a@gmialx.com', 'a@@gmial.com']) {
    assert.equal(emailFix(ok), null, ok);
  }
});

test('密碼兩次要一樣', () => {
  assert.equal(passwordProblem('secret1', 'secret1'), '');
  assert.equal(passwordProblem('secret1', 'Secret1'), '兩次密碼不一樣');
  assert.equal(passwordProblem('secret1', 'secret1 '), '兩次密碼不一樣');
});

test('切到背景超過 1 分鐘再回來才重新上鎖；短暫切走不打斷', () => {
  assert.equal(RELOCK_MS, 60 * 1000);
  const doc = new EventTarget();
  doc.hidden = false;
  let clock = 0, locks = 0;
  watchAway(doc, () => locks++, {now: () => clock, win: doc});
  const away = ms => {
    doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
    clock += ms;
    doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
  };
  away(30 * 1000);
  assert.equal(locks, 0);
  away(60 * 1000);
  assert.equal(locks, 0); // 剛好 1 分鐘不算超過
  away(61 * 1000);
  assert.equal(locks, 1);
  // 從瀏覽器的上一頁快取回來（pagehide → pageshow）也算
  doc.dispatchEvent(new Event('pagehide'));
  clock += 5 * 60 * 1000;
  doc.dispatchEvent(new Event('pageshow'));
  assert.equal(locks, 2);
  // 一直在前景：不會鎖
  doc.dispatchEvent(new Event('visibilitychange'));
  doc.dispatchEvent(new Event('pageshow'));
  assert.equal(locks, 2);
});
