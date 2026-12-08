const storageKey = 'gaming-hub-lobbies-v1';
const emptyState = () => ({created: [], joined: {}});

export const platforms = {pc: 'ПК', console: 'Консоль'};
export const dateFormat = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
});

export function readLobbyState() {
  try {
    const state = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(state?.created) && state.joined && typeof state.joined === 'object') return state;
  } catch {
    // The board still works for the current visit if storage is unavailable.
  }
  return emptyState();
}

export function writeLobbyState(state) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function onLobbyStorageChange(update) {
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) update();
  });
}

export function withinSeats(value) {
  return /^[1-6]$/.test(String(value));
}

export function listLobbies(data, state) {
  return [...state.created, ...data.lobbies].map(lobby => {
    const entry = state.joined[lobby.id];
    const reserved = withinSeats(entry) && Number(entry) <= lobby.seats ? Number(entry) : 0;
    return {...lobby, total: lobby.seats, seats: lobby.seats - reserved, reserved};
  });
}

export function schedule(lobby) {
  if (lobby.local || lobby.shared) {
    return lobby.startsAt ? dateFormat.format(new Date(lobby.startsAt)) : 'Час за домовленістю';
  }
  return lobby.time ? 'Щодня о ' + lobby.time + ' за Києвом' : 'Час за домовленістю';
}

export async function fetchLobbies() {
  const response = await fetch('./data.json', {signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('Помилка завантаження каталогу');
  const data = await response.json();
  if (!data.games || !Array.isArray(data.lobbies) || data.lobbies.some(lobby =>
    !Object.hasOwn(data.games, lobby.game) || !Object.hasOwn(platforms, lobby.platform) ||
    !/^[a-z0-9-]+$/.test(lobby.id) || !withinSeats(lobby.seats) ||
    typeof lobby.title !== 'string' || typeof lobby.detail !== 'string')) {
    throw new Error('Помилка формату каталогу');
  }
  return data;
}

export function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function lobbyCard(lobby, games, action, compact = false) {
  const card = element('article', 'panel lobby-card');
  card.dataset.game = lobby.game;
  const game = element('p', 'lobby-game', games[lobby.game] + ' · ' + platforms[lobby.platform]);
  const title = element('h3', '', lobby.title);
  const time = element('p', 'lobby-time', schedule(lobby));
  const note = element('p', 'muted lobby-description', lobby.detail);
  const seatLabel = lobby.local ? 'Потрібно гравців: ' + lobby.total : 'Вільні місця: ' + lobby.seats + ' із ' + lobby.total;
  const seats = element('p', 'lobby-seats', seatLabel);
  const bar = element('progress', 'lobby-progress');
  bar.max = lobby.total;
  bar.value = lobby.seats;
  bar.setAttribute('aria-label', 'Вільні місця в лобі');
  const label = lobby.local ? 'Локальна чернетка'
    : lobby.reserved ? 'Твій запис: ' + lobby.reserved
    : lobby.owned ? 'Твоє лобі'
    : lobby.shared ? (lobby.seats ? 'Відкрите лобі' : 'Місць немає') : 'Демо-лобі';
  const meta = element('p', 'lobby-type', label);
  const bottom = element('div', 'lobby-card-footer');
  bottom.append(meta, action);
  card.append(game, title, time);
  if (!compact) card.append(note);
  card.append(seats);
  if (!lobby.local) card.append(bar);
  card.append(bottom);
  return card;
}
