import {getStore} from '@netlify/blobs';
import {lobbyBoard} from '../../server/lobby-board.mjs';
import {accountEndpoint, accountFrom} from '../../server/accounts.mjs';
import {wikiSearch} from '../../server/wiki-search.mjs';
import {steamEndpoint} from '../../server/steam-login.mjs';

export default async function handler(request, context) {
  const path = new URL(request.url).pathname;
  if (path === '/api/wiki') return wikiSearch(request);
  const accounts = getStore({name: 'gaming-hub-accounts', consistency: 'strong'});
  if (path.startsWith('/api/steam/')) return steamEndpoint(request, accounts, {ip: context.ip});
  if (path === '/api/account') return accountEndpoint(request, accounts, context.ip);
  try {
    const account = await accountFrom(request, accounts);
    return lobbyBoard(request, getStore({name: 'gaming-hub-lobbies', consistency: 'strong'}), account);
  } catch {
    return Response.json({message: 'Спільна дошка тимчасово недоступна.'}, {status: 503});
  }
}
