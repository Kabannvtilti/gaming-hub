import {build} from 'esbuild';
import {writeFile} from 'node:fs/promises';

const directory = '.netlify-bundle/lobbies';
await build({
  entryPoints: ['netlify/functions/lobbies.mjs'],
  outfile: directory + '/bundled-handler.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  banner: {js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);"}
});
await writeFile(directory + '/lobbies.mjs', [
  "import handler from './bundled-handler.mjs';",
  "export const config = {path: ['/api/lobbies', '/api/account', '/api/wiki', '/api/steam/start', '/api/steam/link', '/api/steam/callback']};",
  'export default handler;',
  ''
].join('\n'));
