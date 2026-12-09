const clean = value => (value || '').normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} .'&+-]+/gu, ' ').trim();
const cyrillic = /[\u0400-\u04ff]/;
const translations = [
  [/^бос/u,'bosses'], [/^карт/u,'maps'], [/^збро/u,'weapons'], [/^брон/u,'armor'],
  [/^крафт/u,'crafting'], [/^вижив/u,'survival'], [/^персонаж/u,'characters'],
  [/^агент/u,'agents'], [/^квест/u,'quests'], [/^монстр/u,'monsters'],
  [/^будів/u,'building'], [/^мод/u,'mods'], [/^білд/u,'builds'],
  [/^кооператив/u,'multiplayer'], [/^рецепт/u,'recipes']
];

function englishTopic(topic) {
  return topic.toLowerCase().split(/\s+/).map(word =>
    translations.find(([stem])=>stem.test(word))?.[1] ?? (cyrillic.test(word) ? '' : word)).filter(Boolean).join(' ');
}

function queries(game, topic) {
  const ukrainian = cyrillic.test(game + topic);
  const primary = ukrainian ? 'uk' : 'en';
  const gameTerm = game ? '"' + game + '"' : '';
  const loose = [gameTerm,topic].filter(Boolean).join(' ');
  const attempts = [{language:primary,query:loose}];
  if (ukrainian) {
    const translated = englishTopic(topic);
    if ((game && !cyrillic.test(game)) || translated) {
      const english = [gameTerm,translated].filter(Boolean).join(' ');
      if (english && (translated || !topic)) attempts.push({language:'en',query:english});
    }
  }
  if (game && topic) {
    attempts.push({language:cyrillic.test(game)?'uk':'en',query:gameTerm,broadened:true});
  }
  return attempts;
}

export async function wikiSearch(request, fetchSource = fetch) {
  const reply = (data, status = 200) => Response.json(data, {status, headers: {
    'Cache-Control': status === 200 ? 'public, max-age=30, s-maxage=120' : 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }});
  if (request.method !== 'GET') return reply({message: 'Метод не підтримується.'}, 405);
  const params = new URL(request.url).searchParams;
  const game = clean(params.get('game'));
  const topic = clean(params.get('q'));
  if (Math.max(game.length,topic.length) < 2 || game.length > 100 || topic.length > 100) {
    return reply({message: 'Введи назву гри або ключові слова від 2 до 100 символів.'}, 400);
  }
  const terms = topic.split(/\s+/).filter(Boolean).slice(0,10).join(' ');
  let completed = false;
  for (const {language,query,broadened} of queries(game,terms)) {
    const host = 'https://' + language + '.wikipedia.org';
    const url = new URL('/w/api.php',host);
    url.search = new URLSearchParams({action:'query',list:'search',format:'json',
      srsearch:query,srlimit:'10',srnamespace:'0',srprop:''});
    try {
      const response = await fetchSource(url,{
        headers:{'User-Agent':'GamingHubWiki/1.0 (https://transcendent-creponne-3af927.netlify.app/contacts)'},
        signal:AbortSignal.timeout(2700)
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (!Array.isArray(data.query?.search)) continue;
      completed = true;
      const results = data.query.search.filter(hit=>Number.isInteger(hit.pageid)&&typeof hit.title==='string')
        .map(hit=>({title:hit.title,url:host+'/?curid='+hit.pageid,
          source:language==='uk'?'Вікіпедія · українською':'Wikipedia · англійською'}));
      if (results.length) return reply({results,broadened:Boolean(broadened)});
    } catch {
      // A second language or broader game query may still be available.
    }
  }
  return completed ? reply({results:[],broadened:false}) :
    reply({message:'Зовнішній пошук тимчасово недоступний. Спробуй ще раз.'},502);
}
