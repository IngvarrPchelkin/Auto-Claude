/* Чистые функции без DOM и browser API: режим [ ] и разбор времени сброса. */
(function (root) {
  'use strict';
  const AUTONOMY =
    'Работай автономно: не задавай мне уточняющих вопросов и не жди подтверждений. ' +
    'Если данных не хватает, выбери разумный вариант, перечисли допущения в конце и доведи задачу до результата.';

  /* [текст] -> инструкция + текст */
  function prepare(text, always) {
    const t = String(text).trim();
    const boxed = t.length > 2 && t.startsWith('[') && t.endsWith(']');
    const body = boxed ? t.slice(1, -1).trim() : t;
    return boxed || always ? AUTONOMY + '\n\n' + body : body;
  }

  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  /* Возвращает timestamp сброса или null. */
  function parseReset(raw, now = Date.now()) {
    const s = String(raw).replace(/\s+/g, ' ').replace(/\b([ap])\.m\./gi, '$1m');
    const key = /(resets?|returns?|until|available again|сбросится|сброс)/i.exec(s);
    if (!key) return null;
    const tail = s.slice(key.index + key[0].length, key.index + key[0].length + 80);

    const rel = /^\s*in\s+(?:(\d+)\s*(?:h|hr|hrs|hours?)\b)?\s*(?:and\s+)?(?:(\d+)\s*(?:m|min|mins|minutes?)\b)?/i.exec(tail);
    if (rel && (rel[1] || rel[2])) return now + ((+rel[1] || 0) * 60 + (+rel[2] || 0)) * 60000;

    const m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i.exec(tail);
    if (!m) return null;
    let h, min;
    if (m[3]) {
      h = +m[1]; min = +(m[2] || 0);
      if (h < 1 || h > 12 || min > 59) return null;
      h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
    } else {
      h = +m[4]; min = +m[5];
    }
    const d = new Date(now);
    d.setHours(h, min, 0, 0);
    const day = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i.exec(tail);
    if (day) {
      d.setDate(d.getDate() + ((DAYS.indexOf(day[1].toLowerCase()) - d.getDay() + 7) % 7));
      if (d.getTime() <= now) d.setDate(d.getDate() + 7);
    } else {
      if (d.getTime() <= now) d.setDate(d.getDate() + 1);
      // Сессионное окно короткое: время «через 12+ часов» означает устаревшее сообщение.
      if (d.getTime() - now > 12 * 3600000) return null;
    }
    return d.getTime();
  }

  const api = { prepare, parseReset, AUTONOMY };
  root.CDS = Object.assign(root.CDS || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
