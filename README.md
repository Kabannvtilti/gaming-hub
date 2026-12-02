# Gaming Hub

Навчальний лендинг української ігрової спільноти з форумом, Wiki та LFG. Лабораторна робота 10 — динамічні медіакомпоненти Swiper, Fancybox і Typed.js. Форма ЛР9 збережена.

Студент: Капущак Володимир, ПП-22.

## Перегляд

Відкрити папку у VS Code і запустити `index.html` через Live Server. Відео YouTube, Google Maps і Windy потребують доступу до Інтернету. Основні стилі, графіка і шрифти локальні.

## Структура

- `index.html` — сторінка лендингу.
- `assets/` — іконки, зображення і шрифти Arimo.
- `css/input.css` — вихідні стилі Tailwind.
- `css/tailwind.css` — готовий CSS, включений до репозиторію.
- `js/navigation.js` — мобільне меню та керування фокусом.
- `tailwind.config.cjs`, `package.json`, `pnpm-lock.yaml` — налаштування збірки.
- `.gitignore` — виключення залежностей, логів і локальних налаштувань.
- `.nojekyll` — вимкнення обробки Jekyll на GitHub Pages.
- `netlify.toml` — публікація кореня проєкту на Netlify.

## Збірка стилів

```sh
pnpm install --frozen-lockfile
pnpm run build
```

Для перегляду готової сторінки повторна збірка не потрібна.

## GitHub Pages

Після push до GitHub відкрити Settings → Pages → Deploy from a branch, вибрати `main` і `/(root)`. Дочекатися завершення публікації. Відносні посилання на ресурси підтримують розміщення у підкаталозі репозиторію.

## Netlify

У Netlify імпортувати GitHub-репозиторій. Publish directory — `.`, команда збірки порожня, оскільки CSS уже зібрано. Також можна завантажити окремий ZIP із файлами сайту вручну. Наявна адреса з попередньої роботи: https://gaming-hub-lab6-kapushchak.netlify.app/.

## Робочий цикл

```sh
git status
git add <files>
git commit -m "type: describe the change"
git push
git pull --ff-only
```

Нову зміну можна робити в окремій гілці, перевіряти і зливати в `main`. У ЛР8 для документації створено гілку `docs/lab8`.

## Межі проєкту

Лобі демонстраційні. Серверної реєстрації й авторизації немає. Площа Ринок на карті є умовним орієнтиром.

## Форма зворотного зв’язку

Секція `#feedback` містить ім’я, email, український телефон, повідомлення та обов’язкову згоду. Перевірка виконується у браузері; дані не передаються на сервер і не зберігаються. Успішне завершення очищує поля та відкриває демонстраційний діалог.

Телефон перевіряється строго як `+380` і 9 цифр. Для локального номера пропонується явне перетворення окремою кнопкою. Пробіли, літери й зайві цифри не обрізаються непомітно.

Правила винесено в `js/validation-rules.js`, роботу з DOM — у `js/validation.js`. Сторінку слід запускати через HTTP-сервер або Live Server, оскільки використовуються JavaScript-модулі.

```sh
node --test tests/validation.test.mjs
```

Тестовий набір містить 49 перевірок правил. Окремо виконано браузерні перевірки станів, клавіатури, повторного Submit та адаптивності. Правила й результати аудиту: `docs/Lab9_design.md`, `docs/Lab9_audit.md`.

## Медіакомпоненти ЛР10

Гілка `feat/lab10-media` додає секцію `#community-media`: шість демонстраційних відгуків Swiper 11.2.10, альбом із п’яти графічних активів у Fancybox 5.0.36 та анімацію Hero через Typed.js 2.0.12. Бібліотеки завантажуються через jsDelivr із зафіксованими версіями; jQuery не потрібен.

Прототип: https://stackblitz.com/edit/stackblitz-starters-fmbsjx5p?file=index.html

Публічна версія ЛР10: https://gaming-hub-snowy.vercel.app/#community-media

Історична версія ЛР10 збережена в гілці `feat/lab10-media`. Медіакомпоненти також увійшли до `main` у складі ЛР11.

Кнопка зупиняє анімації, системне налаштування reduced motion вимикає автоматичний рух. Якщо CDN не завантажиться, доступні звичайні картки та посилання на зображення. Відгуки та імена вигадані.

Код ініціалізації — `js/media.js`. Локальні стилі — `css/media.css`. Опис і промпт-паспорт містяться в `docs/Lab10_design.md` і `docs/Lab10_prompt_log.md`.

## Підбір команди ЛР11

Секція `#session-budget` підбирає демо-лобі за грою, платформою й кількістю гравців. Віджет читає дані з карток LFG і показує лобі, у яких вистачає місця для всієї групи. Правила й промпт-паспорт містяться в `docs/Lab11_design.md`. Команда `pnpm test` включає перевірки фільтрів у `tests/widget.test.mjs`.

Секція [«Що почитати у Wiki?»](https://gaming-hub-snowy.vercel.app/#wiki-recommendations) фільтрує статті Gaming Hub за грою й темою. Вона показує матеріали для вибраної гри перед загальними статтями тієї ж теми.

## Vercel

Імпортувати репозиторій як Framework Other, корінь `./`. `vercel.json` задає порожню команду збірки й публікацію готових статичних файлів. Production відстежує гілку `main`.

Звіт у Google Docs: https://docs.google.com/document/d/1QheCIvstdJgYfrPbp5djRsyEsALGuld68xBnC6EIA4M/edit

## Посилання

- Репозиторій: https://github.com/Kabannvtilti/gaming-hub
- GitHub Pages: https://kabannvtilti.github.io/gaming-hub/
- Netlify: https://gaming-hub-lab6-kapushchak.netlify.app/
- Оновлена ЛР11: https://github.com/Kabannvtilti/gaming-hub/tree/feat/lab11-widget

