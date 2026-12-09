const clean = value => (value || '').normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} .'&+-]+/gu, ' ').trim();

export async function wikiSearch(request, fetchSource = fetch) {
  const reply = (data, status = 200) => Response.json(data, {status, headers: {
    'Cache-Control': status === 200 ? 'public, max-age=60, s-maxage=300' : 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }});
  if (request.method !== 'GET') return reply({message: 'Метод не підтримується.'}, 405);
  const params = new URL(request.url).searchParams;
  const game = clean(params.get('game'));
  const topic = clean(params.get('q'));
  if (game.length < 2 || game.length > 100 || topic.length > 100) {
    return reply({message: 'Вкажи назву гри (2–100 символів) і до 100 символів для теми.'}, 400);
  }
  const terms = topic.split(/\s+/).filter(Boolean).slice(0, 10);
  const query = ['"' + game + '"', ...terms.map(term => '"' + term + '"')].join(' ');
  const languages = /[\u0400-\u04ff]/.test(game + topic) ? ['uk', 'en'] : ['en'];
  try {
    for (const language of languages) {
      const host = 'https://' + language + '.wikipedia.org';
      const url = new URL('/w/api.php', host);
      url.search = new URLSearchParams({action: 'query', list: 'search', format: 'json',
        srsearch: query, srlimit: '10', srnamespace: '0', srprop: ''});
      const response = await fetchSource(url, {
        headers: {'User-Agent': 'GamingHubWiki/1.0 (https://transcendent-creponne-3af927.netlify.app/contacts)'},
        signal: AbortSignal.timeout(3800)
      });
      if (!response.ok) throw new Error('Wikipedia unavailable');
      const data = await response.json();
      if (!Array.isArray(data.query?.search)) throw new Error('Unexpected search result');
      const results = data.query.search.filter(hit => Number.isInteger(hit.pageid) && typeof hit.title === 'string')
        .map(hit => ({title: hit.title, url: host + '/?curid=' + hit.pageid, source: language === 'uk' ? 'Вікіпедія · українською' : 'Wikipedia · англійською'}));
      if (results.length) return reply({results});
    }
    return reply({results: []});
  } catch {
    return reply({message: 'Зовнішній пошук тимчасово недоступний. Спробуй ще раз.'}, 502);
  }
}
