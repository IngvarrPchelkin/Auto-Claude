/* Очередь и расписание. Постоянная фоновая страница проверяет время каждые 20 секунд. */
'use strict';
const MARGIN = 90000;          // запас после времени сброса
const RETRY = 10 * 60000;      // пауза, если лимит ещё не снят
const MAX_TRIES = 6;
const DEFAULTS = { queue: [], armed: false, nextAt: 0, tabId: null, url: '', always: false, tries: 0, log: [], backup: '' };

const load = () => browser.storage.local.get(DEFAULTS);
const save = (patch) => browser.storage.local.set(patch);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function log(text) {
  const { log: l } = await load();
  l.unshift(new Date().toLocaleString('ru-RU') + ' — ' + text);
  await save({ log: l.slice(0, 30) });
}

function notify(message) {
  browser.notifications.create({ type: 'basic', title: 'Claude: отложенная отправка', message });
}

async function stop(reason) {
  await save({ armed: false });
  await log(reason);
  notify(reason);
}

async function openTab(s) {
  let tab = s.tabId ? await browser.tabs.get(s.tabId).catch(() => null) : null;
  if (!tab) tab = await browser.tabs.create({ url: s.url, active: false });
  else if (tab.url.split(/[?#]/)[0] !== s.url.split(/[?#]/)[0]) await browser.tabs.update(tab.id, { url: s.url });
  else await browser.tabs.reload(tab.id); // убирает устаревшую плашку о лимите
  await save({ tabId: tab.id });
  await sleep(3000);
  for (let i = 0; i < 60; i++) {
    const t = await browser.tabs.get(tab.id);
    if (t.status === 'complete') {
      const ready = await browser.tabs.sendMessage(tab.id, { type: 'notice' }).then(() => true, () => false);
      if (ready) return tab.id;
    }
    await sleep(1000);
  }
  throw new Error('вкладка claude.ai не загрузилась');
}

async function retry(reason, at) {
  const s = await load();
  if (!s.armed) return;
  const tries = s.tries + 1;
  if (tries >= MAX_TRIES) return stop('Остановлено после ' + tries + ' попыток: ' + reason);
  const nextAt = at || Date.now() + RETRY;
  await save({ tries, nextAt });
  await log(reason + '. Повтор: ' + new Date(nextAt).toLocaleString('ru-RU'));
}

let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const s = await load();
    if (!s.armed || Date.now() < s.nextAt) return;
    if (!s.queue.length) return stop('Очередь пуста, работа завершена');

    const item = s.queue[0];
    const tabId = await openTab(s);
    if (!(await load()).armed) return;
    const res = await browser.tabs.sendMessage(tabId, { type: 'send', text: CDS.prepare(item.text, s.always) });
    if (res.backup) await save({ backup: res.backup });

    const resetAt = res.notice && res.notice.resetAt;
    const next = resetAt && resetAt > Date.now() ? resetAt + MARGIN : 0;

    if (res.status === 'sent' || res.status === 'unknown') {
      const queue = (await load()).queue.filter((q) => q.id !== item.id);
      await save({ queue, tries: 0, url: res.url || s.url, nextAt: next || Date.now() + 5000 });
      // При неясном результате не повторяем, чтобы не отправить дубль.
      if (res.status === 'unknown') return stop('Проверьте чат: ' + res.reason);
      await log('Отправлено, ответ получен. Осталось в очереди: ' + queue.length);
      if (!queue.length) return stop('Все сообщения отправлены');
    } else if (res.status === 'limited') {
      await retry('Лимит ещё действует', next);
    } else if (res.status === 'busy') {
      await save({ nextAt: Date.now() + 60000 });
    } else {
      await retry('Ошибка: ' + res.reason);
    }
  } catch (e) {
    await retry('Ошибка: ' + e.message);
  } finally {
    running = false;
  }
}

async function badge() {
  const s = await load();
  browser.browserAction.setBadgeText({ text: s.armed ? String(s.queue.length) : '' });
}

browser.storage.onChanged.addListener(badge);
badge();
setInterval(tick, 20000);

browser.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'warn') notify(String(msg.text).slice(0, 200));
});
