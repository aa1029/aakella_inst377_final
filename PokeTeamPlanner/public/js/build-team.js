const TYPE_NAMES = ['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
const teamSlots = document.querySelector('#team-slots');
const teamStatus = document.querySelector('#team-status');
const savedTeamsContainer = document.querySelector('#saved-teams');
const countLabel = document.querySelector('#team-count');
const navCount = document.querySelector('#nav-team-count');
let typeChart;

function getTeam() { try { return JSON.parse(localStorage.getItem('pokeTeamPlannerTeam') || '[]'); } catch { return []; } }
function setTeam(team) { localStorage.setItem('pokeTeamPlannerTeam', JSON.stringify(team)); }
function titleCase(value) { return String(value).replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()); }
function safeText(value) { return String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
async function apiRequest(url, options = {}) {
  const response = await fetch(url, { headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) }, ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function renderTeam() {
  const team = getTeam();
  countLabel.textContent = `${team.length} / 6 Pokémon`;
  navCount.textContent = team.length;
  teamSlots.replaceChildren();
  for (let index = 0; index < 6; index += 1) {
    const pokemon = team[index];
    const slot = document.createElement('div');
    slot.className = `team-slot${pokemon ? ' filled' : ''}`;
    if (pokemon) {
      slot.innerHTML = `<span class="slot-label">SLOT ${index + 1}</span><button class="remove-slot" type="button" data-remove="${pokemon.id}" aria-label="Remove ${safeText(pokemon.name)}">×</button><img src="${safeText(pokemon.sprite || '')}" alt=""><strong>${safeText(pokemon.name)}</strong>`;
    } else {
      slot.innerHTML = `<span class="slot-label">SLOT ${index + 1}</span><span class="empty-plus">+</span><span class="empty-slot-text">Empty slot</span>`;
    }
    teamSlots.append(slot);
  }
  teamSlots.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', () => {
    setTeam(getTeam().filter((pokemon) => pokemon.id !== Number(button.dataset.remove)));
    teamStatus.textContent = 'Pokémon removed from your active team.';
    refreshTeamView();
  }));
  calculateCoverage(team);
}

function multiplierFor(attackType, defendingTypes, typeData) {
  let multiplier = 1;
  for (const defendingType of defendingTypes) {
    const relations = typeData[defendingType]?.damage_relations;
    if (!relations) continue;
    const contains = (key) => (relations[key] || []).some((entry) => entry.name === attackType);
    if (contains('no_damage_from')) return 0;
    if (contains('double_damage_from')) multiplier *= 2;
    if (contains('half_damage_from')) multiplier *= 0.5;
  }
  return multiplier;
}

async function calculateCoverage(team) {
  const chartEmpty = document.querySelector('#chart-empty');
  const tbody = document.querySelector('#weakness-rows');
  if (!team.length) {
    if (typeChart) { typeChart.destroy(); typeChart = null; }
    chartEmpty.style.display = 'block';
    document.querySelector('#type-legend').innerHTML = '<p class="muted small">Your team\'s type distribution will appear here.</p>';
    tbody.innerHTML = '<tr><td colspan="4" class="muted">Add Pokémon to calculate type effectiveness.</td></tr>';
    return;
  }

  const typeCounts = {};
  team.forEach((pokemon) => (pokemon.types || []).forEach((type) => { typeCounts[type] = (typeCounts[type] || 0) + 1; }));
  const chartLabels = Object.keys(typeCounts);
  const chartValues = chartLabels.map((type) => typeCounts[type]);
  chartEmpty.style.display = 'none';
  if (typeChart) typeChart.destroy();
  const context = document.querySelector('#type-chart').getContext('2d');
  typeChart = new Chart(context, {
    type: 'doughnut',
    data: { labels: chartLabels.map(titleCase), datasets: [{ data: chartValues, backgroundColor: ['#e66a66','#6f9fda','#78b77d','#e5bd58','#a47db5','#d894b5','#8d9ca9','#c49d67','#7abdc2','#8c86ca'], borderWidth: 2, borderColor: '#fff' }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, cutout: '68%' }
  });
  document.querySelector('#type-legend').innerHTML = chartLabels.map((type, index) => `<div class="legend-item"><span class="legend-dot" style="background:${['#e66a66','#6f9fda','#78b77d','#e5bd58','#a47db5','#d894b5','#8d9ca9','#c49d67','#7abdc2','#8c86ca'][index % 10]}"></span>${safeText(titleCase(type))} <strong>(${chartValues[index]})</strong></div>`).join('');

  const uniqueTypes = [...new Set(team.flatMap((pokemon) => pokemon.types || []))];
  try {
    const typeResponses = await Promise.all(uniqueTypes.map((type) => apiRequest(`/api/type/${encodeURIComponent(type)}`)));
    const typeData = Object.fromEntries(typeResponses.map((entry) => [entry.name, entry]));
    const rows = TYPE_NAMES.map((attackType) => {
      let weak = 0, resistant = 0, immune = 0;
      team.forEach((pokemon) => {
        const damage = multiplierFor(attackType, pokemon.types || [], typeData);
        if (damage > 1) weak += 1;
        else if (damage === 0) immune += 1;
        else if (damage < 1) resistant += 1;
      });
      return { attackType, weak, resistant, immune };
    }).filter((row) => row.weak || row.resistant || row.immune);
    tbody.innerHTML = rows.map((row) => `<tr><td>${safeText(titleCase(row.attackType))}</td><td>${row.weak}</td><td>${row.resistant}</td><td>${row.immune}</td></tr>`).join('');
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="4" class="muted">Could not load type data: ${safeText(error.message)}</td></tr>`;
  }
}

async function loadSavedTeams() {
  savedTeamsContainer.innerHTML = '<p class="muted">Loading saved teams…</p>';
  try {
    const teams = await apiRequest('/api/teams');
    if (!teams.length) { savedTeamsContainer.innerHTML = '<p class="muted small">No teams saved yet. Build a team above and save it here.</p>'; return; }
    savedTeamsContainer.innerHTML = teams.map((team) => `<div class="saved-team-row"><div><strong>${safeText(team.team_name)}</strong><small>${team.pokemon.length} Pokémon · ${new Date(team.created_at).toLocaleDateString()}</small></div><div class="saved-team-actions"><button type="button" data-load="${team.id}">Load</button><button type="button" class="delete-saved" data-delete="${team.id}">Delete</button></div></div>`).join('');
    teams.forEach((team) => {
      savedTeamsContainer.querySelector(`[data-load="${team.id}"]`)?.addEventListener('click', () => restoreTeam(team));
      savedTeamsContainer.querySelector(`[data-delete="${team.id}"]`)?.addEventListener('click', () => deleteSavedTeam(team.id));
    });
  } catch (error) {
    savedTeamsContainer.innerHTML = `<p class="muted small">${safeText(error.message)} Configure Supabase to enable saved teams.</p>`;
  }
}

async function restoreTeam(savedTeam) {
  try {
    teamStatus.textContent = 'Loading Pokémon details for this saved team…';
    const hydrated = await Promise.all(savedTeam.pokemon.map(async (member) => {
      const details = await apiRequest(`/api/pokemon/${encodeURIComponent(member.pokemon_name)}`);
      const sprite = details.sprites.other?.['official-artwork']?.front_default || details.sprites.front_default || '';
      return { id: details.id, name: details.name, sprite, types: details.types.map((entry) => entry.type.name), stats: details.stats.map((entry) => ({ name: entry.stat.name, value: entry.base_stat })) };
    }));
    setTeam(hydrated);
    document.querySelector('#team-name').value = savedTeam.team_name;
    teamStatus.textContent = `${savedTeam.team_name} loaded into your active team.`;
    refreshTeamView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) { teamStatus.textContent = error.message; }
}

async function deleteSavedTeam(id) {
  if (!window.confirm('Delete this saved team?')) return;
  try {
    await apiRequest(`/api/teams/${id}`, { method: 'DELETE' });
    teamStatus.textContent = 'Saved team deleted.';
    await loadSavedTeams();
  } catch (error) { teamStatus.textContent = error.message; }
}

async function saveTeam() {
  const team = getTeam();
  const teamName = document.querySelector('#team-name').value.trim();
  if (!teamName) { teamStatus.textContent = 'Enter a team name before saving.'; return; }
  if (!team.length) { teamStatus.textContent = 'Add at least one Pokémon before saving.'; return; }
  try {
    teamStatus.textContent = 'Saving team…';
    const saved = await apiRequest('/api/teams', {
      method: 'POST',
      body: JSON.stringify({ team_name: teamName, pokemon: team.map((pokemon) => ({ id: pokemon.id, name: pokemon.name })) })
    });
    teamStatus.textContent = `${saved.team_name} was saved to Supabase.`;
    await loadSavedTeams();
  } catch (error) { teamStatus.textContent = error.message; }
}

function refreshTeamView() { renderTeam(); }
document.querySelector('#save-team').addEventListener('click', saveTeam);
document.querySelector('#refresh-teams').addEventListener('click', loadSavedTeams);
renderTeam();
loadSavedTeams();