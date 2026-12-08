import {findTeamMatches} from './widget.js';
import {
  element, fetchLobbies, listLobbies, lobbyCard, onLobbyStorageChange,
  platforms, readLobbyState, schedule, withinSeats, writeLobbyState
} from './lobbies-data.js';

const form = document.querySelector('#filters');
const {game, platform, size} = form.elements;
const status = document.querySelector('#lobby-status');
const notice = document.querySelector('#board-notice');
const sizeError = document.querySelector('#size-error');
const results = document.querySelector('#lobby-results');
const retry = document.querySelector('#retry');
const mine = document.querySelector('#mine-only');
const mineCount = document.querySelector('#mine-count');
const create = document.querySelector('#create-lobby');
const createDialog = document.querySelector('#create-dialog');
const createForm = document.querySelector('#create-form');
const createError = document.querySelector('#create-error');
const detail = document.querySelector('#lobby-dialog');
const detailForm = document.querySelector('#reservation-form');
const group = detailForm.elements.players;
const detailStatus = document.querySelector('#reservation-status');
const reserve = document.querySelector('#reserve-seat');
const remove = document.querySelector('#remove-lobby');
const share = document.querySelector('#share-lobby');
let catalog;
let state = readLobbyState();
let persistent = true;
let active;
let opener;

function commit(message) {
  persistent = writeLobbyState(state);
  notice.textContent = message + (persistent ? '' : ' Зміни збережено лише до закриття сторінки.');
}

function currentState() {
  // Re-read the latest browser state before modifying it, including edits in another tab.
  if (persistent) state = readLobbyState();
  return state;
}

function render() {
  if (!catalog) return;
  const lobbies = listLobbies(catalog, state);
  const personal = lobbies.filter(lobby => lobby.local || lobby.reserved);
  document.querySelector('#lobby-list-title').textContent = mine.checked ? 'Мої лобі' : 'Доступні лобі';
  mineCount.textContent = String(personal.length);
  const found = mine.checked
    ? {matches: personal, message: personal.length ? 'Твої лобі та записи: ' + personal.length : 'Тут з’являться створені лобі й твої записи.'}
    : findTeamMatches(lobbies, game.value, platform.value, size.value);
  size.setAttribute('aria-invalid', String(Boolean(found.sizeError)));
  sizeError.textContent = found.sizeError ?? '';
  status.textContent = found.sizeError ? 'Перевір кількість гравців.' : found.message;
  results.replaceChildren(...found.matches.map(lobby => {
    const button = element('button', 'lobby-cta', 'Деталі →');
    button.type = 'button';
    button.setAttribute('aria-label', 'Деталі лобі «' + lobby.title + '»');
    button.addEventListener('click', () => showLobby(lobby.id, button));
    return lobbyCard(lobby, catalog.games, button);
  }));
}

function renderDetails(lobby) {
  document.querySelector('#detail-title').textContent = lobby.title;
  document.querySelector('#detail-game').textContent = catalog.games[lobby.game] + ' · ' + platforms[lobby.platform];
  document.querySelector('#detail-description').textContent = lobby.detail;
  document.querySelector('#detail-time').textContent = schedule(lobby);
  document.querySelector('#detail-mode').textContent = lobby.mode || 'За домовленістю';
  document.querySelector('#detail-seats').textContent = lobby.local ? String(lobby.total) : lobby.seats + ' із ' + lobby.total;
  document.querySelector('#detail-scope').textContent = lobby.local
    ? 'Створено в цьому браузері. Інші гравці не бачать це лобі.'
    : 'Демо-лобі. Запис і кількість місць змінюються лише в цьому браузері.';
  detailForm.hidden = lobby.local;
  share.hidden = lobby.local;
  remove.hidden = !lobby.local;
  document.querySelector('#players-field').hidden = Boolean(lobby.reserved) || lobby.seats === 0;
  group.max = Math.max(1, lobby.seats);
  reserve.disabled = !lobby.reserved && lobby.seats === 0;
  reserve.textContent = lobby.reserved ? 'Скасувати запис' : lobby.seats ? 'Записати групу' : 'Вільних місць немає';
  detailStatus.textContent = lobby.reserved ? 'Твій запис: ' + lobby.reserved + ' гравців.' : '';
}

function showLobby(id, trigger) {
  const lobby = listLobbies(catalog, state).find(item => item.id === id);
  if (!lobby) return;
  if (!detail.open) opener = trigger;
  active = id;
  group.value = Math.min(Number(size.value) || 1, Math.max(1, lobby.seats));
  renderDetails(lobby);
  if (!detail.open) detail.showModal();
}

function resetFilters() {
  form.reset();
}

detailForm.addEventListener('submit', event => {
  event.preventDefault();
  currentState();
  const lobby = listLobbies(catalog, state).find(item => item.id === active);
  if (!lobby || lobby.local) return;
  if (lobby.reserved) {
    delete state.joined[active];
    commit('Запис скасовано.');
  } else {
    if (!withinSeats(group.value) || Number(group.value) > lobby.seats) {
      detailStatus.textContent = 'Введи кількість від 1 до ' + lobby.seats + '.';
      group.focus();
      return;
    }
    state.joined[active] = Number(group.value);
    commit('Групу записано. Запис видно в «Моїх лобі».');
  }
  render();
  renderDetails(listLobbies(catalog, state).find(item => item.id === active));
  if (!detailStatus.textContent) detailStatus.textContent = 'Запис скасовано.';
  if (!persistent) detailStatus.textContent += ' Зміни діють до закриття сторінки.';
});

detail.addEventListener('close', () => {
  if (location.hash.slice(1) === active) history.replaceState(null, '', location.pathname + location.search);
  if (opener?.isConnected) opener.focus();
  else (results.querySelector('button') || mine).focus();
  active = undefined;
});
document.querySelector('#close-lobby').addEventListener('click', () => detail.close());
share.addEventListener('click', async () => {
  if (!active) return;
  const url = new URL(location.href);
  url.hash = active;
  try {
    await navigator.clipboard.writeText(url.href);
    detailStatus.textContent = 'Посилання на демо-лобі скопійовано.';
  } catch {
    history.replaceState(null, '', url);
    detailStatus.textContent = 'Адресний рядок містить посилання на це лобі.';
  }
});

remove.addEventListener('click', () => {
  currentState();
  state.created = state.created.filter(item => item.id !== active);
  commit('Твоє лобі закрито.');
  render();
  detail.close();
});

create.addEventListener('click', () => {
  createError.textContent = '';
  createDialog.showModal();
});
document.querySelector('#cancel-create').addEventListener('click', () => createDialog.close());
createForm.addEventListener('submit', event => {
  event.preventDefault();
  const input = new FormData(createForm);
  const title = String(input.get('title')).trim();
  const description = String(input.get('detail')).trim();
  const choice = input.get('game');
  const device = input.get('platform');
  const seats = input.get('seats');
  const time = input.get('when');
  const startsAt = time ? new Date(time).getTime() : 0;
  if (title.length < 3 || title.length > 60 || description.length > 180 ||
      !Object.hasOwn(catalog.games, choice) || !Object.hasOwn(platforms, device) || !withinSeats(seats) ||
      (time && (!Number.isFinite(startsAt) || startsAt <= Date.now()))) {
    createError.textContent = 'Перевір назву, кількість місць і час гри. Якщо вказуєш час, вибери майбутній.';
    return;
  }
  currentState();
  if (state.created.length >= 30) {
    createError.textContent = 'Можна зберегти до 30 лобі. Закрий одне зі старих.';
    return;
  }
  const id = 'my-' + crypto.randomUUID();
  state.created.unshift({id, title, game: choice, platform: device, seats: Number(seats),
    detail: description, startsAt, local: true, mode: input.get('mode')});
  commit('Лобі створено в цьому браузері.');
  createForm.reset();
  createDialog.close();
  mine.checked = true;
  resetFilters();
  render();
  results.querySelector('button')?.focus();
});

function openLinkedLobby() {
  if (catalog && location.hash.length > 1) showLobby(location.hash.slice(1));
}

async function load() {
  status.textContent = 'Завантажуємо каталог…';
  retry.hidden = true;
  try {
    catalog = await fetchLobbies();
    const gameOptions = Object.entries(catalog.games).map(([id, name]) => new Option(name, id));
    game.replaceChildren(new Option('Усі ігри', 'any'), ...gameOptions);
    createForm.elements.game.replaceChildren(new Option('Обери гру', ''), ...gameOptions.map(option => option.cloneNode(true)));
    create.disabled = false;
    render();
    openLinkedLobby();
  } catch {
    status.textContent = 'Каталог тимчасово недоступний.';
    retry.hidden = false;
  }
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', () => {
  mine.checked = false;
  render();
});
mine.addEventListener('change', render);
document.querySelector('#reset-filters').addEventListener('click', () => {
  resetFilters();
  mine.checked = false;
  render();
});
retry.addEventListener('click', load);
window.addEventListener('hashchange', openLinkedLobby);
onLobbyStorageChange(() => {
  state = readLobbyState();
  persistent = true;
  render();
  const lobby = catalog && listLobbies(catalog, state).find(item => item.id === active);
  if (detail.open && lobby) renderDetails(lobby);
  else if (detail.open) detail.close();
});
load();
