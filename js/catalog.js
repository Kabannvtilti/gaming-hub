import {findTeamMatches} from './widget.js';
import {sharedLobbies, watchLobbies} from './lobby-api.js';
import {signedInProfile, steamLoginHref} from './account.js';
import {
  element, fetchLobbies, listLobbies, lobbyCard, onLobbyStorageChange,
  platforms, readLobbyState, schedule, withinSeats, writeLobbyState
} from './lobbies-data.js';

const form = document.querySelector('#filters');
const {game, platform, size} = form.elements;
const status = document.querySelector('#lobby-status');
const notice = document.querySelector('#board-notice');
const syncStatus = document.querySelector('#sync-status');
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
const publish = document.querySelector('#publish-draft');
let catalog;
let state = readLobbyState();
let persistent = true;
let active;
let opener;
let shared = [];
let serverReady = false;
let requestNumber = 0;
let changing = false;
let draft;
let createId;

const allLobbies = () => [...shared, ...listLobbies(catalog, state)];

function syncDetails() {
  if (!detail.open) return;
  const current = allLobbies().find(lobby => lobby.id === active);
  if (current) renderDetails(current);
  else {
    notice.textContent = 'Це лобі закрито.';
    detail.close();
  }
}

async function refresh() {
  if (changing) return;
  const id = ++requestNumber;
  try {
    const lobbies = await sharedLobbies();
    if (id !== requestNumber) return;
    const redraw = JSON.stringify(shared) !== JSON.stringify(lobbies);
    shared = lobbies;
    serverReady = true;
    if (catalog) create.disabled = false;
    syncStatus.textContent = 'Спільні лобі оновлюються автоматично.';
    if (redraw) render();
    syncDetails();
    openLinkedLobby();
  } catch {
    if (id !== requestNumber) return;
    serverReady = false;
    create.disabled = true;
    syncStatus.textContent = 'Спільна дошка тимчасово недоступна. Повторюємо підключення…';
  }
}

async function submitShared(command) {
  if (changing) return false;
  requestNumber++;
  changing = true;
  try {
    shared = await sharedLobbies(command);
    render();
    syncDetails();
    return true;
  } finally {
    changing = false;
  }
}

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
  const lobbies = allLobbies();
  const personal = lobbies.filter(lobby => lobby.local || lobby.owned || lobby.reserved);
  document.querySelector('#lobby-list-title').textContent = mine.checked ? 'Мої лобі' : 'Доступні лобі';
  mineCount.textContent = String(personal.length);
  const candidates = mine.checked
    ? personal.map(lobby => ({...lobby, availableForFilter: lobby.seats + lobby.reserved}))
    : lobbies;
  let found = findTeamMatches(candidates.map(lobby => ({...lobby, seats: lobby.availableForFilter ?? lobby.seats})),
    game.value, platform.value, size.value);
  found.matches = found.matches.map(lobby => lobby.availableForFilter === undefined
    ? lobby : {...lobby, seats: lobby.availableForFilter - lobby.reserved});
  if (mine.checked && !personal.length && !found.sizeError) {
    found.message = 'Тут з’являться створені лобі й твої записи.';
  }
  if (!mine.checked && document.querySelector('#show-full').checked && !found.sizeError) {
    const full = lobbies.filter(lobby => lobby.shared && !lobby.seats &&
      (game.value === 'any' || lobby.game === game.value) &&
      (platform.value === 'any' || lobby.platform === platform.value));
    if (full.length) {
      const matches = [...found.matches, ...full];
      found = {matches, message: 'Знайдено лобі: ' + matches.length};
    }
  }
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
    ? 'Чернетка з попередньої версії. Ти можеш опублікувати її на спільній дошці.'
    : lobby.shared ? 'Спільне лобі. Записи синхронізуються між пристроями.'
    : 'Демо-лобі. Запис і кількість місць змінюються лише в цьому браузері.';
  detailForm.hidden = lobby.local || lobby.owned;
  share.hidden = lobby.local;
  remove.hidden = !(lobby.local || lobby.owned);
  remove.textContent = lobby.owned ? 'Закрити лобі для всіх' : 'Видалити чернетку';
  publish.hidden = !lobby.local;
  publish.disabled = !serverReady;
  document.querySelector('#players-field').hidden = Boolean(lobby.reserved) || lobby.seats === 0;
  group.max = Math.max(1, lobby.seats);
  reserve.disabled = !lobby.reserved && lobby.seats === 0;
  reserve.textContent = lobby.reserved ? 'Скасувати запис' : lobby.seats ? 'Записати групу' : 'Вільних місць немає';
  document.querySelector('#lobby-profile').textContent = signedInProfile
    ? 'Ти: ' + signedInProfile.nickname + ' · Steam ID: ' + signedInProfile.steamId +
      (signedInProfile.steamVerified ? ' · Підтверджено Steam' : '')
    : 'Увійди, щоб записатися зі своїм ніком і Steam ID.';
  const steamLogin = document.querySelector('#lobby-steam-login');
  steamLogin.hidden = Boolean(signedInProfile);
  steamLogin.href = steamLoginHref(location.pathname + '#' + lobby.id);
  const players = lobby.players ?? [];
  document.querySelector('#lobby-players').hidden = !players.length;
  document.querySelector('#lobby-player-list').replaceChildren(...players.map(player =>
    element('li', '', player.nickname + ' · Steam ID: ' + player.steamId + (player.size > 1 ? ' · місць: ' + player.size : ''))));
}

function showLobby(id, trigger) {
  const lobby = allLobbies().find(item => item.id === id);
  if (!lobby) return;
  if (!detail.open) opener = trigger;
  active = id;
  group.value = Math.min(Number(size.value) || 1, Math.max(1, lobby.seats));
  detailStatus.textContent = lobby.reserved ? 'Твій запис: ' + lobby.reserved + ' гравців.' : '';
  renderDetails(lobby);
  if (!detail.open) detail.showModal();
}

function resetFilters() {
  form.reset();
}

detailForm.addEventListener('submit', async event => {
  event.preventDefault();
  currentState();
  const lobby = allLobbies().find(item => item.id === active);
  if (!lobby || lobby.local || lobby.owned || changing) return;
  if (!lobby.reserved && (!withinSeats(group.value) || Number(group.value) > lobby.seats)) {
    detailStatus.textContent = 'Введи кількість від 1 до ' + lobby.seats + '.';
    group.focus();
    return;
  }
  if (lobby.shared) {
    reserve.disabled = true;
    try {
      await submitShared({type: lobby.reserved ? 'cancel' : 'reserve', id: active, seats: Number(group.value)});
      detailStatus.textContent = lobby.reserved ? 'Запис скасовано.' : 'Групу записано.';
    } catch (error) {
      await refresh();
      detailStatus.textContent = error.message;
    } finally {
      syncDetails();
    }
    return;
  }
  if (lobby.reserved) {
    delete state.joined[active];
    commit('Запис скасовано.');
  } else {
    state.joined[active] = Number(group.value);
    commit('Групу записано. Запис видно в «Моїх лобі».');
  }
  render();
  renderDetails(allLobbies().find(item => item.id === active));
  detailStatus.textContent = lobby.reserved ? 'Запис скасовано.' : 'Групу записано.';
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
    detailStatus.textContent = 'Посилання на лобі скопійовано.';
  } catch {
    history.replaceState(null, '', url);
    detailStatus.textContent = 'Адресний рядок містить посилання на це лобі.';
  }
});

remove.addEventListener('click', async () => {
  if (changing) return;
  const lobby = allLobbies().find(item => item.id === active);
  if (lobby?.shared) {
    if (!lobby.owned || !window.confirm('Закрити це лобі для всіх і скасувати записи?')) return;
    try { await submitShared({type: 'close', id: lobby.id}); }
    catch (error) { detailStatus.textContent = error.message; }
    return;
  }
  currentState();
  state.created = state.created.filter(item => item.id !== active);
  commit('Твоє лобі закрито.');
  render();
  detail.close();
});

function showCreate(previous) {
  draft = previous;
  createId = crypto.randomUUID();
  createForm.reset();
  if (previous) {
    const fields = createForm.elements;
    fields.title.value = previous.title;
    fields.detail.value = previous.detail;
    fields.game.value = previous.game;
    fields.platform.value = previous.platform;
    fields.mode.value = previous.mode;
    fields.seats.value = previous.total;
  }
  createError.textContent = '';
  createDialog.showModal();
}
create.addEventListener('click', () => showCreate());
publish.addEventListener('click', () => {
  const previous = allLobbies().find(item => item.id === active);
  if (!previous?.local) return;
  detail.close();
  showCreate(previous);
});
document.querySelector('#cancel-create').addEventListener('click', () => createDialog.close());
createForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (changing) return;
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
      (time && (!Number.isFinite(startsAt) || startsAt <= Date.now() || startsAt > Date.now() + 604800000))) {
    createError.textContent = 'Перевір назву, кількість місць і дату в межах наступних 7 днів.';
    return;
  }
  const submit = createForm.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    await submitShared({type: 'create', id: createId, title, game: choice, platform: device,
      seats: Number(seats), detail: description, startsAt, mode: input.get('mode')});
  } catch (error) {
    createError.textContent = error.message;
    return;
  } finally {
    submit.disabled = false;
  }
  if (draft) {
    currentState();
    state.created = state.created.filter(item => item.id !== draft.id);
    writeLobbyState(state);
  }
  notice.textContent = 'Лобі опубліковано на спільній дошці.';
  createForm.reset();
  createDialog.close();
  mine.checked = true;
  resetFilters();
  render();
  results.querySelector('button')?.focus();
});

function openLinkedLobby() {
  if (catalog && !detail.open && !createDialog.open && location.hash.length > 1) showLobby(location.hash.slice(1));
}

async function load() {
  status.textContent = 'Завантажуємо каталог…';
  retry.hidden = true;
  try {
    catalog = await fetchLobbies();
    const gameOptions = Object.entries(catalog.games).map(([id, name]) => new Option(name, id));
    game.replaceChildren(new Option('Усі ігри', 'any'), ...gameOptions);
    createForm.elements.game.replaceChildren(new Option('Обери гру', ''), ...gameOptions.map(option => option.cloneNode(true)));
    create.disabled = !serverReady;
    render();
    openLinkedLobby();
  } catch {
    status.textContent = 'Каталог тимчасово недоступний.';
    retry.hidden = false;
  }
}

form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', () => {
  render();
});
mine.addEventListener('change', render);
document.querySelector('#reset-filters').addEventListener('click', () => {
  resetFilters();
  mine.checked = false;
  document.querySelector('#show-full').checked = false;
  render();
});
document.querySelector('#show-full').addEventListener('change', render);
retry.addEventListener('click', load);
window.addEventListener('hashchange', openLinkedLobby);
window.addEventListener('gaming-hub-profile', () => {
  if (catalog) syncDetails();
  refresh();
});
onLobbyStorageChange(() => {
  state = readLobbyState();
  persistent = true;
  render();
  if (catalog) syncDetails();
});
load();
refresh();
watchLobbies(refresh);
