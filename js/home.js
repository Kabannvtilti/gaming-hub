import {element, fetchLobbies, listLobbies, lobbyCard, onLobbyStorageChange, readLobbyState} from './lobbies-data.js';
import {sharedLobbies, watchLobbies} from './lobby-api.js';

const featured = document.querySelector('#featured-lobbies');
const status = document.querySelector('#featured-status');
try {
  const data = await fetchLobbies();
  let shared = [];
  function render() {
    const demo = listLobbies(data, readLobbyState()).filter(lobby => ['prime', 'ancients', 'survival'].includes(lobby.id));
    const picks = [...shared.filter(lobby => lobby.seats > 0), ...demo].slice(0, 3);
    featured.replaceChildren(...picks.map(lobby => {
      const link = element('a', 'lobby-cta', 'Деталі →');
      link.href = 'lobbies.html#' + lobby.id;
      link.setAttribute('aria-label', 'Деталі лобі «' + lobby.title + '»');
      return lobbyCard(lobby, data.games, link, true);
    }));
    status.hidden = picks.length > 0;
  }
  render();
  onLobbyStorageChange(render);
  async function update() {
    try {
      const lobbies = await sharedLobbies();
      if (JSON.stringify(lobbies) === JSON.stringify(shared)) return;
      shared = lobbies;
      render();
    } catch {
      // The demo selection is available even if the shared board cannot be reached.
    }
  }
  update();
  watchLobbies(update);
} catch {
  status.textContent = 'Зараз не вдалося завантажити добірку. Відкрий дошку лобі, щоб спробувати ще раз.';
}
