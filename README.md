# Claude: отложенная отправка

Расширение для **Firefox**, которое отправляет заранее подготовленные сообщения в чат на **claude.ai** (обычная версия, не Claude Code) сразу после сброса лимита сессии.

Сценарий: в 20:40 вы упёрлись в лимит, ставите в очередь задания, ложитесь спать. В 3:40 лимит сбрасывается, расширение само отправляет сообщения по порядку и ждёт ответ на каждое. Утром работа сделана, вы продолжаете в том же чате.

> **Важно.** Потребительские условия Anthropic запрещают доступ к сервису «автоматизированными или нечеловеческими средствами» (боты, скрипты), кроме API или явного разрешения. Расширение не обходит лимиты и не обращается к внутренним API, оно лишь нажимает те же кнопки, что и вы, но это всё равно автоматизация. Риск ограничения аккаунта на вашей стороне.

## Возможности

- Очередь сообщений, которые уходят по одному, каждое после завершения ответа на предыдущее.
- Время сброса берётся из плашки о лимите на странице или вводится вручную.
- **Режим без встречных вопросов:** текст в квадратных скобках `[вот задача]` отправляется без скобок с просьбой работать автономно, принимать разумные допущения и перечислить их в конце. Есть флажок, включающий это для всех сообщений.
- Повторные попытки, если лимит ещё не снят (каждые 10 минут, до 6 раз), затем остановка с уведомлением.
- Защита от дублей: если неясно, ушло ли сообщение, расширение останавливается и просит проверить чат.
- Если в поле ввода был ваш черновик, он сохраняется в журнале.
- Данные хранятся только в браузере, сетевых запросов нет, доступ ограничен `https://claude.ai/*`.

## Установка

Нужен Firefox 142 или новее.

### Временная (проще всего)
1. Скачайте репозиторий (Code → Download ZIP) и распакуйте.
2. Откройте `about:debugging#/runtime/this-firefox`.
3. **Загрузить временное дополнение…** → выберите `extension/manifest.json`.
4. Обновите вкладку claude.ai.

Временное дополнение пропадает после перезапуска Firefox.

### Постоянная
Firefox ставит только подписанные дополнения (кроме Developer Edition / Nightly).
1. `npm install && npm run build` — архив появится в `web-ext-artifacts/`.
2. Загрузите его на [addons.mozilla.org](https://addons.mozilla.org/developers/) как **самостоятельное распространение** (unlisted). Публикации в каталоге не будет.
3. Скачайте подписанный `.xpi` и откройте его в Firefox.

## Использование

1. Откройте нужный чат на claude.ai.
2. Нажмите значок расширения и добавьте сообщения в очередь.
3. Укажите время сброса. Если на странице есть сообщение о лимите, поле можно оставить пустым.
4. Нажмите **Запустить**. На значке появится число сообщений в очереди.
5. Утром откройте журнал в окне расширения.

### Перед сном
- Компьютер не должен засыпать (экран выключить можно). Firefox и вкладка должны быть запущены.
- Вложения из поля ввода при перезагрузке вкладки теряются. Прикрепите файлы в чат или проект заранее.
- Сначала проверьте днём: время сброса через 3 минуты и одно короткое сообщение.

## Как это работает

| Файл | Назначение |
|---|---|
| `extension/lib.js` | разбор времени сброса, режим `[ ]` (чистые функции, покрыты тестами) |
| `extension/content.js` | работа на странице: вставка текста, нажатие «Отправить», ожидание конца ответа |
| `extension/background.js` | очередь, расписание (проверка каждые 20 с), повторы, уведомления |
| `extension/popup.*` | окно управления |

Если Claude изменит вёрстку, правятся селекторы `SEL` в начале `content.js`, а формулировки лимита правятся в `LIMIT_RE` и `lib.js`.

## Разработка

```bash
npm install
npm test        # тесты разбора времени
npm run lint    # web-ext lint
npm run run     # запуск Firefox с расширением
```

## Известные ограничения

- Работает только пока открыт Firefox на включённом компьютере.
- Формулировки сообщений о лимите и вёрстка claude.ai меняются, а проверить расширение на живом сайте автор мог лишь частично.
- Одна очередь для одного чата.

## Полезные ссылки

**Правила и справка Anthropic**
- [Consumer Terms of Service](https://www.anthropic.com/legal/consumer-terms)
- [Understand Claude error messages](https://support.claude.com/en/articles/12466728-understand-claude-error-messages)
- [About free Claude usage](https://support.claude.com/en/articles/8602283-about-free-claude-usage)

**Похожие проекты, на которых основано расширение** (все для Chrome или userscript)
- [dev310101/auto-resume-for-claude](https://github.com/dev310101/auto-resume-for-claude) — разбор времени сброса, защита от дублей
- [shounak-max/Auto-Claude-Prompt](https://github.com/shounak-max/Auto-Claude-Prompt) — отправка своей инструкции
- [moalaacs/Claude-Limits-Hack-Extension](https://github.com/moalaacs/Claude-Limits-Hack-Extension)
- [AusamaWaseem/Claude-Auto-Resumer](https://github.com/AusamaWaseem/Claude-Auto-Resumer)
- [papelblume/claude-limit-auto-continue](https://github.com/papelblume/claude-limit-auto-continue) — userscript для Tampermonkey

**Аналоги для Claude Code**
- [cheapestinference/claude-auto-retry](https://github.com/cheapestinference/claude-auto-retry)
- [JCSnap/claude-code-queue](https://github.com/JCSnap/claude-code-queue)
- [saaranshM/unsnooze](https://github.com/saaranshM/unsnooze)
- [0xsaju/claude-standby](https://github.com/0xsaju/claude-standby)

**Документация Firefox**
- [Создание и установка расширений](https://extensionworkshop.com/documentation/develop/)
- [Подпись и распространение](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)
- [web-ext](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/)

## Лицензия

[MIT](LICENSE)
