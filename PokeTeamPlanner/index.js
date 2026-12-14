const path = require('path');
const express = require('express');
const dotenv = require('dotenv');
const { createClient } = require('@supabase/supabase-js');
const { validateTeamPayload } = require('./lib/team-utils');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const POKEAPI_BASE = 'https://pokeapi.co/api/v2';

app.use(express.json({ limit: '100kb' }));
app.use(express.static(PUBLIC_DIR));

let supabaseInstance;
function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return supabaseInstance;
}

async function fetchPokeApi(resourcePath) {
  const response = await fetch(`${POKEAPI_BASE}/${resourcePath}`);
  if (!response.ok) {
    const error = new Error(response.status === 404 ? 'Pokémon data was not found.' : 'PokéAPI could not complete the request.');
    error.status = response.status === 404 ? 404 : 502;
    throw error;
  }
  return response.json();
}

function apiError(res, error, fallback = 'The request could not be completed.') {
  console.error(error);
  return res.status(error.status || 500).json({ error: error.message || fallback });
}

function requireSupabase(res) {
  const client = getSupabase();
  if (!client) {
    res.status(503).json({ error: 'Saved teams are not configured yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to the environment.' });
    return null;
  }
  return client;
}

app.get('/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
app.get('/build-team', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'build-team.html')));
app.get('/about', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'about.html')));
app.get('/help', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'help.html')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) });
});

app.get('/api/pokemon', async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 24, 1), 100);
  const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);
  try {
    const data = await fetchPokeApi(`pokemon?limit=${limit}&offset=${offset}`);
    res.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.json(data);
  } catch (error) {
    apiError(res, error, 'Unable to retrieve the Pokémon list.');
  }
});

app.get('/api/pokemon/:name', async (req, res) => {
  const name = String(req.params.name || '').toLowerCase();
  if (!/^[a-z0-9-]+$/.test(name)) return res.status(400).json({ error: 'Use a Pokémon name or Pokédex number.' });
  try {
    const data = await fetchPokeApi(`pokemon/${encodeURIComponent(name)}`);
    res.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.json(data);
  } catch (error) {
    apiError(res, error, 'Unable to retrieve this Pokémon.');
  }
});

app.get('/api/type/:type', async (req, res) => {
  const type = String(req.params.type || '').toLowerCase();
  if (!/^[a-z-]+$/.test(type)) return res.status(400).json({ error: 'Invalid Pokémon type.' });
  try {
    const data = await fetchPokeApi(`type/${encodeURIComponent(type)}`);
    res.set('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    res.json(data);
  } catch (error) {
    apiError(res, error, 'Unable to retrieve this Pokémon type.');
  }
});

app.get('/api/teams', async (req, res) => {
  const supabase = requireSupabase(res);
  if (!supabase) return;
  try {
    const { data: teams, error: teamError } = await supabase
      .from('teams').select('id, team_name, created_at').order('created_at', { ascending: false });
    if (teamError) throw teamError;

    const teamIds = (teams || []).map((team) => team.id);
    let members = [];
    if (teamIds.length) {
      const { data, error } = await supabase
        .from('team_pokemon')
        .select('id, team_id, pokemon_id, pokemon_name, slot_number')
        .in('team_id', teamIds)
        .order('slot_number', { ascending: true });
      if (error) throw error;
      members = data || [];
    }

    const result = (teams || []).map((team) => ({
      ...team,
      pokemon: members.filter((member) => member.team_id === team.id)
    }));
    res.json(result);
  } catch (error) {
    apiError(res, error, 'Unable to retrieve saved teams.');
  }
});

app.post('/api/teams', async (req, res) => {
  const supabase = requireSupabase(res);
  if (!supabase) return;

  const validation = validateTeamPayload(req.body);
  if (!validation.valid) return res.status(400).json({ error: validation.message });

  try {
    const { data: team, error: teamError } = await supabase
      .from('teams')
      .insert({ team_name: validation.value.team_name })
      .select('id, team_name, created_at')
      .single();
    if (teamError) throw teamError;

    const rows = validation.value.pokemon.map((pokemon) => ({ ...pokemon, team_id: team.id }));
    const { data: members, error: memberError } = await supabase
      .from('team_pokemon')
      .insert(rows)
      .select('id, team_id, pokemon_id, pokemon_name, slot_number');

    if (memberError) {
      await supabase.from('teams').delete().eq('id', team.id);
      throw memberError;
    }
    res.status(201).json({ ...team, pokemon: members || [] });
  } catch (error) {
    apiError(res, error, 'Unable to save this team.');
  }
});

app.delete('/api/teams/:id', async (req, res) => {
  const supabase = requireSupabase(res);
  if (!supabase) return;
  const id = req.params.id;
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(id)) return res.status(400).json({ error: 'A valid saved-team ID is required.' });

  try {
    const { data, error } = await supabase.from('teams').delete().eq('id', id).select('id').single();
    if (error) {
      if (error.code === 'PGRST116') return res.status(404).json({ error: 'Saved team was not found.' });
      throw error;
    }
    res.json({ deleted: true, id: data.id });
  } catch (error) {
    apiError(res, error, 'Unable to delete this team.');
  }
});

app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: 'Unexpected server error.' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`PokéTeam Planner running at http://localhost:${PORT}`));
}

module.exports = app;