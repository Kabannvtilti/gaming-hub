import {element, fetchLobbies, listLobbies, lobbyCard, onLobbyStorageChange, readLobbyState} from './lobbies-data.js';

const featured = document.querySelector('#featured-lobbies');
const status = document.querySelector('#featured-status');
try {
  const data = await fetchLobbies();
  function render() {
    const lobbies = listLobbies(data, readLobbyState());
    const picks = lobbies.filter(lobby => ['prime', 'ancients', 'survival'].includes(lobby.id));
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
} catch {
  status.textContent = 'Зараз не вдалося завантажити добірку. Відкрий дошку лобі, щоб спробувати ще раз.';
}
