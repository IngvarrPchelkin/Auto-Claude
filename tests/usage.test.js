'use strict';
const test = require('node:test');
const assert = require('node:assert');
const U = require('../extension/usage.js');

const H = 3600000;
const t0 = 1000 * H;

test('оценка токенов: латиница, кириллица, пустая строка', () => {
  assert.equal(U.estimateTokens(''), 0);
  assert.ok(U.estimateTokens('hello world') >= 2 && U.estimateTokens('hello world') <= 4);
  assert.ok(U.estimateTokens('привет мир') > U.estimateTokens('hello wor'));
});
test('первое сообщение открывает окно на 5 часов', () => {
  const s = U.registerMessage(U.emptyState(), { now: t0, tokens: 100 });
  assert.equal(s.end, t0 + 5 * H);
  assert.equal(s.messages, 1);
  assert.equal(s.tokens, 100);
});
test('сообщения внутри окна суммируются, после конца окна начинается новое', () => {
  let s = U.registerMessage(U.emptyState(), { now: t0, tokens: 100 });
  s = U.registerMessage(s, { now: t0 + H, tokens: 50 });
  assert.equal(s.messages, 2);
  assert.equal(s.tokens, 150);
  s = U.registerMessage(s, { now: t0 + 6 * H, tokens: 10 });
  assert.equal(s.messages, 1);
  assert.equal(s.start, t0 + 6 * H);
});
test('срабатывание лимита запоминает размер и уточняет сброс', () => {
  let s = U.registerMessage(U.emptyState(), { now: t0, tokens: 1000 });
  s = U.registerMessage(s, { now: t0 + H, tokens: 2000 });
  s = U.applyLimit(s, t0 + 4 * H, t0 + 2 * H);
  assert.deepEqual(s.limit, { messages: 2, tokens: 3000 });
  assert.equal(s.end, t0 + 4 * H);
  assert.equal(s.hit, true);
  const st = U.status(s, t0 + 3 * H);
  assert.equal(st.pct, 1);
  assert.equal(st.remainingMs, H);
});
test('повторное применение того же лимита ничего не меняет', () => {
  let s = U.registerMessage(U.emptyState(), { now: t0, tokens: 1000 });
  s = U.applyLimit(s, t0 + 4 * H, t0 + H);
  const again = U.applyLimit(s, t0 + 4 * H, t0 + 2 * H);
  assert.deepEqual(again.limit, s.limit);
});
test('ручной лимит не перезаписывается замером, проценты считаются', () => {
  let s = U.setLimit(U.emptyState(), { messages: 10, tokens: 0 });
  s = U.registerMessage(s, { now: t0, tokens: 500 });
  s = U.registerMessage(s, { now: t0, tokens: 500 });
  assert.equal(U.status(s, t0).pct, 0.2);
  s = U.applyLimit(s, t0 + 3 * H, t0 + H);
  assert.deepEqual(s.limit, { messages: 10, tokens: 0 });
});
test('лимит при неактивном окне создаёт окно до времени сброса без замера', () => {
  const s = U.applyLimit(U.emptyState(), t0 + 2 * H, t0);
  assert.equal(s.end, t0 + 2 * H);
  assert.equal(s.limit, null);
  assert.equal(U.status(s, t0).hit, true);
});
test('сброс окна сохраняет лимит; без лимита процентов нет', () => {
  let s = U.registerMessage(U.emptyState(), { now: t0, tokens: 100 });
  assert.equal(U.status(s, t0).pct, null);
  s = U.resetWindow(U.setLimit(s, { messages: 5, tokens: 0 }));
  assert.equal(s.messages, 0);
  assert.deepEqual(s.limit, { messages: 5, tokens: 0 });
});
test('форматирование', () => {
  assert.equal(U.fmtTokens(950), '950');
  assert.equal(U.fmtTokens(12400), '12.4k');
  assert.equal(U.fmtTokens(250000), '250k');
  assert.equal(U.fmtDuration(3 * H + 12 * 60000), '3:12');
  assert.equal(U.chatLevel(10000), 'ok');
  assert.equal(U.chatLevel(40000), 'warn');
  assert.equal(U.chatLevel(90000), 'bad');
});
