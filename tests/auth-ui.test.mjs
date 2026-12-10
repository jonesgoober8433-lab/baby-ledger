import test from 'node:test';
import assert from 'node:assert/strict';
import {emailFix, passwordProblem} from '../assets/auth-ui.js';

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
