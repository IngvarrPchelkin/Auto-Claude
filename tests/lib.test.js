'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../extension/lib.js');

const now = new Date(2026, 11, 17, 20, 40).getTime();
const at = (d, h, m) => new Date(2026, 11, d, h, m).getTime();

test('время сброса: 12-часовой формат, переход через полночь', () => {
  assert.equal(C.parseReset('5-hour limit reached - resets 3:40 AM', now), at(18, 3, 40));
  assert.equal(C.parseReset('Your free messages return at 11pm', now), at(17, 23, 0));
});
test('время сброса: 24-часовой формат', () => {
  assert.equal(C.parseReset('limit reached, resets 03:40', now), at(18, 3, 40));
});
test('время сброса: относительное', () => {
  assert.equal(C.parseReset('resets in 2 hr 5 min', now), now + 125 * 60000);
});
test('время сброса: недельный лимит с днём недели', () => {
  assert.equal(C.parseReset("You've reached your weekly limit. It resets Mon at 9:00 AM", now), at(21, 9, 0));
});
test('время сброса: устаревшее и посторонний текст дают null', () => {
  assert.equal(C.parseReset('resets 8pm', now), null);
  assert.equal(C.parseReset('hello', now), null);
});
test('режим без вопросов', () => {
  assert.equal(C.prepare('[сделай]'), C.AUTONOMY + '\n\nсделай');
  assert.equal(C.prepare(' привет '), 'привет');
  assert.equal(C.prepare('привет', true), C.AUTONOMY + '\n\nпривет');
});
