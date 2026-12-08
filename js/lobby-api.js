const identityKey = 'gaming-hub-player-v1';
let player;
try { player = localStorage.getItem(identityKey); } catch {}
if (!/^[0-9a-f]{64}$/.test(player ?? '')) {
  player = Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(identityKey, player); } catch {}
}

export async function sharedLobbies(command) {
  const response = await fetch('/api/lobbies', {
    method: command ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + player,
      ...(command ? {'Content-Type': 'application/json'} : {})
    },
    body: command ? JSON.stringify(command) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(6500)
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Спільна дошка тимчасово недоступна.');
  const data = await response.json();
  if (!response.ok || !Array.isArray(data.lobbies)) throw new Error(data.message || 'Не вдалося оновити лобі.');
  return data.lobbies;
}

export function watchLobbies(update) {
  const run = () => { if (!document.hidden) update(); };
  const timer = setInterval(run, 15000);
  document.addEventListener('visibilitychange', run);
  window.addEventListener('pageshow', event => { if (event.persisted) run(); });
  window.addEventListener('pagehide', event => { if (!event.persisted) clearInterval(timer); });
}
