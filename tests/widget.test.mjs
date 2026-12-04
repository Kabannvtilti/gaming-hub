import assert from 'node:assert/strict';
import test from 'node:test';
import {findTeamMatches} from '../js/widget.js';

const lobbies = [
  {game: 'cs2', platform: 'pc', seats: 2},
  {game: 'minecraft', platform: 'pc', seats: 3},
  {game: 'minecraft', platform: 'pc', seats: 2},
  {game: 'apex', platform: 'console', seats: 2},
];

test('matches a group that exactly fills the CS2 lobby', () => {
  assert.deepEqual(findTeamMatches(lobbies, 'cs2', 'pc', '2').matches, [lobbies[0]]);
});
test('group size changes the matching Minecraft modes', () => {
  assert.equal(findTeamMatches(lobbies, 'minecraft', 'pc', '2').matches.length, 2);
  assert.deepEqual(findTeamMatches(lobbies, 'minecraft', 'pc', '3').matches, [lobbies[1]]);
});
test('any filters still enforce group size', () => {
  assert.deepEqual(findTeamMatches(lobbies, 'any', 'any', '3').matches, [lobbies[1]]);
});
test('suggests another platform when only the game matches', () => {
  assert.match(findTeamMatches(lobbies, 'cs2', 'console', '2').message, /Зміни платформу/);
});
test('explains insufficient places on otherwise suitable lobbies', () => {
  assert.match(findTeamMatches(lobbies, 'cs2', 'pc', '3').message, /замало місць/);
});
test('handles a game without lobbies', () => {
  assert.match(findTeamMatches(lobbies, 'dota2', 'pc', '1').message, /іншу гру/);
});
for (const value of ['', '0', '-1', '2.5', '7', '1e1', '9999999999999999']) {
  test(`rejects an invalid group size ${JSON.stringify(value)}`, () => {
    const result = findTeamMatches(lobbies, 'any', 'any', value);
    assert.ok(result.sizeError);
    assert.deepEqual(result.matches, []);
  });
}
