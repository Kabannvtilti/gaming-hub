import {getStore} from '@netlify/blobs';
import {lobbyBoard} from '../../server/lobby-board.mjs';

export const config = {path: '/api/lobbies'};

export default request => lobbyBoard(request, getStore({name: 'gaming-hub-lobbies', consistency: 'strong'}));
