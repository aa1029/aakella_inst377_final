const test = require('node:test');
const assert = require('node:assert/strict');
const { validateTeamPayload, getDamageMultiplier } = require('../lib/team-utils');

test('accepts a named team with up to six unique Pokémon', () => {
  const result = validateTeamPayload({ team_name: 'Starter team', pokemon: [{ id: 25, name: 'pikachu' }, { id: 1, name: 'bulbasaur' }] });
  assert.equal(result.valid, true);
  assert.equal(result.value.pokemon.length, 2);
  assert.equal(result.value.pokemon[1].slot_number, 2);
});

test('rejects empty teams and teams larger than six', () => {
  assert.equal(validateTeamPayload({ team_name: 'Empty', pokemon: [] }).valid, false);
  const seven = Array.from({ length: 7 }, (_, index) => ({ id: index + 1, name: `pokemon-${index + 1}` }));
  assert.equal(validateTeamPayload({ team_name: 'Too big', pokemon: seven }).valid, false);
});

test('rejects duplicate Pokémon IDs', () => {
  const result = validateTeamPayload({ team_name: 'Duplicates', pokemon: [{ id: 25, name: 'pikachu' }, { id: 25, name: 'pikachu' }] });
  assert.equal(result.valid, false);
});

test('rejects invalid names and overlong team names', () => {
  assert.equal(validateTeamPayload({ team_name: 'x'.repeat(41), pokemon: [{ id: 1, name: 'bulbasaur' }] }).valid, false);
  assert.equal(validateTeamPayload({ team_name: 'Test', pokemon: [{ id: 1, name: 'Pikachu!' }] }).valid, false);
});

test('calculates damage across dual defensive types', () => {
  const typeData = {
    grass: { damage_relations: { double_damage_from: [{ name: 'fire' }], half_damage_from: [], no_damage_from: [] } },
    steel: { damage_relations: { double_damage_from: [{ name: 'fire' }], half_damage_from: [{ name: 'grass' }], no_damage_from: [{ name: 'poison' }] } }
  };
  assert.equal(getDamageMultiplier('fire', ['grass', 'steel'], typeData), 4);
  assert.equal(getDamageMultiplier('grass', ['grass', 'steel'], typeData), 0.5);
  assert.equal(getDamageMultiplier('poison', ['grass', 'steel'], typeData), 0);
});