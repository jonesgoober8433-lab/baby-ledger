import test from 'node:test';
import assert from 'node:assert/strict';
import {paintOnline, setOff} from '../assets/dom.js';

const control = online => ({dataset: online ? {online: ''} : {}, disabled: false});

test('離線時停用要網路的按鈕；網路回來恢復，本來就停用的維持停用', () => {
  const submit = control(true), other = control(false);
  paintOnline(submit, false);
  assert.equal(submit.disabled, true);
  paintOnline(submit, true);
  assert.equal(submit.disabled, false);
  setOff(submit, true, true);          // 送出中
  assert.equal(submit.disabled, true);
  paintOnline(submit, true);           // 送出中網路回來，不能被打開
  assert.equal(submit.disabled, true);
  setOff(submit, false, true);
  assert.equal(submit.disabled, false);
  setOff(other, true, true);           // 不需要網路的：只看 off
  assert.equal(other.disabled, true);
});
