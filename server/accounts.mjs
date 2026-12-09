import {createHash, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {linkedAccount} from './steam-links.mjs';

const derive = promisify(scrypt);
const usernamePattern = /^[a-z0-9_]{3,24}$/;
const cookieName = 'gaming_hub_session';
const lifetime = 604800;
const hash = value => createHash('sha256').update(value).digest('hex');
const read = (store, key) => store.getWithMetadata(key, {type: 'json', consistency: 'strong'});
const options = {N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024};
const profile = ({nickname, steamId}) => ({nickname, steamId});

function response(body, status = 200, cookie) {
  return Response.json(body, {status, headers: {
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    ...(cookie ? {'Set-Cookie': cookie} : {})
  }});
}

function sessionKey(request) {
  const token = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)gaming_hub_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? 'session-' + hash(token) : null;
}

function cookie(request, token, age) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + secure;
}

async function activeSession(request, store) {
  const key = sessionKey(request);
  if (!key) return null;
  const session = (await read(store, key))?.data;
  if (!session || session.expires <= Date.now()) return null;
  return {key, ...session};
}

export async function passwordSessionFrom(request, store) {
  const session = await activeSession(request,store);
  return session && usernamePattern.test(session.username)
    ? {key:session.key, username:session.username} : null;
}

async function resolvedAccount(store, username, sessionProfile) {
  const link = await linkedAccount(store,username);
  if (!link) return {id:'account:' + username, profile:sessionProfile};
  const steamUsername = 'steam:' + link.profile.steamId;
  const currentProfile = username === steamUsername && sessionProfile.steamNicknameAvailable
    ? sessionProfile : link.profile;
  return {id:'account:' + link.username, aliases:['account:' + steamUsername], profile:currentProfile};
}

export async function accountFrom(request, store) {
  const session = await activeSession(request,store);
  return session ? resolvedAccount(store,session.username,session.profile) : null;
}

export async function issueAccountSession(request, store, username, publicProfile) {
  const token = randomBytes(32).toString('hex');
  const result = await store.setJSON('session-' + hash(token), {
    username, profile: publicProfile, expires: Date.now() + lifetime * 1000
  }, {onlyIfNew: true});
  if (!result.modified) throw new Error('Cannot issue session');
  return cookie(request, token, lifetime);
}

export async function allowAccountAttempt(store, ip) {
  if (!ip) return true;
  const now = Date.now();
  const key = 'limit-' + hash(ip);
  for (let attempt = 0; attempt < 6; attempt++) {
    const record = await read(store, key);
    if (record && !record.etag) return false;
    const bucket = record?.data?.until > now ? record.data : {count: 0, until: now + 60000};
    if (bucket.count >= 12) return false;
    const result = await store.setJSON(key, {...bucket, count: bucket.count + 1},
      record ? {onlyIfMatch: record.etag} : {onlyIfNew: true});
    if (result.modified) return true;
  }
  return false;
}

export async function accountEndpoint(request, store, ip) {
  const error = (message, status) => response({message}, status);
  try {
    if (request.method === 'GET') return response({profile: (await accountFrom(request, store))?.profile ?? null});
    if (request.method !== 'POST') return error('Метод не підтримується.', 405);
    if (request.headers.get('Origin') !== new URL(request.url).origin ||
        !request.headers.get('Content-Type')?.startsWith('application/json')) return error('Онови сторінку та повтори дію.', 403);
    const body = await request.text();
    if (body.length > 1500) return error('Запит завеликий.', 413);
    let input;
    try { input = JSON.parse(body); } catch { return error('Некоректний запит.', 400); }
    if (input?.action === 'logout') {
      const key = sessionKey(request);
      if (key) await store.delete(key);
      return response({profile: null}, 200, cookie(request, '', 0));
    }
    if (!['register','login'].includes(input?.action)) return error('Невідома дія.', 400);
    if (!await allowAccountAttempt(store, ip)) return error('Забагато спроб. Спробуй за хвилину.', 429);
    const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
    const password = input.password;
    if (!usernamePattern.test(username) || typeof password !== 'string' || password.length < 10 || password.length > 128) {
      return error('Логін має містити 3–24 латинські літери, цифри або _. Пароль — щонайменше 10 символів.', 400);
    }
    const key = 'user-' + username;
    let account;
    if (input.action === 'register') {
      const nickname = typeof input.nickname === 'string' ? input.nickname.trim() : '';
      const steamId = typeof input.steamId === 'string' ? input.steamId.trim() : '';
      if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.'-]{1,31}$/u.test(nickname) || !/^\d{17}$/.test(steamId)) {
        return error('Нік має містити 2–32 символи, SteamID64 — 17 цифр.', 400);
      }
      const salt = randomBytes(16).toString('hex');
      const secret = (await derive(password, salt, 64, options)).toString('hex');
      account = {nickname, steamId, salt, secret};
      if (!(await store.setJSON(key, account, {onlyIfNew: true})).modified) return error('Цей логін уже зайнятий.', 409);
    } else {
      account = (await read(store, key))?.data;
      const computed = await derive(password, account?.salt || 'ffffffffffffffffffffffffffffffff', 64, options);
      if (!account || !timingSafeEqual(computed, Buffer.from(account.secret, 'hex'))) return error('Неправильний логін або пароль.', 401);
    }
    const publicProfile = profile(account);
    return response({profile: (await resolvedAccount(store,username,publicProfile)).profile}, input.action === 'register' ? 201 : 200,
      await issueAccountSession(request, store, username, publicProfile));
  } catch (cause) {
    console.error('Account store unavailable:', cause instanceof Error ? cause.name : 'unknown');
    return error('Профіль тимчасово недоступний.', 503);
  }
}
