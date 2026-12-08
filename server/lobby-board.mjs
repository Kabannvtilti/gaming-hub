import {createHash} from 'node:crypto';
import data from '../data.json' with {type: 'json'};

const {games} = data;
const modes = new Set(['Звичайний', 'Змагальний', 'Кооператив']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const week = 7 * 24 * 60 * 60 * 1000;
const key = 'board-v1';
const json = (body, status = 200) => Response.json(body, {
  status,
  headers: {'Cache-Control': 'private, no-store', Vary: 'Authorization', 'X-Content-Type-Options': 'nosniff'}
});
const error = (message, status) => json({message}, status);
const validSeats = value => Number.isInteger(value) && value >= 1 && value <= 6;

function visitor(request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/i)?.[1];
  return token && createHash('sha256').update(token).digest('hex');
}

function publicLobbies(items, person) {
  return items.map(({owner, roster, expiresAt, ...lobby}) => ({
    ...lobby,
    shared: true,
    total: lobby.seats,
    seats: lobby.seats - Object.values(roster).reduce((sum, size) => sum + size, 0),
    reserved: roster[person] ?? 0,
    owned: owner === person
  }));
}

function mutate(items, action, person, now) {
  if (!action || !uuid.test(action.id ?? '')) return {error: 'Некоректний ідентифікатор лобі.', status: 400};
  const {id} = action;
  const lobby = items.find(item => item.id === id);
  if (action.type === 'create') {
    if (lobby?.owner === person) return {changed: false};
    if (lobby) return {error: 'Цей ідентифікатор уже зайнятий.', status: 409};
    const {title, detail, game, platform, seats, startsAt, mode} = action;
    const name = typeof title === 'string' ? title.trim() : '';
    if (name.length < 3 || name.length > 60 || typeof detail !== 'string' || detail.length > 180 ||
        typeof game !== 'string' || !Object.hasOwn(games, game) ||
        !['pc', 'console'].includes(platform) || !validSeats(seats) || !modes.has(mode) ||
        (startsAt !== 0 && (!Number.isSafeInteger(startsAt) || startsAt <= now || startsAt > now + week))) {
      return {error: 'Перевір назву, режим, кількість місць і дату в межах наступних 7 днів.', status: 400};
    }
    if (items.length >= 80 || items.filter(item => item.owner === person).length >= 6) {
      return {error: 'Досягнуто ліміту відкритих лобі. Закрий старе або зачекай.', status: 429};
    }
    items.unshift({id, title: name, detail: detail.trim(), game, platform, seats, startsAt, mode,
      owner: person, roster: {}, expiresAt: now + week});
    return {changed: true};
  }
  if (!['close', 'reserve', 'cancel'].includes(action.type)) return {error: 'Невідома дія.', status: 400};
  if (!lobby) return {error: 'Це лобі вже закрили або воно більше не доступне.', status: 404};
  if (action.type === 'close') {
    if (lobby.owner !== person) return {error: 'Закрити лобі може лише його автор.', status: 403};
    items.splice(items.indexOf(lobby), 1);
    return {changed: true};
  }
  if (action.type === 'cancel') {
    if (!lobby.roster[person]) return {changed: false};
    delete lobby.roster[person];
    return {changed: true};
  }
  if (lobby.owner === person) return {error: 'Ці місця призначені для запрошених гравців.', status: 403};
  if (!validSeats(action.seats)) return {error: 'Кількість гравців має бути від 1 до 6.', status: 400};
  if (lobby.roster[person] === action.seats) return {changed: false};
  const otherSeats = Object.entries(lobby.roster).reduce((sum, [member, size]) =>
    member === person ? sum : sum + size, 0);
  if (lobby.seats - otherSeats < action.seats) {
    return {error: 'Інша група вже зайняла частину місць. Перевір доступну кількість.', status: 409};
  }
  lobby.roster[person] = action.seats;
  return {changed: true};
}

export async function lobbyBoard(request, store) {
  const person = visitor(request);
  if (request.method !== 'GET' && request.method !== 'POST') return error('Метод не підтримується.', 405);
  try {
    const now = Date.now();
    const read = async () => {
      const snapshot = await store.getWithMetadata(key, {type: 'json', consistency: 'strong'});
      return {snapshot, items: (snapshot?.data ?? []).filter(item => item.expiresAt > now)};
    };
    if (request.method === 'GET') return json({lobbies: publicLobbies((await read()).items, person)});
    const origin = request.headers.get('Origin');
    if (!person || (origin && origin !== new URL(request.url).origin)) return error('Онови сторінку й повтори дію.', 403);
    const body = await request.text();
    if (body.length > 2048) return error('Завеликі дані.', 413);
    let command;
    try { command = JSON.parse(body); } catch { return error('Некоректні дані.', 400); }
    for (let attempt = 0; attempt < 8; attempt++) {
      const {snapshot, items} = await read();
      const result = mutate(items, command, person, now);
      if (result.error) return error(result.error, result.status);
      if (!result.changed) return json({lobbies: publicLobbies(items, person)});
      if (snapshot && !snapshot.etag) throw new Error('Missing lobby revision');
      const write = await store.setJSON(key, items, snapshot ? {onlyIfMatch: snapshot.etag} : {onlyIfNew: true});
      if (write.modified) return json({lobbies: publicLobbies(items, person)});
    }
    return error('Лобі одночасно оновлюють інші гравці. Спробуй ще раз.', 409);
  } catch (cause) {
    console.error('Lobby store unavailable:', cause instanceof Error ? cause.name : 'unknown');
    return error('Спільна дошка тимчасово недоступна.', 503);
  }
}
