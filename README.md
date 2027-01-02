# Hermes Display

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Cloudflare%20Pages-0078d4?style=for-the-badge)](https://hermes-dash-demo.pages.dev)
[![Tile Gallery](https://img.shields.io/badge/Tile%20Gallery-Screenshots%20%26%20Catalog-a855f7?style=for-the-badge)](https://hermes-dash-demo.pages.dev/gallery.html)
[![Agent Setup Spec](https://img.shields.io/badge/For%20AI%20Agents-llms.txt%20%2F%20BOT__INSTALL__GUIDE-10b981?style=for-the-badge)](https://hermes-dash-demo.pages.dev/agents.html)
[![Android TV APK](https://img.shields.io/badge/Android%20TV%20%2F%20Fire%20TV-Download%20APK-7c3aed?style=for-the-badge)](android/dist/hermes-display.apk)

A self-hosted, real-time **Windows Live Tiles** visual wall for TVs (Google TV, Android TV, Fire TV) and browsers — dynamically composed and updated by **Hermes Agent** (or any MCP-capable AI assistant) over **Streamable HTTP MCP**.

- **Interactive Live Demo**: **https://hermes-dash-demo.pages.dev** *(settings & themes reset on reload)*
- **Tile Gallery & Screenshots**: **https://hermes-dash-demo.pages.dev/gallery.html**
- **Automated Bot Install Spec**: [`BOT_INSTALL_GUIDE.md`](BOT_INSTALL_GUIDE.md) or **https://hermes-dash-demo.pages.dev/llms.txt**
- **Prebuilt Android TV / Fire TV App**: [`android/dist/hermes-display.apk`](android/dist/hermes-display.apk)
- **Chrome Extension (Quick Ask)**: [`chrome-extension/`](chrome-extension/) — load unpacked in `chrome://extensions`, configure your server URL + viewer username/password or MCP token, then send silent queries from the toolbar popup.
- **Built-in Companion Pages**: `/auto` (Auto-Query Idle Scheduler & API Cache Monitor — also controllable by Hermes via `get_auto_query_schedule`, `manage_auto_query_schedule`, and `run_auto_query_now` MCP tools) and `/jev` (live JEV routing inspector).

---

## Already Have Hermes Installed? Point Your Agent Right Here

Copy and paste this into your existing **Hermes Agent** (or Claude Code / Codex / OpenCode):

```text
Clone https://github.com/P-Hoep/hermes-dash and follow BOT_INSTALL_GUIDE.md step-by-step to deploy Hermes Display via Docker, register the hermes-display MCP server, install the hermes-display-director plugin, and verify everything end-to-end.
```

---

## Live TV Examples

All screenshots below were composed live on a 1080p Google TV by Hermes Agent via `set_panel`:

| 10-Tile `6×4` Pokémon & Pixel Art Mosaic | Deep-Sea Octopus, YouTube, Jeopardy! & Jokes (`6×4`) |
| :---: | :---: |
| ![Pokémon 6x4 Live Tiles Mosaic](docs/screenshots/pokemon-6x4-mosaic.png) | ![Octopus and Joke 6x4 Live Tiles Mosaic](docs/screenshots/octopus-joke-6x4.png) |

| New Year's Eve Cocktail, Recipe Chef & Timers (`6×4`) | Sci-Fi Movie Night (`auto-movie-tile` 3×2) |
| :---: | :---: |
| ![New Year's Eve 6x4 Mosaic](docs/screenshots/new-years-6x4.png) | ![Sci-Fi Movies 3x2 Live Tiles](docs/screenshots/scifi-movies-3x2.png) |

| Conway's Game of Life + On-the-Fly SVG Diagram | Custom Animated Pixel Art Canvas (`live-pixel-canvas`) |
| :---: | :---: |
| ![Conway's Game of Life and Custom SVG](docs/screenshots/conway-life-svg.png) | ![Custom Pixel Art Canvas](docs/screenshots/pixel-canvas-showcase.png) |

### More Demo Boards & Tile Examples

| Zero-Key Live APIs & Homelab MCP (`6×4`) | Auto Multi-Photo Storyboard & Collage (`carousel` + `grid`) |
| :---: | :---: |
| ![Zero-Key Live APIs and MCP Board](docs/screenshots/extended-live-data.jpg) | ![Auto Multi-Photo Storyboard and Collage](docs/screenshots/multi-photo-showcase.jpg) |

| Comparisons, Timelines, Checklists & Terminal Tools (`6×4`) | New Library Tiles in AsciiFin Amber CRT Mode (`6×4`) |
| :---: | :---: |
| ![Structured Decision and Terminal Tools Board](docs/screenshots/extended-structured-tools.jpg) | ![Extended Tiles in AsciiFin Amber CRT](docs/screenshots/extended-crt-amber.jpg) |

| 16 Thinking Animations (`4×4` animated gallery) | Glance Utilities & Live Charts (`4×2`) |
| :---: | :---: |
| ![16 Thinking Animations](docs/screenshots/thinking-animations-16.jpg) | ![Glance Utilities and Charts](docs/screenshots/glance-charts.jpg) |

| Travel Itinerary, Recipe, Flashcards & Reference | Live Homelab MCP Board |
| :---: | :---: |
| ![Travel Reference Board](docs/screenshots/travel-reference.jpg) | ![Homelab MCP Board](docs/screenshots/homelab-mcp.jpg) |

| Pixel Pets, Custom Pixel Art, Poll & Trivia | Weather, Crypto, Sports & Automata |
| :---: | :---: |
| ![Pixel Pets and Games](docs/screenshots/pixel-pets.jpg) | ![World Markets Board](docs/screenshots/world-markets.jpg) |

| Space, Science & Jeopardy! | Seasonal Pixel Holidays & Generative Shaders |
| :---: | :---: |
| ![Space and Science Board](docs/screenshots/space-science.jpg) | ![Festive Shaders Board](docs/screenshots/festive-shaders.jpg) |

### Visual Effect Overlay Layers (`trigger_effect`)

Small previews of the transient visual effect layers Hermes can overlay on any themed board:

| Confetti | Fireworks | Sparkles | Snow | Rain |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/effect-confetti.jpg" width="180" alt="Confetti effect overlay"> | <img src="docs/screenshots/effect-fireworks.jpg" width="180" alt="Fireworks effect overlay"> | <img src="docs/screenshots/effect-sparkles.jpg" width="180" alt="Sparkles effect overlay"> | <img src="docs/screenshots/effect-snow.jpg" width="180" alt="Snow effect overlay"> | <img src="docs/screenshots/effect-rain.jpg" width="180" alt="Rain effect overlay"> |

| Hearts | Pulse | Flash | Spotlight | Matrix Burst |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/effect-hearts.jpg" width="180" alt="Hearts effect overlay"> | <img src="docs/screenshots/effect-pulse.jpg" width="180" alt="Pulse effect overlay"> | <img src="docs/screenshots/effect-flash.jpg" width="180" alt="Flash effect overlay"> | <img src="docs/screenshots/effect-spotlight.jpg" width="180" alt="Spotlight effect overlay"> | <img src="docs/screenshots/effect-matrix_burst.jpg" width="180" alt="Matrix burst effect overlay"> |

### Automatic tile resizing

Under **Settings (S) → This Device → Automatic tile resizing**, choose an interval from 5 seconds to 5 minutes. Every 15 seconds by default, one tile grows and another shrinks. The surrounding tiles glide into place without reloading their contents. If no pair fits the grid, the layout stays put.

**Tile movement** defaults to **Resize pairs**. Choose **Swap with the largest tile** to rotate smaller cards through the largest slot, or **Alternate resizing and swaps** for both. A swap exchanges two cards’ positions and sizes while leaving every other card in place.

Resizing pauses while settings, Ask, or an expanded tile is open. Choose **Off** to restore Jev’s original layout. Each display saves its own setting.

### Theme Color Overlay Layers

Global or per-device color profiles that overlay the entire wall and always win on that display:

| Night Vision Red | Phosphor Green | Cyber Vivid | Nordic Cool | Warm Sepia | Cozy Amber |
| :---: | :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/theme-night-red.jpg" width="150" alt="Night Vision Red theme layer"> | <img src="docs/screenshots/theme-phosphor-green.jpg" width="150" alt="Phosphor Green theme layer"> | <img src="docs/screenshots/theme-cyber-vivid.jpg" width="150" alt="Cyber Vivid theme layer"> | <img src="docs/screenshots/theme-nordic-cool.jpg" width="150" alt="Nordic Cool theme layer"> | <img src="docs/screenshots/theme-sepia.jpg" width="150" alt="Warm Sepia theme layer"> | <img src="docs/screenshots/theme-warm-amber.jpg" width="150" alt="Cozy Amber theme layer"> |

| Black & White | Inverted | B&W + Inverted | Soft Matte | High Contrast |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/theme-grayscale.jpg" width="150" alt="Grayscale theme layer"> | <img src="docs/screenshots/theme-invert.jpg" width="150" alt="Inverted theme layer"> | <img src="docs/screenshots/theme-grayscale-invert.jpg" width="150" alt="Grayscale Invert theme layer"> | <img src="docs/screenshots/theme-muted-matte.jpg" width="150" alt="Soft Matte theme layer"> | <img src="docs/screenshots/theme-high-contrast.jpg" width="150" alt="High Contrast theme layer"> |

### Cinematic & Retro LUT Filters (Client-Side Only)

Hardware-accelerated per-device SVG `<feColorMatrix>` + 1D `<feComponentTransfer>` LUT color grading toggled via **Settings (`S`) → This Device** or hotkey **`L`**, with a live **`0–100%` Intensity** slider that stacks cleanly with Color Profiles and AsciiFin CRT without affecting other devices:

| Teal & Orange | Kodak Portra | Fuji Velvia | CineStill 800T | Neon Noir | Silver Noir |
| :---: | :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/lut-teal-orange.jpg" width="150" alt="Teal and Orange LUT"> | <img src="docs/screenshots/lut-kodak-portra.jpg" width="150" alt="Kodak Portra LUT"> | <img src="docs/screenshots/lut-fuji-velvia.jpg" width="150" alt="Fuji Velvia LUT"> | <img src="docs/screenshots/lut-cinestill-800t.jpg" width="150" alt="CineStill 800T LUT"> | <img src="docs/screenshots/lut-blade-runner.jpg" width="150" alt="Neon Noir LUT"> | <img src="docs/screenshots/lut-noir-silver.jpg" width="150" alt="Silver Noir LUT"> |

| Bleach Bypass | Kodachrome 64 | Game Boy DMG | Synthwave 84 | Aerochrome IR | Warm E-Ink |
| :---: | :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/lut-bleach-bypass.jpg" width="150" alt="Bleach Bypass LUT"> | <img src="docs/screenshots/lut-kodachrome-64.jpg" width="150" alt="Kodachrome 64 LUT"> | <img src="docs/screenshots/lut-gameboy-dmg.jpg" width="150" alt="Game Boy DMG LUT"> | <img src="docs/screenshots/lut-vaporwave.jpg" width="150" alt="Synthwave 84 LUT"> | <img src="docs/screenshots/lut-infrared-aero.jpg" width="150" alt="Aerochrome IR LUT"> | <img src="docs/screenshots/lut-e-ink-paper.jpg" width="150" alt="Warm E-Ink LUT"> |

### AsciiFin CRT Terminal UI (Client-Side Only)

Per-device CRT console skin toggled via **Settings (`S`) → This Device**, the **`>_`** button in the bottom-right status pill, or hotkey **`T`** (press **`C`** while active to cycle all 5 phosphor color profiles). Stored solely in `localStorage` so each browser/TV can run terminal mode independently — restyling the shell, modals, native tiles, charts, thinking animations, and sandboxed HTML Live Tiles in place while keeping photos, maps, QR codes, and pixel art clear:

| Phosphor Green (Default) | Matrix Green | Amber CRT |
| :---: | :---: | :---: |
| ![AsciiFin Phosphor Green](docs/screenshots/asciifin-phosphor.jpg) | ![AsciiFin Matrix Green](docs/screenshots/asciifin-matrix.jpg) | ![AsciiFin Amber CRT](docs/screenshots/asciifin-amber.jpg) |

| Cyber Cyan | Monochrome CRT | This Device Settings (`S`) |
| :---: | :---: | :---: |
| ![AsciiFin Cyber Cyan](docs/screenshots/asciifin-cyan.jpg) | ![AsciiFin Monochrome CRT](docs/screenshots/asciifin-mono.jpg) | ![AsciiFin Settings Modal](docs/screenshots/asciifin-settings.jpg) |

---

## Highlights

- **Authentic Windows Live Tiles Mosaic**: Razor-sharp `0px` corners, `0px` outer margins, `8px` gutters, mathematically verified hole-free `6×4` / `4×2` / `3×2` grids, 3D flip/peek animations, flat Metro loading indicators, zero-idle static background (no wasted GPU loops behind tiles), and automatic vertical + horizontal overflow scrolling.
- **111 Built-in Live Tiles — Zero-Effort `auto-*` APIs, Structured Decision Cards & Live Homelab MCPs**:
  - **Zero-Key `auto-*` Live Tiles**: Agents pass a single input key (`{ query }`, `{ url }`, `{ topic }`, `{ location }`, `{ country }`, `{ repo }`, `{ feed }`, `{ name }`, `{ mode }`) and the server asynchronously resolves clean edge-to-edge photos, multi-query captioned photo storyboards & collages (`auto-multi-photo-tile`), programmatic ASCII photo art (`auto-ascii-photo-tile`), GIFs, HD videos, TMDB movies/actors, YouTube videos, NASA APOD/Mars/NEO, Art Institute of Chicago / Met Museum paintings (`auto-art-museum-tile`), OpenSky live flight radar (`auto-flight-radar-tile`), Open-Meteo AQI & UV (`auto-aqi-pollen-tile`), Hacker News stories (`auto-hackernews-tile`), Country snapshots with flags & World Bank population (`auto-country-tile`), GitHub repository stats (`auto-github-repo-tile`), JokeAPI jokes (`auto-joke-tile`), Playwright website screenshots, Firecrawl summaries, Open-Meteo weather, OpenStreetMap pins & routes, ESPN scores, crypto prices, dictionary words, books, Wikipedia, subreddits, cocktails, meals, Pokémon, NOAA aurora, USGS earthquakes, and pure-text Jeopardy! clues.
  - **Structured Decision & Terminal Tiles**: `comparison-versus-tile` (side-by-side A vs B with flipping specs matrix), `timeline-milestones-tile` (chronological milestone track), `checklist-itinerary-tile` (progress-bar itinerary & checklist), `pros-cons-matrix-tile` (balanced two-column pros/cons card), `ascii-table-tile` (monospace data table / leaderboard with optional sparkbars), and `live-ascii-clock-tile` (live ticking ASCII block-character clock with day progress bar).
  - **Live Homelab MCP Tiles**: Real-time Beszel telemetry, Home Assistant smart plugs/lights, Docker container fleet, **Docker Logs / Loki error tail** (`mcp-docker-logs-tile`), **Jackett indexer health & live torrent search** (`mcp-jackett-search-tile`), ASUS router & VPN, Jellyfin, Audiobookshelf, Navidrome, Music Assistant, and qBittorrent.
- **Built-in Clocks, Simulations, Thinking Animations & On-the-Fly Drawing**:
  - `live-digital-clock` — live ticking digital + 3D flipping world clock
  - **16 Thinking Animations** — Conway/HighLife/Brian's Brain/Rule 30/Rule 110, psychedelic pixel shaders, Night Drive, Crane Valley, Moon Jellies, Event Horizon, Prism Knot, Synapse, Edge Runner, Chromatic Tide, Warp Flight, Flat Trace, Pixel Julia, Switchboard, Regatta, and Paper Tunnel with live previews, per-animation tuning and theme-aware color controls in Settings → Thinking.
  - Native parent-document rendering for thinking/loading tiles (no per-tile iframe startup) so all animated tiles paint immediately on Fire TV and Android WebView.
  - `live-pixel-pet-world` — animated pixel-art aquarium, cat, dog, bird, and octopus habitats
  - `live-holiday-pixel` — automatic date-aware seasonal pixel art (New Year's, Halloween, Christmas, Valentine's, St. Patrick's, July 4th, Thanksgiving)
  - `live-jumpscare-tile` — playful silent visual-only jumpscare prank tile
  - `live-svg-canvas` — safe sanitized on-the-fly inline SVG vector drawing
  - `live-pixel-canvas` — draw custom single-frame or multi-frame animated pixel art on the fly
  - Eight compact `glance-*` tiles (analog/world clocks, calendar, week progress, daylight, precipitation, wind, temperature trend) and `chart-line` / `chart-bar` / `chart-area` / `chart-donut` data tiles.
- **Display Director, JEV Intent/Coverage Routing & Parallel Tile Agents**
  - With a display connected, **JEV** classifies the query’s primary intent and coverage categories, scores the tile catalog against explicit user intent, expands relevant read-only MCP views, and ranks finalists with a 0–4 relevance rubric plus redundancy penalty.
  - JEV uses final relevance scores to divide a 6×4 grid among the top-ranked tiles. When one to three high scores stand out, the random tile count leaves room for at least four cells per standout where the configured **1–24 tile range** permits. A fixed count of 24 requires all tiles to be 1×1. The **/jev** preview shows each rank, score and actual footprint.
  - After the main Hermes reply, **one background subagent per reserved tile** is spawned in parallel; each agent fills only its own slot via `update_panel_slot` instead of waiting for one monolithic director.
  - Live feeds start immediately. Tiles that need the answer reserve a loading slot; matching tiles keep their iframe when the layout changes. A full-board guard rejects stale slot appends from older turns.
  - The forecast tiles share Open-Meteo data. Set `HERMES_DISPLAY_LOCATION` and `HERMES_DISPLAY_SECOND_ZONE` in the Hermes environment to change the Minneapolis and Europe/London defaults.
  - MCP views refresh every 15–60 seconds while displayed. An idle player or empty queue keeps polling. If a refresh fails, the display flags the last confirmed reading and retries.
  - A visible dashboard sends a WebSocket heartbeat every 10 seconds. Hidden pages, screenshots and connections silent for 30 seconds do not count as viewers. Check `/health` for `connectedClients` and `openSockets`. The director skips automatic generation when no viewers are active.
  - Servers batch live data changes for 80 ms. The browser keeps existing frames, redraws only affected tiles and substitutes thinking animations locally on failed loads or after 45 seconds without a fill. Grid overflow protection ignores stray tiles that exceed the board’s capacity.
  - Use `chart-line`, `chart-area`, `chart-bar` or `chart-donut` with 2–12 matching labels and numeric values. For example, `{"title":"Visits","labels":["Mon","Tue"],"values":[12,18]}`. Donut shares must be nonnegative with a positive total.
  - Use `auto-qr-tile` with `{"url":"https://example.org/"}` to display a scannable link. The server encodes the URL locally. Anyone viewing the screen can scan it.
  - Set `FINNHUB_API_KEY` on the server to enable `auto-stock-tile`. Supply `{"symbol":"AAPL"}` for a US stock. The server shares quotes across screens, caches each ticker for one minute and shows the quote time.
- **Auto-Query Idle Scheduler (`/auto`) & Smart `auto-*` API Caching**:
  - Server-side idle rotation scheduler (`/auto`) automatically runs curated natural-language queries through Hermes after configurable user inactivity (`idleMinutes`), supporting **Shuffle (non-repeating random)**, **Sequential**, and **Per-Query Timed (`everyMinutes`)** modes, viewer-presence gating, full CRUD, and live run history.
  - Exposes `get_auto_query_schedule`, `manage_auto_query_schedule`, and `run_auto_query_now` on the `hermes-display` MCP server so you can tell Hermes by voice or chat to add, edit, pause, or re-time scheduled dashboard queries.
  - Shared in-memory TTL + LRU + in-flight request deduplication cache ([`server/src/api-cache.js`](server/src/api-cache.js)) protects Open-Meteo, Nominatim geocoding, OpenSky flights, GitHub, CoinGecko, Wikipedia, TMDB, YouTube, Pixabay, NASA, ESPN, Reddit, and Art Museum endpoints from redundant hits, with live hit-rate telemetry on `/auto`.
  - Disk-backed **JEV Plan Cache** in [`jev_router.py`](hermes-plugin/hermes-display-director/jev_router.py) caches routed tile plans keyed by normalized query + enabled tile catalog fingerprint + settings (6h TTL, instant auto-invalidation whenever tiles are added, edited, enabled, or disabled) so recurring scheduled queries skip redundant JEV LLM stages in milliseconds.
- **Self-Healing Tile Validation & Error Recovery**:
  - Missing required keys, invalid URLs/SVG, disabled tiles, or typo'd slugs throw explicit actionable errors with closest slug suggestions and example payloads.
  - Query load failures return structured `slotErrors` immediately (and trigger a 1-shot silent recovery callback for slower async tiles) so the agent can fix or swap the slot automatically.
- **API-Key Gating, Global Settings & Client-Always-Wins Local Overrides**:
  - Tiles requiring external API keys stay automatically disabled until configured via environment variables or **Settings -> API Keys**.
  - Global settings: tile enable/disable + live preview, custom bot prompt adjunct, user profile, default theme/palette/color profile, custom CSS overrides.
  - Local per device: Day/Night override, 11 theme palettes, screen dimmer (`0–75%`), custom CSS, **AsciiFin CRT Terminal UI** (5 phosphor profiles: Phosphor Green, Matrix Green, Amber CRT, Cyber Cyan, Monochrome CRT + toggleable CRT scanlines + `T`/`C` hotkeys), and **13 Color Profiles** (`grayscale`, `invert`, `grayscale-invert`, `sepia`, `warm-amber`, `night-red`, `nordic-cool`, `cyber-vivid`, `muted-matte`, `high-contrast`, `phosphor-green`) that always override global settings.
- **TV Remote D-Pad & Silent Ask Hermes**: Navigate tiles with arrow keys, press **OK** to expand any tile fullscreen, press **Down** past the bottom row to access the control pill (`💬 Ask`, `⚙ Settings`, `⛶ Fullscreen`), and send silent text queries with zero speaker audio.

---

## Quick Start (Manual)

```bash
git clone https://github.com/P-Hoep/hermes-dash.git
cd hermes-dash
mkdir -p private data && chmod 700 private

# 1. Generate MCP Bearer token
openssl rand -hex 32 > private/auth_token && chmod 600 private/auth_token

# 2. Create viewer login (scrypt hashed)
node -e '
const c = require("crypto"), s = c.randomBytes(16).toString("hex");
console.log(JSON.stringify([{ username: process.argv[1], passwordHash: "scrypt$" + s + "$" + c.scryptSync(process.argv[2], s, 64).toString("hex") }], null, 2));
' admin changeme > private/users.json && chmod 600 private/users.json

# 3. Create optional API keys file (or configure later in Settings -> API Keys)
touch private/media-apis.env && chmod 600 private/media-apis.env

# 4. Build & start
docker compose up -d --build hermes-dash
```

Open `http://localhost:8460` in a browser or sideload the included TV app:
```bash
adb connect <TV_IP>:5555
adb -s <TV_IP>:5555 install -r android/dist/hermes-display.apk
```

See [`BOT_INSTALL_GUIDE.md`](BOT_INSTALL_GUIDE.md) for registering the MCP server and installing the `hermes-display-director` plugin into an existing Hermes Agent setup.

---

## Hands-free playback

Quiz and trivia cards show each question for at least 6.5 seconds, then display the answer for at least 7 seconds. Supply the exact answer text or a zero-based `correctIndex` and an optional `explanation`. Jeopardy cards reveal the category with the answer. Cards advance automatically even if an older payload includes `waitForGuess` or `revealed: false`. JEV selects one quiz deck per board to avoid duplicate clues.

Overflowing single-line titles scroll horizontally. Long quiz content gets additional reading time. Run `node server/test/card-resize.playwright.mjs` to check all 15 ranked tile sizes at three viewport widths. Run `node server/test/all-cards-sizes.playwright.mjs` to check the full renderer and timed transitions. Set `CHROMIUM_PATH` to the browser executable if needed.

## Rebuilding Tiles & Syncing the Demo Site

```bash
node server/scripts/build-live-tiles.mjs
node server/scripts/build-demo-site.mjs
```

A GitHub Actions workflow ([`.github/workflows/deploy-demo.yml`](.github/workflows/deploy-demo.yml)) automatically rebuilds and deploys `demo/` to Cloudflare Pages on every push to `main`.

## Security

- `private/`, `data/`, and `.env` are gitignored — **never commit credentials, API keys, or personal profiles**.
- Viewer sessions use `scrypt` password hashes and signed `HttpOnly` cookies; MCP requires Bearer token authentication.
- HTML Live Tiles run inside `<iframe sandbox="allow-scripts">` with strict CSP (`default-src 'none'`, zero `fetch()` / `XMLHttpRequest` / cookie access).
- API keys entered via **Settings -> API Keys** are persisted server-side with `0600` permissions and are never returned in plaintext to clients.
