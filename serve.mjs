import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {Readable} from 'node:stream';
import {lobbyBoard} from './server/lobby-board.mjs';

const root = resolve('dist');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.txt':'text/plain','.xml':'application/xml'};
const port = Number(process.env.HUB_DEV_PORT || 4173);
let boardData;
let revision = 0;
const localStore = {
  async getWithMetadata() {
    return boardData === undefined ? null : {data: structuredClone(boardData), etag: String(revision)};
  },
  async setJSON(_, data, {onlyIfMatch, onlyIfNew}) {
    if ((onlyIfNew && boardData !== undefined) || (onlyIfMatch && onlyIfMatch !== String(revision))) {
      return {modified: false};
    }
    boardData = structuredClone(data);
    revision++;
    return {modified: true};
  }
};
createServer(async (request, response) => {
  const url = new URL(request.url, 'http://' + request.headers.host);
  if (url.pathname === '/api/lobbies') {
    const options = {method: request.method, headers: request.headers};
    if (request.method === 'POST') Object.assign(options, {body: Readable.toWeb(request), duplex: 'half'});
    const result = await lobbyBoard(new Request(url, options), localStore);
    response.writeHead(result.status, Object.fromEntries(result.headers));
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
