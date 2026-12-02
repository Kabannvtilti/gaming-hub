import assert from 'node:assert/strict';
import test from 'node:test';
import {recommendArticles, wikiArticles} from '../js/wiki-recommendations.js';

test('combines the game and topic filters', () => {
  const matches = recommendArticles(wikiArticles, 'minecraft', 'survival');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].url, 'https://minecraft.wiki/w/Survival');
});

test('supports a game with multiple topics', () => {
  assert.deepEqual(recommendArticles(wikiArticles, 'minecraft', 'any').map(article => article.topic), ['coop', 'survival']);
});

test('includes different games when the game filter is cleared', () => {
  assert.deepEqual(recommendArticles(wikiArticles, 'any', 'survival').map(article => article.game), ['minecraft', 'apex']);
});

test('does not substitute articles from another game or topic', () => {
  assert.deepEqual(recommendArticles(wikiArticles, 'cs2', 'survival'), []);
});

test('serves the full list of HTTPS sources with descriptions when both filters are cleared', () => {
  const matches = recommendArticles(wikiArticles, 'any', 'any');
  assert.equal(matches.length, 6);
  for (const article of matches) {
    assert.equal(new URL(article.url).protocol, 'https:');
    assert.ok(article.summary && article.source);
  }
  assert.equal(new URL(matches[0].url).hostname, 'counterstrike.fandom.com');
});
