# PokéTeam Planner

PokéTeam Planner is a small web application that helps Pokémon players explore Pokémon data, build a team of up to six Pokémon, and review a team's type distribution and defensive weaknesses. It addresses the information problem described in my INST 377 project proposal: Pokémon details are spread across individual Pokédex entries, making it harder to compare team members and understand type coverage together. The frontend uses HTML, CSS, and JavaScript, and The backend is a Node.js/Express. Express exposes server routes to PokéAPI and Supabase. The project is configured for Vercel deployment.

## Pages

- **Explore (`/`)** — browse a paginated Pokémon list, search names with Fuse.js, filter by type, and view individual sprites, types, abilities, and base stats.
- **Build Team (`/build-team`)** — maintain six local team slots, visualize type distribution with Chart.js, inspect defensive type matchups, and save/load/delete teams through Supabase.
- **About (`/about`)** — explains the project, stakeholders, problem, and technology choices.
- **Help (`/help`)** — explains how to search, add/remove Pokémon, review coverage, and save teams.

## Target browsers

The interface is designed for current desktop versions of Chrome, Edge, Firefox, and Safari, with responsive layouts for mobile Safari on iOS and Chrome on Android. The application uses HTML, CSS, and Fetch API support. The project should be tested on the actual browsers required for the course before submission.

## Libraries

- [Fuse.js](https://www.fusejs.io/) — browser-side fuzzy search for Pokémon names.
- [Chart.js](https://www.chartjs.org/) — browser-side doughnut chart for team type distribution.

These are front-end functionality libraries. Supabase and Express are backend/data tools and are not being counted as the two front-end libraries.

---

# Developer Manual

This covers installation, local server operation, Supabase configuration, tests, API routes, known limitations, and the development roadmap. The database setup script is [`docs/supabase-schema.sql`](docs/supabase-schema.sql).

## Install and run

1. Install Node.js 22 or newer.
2. Clone or download this repository and run `npm install`.
3. Copy `.env.example` to `.env` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for saved-team functionality.
4. Run `npm start` and open `http://localhost:3000`.
5. Run `npm test` for the Node built-in unit test suite and `npm run check` for JavaScript syntax checks.

The public PokéAPI endpoints work without credentials. Supabase is required for saving and retrieving teams.

## Server API summary

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Server and Supabase configuration status |
| GET | `/api/pokemon?limit=24&offset=0` | Proxies a paginated PokéAPI Pokémon list |
| GET | `/api/pokemon/:name` | Proxies an individual Pokémon resource |
| GET | `/api/type/:type` | Proxies type members and damage relations |
| GET | `/api/teams` | Reads teams and team members from Supabase |
| POST | `/api/teams` | Creates a team and its Pokémon rows in Supabase |
| DELETE | `/api/teams/:id` | Deletes a saved team; members cascade-delete |

## Vercel Deployment
Here is the vercel deployment link for my webpage: https://aakellainst377final.vercel.app/
