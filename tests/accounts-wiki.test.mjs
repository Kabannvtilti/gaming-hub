import test from 'node:test';
import assert from 'node:assert/strict';
import {accountEndpoint, accountFrom} from '../server/accounts.mjs';
import {wikiSearch} from '../server/wiki-search.mjs';

test('registration and login share a profile across sessions and logout revokes just one session', async () => {
  const data = new Map();
  const store = {
    async getWithMetadata(key) { return data.has(key) ? {data: data.get(key), etag: '1'} : null; },
    async setJSON(key,value,options) {
      if (options.onlyIfNew && data.has(key)) return {modified:false};
      data.set(key,value);
      return {modified:true};
    },
    async delete(key) { data.delete(key); }
  };
  const base = 'https://example.test';
  const call = (payload, cookie) => new Request(base + '/api/account', {
    method: 'POST', headers: {Origin:base, 'Content-Type':'application/json', ...(cookie ? {Cookie:cookie} : {})},
    body: JSON.stringify(payload)
  });
  const identity = {username:'test_player', password:'synthetic-test-password', nickname:'Пілот', steamId:'76561197960265729'};
  const registration = await accountEndpoint(call({...identity,action:'register'}), store);
  assert.equal(registration.status, 201);
  const firstCookie = registration.headers.get('set-cookie');
  assert.match(firstCookie,/HttpOnly.*SameSite=Lax.*Secure/);
  assert.equal(JSON.stringify([...data]).includes(identity.password),false);
  assert.deepEqual(await registration.json(),{profile:{nickname:identity.nickname,steamId:identity.steamId}});
  const login = await accountEndpoint(call({...identity,action:'login'}), store);
  assert.equal(login.status,200);
  const second = login.headers.get('set-cookie').split(';')[0];
  const first = firstCookie.split(';')[0];
  await accountEndpoint(call({action:'logout'},first),store);
  assert.equal(await accountFrom(call({action:'logout'},first),store),null);
  assert.equal((await accountFrom(call({action:'logout'},second),store)).profile.nickname,identity.nickname);
});

test('external wiki combines an arbitrary game name with both keywords and returns article links', async () => {
  const result = await wikiSearch(new Request('https://example.test/api/wiki?game=Terraria&q=Journey%20End'), async endpoint => {
    assert.equal(endpoint.hostname, 'en.wikipedia.org');
    assert.equal(endpoint.searchParams.get('srsearch'), '"Terraria" Journey End');
    return Response.json({query:{search:[{pageid:123,title:'Terraria'}]}});
  });
  assert.deepEqual((await result.json()).results.map(row=>row.url),['https://en.wikipedia.org/?curid=123']);
});

test('wiki accepts keywords without a game and uses English gaming terms if the Ukrainian search is empty', async () => {
  const result = await wikiSearch(new Request('https://hub.example/api/wiki?q=боси'), async endpoint => {
    if (endpoint.hostname==='uk.wikipedia.org') {
      assert.equal(endpoint.searchParams.get('srsearch'),'боси');
      return Response.json({query:{search:[]}});
    }
    assert.equal(endpoint.hostname,'en.wikipedia.org');
    assert.equal(endpoint.searchParams.get('srsearch'),'bosses');
    return Response.json({query:{search:[{pageid:123,title:'Boss (video games)'}]}});
  });
  assert.equal((await result.json()).results[0].title,'Boss (video games)');
});

test('wiki labels a broader game-only result when the requested keywords are absent', async () => {
  const result = await wikiSearch(new Request('https://hub.example/api/wiki?game=Terraria&q=unique'), async endpoint => {
    const exact = endpoint.searchParams.get('srsearch') === '"Terraria"';
    return Response.json({query:{search:exact?[{pageid:123,title:'Terraria'}]:[]}});
  });
  assert.equal((await result.json()).broadened,true);
});
