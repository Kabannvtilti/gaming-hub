import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lobbyBoard} from '../server/lobby-board.mjs';

function fixture() {
  let state;
  let revision = 0;
  const store = {
    async getWithMetadata() {
      return state ? {data: structuredClone(state), etag: String(revision)} : null;
    },
    async setJSON(key, items, terms) {
      if (terms.onlyIfNew ? state : terms.onlyIfMatch !== String(revision)) return {modified: false};
      state = structuredClone(items);
      revision++;
      return {modified: true};
    }
  };
  return (name, command) => lobbyBoard(new Request('https://example.org/api/lobbies', {
    method: command ? 'POST' : 'GET',
    headers: {Authorization: 'Bearer ' + name.repeat(64), Origin: 'https://example.org'},
    body: command ? JSON.stringify(command) : undefined
  }), store);
}

test('shared lobbies keep ownership and records private and cannot oversell the last seat', async () => {
  const call = fixture();
  const id = randomUUID();
  const create = {type: 'create', id, title: 'Вечірній матч', detail: '', game: 'cs2',
    platform: 'pc', seats: 1, startsAt: 0, mode: 'Змагальний'};
  assert.equal((await call('a', create)).status, 200);
  const retry = await (await call('a', create)).json();
  assert.equal(retry.lobbies.length, 1);

  const guest = await (await call('b')).json();
  assert.equal(guest.lobbies[0].owned, false);
  assert.equal(guest.lobbies[0].seats, 1);
  assert.ok(!('roster' in guest.lobbies[0]));
  assert.ok(!('owner' in guest.lobbies[0]));

  const reserve = {type: 'reserve', id, seats: 1};
  const simultaneous = await Promise.all([call('b', reserve), call('c', reserve)]);
  assert.deepEqual(simultaneous.map(response => response.status).sort(), [200, 409]);
  const winner = simultaneous[0].ok ? 'b' : 'c';
  const other = winner === 'b' ? 'c' : 'b';
  assert.equal((await (await call(other)).json()).lobbies[0].seats, 0);
  assert.equal((await (await call(winner)).json()).lobbies[0].reserved, 1);
  assert.equal((await call(winner, {type: 'cancel', id})).status, 200);
  assert.equal((await (await call(other)).json()).lobbies[0].seats, 1);
  assert.equal((await call(other, {type: 'close', id})).status, 403);
  assert.equal((await call('a', {type: 'close', id})).status, 200);
  assert.deepEqual((await (await call(other)).json()).lobbies, []);
});
