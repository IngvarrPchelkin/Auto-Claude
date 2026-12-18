/* Счётчик на странице claude.ai: длина чата, расход в текущем окне сессии и время до сброса.
 * Работает по тексту, который уже есть на странице. Запросов к серверу не делает.
 * Использует SEL, generating, userCount, limitNotice из content.js (общая область видимости). */
'use strict';
(() => {
  const T = CDS;
  const POLL = 2000;
  let chain = Promise.resolve();
  let state = T.emptyState();

  /* Запись в хранилище строго по очереди, чтобы вкладки не затирали друг друга. */
  const update = (fn) => {
    chain = chain
      .then(async () => {
        const { usage } = await browser.storage.local.get({ usage: T.emptyState() });
        state = fn(usage);
        await browser.storage.local.set({ usage: state });
      })
      .catch(() => {});
    return chain;
  };

  const topLevel = (selector) => {
    const all = [...document.querySelectorAll(selector)];
    return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
  };
  const chatTokens = () =>
    topLevel(SEL.user + ', .font-claude-response, .font-claude-message').reduce((n, e) => n + T.estimateTokens(e.innerText), 0);

  const box = document.createElement('div');
  const line1 = document.createElement('div');
  const line2 = document.createElement('div');
  box.append(line1, line2);
  box.title = 'Оценка по тексту на странице (±30%). Клик — свернуть. Подробности в окне расширения.';
  Object.assign(box.style, {
    position: 'fixed', right: '12px', bottom: '12px', zIndex: 2147483000, padding: '6px 10px',
    font: '12px/1.4 system-ui, sans-serif', color: '#fff', background: 'rgba(30,30,30,.92)',
    borderRadius: '8px', borderLeft: '4px solid #2e9e5b', cursor: 'pointer', maxWidth: '260px'
  });
  let compact = false;
  box.onclick = () => { compact = !compact; render(); };
  document.documentElement.append(box);

  const COLORS = { ok: '#2e9e5b', warn: '#e0a100', bad: '#d64545' };
  let chat = 0;

  function render() {
    const now = Date.now();
    const st = T.status(state, now);
    const lvl = T.chatLevel(chat);
    const pctLvl = st.pct == null ? 'ok' : st.pct >= 0.9 ? 'bad' : st.pct >= 0.7 ? 'warn' : 'ok';
    const worst = lvl === 'bad' || pctLvl === 'bad' ? 'bad' : lvl === 'warn' || pctLvl === 'warn' ? 'warn' : 'ok';
    box.style.borderLeftColor = COLORS[worst];
    line1.textContent = 'Чат: ≈' + T.fmtTokens(chat) + ' ток.' + (lvl === 'bad' ? ' — слишком длинный, начните новый' : lvl === 'warn' ? ' — длинный' : '');
    line2.style.display = compact ? 'none' : '';
    if (!st.active) line2.textContent = 'Окно: нет активного (начнётся с сообщения)';
    else {
      const pct = st.pct == null ? '' : ' · ' + Math.round(st.pct * 100) + '%';
      line2.textContent = 'Окно: ' + st.messages + ' сообщ., ≈' + T.fmtTokens(st.tokens) + pct +
        ' · сброс через ' + T.fmtDuration(st.remainingMs) + (st.hit ? ' (лимит достигнут)' : '');
    }
  }

  let was = false;
  let genPath = '';
  let lastNotice = 0;
  setInterval(async () => {
    try {
      const g = generating();
      if (g && !was) genPath = location.pathname;
      if (was && !g && genPath === location.pathname && userCount() > 0) {
        await update((s) => T.registerMessage(s, { now: Date.now(), tokens: chatTokens() }));
        const st = T.status(state, Date.now());
        if (st.pct != null && st.pct >= 0.8 && !state.warned) {
          await update((s) => ({ ...s, warned: true }));
          browser.runtime.sendMessage({ type: 'warn', text: 'Израсходовано около ' + Math.round(st.pct * 100) + '% лимита окна. Сброс через ' + T.fmtDuration(st.remainingMs) + '.' }).catch(() => {});
        }
      }
      was = g;
      chat = chatTokens();
      if (!g && Date.now() - lastNotice > 10000) {
        lastNotice = Date.now();
        const n = limitNotice();
        if (n && n.resetAt) await update((s) => T.applyLimit(s, n.resetAt, Date.now()));
      }
      render();
    } catch (_) { /* страница могла измениться, пробуем снова */ }
  }, POLL);

  browser.storage.onChanged.addListener((c) => { if (c.usage) { state = c.usage.newValue || T.emptyState(); render(); } });
  browser.storage.local.get({ usage: T.emptyState() }).then((r) => { state = r.usage; render(); });
})();
