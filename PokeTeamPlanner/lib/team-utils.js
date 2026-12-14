const VALID_NAME = /^[a-z0-9-]+$/i;

function validateTeamPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, message: 'Request body must be a JSON object.' };
  }

  const teamName = typeof body.team_name === 'string' ? body.team_name.trim() : '';
  if (!teamName || teamName.length > 40) {
    return { valid: false, message: 'Team name is required and must be 40 characters or fewer.' };
  }

  if (!Array.isArray(body.pokemon) || body.pokemon.length < 1 || body.pokemon.length > 6) {
    return { valid: false, message: 'A team must contain between one and six Pokémon.' };
  }

  const seenIds = new Set();
  const pokemon = [];
  for (let index = 0; index < body.pokemon.length; index += 1) {
    const member = body.pokemon[index];
    const id = Number(member?.id);
    const name = typeof member?.name === 'string' ? member.name.trim().toLowerCase() : '';

    if (!Number.isInteger(id) || id < 1 || !name || name.length > 60 || !VALID_NAME.test(name)) {
      return { valid: false, message: `Pokémon in team slot ${index + 1} has invalid name or ID.` };
    }
    if (seenIds.has(id)) {
      return { valid: false, message: 'A Pokémon cannot appear more than once on the same team.' };
    }
    seenIds.add(id);
    pokemon.push({ pokemon_id: id, pokemon_name: name, slot_number: index + 1 });
  }

  return { valid: true, value: { team_name: teamName, pokemon } };
}

function getDamageMultiplier(attackType, defendingTypes, typeDataByName) {
  let multiplier = 1;
  for (const defendingType of defendingTypes) {
    const relations = typeDataByName[defendingType]?.damage_relations;
    if (!relations) continue;

    const hasType = (key) => (relations[key] || []).some((entry) => entry.name === attackType);
    if (hasType('no_damage_from')) return 0;
    if (hasType('double_damage_from')) multiplier *= 2;
    if (hasType('half_damage_from')) multiplier *= 0.5;
  }
  return multiplier;
}

module.exports = { validateTeamPayload, getDamageMultiplier };