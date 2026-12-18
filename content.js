/* Работает на странице claude.ai. Только обычные действия с интерфейсом: вставить текст и нажать «Отправить».
 * Если Claude сменит вёрстку, править нужно селекторы SEL. */
'use strict';
const SEL = {
  composer: 'div.ProseMirror[contenteditable="true"], [contenteditable="true"][role="textbox"]',
  send: 'button[aria-label*="send" i], button[data-testid*="send"]',
  stop: 'button[aria-label*="stop" i], [data-testid="stop-button"], [data-is-streaming="true"]',
  user: '[data-testid="user-message"]',
  reply: '.font-claude-response, .font-claude-message, [data-is-streaming]'
};
const LIMIT_RE = /(limit reached|reached your .{0,20}limit|hit your .{0,20}limit|out of free messages|free messages (return|reset)|limit will reset|лимит)/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = (el) => !!el && el.getClientRects().length > 0;
const composer = () => [...document.querySelectorAll(SEL.composer)].filter(visible).pop();
const squash = (s) => String(s).replace(/\s+/g, '');
const generating = () => [...document.querySelectorAll(SEL.stop)].some(visible);
const userCount = () => document.querySelectorAll(SEL.user).length;
const replyCount = () => document.querySelectorAll(SEL.reply).length;

async function waitFor(cond, timeout) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const v = cond();
    if (v) return v;
    await sleep(500);
  }
  return null;
}

/* Ищем сообщение о лимите вне текста переписки и поля ввода, чтобы не реагировать на слова в чате. */
function limitNotice() {
  const skip = SEL.user + ',' + SEL.reply + ',[contenteditable="true"]';
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const el = n.parentElement;
    if (!el || el.closest(skip) || !LIMIT_RE.test(n.nodeValue)) continue;
    let box = el;
    for (let i = 0; i < 3 && box.parentElement && !CDS.parseReset(box.textContent); i++) box = box.parentElement;
    const text = box.textContent.slice(0, 400);
    return { text, resetAt: CDS.parseReset(text) };
  }
  return null;
}

function selectAll(el) {
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

async function insert(el, text) {
  const ok = () => squash(el.innerText) === squash(text);
  selectAll(el);
  document.execCommand('insertText', false, text);
  await sleep(500);
  if (ok()) return true;
  // Запасной способ: абзацы напрямую, редактор подхватывает изменения DOM.
  el.replaceChildren(...text.split('\n').map((line) => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  await sleep(500);
  return ok();
}

async function send(text) {
  const el = await waitFor(composer, 30000);
  if (!el) return { status: 'error', reason: 'не найдено поле ввода (вы вошли в аккаунт?)' };
  await sleep(3000); // даём странице догрузить историю
  if (generating()) return { status: 'busy' };

  const old = el.innerText.trim();
  const backup = old && squash(old) !== squash(text) ? old : null;
  if (!(await insert(el, text))) return { status: 'error', reason: 'не удалось вставить текст', backup };

  const button = await waitFor(() => {
    const b = [...document.querySelectorAll(SEL.send)].filter(visible).pop();
    return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null;
  }, 10000);
  if (!button) return { status: 'limited', notice: limitNotice(), backup };

  const users = userCount();
  const replies = replyCount();
  button.click(); // только один клик: повторный мог бы отправить дубль

  const started = await waitFor(() => generating() || replyCount() > replies || (limitNotice() && 'limit'), 60000);
  if (started === 'limit') return { status: 'limited', notice: limitNotice(), backup };
  if (!started) {
    const sent = userCount() > users || !squash(el.innerText);
    return sent
      ? { status: 'unknown', reason: 'сообщение ушло, но ответ не появился', backup }
      : { status: 'limited', notice: limitNotice(), backup };
  }

  // Ждём окончания ответа: 15 секунд подряд без генерации, максимум 30 минут.
  let quiet = 0;
  const end = Date.now() + 30 * 60000;
  while (quiet < 15 && Date.now() < end) {
    await sleep(1000);
    quiet = generating() ? 0 : quiet + 1;
  }
  if (quiet < 15) return { status: 'unknown', reason: 'ответ генерируется дольше 30 минут', backup };
  return { status: 'sent', url: location.href, notice: limitNotice(), backup };
}

let working = false;
browser.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'notice') return Promise.resolve(limitNotice());
  if (msg.type === 'send') {
    if (working) return Promise.resolve({ status: 'busy' });
    working = true;
    return send(msg.text).finally(() => { working = false; });
  }
});
