export const wikiArticles = [
  {
    game: 'cs2', topic: 'team', title: 'CS2: димова граната',
    source: 'Counter-Strike Wiki · Fandom',
    url: 'https://counterstrike.fandom.com/wiki/Smoke_Grenade',
    summary: 'Як дим обмежує видимість і чим його поведінка в Counter-Strike 2 відрізняється від попередніх ігор.',
  },
  {
    game: 'dota2', topic: 'team', title: 'Dota 2: ролі героїв',
    source: 'Liquipedia Dota 2 Wiki',
    url: 'https://liquipedia.net/dota2/Role',
    summary: 'Що означають ролі героїв і як вони пов’язані зі здібностями та потребами команди.',
  },
  {
    game: 'minecraft', topic: 'coop', title: 'Minecraft: багатокористувацька гра',
    source: 'Minecraft Wiki',
    url: 'https://minecraft.wiki/w/Multiplayer',
    summary: 'Як гравці підключаються до спільного світу, зокрема через локальну мережу або сервер.',
  },
  {
    game: 'minecraft', topic: 'survival', title: 'Minecraft: режим виживання',
    source: 'Minecraft Wiki',
    url: 'https://minecraft.wiki/w/Survival',
    summary: 'Основи режиму виживання, збирання ресурсів, здоров’я та гра у спільному світі.',
  },
  {
    game: 'valorant', topic: 'team', title: 'VALORANT: агенти',
    source: 'VALORANT Wiki',
    url: 'https://wiki.playvalorant.com/en-us/Agent',
    summary: 'Довідник агентів і ролей для планування складу команди.',
  },
  {
    game: 'apex', topic: 'survival', title: 'Apex Legends: кільце',
    source: 'Apex Legends Wiki',
    url: 'https://apexlegends.wiki.gg/wiki/The_Ring',
    summary: 'Як кільце звужує зону гри та впливає на маршрут загону між раундами.',
  },
];

export function recommendArticles(articles, game, topic) {
  return articles.filter(article =>
    (game === 'any' || article.game === game) &&
    (topic === 'any' || article.topic === topic));
}

function mountWikiRecommendations(root) {
  const form = root.querySelector('[data-wiki-controls]');
  const game = form.querySelector('#wiki-game');
  const topic = form.querySelector('#wiki-topic');
  const dialog = root.querySelector('[data-wiki-dialog]');
  const status = dialog.querySelector('[data-wiki-status]');
  const results = dialog.querySelector('[data-wiki-results]');

  form.addEventListener('submit', event => {
    event.preventDefault();
    const suggestions = recommendArticles(wikiArticles, game.value, topic.value);
    status.textContent = suggestions.length
      ? `Знайдено статей: ${suggestions.length}. Посилання відкриваються в новій вкладці.`
      : 'За цими фільтрами статей немає. Закрий вікно й обери іншу тему або гру.';
    results.replaceChildren(...suggestions.map(article => {
      const item = document.createElement('li');
      item.className = 'rounded-lg border border-border bg-ink p-3';
      const link = document.createElement('a');
      link.href = article.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = article.title;
      link.className = 'inline-flex min-h-11 items-center rounded font-semibold text-primary underline underline-offset-4 hover:text-primaryHover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
      const summary = document.createElement('p');
      summary.className = 'text-sm text-paper';
      summary.textContent = article.summary;
      const source = document.createElement('p');
      source.className = 'mt-2 text-sm text-muted';
      source.textContent = article.source + ' · англійською';
      item.append(link, summary, source);
      return item;
    }));
    results.hidden = !suggestions.length;
    dialog.showModal();
  });

  form.hidden = false;
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('wiki-recommendations');
  if (root) mountWikiRecommendations(root);
}
