import {element} from './lobbies-data.js';
import {recommendArticles, wikiArticles} from './wiki-recommendations.js';

const articles = [...wikiArticles,
  {game: 'cs2', topic: 'basics', title: 'Counter-Strike 2: довідник гри',
    source: 'Counter-Strike Wiki · Fandom', url: 'https://counterstrike.fandom.com/wiki/Counter-Strike_2',
    summary: 'Основна сторінка гри з посиланнями на режими, карти та спорядження.'},
  {game: 'valorant', topic: 'basics', title: 'VALORANT: енциклопедія гри',
    source: 'VALORANT Wiki · Fandom', url: 'https://valorant.fandom.com/wiki/VALORANT',
    summary: 'Неофіційний довідник агентів, карт, зброї та режимів.'},
  {game: 'minecraft', topic: 'basics', title: 'Minecraft: перші кроки',
    source: 'Minecraft Wiki', url: 'https://minecraft.wiki/w/Tutorial%3ABeginner%27s_guide',
    summary: 'Що зібрати та підготувати у перший день виживання.'},
  {game: 'valorant', topic: 'basics', title: 'VALORANT: карти',
    source: 'Riot Games · офіційний сайт', url: 'https://playvalorant.com/en-us/maps/',
    summary: 'Огляд карт і маршрутів для підготовки до матчу.'}
];
const form = document.querySelector('#wiki-filters');
const results = document.querySelector('#wiki-results');
const status = document.querySelector('#wiki-status');
const count = document.querySelector('#wiki-saved-count');
const external = document.querySelector('#wiki-external');
const externalStatus = document.querySelector('#wiki-external-status');
const externalList = document.querySelector('#wiki-external-list');
const gameNames = {cs2: 'Counter-Strike 2', dota2: 'Dota 2', minecraft: 'Minecraft', valorant: 'VALORANT', apex: 'Apex Legends'};
const topicKeywords = {team: 'team', coop: 'multiplayer', survival: 'survival', basics: ''};
const normalized = value => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
let pending;
const key = 'gaming-hub-wiki-saved-v1';
let saved = new Set();
try {
  const entries = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(entries)) saved = new Set(entries.filter(url => articles.some(article => article.url === url)));
} catch {}

function render() {
  const {search, game, topic, saved: savedOnly} = form.elements;
  const selectedGame = normalized(game.value);
  const gameId = selectedGame
    ? Object.keys(gameNames).find(id => normalized(id) === selectedGame || normalized(gameNames[id]) === selectedGame) ?? 'other'
    : 'any';
  const tokens = search.value.toLocaleLowerCase('uk-UA').trim().split(/\s+/).filter(Boolean);
  const matches = recommendArticles(articles, gameId, topic.value).filter(article => {
    const haystack = [article.title, article.summary, article.source].join(' ').toLocaleLowerCase('uk-UA');
    return (!savedOnly.checked || saved.has(article.url)) && tokens.every(token => haystack.includes(token));
  });
  count.textContent = String(saved.size);
  status.textContent = matches.length ? 'У бібліотеці Gaming Hub: ' + matches.length : 'У бібліотеці Gaming Hub збігів немає.';
  results.replaceChildren(...matches.map((article, index) => {
    const card = element('article', 'panel wiki-card');
    const name = element('h3', '', article.title);
    const source = element('p', 'eyebrow', article.source);
    const summary = element('p', 'muted', article.summary);
    const footer = element('div', 'dialog-actions');
    const link = element('a', 'lobby-cta', 'Відкрити статтю ↗');
    link.href = article.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Відкрити статтю «' + article.title + '» у новій вкладці');
    const marked = saved.has(article.url);
    const save = element('button', 'button secondary wiki-save', marked ? '★ Збережено' : '☆ Зберегти');
    save.type = 'button';
    save.setAttribute('aria-pressed', String(marked));
    save.setAttribute('aria-label', (marked ? 'Збережено: ' : 'Зберегти: ') + article.title);
    save.addEventListener('click', () => {
      if (saved.has(article.url)) saved.delete(article.url);
      else saved.add(article.url);
      try { localStorage.setItem(key, JSON.stringify([...saved])); } catch {}
      render();
      (results.querySelectorAll('.wiki-save')[index] || form.elements.saved).focus();
    });
    footer.append(link, save);
    card.append(source, name, summary, footer);
    return card;
  }));
}

function resetExternal() {
  pending?.abort();
  external.hidden = true;
}

form.addEventListener('input', () => { resetExternal(); render(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  pending?.abort();
  pending = new AbortController();
  const {signal} = pending;
  const game = form.elements.game.value.trim();
  const keywords = form.elements.search.value.trim();
  const extra = topicKeywords[form.elements.topic.value] || '';
  external.hidden = false;
  externalList.replaceChildren();
  if (Math.max(game.length,keywords.length,extra.length) < 2) {
    externalStatus.textContent = 'Введи назву гри або ключові слова.';
    form.elements.search.focus();
    return;
  }
  externalStatus.textContent = 'Шукаємо статті…';
  try {
    const alias = normalized(game);
    const params = new URLSearchParams({game: Object.hasOwn(gameNames, alias) ? gameNames[alias] : game,
      q: [keywords, extra].filter(Boolean).join(' ').slice(0,100)});
    const response = await fetch('/api/wiki?' + params, {signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])});
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    if (signal.aborted) return;
    externalStatus.textContent = data.broadened
      ? 'За всіма словами збігів немає. Показано статті про гру: ' + data.results.length
      : data.results.length ? 'Знайдено статей: ' + data.results.length : 'За цими словами статей не знайдено.';
    externalList.replaceChildren(...data.results.map(article => {
      const item = element('li', 'panel');
      const link = element('a', 'lobby-cta', article.title);
      link.href = article.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      item.append(element('p', 'muted', article.source), link);
      return item;
    }));
  } catch (error) {
    if (!signal.aborted) externalStatus.textContent = error.message && error.name !== 'TimeoutError' && error.name !== 'SyntaxError'
      ? error.message : 'Зовнішній пошук тимчасово недоступний.';
  }
});
form.addEventListener('reset', () => queueMicrotask(() => { resetExternal(); render(); }));
render();
