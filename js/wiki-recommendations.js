export function recommendArticles(articles, game, topic) {
  const matches = articles.filter(article =>
    (game === 'any' || article.game === game || article.game === 'all') &&
    (topic === 'any' || article.topic === topic));

  if (game === 'any') return matches;
  return [
    ...matches.filter(article => article.game === game),
    ...matches.filter(article => article.game === 'all'),
  ];
}

function mountWikiRecommendations(root) {
  const game = root.querySelector('#wiki-game');
  const topic = root.querySelector('#wiki-topic');
  const status = root.querySelector('[data-wiki-status]');
  const results = root.querySelector('[data-wiki-results]');
  const articles = [...root.closest('#wiki').querySelectorAll('[data-wiki-game]')].map(article => ({
    id: article.id,
    game: article.dataset.wikiGame,
    topic: article.dataset.wikiTopic,
    title: article.querySelector('h3').textContent.trim(),
  }));

  function update() {
    const suggestions = recommendArticles(articles, game.value, topic.value);
    status.textContent = suggestions.length
      ? `Знайдено статей: ${suggestions.length}`
      : 'Для цієї гри й теми статей поки немає. Спробуй іншу тему або обери «Усі теми».';
    results.replaceChildren(...suggestions.map(article => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#' + article.id;
      link.textContent = article.title;
      link.className = 'inline-flex min-h-11 items-center rounded font-semibold text-primary underline underline-offset-4 hover:text-primaryHover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
      item.append(link);
      return item;
    }));
    results.hidden = !suggestions.length;
  }

  game.addEventListener('change', update);
  topic.addEventListener('change', update);
  update();
  root.querySelector('[data-wiki-controls]').hidden = false;
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('wiki-recommendations');
  if (root) mountWikiRecommendations(root);
}
