/* Учёт расхода: оценка токенов и окно сессии (5 часов). Чистые функции, без DOM и browser API.
 * Бесплатный тариф не публикует размер лимита, поэтому расширение запоминает, сколько
 * сообщений и токенов вы израсходовали к моменту, когда лимит сработал, и считает проценты от этого. */
(function (root) {
  'use strict';
  const WINDOW_MS = 5 * 3600000;

  /* Грубая оценка (±30%): латиница ~4 символа на токен, кириллица ~2,5, иероглифы ~1. */
  function estimateTokens(text) {
    let n = 0;
    for (const ch of String(text || '')) {
      const c = ch.codePointAt(0);
      if (/\s/.test(ch)) n += 0.04;
      else if (c < 0x250) n += 0.25;
      else if (c >= 0x400 && c <= 0x4ff) n += 0.4;
      else if ((c >= 0x3040 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af)) n += 0.9;
      else if (c >= 0x1f000) n += 1;
      else n += 0.5;
    }
    return Math.ceil(n);
  }

  const emptyState = () => ({ start: 0, end: 0, messages: 0, tokens: 0, calibrated: false, warned: false, hit: false, manual: false, limit: null });
  const isActive = (s, now) => s.end > now;

  /* Ответ получен: учитываем сообщение. Если окно закончилось, начинается новое. */
  function registerMessage(s, { now, tokens }) {
    const base = isActive(s, now)
      ? s
      : { ...s, start: now, end: now + WINDOW_MS, messages: 0, tokens: 0, calibrated: false, warned: false, hit: false };
    return { ...base, messages: base.messages + 1, tokens: base.tokens + Math.max(0, tokens | 0) };
  }

  /* На странице показан лимит с временем сброса: уточняем конец окна и запоминаем размер лимита. */
  function applyLimit(s, resetAt, now) {
    if (!(resetAt > now)) return s;
    if (!isActive(s, now)) {
      return { ...s, start: resetAt - WINDOW_MS, end: resetAt, messages: 0, tokens: 0, calibrated: true, warned: false, hit: true };
    }
    const n = { ...s, end: resetAt, hit: true };
    if (!s.calibrated && s.messages > 0) {
      if (!s.manual) {
        const prev = s.limit || { messages: 0, tokens: 0 };
        n.limit = { messages: Math.max(prev.messages, s.messages), tokens: Math.max(prev.tokens, s.tokens) };
      }
      n.calibrated = true;
    }
    return n;
  }

  const setLimit = (s, limit) => ({ ...s, limit, manual: true });
  const resetWindow = (s) => ({ ...emptyState(), limit: s.limit, manual: s.manual });

  function status(s, now) {
    const active = isActive(s, now);
    const messages = active ? s.messages : 0;
    const tokens = active ? s.tokens : 0;
    const l = s.limit;
    const parts = [];
    if (l && l.tokens > 0) parts.push(tokens / l.tokens);
    if (l && l.messages > 0) parts.push(messages / l.messages);
    return {
      active, messages, tokens,
      remainingMs: active ? s.end - now : 0,
      pct: parts.length ? Math.max(...parts) : null,
      hit: active && s.hit,
      limit: l
    };
  }

  function fmtTokens(n) {
    if (n < 1000) return String(Math.round(n));
    return n < 100000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n / 1000) + 'k';
  }
  function fmtDuration(ms) {
    const m = Math.ceil(Math.max(0, ms) / 60000);
    return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  }
  const chatLevel = (tokens) => (tokens < 30000 ? 'ok' : tokens < 60000 ? 'warn' : 'bad');

  const api = { WINDOW_MS, estimateTokens, emptyState, registerMessage, applyLimit, setLimit, resetWindow, status, fmtTokens, fmtDuration, chatLevel };
  root.CDS = Object.assign(root.CDS || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
