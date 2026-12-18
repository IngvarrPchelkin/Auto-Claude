'use strict';
const $ = (id) => document.getElementById(id);
const DEFAULTS = { queue: [], armed: false, nextAt: 0, always: false, log: [], backup: '' };
const load = () => browser.storage.local.get(DEFAULTS);

async function render() {
  const s = await load();
  $('status').textContent = s.armed
    ? 'Ожидание до ' + new Date(s.nextAt).toLocaleString('ru-RU')
    : 'Остановлено';
  $('always').checked = s.always;
  $('queue').replaceChildren(...s.queue.map((q) => {
    const li = document.createElement('li');
    li.textContent = q.text.slice(0, 120) + ' ';
    const b = document.createElement('button');
    b.textContent = '✕';
    b.onclick = async () => {
      const { queue } = await load();
      await browser.storage.local.set({ queue: queue.filter((x) => x.id !== q.id) });
    };
    li.append(b);
    return li;
  }));
  $('log').textContent = s.log.join('\n');
  const { usage } = await browser.storage.local.get({ usage: CDS.emptyState() });
  const st = CDS.status(usage, Date.now());
  $('usage').textContent = st.active
    ? st.messages + ' сообщ., ≈' + CDS.fmtTokens(st.tokens) + ' ток.' + (st.pct == null ? '' : ' (' + Math.round(st.pct * 100) + '% лимита)') + ', сброс через ' + CDS.fmtDuration(st.remainingMs)
    : 'Нет активного окна.';
  $('usage').textContent += st.limit
    ? ' Лимит: ' + st.limit.messages + ' сообщ., ≈' + CDS.fmtTokens(st.limit.tokens) + (usage.manual ? ' (задан вручную)' : ' (замечен при последнем срабатывании)')
    : ' Лимит пока неизвестен: он запомнится, когда Claude его покажет.';
  $('backup').textContent = s.backup ? 'Заменённый черновик:\n' + s.backup : '';
}

$('add').onclick = async () => {
  const text = $('text').value.trim();
  if (!text) return;
  const { queue } = await load();
  await browser.storage.local.set({ queue: [...queue, { id: Date.now(), text }] });
  $('text').value = '';
};
$('always').onchange = () => browser.storage.local.set({ always: $('always').checked });
$('set-limit').onclick = async () => {
  const messages = Math.max(0, Math.round(+$('lim-msg').value || 0));
  const tokens = Math.max(0, Math.round((+$('lim-tok').value || 0) * 1000));
  const { usage } = await browser.storage.local.get({ usage: CDS.emptyState() });
  await browser.storage.local.set({ usage: CDS.setLimit(usage, messages || tokens ? { messages, tokens } : null) });
};
$('reset-window').onclick = async () => {
  const { usage } = await browser.storage.local.get({ usage: CDS.emptyState() });
  await browser.storage.local.set({ usage: CDS.resetWindow(usage) });
};
$('stop').onclick = () => browser.storage.local.set({ armed: false });
$('start').onclick = async () => {
  const fail = (m) => { $('error').textContent = m; };
  fail('');
  const s = await load();
  if (!s.queue.length) return fail('Очередь пуста.');
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab.url || !tab.url.startsWith('https://claude.ai/')) return fail('Откройте нужный чат claude.ai и запустите из этой вкладки.');

  let nextAt = 0;
  if ($('time').value) {
    nextAt = new Date($('time').value).getTime();
    if (nextAt <= Date.now()) return fail('Это время уже прошло.');
  } else {
    const n = await browser.tabs.sendMessage(tab.id, { type: 'notice' }).catch(() => null);
    nextAt = n && n.resetAt;
    if (!nextAt) return fail('Время сброса на странице не найдено (или обновите вкладку). Укажите его вручную.');
  }
  await browser.storage.local.set({ armed: true, nextAt: nextAt + 90000, tabId: tab.id, url: tab.url, tries: 0 });
};

browser.storage.onChanged.addListener(render);
setInterval(render, 30000);
render();
