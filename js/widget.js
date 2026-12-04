export function findTeamMatches(lobbies, game, platform, rawSize) {
  const groupSize = Number(rawSize);
  if (!/^[1-6]$/.test(rawSize)) {
    return {sizeError: 'Введи ціле число від 1 до 6.', matches: []};
  }

  const gameLobbies = lobbies.filter(lobby => game === 'any' || lobby.game === game);
  const platformLobbies = gameLobbies.filter(lobby => platform === 'any' || lobby.platform === platform);
  const matches = platformLobbies.filter(lobby => lobby.seats >= groupSize);

  if (matches.length) return {matches, message: `Знайдено лобі: ${matches.length}`};
  if (!gameLobbies.length) return {matches, message: 'Для цієї гри немає демо-лобі. Спробуй іншу гру.'};
  if (!platformLobbies.length) return {matches, message: 'Для цієї гри немає лобі на обраній платформі. Зміни платформу.'};
  return {matches, message: 'У цих лобі замало місць для всієї групи. Спробуй іншу гру або платформу.'};
}

function mountTeamMatcher(root) {
  const form = root.querySelector('[data-team-form]');
  const game = root.querySelector('#team-game');
  const platform = root.querySelector('#team-platform');
  const size = root.querySelector('#team-size');
  const sizeError = root.querySelector('#team-size-error');
  const status = root.querySelector('[data-team-status]');
  const results = root.querySelector('[data-team-results]');
  if (!form || !game || !platform || !size || !sizeError || !status || !results) return;

  const lobbies = [...document.querySelectorAll('#lobby-grid article[data-game]')].map(card => ({
    card,
    id: card.id,
    title: card.querySelector('h3').textContent.trim(),
    game: card.dataset.game,
    platform: card.dataset.platform,
    seats: Number(card.dataset.seats),
  }));
  const showAll = document.getElementById('show-all-lobbies');

  function update() {
    for (const lobby of lobbies) {
      lobby.card.hidden = game.value !== 'any' && lobby.game !== game.value;
    }
    if (showAll) showAll.hidden = game.value === 'any';

    const selection = findTeamMatches(lobbies, game.value, platform.value, size.value);
    const invalid = Boolean(selection.sizeError);
    size.classList.toggle('border-rose-400', invalid);
    size.classList.toggle('border-border', !invalid);
    size.setAttribute('aria-invalid', String(invalid));
    sizeError.textContent = selection.sizeError ?? '';
    sizeError.hidden = !invalid;
    status.textContent = invalid ? 'Уточни кількість гравців.' : selection.message;
    results.replaceChildren(...selection.matches.map(lobby => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const seats = document.createElement('p');
      link.href = '#' + lobby.id;
      link.textContent = lobby.title;
      link.setAttribute('aria-label', 'Переглянути лобі ' + lobby.title);
      link.className = 'inline-flex min-h-11 items-center font-semibold text-paper underline underline-offset-4 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
      link.addEventListener('click', () => {
        // Activating an already-current fragment does not fire hashchange.
        if (location.hash === link.hash) showLobbyFromHash();
      });
      seats.className = 'text-sm text-muted';
      seats.textContent = `Вільних місць: ${lobby.seats}`;
      item.append(link, seats);
      return item;
    }));
    results.hidden = !selection.matches.length;
  }

  function showLobbyFromHash() {
    const lobby = lobbies.find(({id}) => location.hash === '#' + id);
    if (!lobby || game.value === lobby.game) return;

    const wasHidden = lobby.card.hidden;
    game.value = lobby.game;
    update();
    if (wasHidden) {
      lobby.card.focus({preventScroll: true});
      lobby.card.scrollIntoView();
    }
  }

  form.addEventListener('submit', event => event.preventDefault());
  game.addEventListener('change', update);
  platform.addEventListener('change', update);
  size.addEventListener('input', update);
  showAll?.addEventListener('click', () => {
    if (lobbies.some(({id}) => location.hash === '#' + id)) {
      history.replaceState(history.state, '', '#lfg');
    }
    game.value = 'any';
    update();
    document.getElementById('lfg-title')?.focus({preventScroll: true});
  });
  window.addEventListener('hashchange', showLobbyFromHash);
  update();
  showLobbyFromHash();
}

if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-team-match]').forEach(mountTeamMatcher);
}
