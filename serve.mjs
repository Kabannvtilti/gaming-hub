import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {Readable} from 'node:stream';
import {lobbyBoard} from './server/lobby-board.mjs';
import {accountEndpoint, accountFrom} from './server/accounts.mjs';
import {wikiSearch} from './server/wiki-search.mjs';
import {steamEndpoint} from './server/steam-login.mjs';

const root = resolve('dist');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.txt':'text/plain','.xml':'application/xml'};
const port = Number(process.env.HUB_DEV_PORT || 4173);
let revision = 0;
const localStore = {
  data: new Map(),
  async getWithMetadata(key) {
    return structuredClone(this.data.get(key) ?? null);
  },
  async setJSON(key, data, {onlyIfMatch, onlyIfNew}) {
    const current = this.data.get(key);
    if ((onlyIfNew && current) || (onlyIfMatch && onlyIfMatch !== current?.etag)) {
      return {modified: false};
    }
    this.data.set(key, {data: structuredClone(data), etag: String(++revision)});
    return {modified: true};
  },
  async delete(key) { this.data.delete(key); }
};
createServer(async (request, response) => {
  const url = new URL(request.url, 'http://' + request.headers.host);
  if (['/api/lobbies', '/api/account', '/api/wiki', '/api/steam/start', '/api/steam/callback'].includes(url.pathname)) {
    const options = {method: request.method, headers: request.headers};
    if (request.method === 'POST') Object.assign(options, {body: Readable.toWeb(request), duplex: 'half'});
    const input = new Request(url, options);
    const result = url.pathname === '/api/account' ? await accountEndpoint(input, localStore, request.socket.remoteAddress)
      : url.pathname === '/api/wiki' ? await wikiSearch(input)
      : url.pathname.startsWith('/api/steam/') ? await steamEndpoint(input, localStore, {ip: request.socket.remoteAddress})
      : await lobbyBoard(input, localStore, await accountFrom(input, localStore));
    const headers = Object.fromEntries(result.headers);
    const cookies = result.headers.getSetCookie();
    if (cookies.length) headers['set-cookie'] = cookies;
    response.writeHead(result.status, headers);
    response.end(Buffer.from(await result.arrayBuffer()));
    return;
  }
  if (!['GET','HEAD'].includes(request.method)) {
    response.writeHead(405, {Allow:'GET, HEAD'}).end();
    return;
  }
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    const bytes = await readFile(file);
    response.writeHead(200, {'Content-Type':types[extname(file)] ?? 'application/octet-stream'});
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
