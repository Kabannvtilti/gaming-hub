import assert from 'node:assert/strict';
import test from 'node:test';
import {recommendArticles} from '../js/wiki-recommendations.js';

const communication = {game: 'all', topic: 'team'};
const coOp = {game: 'all', topic: 'coop'};
const cs2 = {game: 'cs2', topic: 'team'};
const minecraft = {game: 'minecraft', topic: 'survival'};
const articles = [communication, coOp, cs2, minecraft];

test('prefers an article for the selected game over general articles', () => {
  assert.deepEqual(recommendArticles(articles, 'cs2', 'team'), [cs2, communication]);
});

test('filters articles by topic across all games', () => {
  assert.deepEqual(recommendArticles(articles, 'any', 'survival'), [minecraft]);
});

test('includes general material when the selected game has no article on the topic', () => {
  assert.deepEqual(recommendArticles(articles, 'minecraft', 'coop'), [coOp]);
});

test('never substitutes articles on another game or topic', () => {
  assert.deepEqual(recommendArticles(articles, 'cs2', 'survival'), []);
});

test('returns the full catalog in display order with both filters cleared', () => {
  assert.deepEqual(recommendArticles(articles, 'any', 'any'), articles);
});
