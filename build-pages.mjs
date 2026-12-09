import {writeFile} from 'node:fs/promises';

const home = 'index.html';
const pages = [
  [home, 'Головна', 'Знайди свою команду', 'Український ігровий хаб із добором лобі й практичними гайдами.', `
<section class="hero">
  <picture><img class="hero-image" src="assets/images/crew.webp" width="1280" height="853" alt="" fetchpriority="high"></picture>
  <div class="hero-copy">
    <p class="eyebrow">Ігрова спільнота України</p>
    <h1>Знайди <br>свою <em>команду.</em></h1>
    <p>Збирай групу на наступний матч, добирай лобі за грою та платформою й ділись досвідом українською.</p>
    <div class="actions"><a class="button" href="lobbies.html">Підібрати лобі <span aria-hidden="true">↗</span></a><a class="button secondary" href="wiki.html">Читати Wiki</a></div>
  </div>
</section>
<section class="shell featured-section" aria-labelledby="featured-title">
  <div class="section-row">
    <div><p class="eyebrow">Добірка Gaming Hub</p><h2 id="featured-title" class="section-title">Наступна гра</h2></div>
    <a href="lobbies.html" class="button secondary">Усі лобі <span aria-hidden="true">↗</span></a>
  </div>
  <p id="featured-status" class="muted">Завантажуємо добірку…</p>
  <div id="featured-lobbies" class="grid gap-4 md:grid-cols-3"></div>
</section>
<section class="shell py-12 md:py-16" aria-labelledby="explore-title">
  <h2 id="explore-title" class="section-title">Усе для спільної гри</h2>
  <div class="grid gap-4 md:grid-cols-3">
    ${feature('lfg', 'Лобі', 'Вибери гру й платформу. Добір врахує розмір твоєї групи.', 'lobbies.html', 'Відкрити лобі')}
    ${feature('wiki', 'Ігрова Wiki', 'Короткі гайди для підготовки до командної гри.', 'wiki.html', 'Переглянути гайди')}
    ${feature('forum', 'Спільнота', 'Правила гри разом і можливість запропонувати ідею.', 'about.html', 'Про Gaming Hub')}
  </div>
</section>`, 'home.js'],
  ['lobbies.html', 'Лобі', 'Підбір команди', 'Добір ігрових лобі за грою, платформою та кількістю гравців.', `
<div class="section-row board-header">
  ${heading('Підбір команди', 'Опублікуй лобі для інших гравців або запиши свою групу. Вільні місця оновлюються автоматично.')}
  <button type="button" id="create-lobby" class="button" disabled><span aria-hidden="true">＋</span> Створити лобі</button>
</div>
<section class="panel" aria-labelledby="filter-heading">
  <h2 id="filter-heading">Фільтри лобі</h2>
  <form id="filters" class="grid gap-4 md:grid-cols-3" novalidate>
    <label>Гра <select name="game"><option value="any">Усі ігри</option></select></label>
    <label>Платформа <select name="platform"><option value="any">Усі платформи</option><option value="pc">ПК</option><option value="console">Консоль</option></select></label>
    <label>Гравців у групі <input name="size" type="number" inputmode="numeric" min="1" max="6" step="1" required value="1" aria-describedby="size-error"><span id="size-error"></span></label>
  </form>
  <div class="filter-actions"><label class="my-lobbies"><input type="checkbox" id="mine-only"> Мої лобі <span id="mine-count">0</span></label>
    <label class="my-lobbies"><input type="checkbox" id="show-full"> Показати заповнені</label>
    <button type="button" class="lobby-cta" id="reset-filters">Скинути фільтри</button>
  </div>
  <noscript><p>Для добору лобі потрібен JavaScript.</p></noscript>
</section>
<section class="mt-8" aria-labelledby="lobby-list-title">
  <h2 id="lobby-list-title" class="section-title">Доступні лобі</h2>
  <p class="muted" id="sync-status" role="status">Підключаємо спільну дошку…</p>
  <p id="board-notice" class="board-notice" role="status"></p>
  <p role="status" id="lobby-status" class="muted" aria-live="polite">Завантажуємо каталог…</p>
  <button id="retry" class="button secondary" type="button" hidden>Спробувати знову</button>
  <div id="lobby-results" class="grid gap-4 mt-4 md:grid-cols-2 lg:grid-cols-3"></div>
</section>
<dialog id="lobby-dialog" class="lobby-dialog panel" aria-labelledby="detail-title">
  <div class="dialog-top">
    <p id="detail-game" class="lobby-game"></p>
    <button id="close-lobby" type="button" class="lobby-cta" aria-label="Закрити деталі">✕</button>
  </div>
  <h2 id="detail-title"></h2>
  <p id="detail-description" class="muted"></p>
  <dl class="lobby-facts">
    <div><dt>Час гри</dt><dd id="detail-time"></dd></div>
    <div><dt>Режим</dt><dd id="detail-mode"></dd></div>
    <div><dt>Вільні місця</dt><dd id="detail-seats"></dd></div>
  </dl>
  <p id="detail-scope" class="muted"></p>
  <p id="lobby-profile" class="board-notice"></p>
  <a href="/api/steam/start?next=%2Flobbies" id="lobby-steam-login" class="button secondary" hidden>Увійти через Steam</a>
  <section id="lobby-players" hidden>
    <h3>Гравці із записом</h3><ul id="lobby-player-list"></ul>
  </section>
  <form id="reservation-form" novalidate>
    <label id="players-field">Скільки вас? <input name="players" type="number" min="1" max="6" step="1" value="1" inputmode="numeric"></label>
    <button id="reserve-seat" class="button" type="submit">Записати групу</button>
  </form>
  <div class="dialog-actions">
    <button id="share-lobby" type="button" class="lobby-cta">Копіювати посилання</button>
    <button id="publish-draft" type="button" class="button" hidden>Опублікувати чернетку</button>
    <button id="remove-lobby" type="button" class="button secondary" hidden>Закрити створене лобі</button>
  </div>
  <p id="reservation-status" class="board-notice" role="status"></p>
</dialog>
<dialog id="create-dialog" class="lobby-dialog panel" aria-labelledby="create-title">
  <h2 id="create-title">Створити лобі</h2>
  <p class="muted">Назву, опис та час бачитимуть усі. В акаунті лобі можна закрити з різних пристроїв. Гість керує своїм лобі з браузера, де його створив. Лобі активне до 7 днів.</p>
  <form id="create-form" class="create-form">
    <label>Назва лобі <input name="title" required minlength="3" maxlength="60" placeholder="Наприклад, CS2 після пар"></label>
    <div class="create-grid">
      <label>Гра <select name="game" required><option value="">Обери гру</option></select></label>
      <label>Платформа <select name="platform"><option value="pc">ПК</option><option value="console">Консоль</option></select></label>
      <label>Вільні місця <input name="seats" type="number" min="1" max="6" step="1" value="2" required inputmode="numeric"></label>
      <label>Режим <select name="mode"><option>Звичайний</option><option>Змагальний</option><option>Кооператив</option></select></label>
    </div>
    <label>Час гри <input name="when" type="datetime-local"></label>
    <label>Опис <textarea name="detail" rows="2" maxlength="180" placeholder="План гри або вимоги до команди"></textarea></label>
    <p id="create-error" class="error" role="alert"></p>
    <div class="dialog-actions"><button class="button" type="submit">Зберегти лобі</button><button id="cancel-create" type="button" class="button secondary">Скасувати</button></div>
  </form>
</dialog>`, 'catalog.js'],
  ['wiki.html', 'Wiki', 'Ігрова Wiki', 'Практичні гайди про ролі, комунікацію та безпечну гру.', `
${heading('Ігрова Wiki', 'Короткі поради, які можна застосувати вже в наступному матчі.')}
<section aria-labelledby="wiki-library-title" class="wiki-library">
  <div class="section-row">
    <div><h2 id="wiki-library-title" class="section-title">Бібліотека гайдів</h2><p class="muted">Знайди статті на Fandom, офіційних і спільнотних Wiki.</p></div>
    <a class="button secondary" href="https://counterstrike.fandom.com/wiki/Counter-Strike_Wiki" target="_blank" rel="noopener noreferrer">Counter-Strike Wiki на Fandom ↗</a>
  </div>
  <form id="wiki-filters" class="panel wiki-filters">
    <div class="grid gap-4 md:grid-cols-3">
      <label>Назва гри (необов’язково) <input name="game" list="wiki-games" maxlength="100" placeholder="Наприклад, Terraria"><datalist id="wiki-games"><option value="Counter-Strike 2"></option><option value="Dota 2"></option><option value="Minecraft"></option><option value="VALORANT"></option><option value="Apex Legends"></option></datalist></label>
      <label>Ключові слова <input name="search" type="search" maxlength="100" placeholder="Наприклад, bosses або карти"></label>
      <label>Тема <select name="topic"><option value="any">Усі теми</option><option value="team">Командна гра</option><option value="coop">Спільна гра</option><option value="survival">Виживання</option><option value="basics">Загальний довідник</option></select></label>
    </div>
    <div class="filter-actions">
      <label class="my-lobbies"><input name="saved" type="checkbox"> Збережені статті <span id="wiki-saved-count">0</span></label>
      <button class="button" type="submit">Шукати у Вікіпедії</button>
      <button class="lobby-cta" type="reset">Скинути фільтри</button>
    </div>
  </form>
  <p id="wiki-status" class="muted mt-4" role="status"></p>
  <div id="wiki-results" class="grid gap-4 mt-4 md:grid-cols-2"></div>
  <section id="wiki-external" class="mt-8" aria-labelledby="wiki-external-title" hidden>
    <h3 id="wiki-external-title" class="section-title">Результати з Вікіпедії</h3>
    <p id="wiki-external-status" class="muted" role="status"></p>
    <ul id="wiki-external-list" class="grid gap-4 mt-4 md:grid-cols-2"></ul>
  </section>
</section>
<section class="mt-12" aria-labelledby="wiki-hub-tips">
  <h2 class="section-title" id="wiki-hub-tips">Поради Gaming Hub</h2>
  <div class="grid gap-4 md:grid-cols-2">
  ${article('Перед матчем', 'Узгодьте ролі заздалегідь', 'За хвилину до старту домовтеся, хто веде групу, хто стежить за ресурсами і хто передає інформацію. Уточніть, як діяти, якщо первинний план зірветься.')}
  ${article('Комунікація', 'Повідомляй те, що можна використати', 'Назви місце, дію та момент. Наприклад: «Двоє на вході B, рухаються зараз». Залишай канал вільним під час напруженого епізоду.')}
  ${article('Кросплей', 'Перевірте сумісність', 'До домовленості про час перевірте видання гри, регіон, кросплей і голосовий зв’язок. Домовтеся про резервний канал на випадок проблем зі звуком.')}
  ${article('Після матчу', 'Зробіть короткий розбір', 'Назвіть одне рішення, що спрацювало, і одну зміну на наступний матч. Обговорюйте конкретні дії, поважайте учасників і не розкривайте приватні дані.')}
  </div>
</section>
<div class="mt-8"><a class="button" href="lobbies.html">Застосувати поради в лобі</a></div>`, 'wiki.js'],
  ['about.html', 'Про нас', 'Про Gaming Hub', 'Мета проєкту, принципи спільноти та галерея.', `
${heading('Про Gaming Hub', 'Україномовний навчальний вебпроєкт для пошуку напарників та обміну досвідом.')}
<div class="grid gap-4 md:grid-cols-2">
  ${article('Спільнота', 'Домовляємося про гру', 'Перед сесією погодьте тривалість, формат голосового зв’язку та очікуваний рівень. Поважайте час інших учасників.')}
  ${article('Правила', 'Граємо з повагою', 'Уникайте образ та спаму. Діліться ігровими іменами лише за згодою. У публічних описах лобі не залишайте контактні дані.')}
</div>
<section class="mt-12" aria-labelledby="gallery-title">
  <h2 id="gallery-title" class="section-title">Галерея Gaming Hub</h2>
  <div class="swiper gallery" role="group" aria-label="Ілюстрації проєкту">
    <div class="swiper-wrapper">
      <figure class="swiper-slide"><img width="1280" height="853" loading="lazy" src="assets/images/crew.webp" alt="Троє дослідників на орбітальній платформі"><figcaption>Орбітальна станція</figcaption></figure>
      <figure class="swiper-slide"><img width="1024" height="680" loading="lazy" src="assets/images/hero-1024.webp" alt="Ілюстрація неонової ігрової платформи"><figcaption>Ігрова платформа</figcaption></figure>
    </div>
    <div class="actions gallery-controls"><button class="button secondary" type="button" id="gallery-prev">← Назад</button><button class="button secondary" type="button" id="gallery-next">Далі →</button></div>
  </div>
</section>`, 'gallery.js'],
  ['contacts.html', 'Контакти', 'Зворотний зв’язок', 'Форма для повідомлень і пропозицій щодо Gaming Hub.', `
${heading('Зворотний зв’язок', 'Запропонуй гру для каталогу або повідом про проблему.')}
<form id="feedback" name="feedback" method="POST" data-netlify="true" data-netlify-honeypot="nickname" class="panel contact-form" novalidate>
  <input name="form-name" type="hidden" value="feedback">
  <p hidden><label>Залиш порожнім <input name="nickname"></label></p>
  <label for="name">Ім’я</label><input id="name" name="name" required autocomplete="name" minlength="2" maxlength="60" aria-describedby="name-error"><p id="name-error" class="error"></p>
  <label for="email">Електронна пошта</label><input id="email" type="email" name="email" required autocomplete="email" maxlength="254" aria-describedby="email-error"><p id="email-error" class="error"></p>
  <label for="message">Повідомлення</label><textarea id="message" name="message" rows="5" minlength="10" maxlength="1000" required aria-describedby="message-error"></textarea><p id="message-error" class="error"></p>
  <label class="consent"><input type="checkbox" name="consent" value="yes" required aria-describedby="consent-error"> Дозволяю використати адресу для відповіді на моє повідомлення.</label><p id="consent-error" class="error"></p>
  <button class="button" type="submit" disabled>Надіслати</button><noscript><p>Для перевірки та надсилання потрібен JavaScript.</p></noscript>
  <p id="form-status" role="status" class="form-status" aria-live="polite"></p>
</form>`, 'feedback.js']
];

function heading(title, intro) {
  return `<header class="page-heading"><h1>${title}</h1><p>${intro}</p></header>`;
}

function article(tag, title, description) {
  return `<article class="panel"><p class="eyebrow">${tag}</p><h2>${title}</h2><p class="muted">${description}</p></article>`;
}

function feature(icon, title, description, url, label) {
  return `<article class="panel feature">
    <img src="assets/icons/${icon}-icon.svg" width="32" height="32" alt="">
    <h3>${title}</h3><p class="muted">${description}</p><a href="${url}">${label} <span aria-hidden="true">↗</span></a>
  </article>`;
}

const origin = 'https://transcendent-creponne-3af927.netlify.app';
const template = (file, label, title, intro, main, module) => `<!doctype html>
<html lang="uk" class="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${file === home ? 'Gaming Hub — підбір ігрової команди' : title + ' — Gaming Hub'}</title>
  <meta name="description" content="${intro}">
  <meta name="theme-color" content="#111024">
  <link rel="canonical" href="${origin}/${file === home ? '' : file}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="uk_UA">
  <meta property="og:site_name" content="Gaming Hub">
  <meta property="og:title" content="${title} — Gaming Hub">
  <meta property="og:description" content="${intro}">
  <meta property="og:url" content="${origin}/${file === home ? '' : file}">
  <meta property="og:image" content="${origin}/assets/images/crew.webp">
  <meta property="og:image:width" content="1280">
  <meta property="og:image:height" content="853">
  <meta property="og:image:alt" content="Орбітальна платформа та команда дослідників">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="assets/images/logo.svg" type="image/svg+xml">
  <link rel="stylesheet" href="css/tailwind.css">
  <script src="js/theme.js"></script>
  <script type="module" src="js/account.js"></script>
  ${module ? `<script type="module" src="js/${module}"></script>` : ''}
  ${file === 'about.html' ? '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>' : ''}
</head>
<body class="text-slate-950 dark:text-slate-50">
  <a href="#main" class="skip">До основного вмісту</a>
  <header class="site-header">
    <div class="shell header-inner">
      <a class="brand" href="index.html"><img src="assets/images/logo.svg" alt="" width="34" height="34">Gaming<span>Hub</span></a>
      <nav aria-label="Головна навігація">${pages.map(([url, name]) => '<a href="' + url + '"' + (url === file ? ' aria-current="page"' : '') + '>' + name + '</a>').join('')}</nav>
      <button type="button" id="open-account" class="button secondary" hidden>Увійти</button>
      <button type="button" id="theme-toggle" class="theme" aria-label="Темна тема" aria-pressed="true" hidden><span aria-hidden="true">☾</span></button>
    </div>
  </header>
  <main id="main"${file === home ? '' : ' class="shell inner"'}>${main}</main>
  <dialog id="account-dialog" class="panel lobby-dialog" aria-labelledby="account-title">
    <div class="dialog-top"><h2 id="account-title">Акаунт Gaming Hub</h2><button id="close-account" class="lobby-cta" type="button" aria-label="Закрити акаунт">✕</button></div>
    <a href="/api/steam/start" id="account-steam-login" class="button secondary">Увійти через Steam</a>
    <form id="account-form" class="create-form" method="dialog">
      <label>Логін <input name="username" autocomplete="username" minlength="3" maxlength="24" required></label>
      <label>Пароль <input name="password" type="password" autocomplete="current-password" minlength="10" maxlength="128" required></label>
      <div id="register-fields" class="create-form" hidden>
        <label>Нік <input name="nickname" autocomplete="nickname" minlength="2" maxlength="32"></label>
        <label>SteamID64 <input name="steamId" inputmode="numeric" minlength="17" maxlength="17" pattern="[0-9]{17}"></label>
        <p class="muted">Після запису у спільне лобі твій нік і Steam ID бачать інші гравці.</p>
      </div>
      <div class="dialog-actions"><button id="account-submit" class="button" type="submit">Увійти</button><button id="account-switch" class="lobby-cta" type="button">Створити акаунт</button></div>
    </form>
    <div id="account-profile" hidden>
      <p id="account-player"></p>
      <form id="account-steam-link" class="mt-4" method="post" action="/api/steam/link" hidden>
        <button class="button" type="submit">Прив’язати Steam</button>
        <p class="muted mt-2">Після прив’язки твій акаунт, лобі та записи будуть доступні й через вхід зі Steam.</p>
      </form>
      <button class="button secondary mt-4" type="button" id="account-logout">Вийти</button>
    </div>
    <p id="account-status" class="board-notice" role="status"></p>
  </dialog>
  <footer class="site-footer"><div class="shell"><strong>Gaming Hub</strong><span>Українська ігрова спільнота</span><a href="contacts.html">Зворотний зв’язок</a></div></footer>
</body>
</html>
`;

await Promise.all(pages.map(page => writeFile(page[0], template(...page).replace(/[ \t]+$/gm, ""))));
