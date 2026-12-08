import {findTeamMatches} from './widget.js';

const form = document.querySelector('#filters');
const {game, platform, size} = form.elements;
const status = document.querySelector('#lobby-status');
const sizeError = document.querySelector('#size-error');
const results = document.querySelector('#lobby-results');
const retry = document.querySelector('#retry');
let catalog;

function render() {
  if (!catalog) return;
  const {matches, sizeError: error, message} = findTeamMatches(catalog.lobbies, game.value, platform.value, size.value);
  size.setAttribute('aria-invalid', String(Boolean(error)));
  sizeError.textContent = error ?? '';
  status.textContent = error ? 'Перевір кількість гравців.' : message;
  results.replaceChildren(...matches.map(lobby => {
    const article = document.createElement('article');
    article.className = 'panel';
    const game = document.createElement('p');
    game.className = 'eyebrow';
    game.textContent = catalog.games[lobby.game] + ' · ' + (lobby.platform === 'pc' ? 'ПК' : 'Консоль');
    const title = document.createElement('h3');
    title.textContent = lobby.title;
    const description = document.createElement('p');
    description.textContent = lobby.detail;
    description.className = 'muted';
    const seats = document.createElement('p');
    seats.className = 'seats';
    seats.textContent = 'Вільних місць: ' + lobby.seats;
    article.append(game, title, description, seats);
    return article;
  }));
}

async function load() {
  status.textContent = 'Завантажуємо каталог…';
  retry.hidden = true;
  try {
    const response = await fetch('./data.json', {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    if (!data.games || !Array.isArray(data.lobbies) || data.lobbies.some(lobby =>
      !data.games[lobby.game] || !['pc','console'].includes(lobby.platform) ||
      !Number.isInteger(lobby.seats) || lobby.seats < 1 ||
      typeof lobby.title !== 'string' || typeof lobby.detail !== 'string')) {
      throw new Error('Unexpected catalog format');
    }
    catalog = data;
    game.replaceChildren(new Option('Усі ігри', 'any'), ...Object.entries(catalog.games).map(([id, name]) => new Option(name, id)));
    render();
  } catch {
    status.textContent = 'Каталог тимчасово недоступний.';
    retry.hidden = false;
  }
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', render);
retry.addEventListener('click', load);
load();
