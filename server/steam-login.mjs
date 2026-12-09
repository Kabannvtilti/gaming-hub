import {createHash, randomBytes} from 'node:crypto';
import {allowAccountAttempt, issueAccountSession, passwordSessionFrom} from './accounts.mjs';
import {attachSteam} from './steam-links.mjs';

const endpoint = 'https://steamcommunity.com/openid/login';
const namespace = 'http://specs.openid.net/auth/2.0';
const selectIdentity = namespace + '/identifier_select';
const nonceLifetime = 600000;
const statePattern = /^[a-f0-9]{64}$/;
const routes = new Set(['/', '/index.html', '/lobbies', '/lobbies.html', '/wiki', '/wiki.html',
  '/contacts', '/contacts.html', '/about', '/about.html']);
const required = ['op_endpoint','claimed_id','identity','return_to','response_nonce','assoc_handle'];
const readOptions = {type:'json', consistency:'strong'};

function nextPath(raw, origin) {
  if (!raw?.startsWith('/')) return '/';
  const url = new URL(raw, origin);
  if (url.origin !== origin || !routes.has(url.pathname)) return '/';
  const hash = /^#[a-z0-9-]{1,64}$/i.test(url.hash) ? url.hash : '';
  return url.pathname + hash;
}

function stateKey(state) {
  return 'steam-state-' + createHash('sha256').update(state).digest('hex');
}

function stateCookie(request, state, age) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return 'gaming_hub_steam_state=' + state + '; Path=/api/steam; HttpOnly; SameSite=Lax; Max-Age=' + age + secure;
}

function redirect(location, cookies = []) {
  const headers = new Headers({'Location':location, 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer'});
  cookies.forEach(cookie => headers.append('Set-Cookie',cookie));
  return new Response(null,{status:303,headers});
}

function callbackUrl(origin, state) {
  const url = new URL('/api/steam/callback', origin);
  url.searchParams.set('state',state);
  return url.href;
}

function landing(origin, path, status) {
  const url = new URL(path, origin);
  url.searchParams.set('steam',status);
  return url.pathname + url.search + url.hash;
}

async function steamProfile(steamId, fetchSource) {
  const profile = {steamId, nickname:'Гравець Steam', steamVerified:true, steamNicknameAvailable:false};
  try {
    const url = 'https://steamcommunity.com/profiles/' + steamId + '/?xml=1';
    const response = await fetchSource(url,{signal:AbortSignal.timeout(5000)});
    if (!response.ok) return profile;
    const xml = await response.text();
    if (xml.match(/<steamID64>(\d{17})<\/steamID64>/)?.[1] !== steamId) return profile;
    const value = xml.match(/<steamID>\s*([\s\S]*?)\s*<\/steamID>/)?.[1] || '';
    const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'"};
    const chunks = [...value.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)];
    const name = chunks.length ? chunks.map(chunk=>chunk[1]).join('') :
      value.replace(/&(amp|lt|gt|quot|apos);/g,(_,entity)=>entities[entity]);
    const nickname = [...name.replace(/[\u0000-\u001f\u007f]/g,'').trim()].slice(0,80).join('');
    return nickname ? {...profile,nickname,steamNicknameAvailable:true} : profile;
  } catch {
    return profile;
  }
}

async function verifiedIdentity(params, returnTo, fetchSource) {
  if (params.get('openid.ns') !== namespace || params.get('openid.mode') !== 'id_res' ||
      params.get('openid.op_endpoint') !== endpoint || params.get('openid.return_to') !== returnTo) return null;
  const claimed = params.get('openid.claimed_id');
  const steamId = claimed?.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
  if (!steamId || claimed !== params.get('openid.identity')) return null;
  const signed = new Set(params.get('openid.signed')?.split(',') || []);
  if (!params.get('openid.sig') || !required.every(name=>signed.has(name) && params.get('openid.'+name))) return null;
  const instant = params.get('openid.response_nonce')?.match(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/)?.[0];
  const age = Date.now() - Date.parse(instant);
  if (!Number.isFinite(age) || age < -60000 || age > nonceLifetime) return null;
  const proof = new URLSearchParams();
  for (const [key,value] of params) {
    if (key.startsWith('openid.')) {
      if (proof.has(key)) return null;
      proof.set(key,value);
    }
  }
  proof.set('openid.mode','check_authentication');
  const result = await fetchSource(endpoint, {method:'POST', body:proof,
    redirect:'error', signal:AbortSignal.timeout(6500)});
  return result.ok && (await result.text()).split(/\r?\n/).includes('is_valid:true') ? steamId : null;
}

export async function steamEndpoint(request, store, {ip, fetchSource = fetch} = {}) {
  const url = new URL(request.url);
  const clearState = stateCookie(request,'',0);
  const linking = url.pathname === '/api/steam/link';
  const allowedMethod = linking ? 'POST' : 'GET';
  if (request.method !== allowedMethod) return new Response(null,{status:405,headers:{Allow:allowedMethod}});
  let next = '/';
  try {
    if (url.pathname === '/api/steam/start' || linking) {
      next = nextPath(url.searchParams.get('next'),url.origin);
      let linkSession;
      if (linking) {
        if (request.headers.get('Origin') !== url.origin) return new Response(null,{status:403});
        linkSession = await passwordSessionFrom(request,store);
        if (!linkSession) return redirect(landing(url.origin,next,'link-login'));
      }
      if (!await allowAccountAttempt(store,ip)) return redirect(landing(url.origin,next,'retry'));
      const state = randomBytes(32).toString('hex');
      const saved = await store.setJSON(stateKey(state),{next, linkSession, expires:Date.now()+nonceLifetime},{onlyIfNew:true});
      if (!saved.modified) throw new Error('Cannot start Steam login');
      const login = new URL(endpoint);
      login.search = new URLSearchParams({
        'openid.ns':namespace, 'openid.mode':'checkid_setup', 'openid.return_to':callbackUrl(url.origin,state),
        'openid.realm':url.origin+'/', 'openid.identity':selectIdentity,'openid.claimed_id':selectIdentity
      });
      return redirect(login.href,[stateCookie(request,state,nonceLifetime/1000)]);
    }

    const state = url.searchParams.get('state');
    const bound = request.headers.get('Cookie')?.match(/(?:^|;\s*)gaming_hub_steam_state=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (!statePattern.test(state ?? '') || state !== bound || url.searchParams.getAll('state').length !== 1) {
      return redirect(landing(url.origin,next,'retry'),[clearState]);
    }
    const key = stateKey(state);
    const pending = await store.getWithMetadata(key,readOptions);
    if (!pending?.etag || pending.data.expires <= Date.now() || pending.data.used) {
      return redirect(landing(url.origin,next,'retry'),[clearState]);
    }
    next = nextPath(pending.data.next,url.origin);
    if (pending.data.linkSession) {
      const current = await passwordSessionFrom(request,store);
      if (current?.key !== pending.data.linkSession.key || current.username !== pending.data.linkSession.username) {
        return redirect(landing(url.origin,next,'link-login'),[clearState]);
      }
    }
    const claimed = await store.setJSON(key,{...pending.data,used:true},{onlyIfMatch:pending.etag});
    if (!claimed.modified) return redirect(landing(url.origin,next,'retry'),[clearState]);
    await store.delete(key);
    if (url.searchParams.get('openid.mode') === 'cancel') {
      return redirect(landing(url.origin,next,'cancel'),[clearState]);
    }
    const steamId = await verifiedIdentity(url.searchParams,callbackUrl(url.origin,state),fetchSource);
    if (!steamId) return redirect(landing(url.origin,next,'retry'),[clearState]);
    const profile = await steamProfile(steamId,fetchSource);
    if (pending.data.linkSession) {
      const current = await passwordSessionFrom(request,store);
      if (current?.key !== pending.data.linkSession.key) {
        return redirect(landing(url.origin,next,'link-login'),[clearState]);
      }
      const outcome = await attachSteam(store,pending.data.linkSession.username,profile);
      return redirect(landing(url.origin,next,outcome === 'linked' ? 'linked' : 'link-conflict'),[clearState]);
    }
    const cookie = await issueAccountSession(request,store,'steam:'+steamId,profile);
    return redirect(landing(url.origin,next,'ok'),[clearState,cookie]);
  } catch {
    return redirect(landing(url.origin,next,'retry'),[clearState]);
  }
}
