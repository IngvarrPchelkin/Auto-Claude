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
render();
