const TYPE_NAMES = ['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
const grid = document.querySelector('#pokemon-grid');
const searchInput = document.querySelector('#pokemon-search');
const typeFilter = document.querySelector('#type-filter');
const generationFilter = document.querySelector('#generation-filter');
const detailPanel = document.querySelector('#pokemon-detail');
const statusEl = document.querySelector('#home-status');
const resultCount = document.querySelector('#result-count');
const teamCount = document.querySelector('#nav-team-count');
let pokemonList = [];
let fuse;
let offset = 0;
const pageSize = 24;
let selectedCard = null;
let selectedTypeNames = null;
let generationRange = null;
const GENERATION_RANGES = { 1: [1, 151], 2: [152, 251], 3: [252, 386], 4: [387, 493], 5: [494, 649], 6: [650, 721], 7: [722, 809], 8: [810, 905], 9: [906, 1025] };

function getLocalTeam() { try { return JSON.parse(localStorage.getItem('pokeTeamPlannerTeam') || '[]'); } catch { return []; } }
function updateNavCount() { if (teamCount) teamCount.textContent = getLocalTeam().length; }
function titleCase(value) { return String(value).replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()); }
function typeClass(type) { return `type-${String(type).toLowerCase()}`; }
function safeText(value) { return String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
async function apiGet(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function populateTypes() {
  TYPE_NAMES.forEach((type) => {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = titleCase(type);
    typeFilter.append(option);
  });
}

function renderList(items) {
  grid.replaceChildren();
  resultCount.textContent = `${items.length} Pokémon shown`;
  if (!items.length) {
    grid.innerHTML = '<div class="loading-card">No Pokémon match this search. Try another name or type.</div>';
    return;
  }
  items.forEach((pokemon) => {
    const button = document.createElement('button');
    button.className = 'pokemon-card';
    button.type = 'button';
    button.dataset.name = pokemon.name;
    button.innerHTML = `<span class="pokemon-thumb">#${String(pokemon.id).padStart(3, '0')}</span><span class="pokemon-card-copy"><strong>${safeText(pokemon.name)}</strong><small>View Pokémon details</small></span>`;
    if (selectedCard === pokemon.name) button.classList.add('selected');
    button.addEventListener('click', () => loadDetails(pokemon.name, button));
    grid.append(button);
  });
}

function getSearchResults() {
  const query = searchInput.value.trim();
  let results = query
    ? (fuse ? fuse.search(query).map((entry) => entry.item) : pokemonList.filter((pokemon) => pokemon.name.includes(query.toLowerCase())))
    : pokemonList;
  if (selectedTypeNames) results = results.filter((pokemon) => selectedTypeNames.has(pokemon.name));
  if (generationRange) results = results.filter((pokemon) => pokemon.id >= generationRange[0] && pokemon.id <= generationRange[1]);
  renderList(results);
}

async function loadList(reset = true, startOffset = 0) {
  if (reset) { offset = startOffset; pokemonList = []; }
  grid.innerHTML = '<div class="loading-card">Loading Pokémon from the application server…</div>';
  try {
    const remaining = generationRange ? Math.max(1, generationRange[1] - offset + 1) : pageSize;
    const requestLimit = Math.min(pageSize, remaining);
    const data = await apiGet(`/api/pokemon?limit=${requestLimit}&offset=${offset}`);
    const entries = data.results.map((item, index) => ({
      name: item.name,
      id: Number((item.url.match(/\/pokemon\/(\d+)\//) || [])[1]) || offset + index + 1
    }));
    pokemonList = reset ? entries : [...pokemonList, ...entries];
    fuse = new Fuse(pokemonList, { keys: ['name'], threshold: 0.34, ignoreLocation: true });
    offset += entries.length;
    getSearchResults();
    const hasMoreInGeneration = !generationRange || offset <= generationRange[1];
    const hasMore = Boolean(data.next) && hasMoreInGeneration;
    document.querySelector('#load-more').disabled = !hasMore;
    document.querySelector('#load-more').textContent = hasMore ? 'Load more Pokémon' : 'No more Pokémon in this selection';
  } catch (error) {
    grid.innerHTML = `<div class="loading-card">${safeText(error.message)}<br><button class="button button-outline" id="retry-list" type="button">Try again</button></div>`;
    document.querySelector('#retry-list')?.addEventListener('click', () => loadList(true));
  }
}

async function loadDetails(name, button) {
  selectedCard = name;
  document.querySelectorAll('.pokemon-card').forEach((card) => card.classList.toggle('selected', card === button));
  detailPanel.innerHTML = '<div class="detail-empty"><p>Loading Pokémon details…</p></div>';
  try {
    const pokemon = await apiGet(`/api/pokemon/${encodeURIComponent(name)}`);
    const sprite = pokemon.sprites.other?.['official-artwork']?.front_default || pokemon.sprites.front_default || '';
    const types = pokemon.types.map((entry) => entry.type.name);
    const stats = pokemon.stats.map((entry) => `<div class="stat-row"><span>${safeText(titleCase(entry.stat.name))}</span><strong>${entry.base_stat}</strong><div class="stat-track"><i style="width:${Math.min(entry.base_stat / 180 * 100, 100)}%"></i></div></div>`).join('');
    const abilities = pokemon.abilities.map((entry) => titleCase(entry.ability.name)).join(', ');
    detailPanel.innerHTML = `<div class="detail-content"><img src="${safeText(sprite)}" alt="Artwork of ${safeText(pokemon.name)}" onerror="this.style.visibility='hidden'"><div class="pokemon-number">#${String(pokemon.id).padStart(3, '0')}</div><h3>${safeText(pokemon.name)}</h3><div class="type-pills">${types.map((type) => `<span class="type-pill ${typeClass(type)}">${safeText(type)}</span>`).join('')}</div><div class="stat-list">${stats}</div><p class="ability-line"><strong>Abilities:</strong> ${safeText(abilities)}</p><button class="button button-primary" id="add-to-team" type="button">+ Add to Team</button></div>`;
    document.querySelector('#add-to-team').addEventListener('click', () => addToTeam(pokemon, sprite, types));
  } catch (error) {
    detailPanel.innerHTML = `<div class="detail-empty"><h3>Could not load details</h3><p>${safeText(error.message)}</p></div>`;
  }
}

function addToTeam(pokemon, sprite, types) {
  const team = getLocalTeam();
  if (team.some((member) => member.id === pokemon.id)) { statusEl.textContent = `${titleCase(pokemon.name)} is already on your team.`; return; }
  if (team.length >= 6) { statusEl.textContent = 'Your team already has six Pokémon. Remove one before adding another.'; return; }
  team.push({ id: pokemon.id, name: pokemon.name, sprite, types, stats: pokemon.stats.map((entry) => ({ name: entry.stat.name, value: entry.base_stat })) });
  localStorage.setItem('pokeTeamPlannerTeam', JSON.stringify(team));
  updateNavCount();
  statusEl.textContent = `${titleCase(pokemon.name)} was added to your team.`;
}

async function handleGenerationFilter() {
  const generation = generationFilter.value;
  generationRange = generation === 'all' ? null : GENERATION_RANGES[generation];
  const startingOffset = generationRange ? generationRange[0] - 1 : 0;
  await loadList(true, startingOffset);
}

async function handleTypeFilter() {
  const type = typeFilter.value;
  if (type === 'all') { selectedTypeNames = null; getSearchResults(); return; }
  try {
    const data = await apiGet(`/api/type/${encodeURIComponent(type)}`);
    selectedTypeNames = new Set(data.pokemon.map((entry) => entry.pokemon.name));
    getSearchResults();
  } catch (error) {
    statusEl.textContent = error.message;
  }
}

searchInput.addEventListener('input', getSearchResults);
typeFilter.addEventListener('change', handleTypeFilter);
generationFilter.addEventListener('change', handleGenerationFilter);
document.querySelector('#load-more').addEventListener('click', () => loadList(false));
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) { event.preventDefault(); searchInput.focus(); }
});
populateTypes();
updateNavCount();
loadList();