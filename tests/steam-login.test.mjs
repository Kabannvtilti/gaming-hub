import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {steamEndpoint} from '../server/steam-login.mjs';
import {accountFrom, issueAccountSession} from '../server/accounts.mjs';
import {lobbyBoard} from '../server/lobby-board.mjs';

const origin = 'https://hub.example';
const provider = 'https://steamcommunity.com/openid/login';
const steamId = '76561197960265729';

function memoryStore() {
  const data = new Map();
  let revision = 0;
  return {
    async getWithMetadata(key) { return structuredClone(data.get(key) ?? null); },
    async setJSON(key, value, guard) {
      const current = data.get(key);
      if ((guard.onlyIfNew && current) || (guard.onlyIfMatch && current?.etag !== guard.onlyIfMatch)) {
        return {modified:false};
      }
      data.set(key,{data:structuredClone(value),etag:String(++revision)});
      return {modified:true};
    },
    async delete(key) { data.delete(key); }
  };
}

async function exchange(store, next='/lobbies#some-id', accountCookie) {
  const path = accountCookie ? '/api/steam/link' : '/api/steam/start';
  const options = accountCookie ? {method:'POST',headers:{Origin:origin,Cookie:accountCookie}} : {};
  const response = await steamEndpoint(new Request(origin+path+'?'+new URLSearchParams({next}),options),store);
  assert.equal(response.status,303);
  const location = new URL(response.headers.get('Location'));
  assert.equal(location.origin + location.pathname,provider);
  assert.equal(location.searchParams.get('openid.mode'),'checkid_setup');
  const returnTo = location.searchParams.get('openid.return_to');
  const callback = new URL(returnTo);
  const identity = 'https://steamcommunity.com/openid/id/'+steamId;
  const openId = {
    ns:'http://specs.openid.net/auth/2.0', mode:'id_res', op_endpoint:provider, claimed_id:identity,
    identity, return_to:returnTo, response_nonce:new Date().toISOString().replace(/\.\d+Z/,'Z')+'demo',
    assoc_handle:'test', signed:'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    sig:'example'
  };
  Object.entries(openId).forEach(([key,value])=>callback.searchParams.set('openid.'+key,value));
  return {callback, stateCookie:response.headers.get('Set-Cookie').split(';')[0]};
}

const exampleSteam = async url => url === provider
  ? new Response('is_valid:true\n')
  : new Response('<profile><steamID64>'+steamId+'</steamID64><steamID><![CDATA[Нік зі Steam]]></steamID></profile>');

test('linking preserves both account histories and allows Steam login from a separate browser', async () => {
  const accounts = memoryStore();
  const board = memoryStore();
  const request = new Request(origin+'/api/account');
  const local = (await issueAccountSession(request,accounts,'pilot',{nickname:'Пілот',steamId})).split(';')[0];
  const steam = (await issueAccountSession(request,accounts,'steam:'+steamId,{
    nickname:'Нік зі Steam',steamId,steamVerified:true,steamNicknameAvailable:true
  })).split(';')[0];
  const profile = cookie => accountFrom(new Request(origin+'/api/account',{headers:{Cookie:cookie}}),accounts);
  const call = (account,command) => lobbyBoard(new Request(origin+'/api/lobbies',{
    method:command?'POST':'GET', body:command?JSON.stringify(command):undefined
  }),board,account);
  const make = (id,title) => ({type:'create',id,title,detail:'',game:'dota2',platform:'pc',seats:3,mode:'Звичайний',startsAt:0});
  const ownedLocal = randomUUID();
  const ownedSteam = randomUUID();
  const thirdParty = randomUUID();
  const oldLocal = await profile(local);
  const oldSteam = await profile(steam);
  for (const [user,id,title] of [[oldLocal,ownedLocal,'Місцеве лобі'],[oldSteam,ownedSteam,'Лобі Steam'],[{id:'guest'},thirdParty,'Чуже лобі']]) {
    assert.ok((await call(user,make(id,title))).ok);
  }
  assert.ok((await call(oldLocal,{type:'reserve',id:thirdParty,seats:1})).ok);
  assert.ok((await call(oldSteam,{type:'reserve',id:thirdParty,seats:1})).ok);
  const pending = await exchange(accounts,'/lobbies',local);
  const linked = await steamEndpoint(new Request(pending.callback,{headers:{Cookie:local+'; '+pending.stateCookie}}),
    accounts,{fetchSource:exampleSteam});
  assert.equal(linked.headers.get('Location'),'/lobbies?steam=linked');
  const login = await exchange(accounts,'/lobbies');
  const returned = await steamEndpoint(new Request(login.callback,{headers:{Cookie:login.stateCookie}}),accounts,{fetchSource:exampleSteam});
  const fresh = returned.headers.getSetCookie().find(x=>x.startsWith('gaming_hub_session=')).split(';')[0];
  for (const cookie of [local,steam,fresh]) {
    const account = await profile(cookie);
    assert.equal(account.id,'account:pilot');
    assert.equal(account.profile.nickname,'Нік зі Steam');
    const {lobbies} = await (await call(account)).json();
    assert.deepEqual(lobbies.filter(item=>item.owned).map(item=>item.id).sort(),[ownedLocal,ownedSteam].sort());
    assert.equal(lobbies.find(item=>item.id===thirdParty).reserved,2);
  }
  assert.ok((await call(await profile(fresh),{type:'cancel',id:thirdParty})).ok);
  const after = (await (await call(await profile(local))).json()).lobbies.find(item=>item.id===thirdParty);
  assert.equal(after.seats,3);
  assert.equal(after.reserved,0);

  const other = (await issueAccountSession(request,accounts,'other',{nickname:'Інший',steamId})).split(';')[0];
  const conflict = await exchange(accounts,'/lobbies',other);
  const replaced = await steamEndpoint(new Request(conflict.callback,{headers:{Cookie:other+'; '+conflict.stateCookie}}),
    accounts,{fetchSource:exampleSteam});
  assert.equal(replaced.headers.get('Location'),'/lobbies?steam=link-conflict');
  assert.equal((await profile(other)).id,'account:other');
});

test('Steam linking is bound to the original password session and rejects a foreign origin', async () => {
  const accounts = memoryStore();
  const request = new Request(origin+'/api/account');
  const original = (await issueAccountSession(request,accounts,'pilot',{nickname:'Пілот',steamId})).split(';')[0];
  const second = (await issueAccountSession(request,accounts,'pilot',{nickname:'Пілот',steamId})).split(';')[0];
  const forbidden = await steamEndpoint(new Request(origin+'/api/steam/link',{
    method:'POST',headers:{Origin:'https://external.example',Cookie:original}
  }),accounts);
  assert.equal(forbidden.status,403);
  const flow = await exchange(accounts,'/lobbies',original);
  const result = await steamEndpoint(new Request(flow.callback,{headers:{Cookie:second+'; '+flow.stateCookie}}),
    accounts,{fetchSource:()=>assert.fail('Must bind the callback to the initiating session')});
  assert.equal(result.headers.get('Location'),'/lobbies?steam=link-login');
});

test('verified Steam profile creates the shared account session and flows into the lobby roster', async () => {
  const store = memoryStore();
  const {callback,stateCookie} = await exchange(store);
  const request = new Request(callback,{headers:{Cookie:stateCookie}});
  const checked = await steamEndpoint(request,store,{fetchSource:async (url, options)=>{
    if (url===provider) {
      assert.equal(options.method,'POST');
      assert.equal(options.body.get('openid.mode'),'check_authentication');
      return new Response('is_valid:true\n');
    }
    assert.equal(url,'https://steamcommunity.com/profiles/'+steamId+'/?xml=1');
    return new Response('<profile><steamID64>'+steamId+'</steamID64><steamID><![CDATA[Дотер & Co]]></steamID></profile>');
  }});
  assert.equal(checked.headers.get('Location'),'/lobbies?steam=ok#some-id');
  const session = checked.headers.getSetCookie().find(cookie=>cookie.startsWith('gaming_hub_session=')).split(';')[0];
  const signed = await accountFrom(new Request(origin+'/api/account',{headers:{Cookie:session}}),store);
  assert.deepEqual(signed.profile,{nickname:'Дотер & Co',steamId,steamVerified:true,steamNicknameAvailable:true});
  const replay = await steamEndpoint(request,store,{fetchSource:()=>assert.fail('Consumed state must be rejected')});
  assert.match(replay.headers.get('Location'),/steam=retry/);
  const board = memoryStore();
  const id = randomUUID();
  const call = (payload, account=null) => lobbyBoard(new Request(origin+'/api/lobbies',{
    method:payload?'POST':'GET',
    headers:{Authorization:'Bearer '+'a'.repeat(64)},
    body:payload?JSON.stringify(payload):undefined
  }),board,account);
  assert.equal((await call({type:'create',id,title:'Тестовий рейд',detail:'',game:'dota2',
    platform:'pc',seats:2,mode:'Звичайний',startsAt:0})).status,200);
  // The Steam session comes from a separate browser and has no legacy guest token.
  const join = new Request(origin+'/api/lobbies',{method:'POST',body:JSON.stringify({type:'reserve',id,seats:1})});
  assert.equal((await lobbyBoard(join,board,signed)).status,200);
  const host = await (await call()).json();
  assert.deepEqual(host.lobbies[0].players,[{nickname:'Дотер & Co',steamId,size:1}]);
  assert.equal(host.lobbies[0].seats,1);
});

test('unbound, unsigned and provider-rejected callbacks never issue a session', async () => {
  const store = memoryStore();
  const unbound = await exchange(store,'//external.example/');
  const noCookie = await steamEndpoint(new Request(unbound.callback),store,{fetchSource:()=>assert.fail('Must check browser state first')});
  assert.equal(noCookie.headers.get('Location'),'/?steam=retry');
  const unsigned = await exchange(store);
  unsigned.callback.searchParams.set('openid.signed','return_to');
  const failed = await steamEndpoint(new Request(unsigned.callback,{headers:{Cookie:unsigned.stateCookie}}),store,
    {fetchSource:()=>assert.fail('Unsigned identity must be rejected')});
  assert.match(failed.headers.get('Location'),/steam=retry/);
  const denied = await exchange(store);
  const checked = await steamEndpoint(new Request(denied.callback,{headers:{Cookie:denied.stateCookie}}),store,
    {fetchSource:async url=>{assert.equal(url,provider);return new Response('is_valid:false\n');}});
  assert.match(checked.headers.get('Location'),/steam=retry/);
  assert.equal(checked.headers.getSetCookie().some(x=>x.startsWith('gaming_hub_session=')),false);
});
