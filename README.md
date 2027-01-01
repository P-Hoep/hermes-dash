# Hermes Display

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Cloudflare%20Pages-0078d4?style=for-the-badge)](https://hermes-dash-demo.pages.dev)
[![Agent Setup Spec](https://img.shields.io/badge/For%20AI%20Agents-llms.txt%20%2F%20BOT__INSTALL__GUIDE-10b981?style=for-the-badge)](https://hermes-dash-demo.pages.dev/agents.html)
[![Android TV APK](https://img.shields.io/badge/Android%20TV%20%2F%20Fire%20TV-Download%20APK-7c3aed?style=for-the-badge)](android/dist/hermes-display.apk)

A self-hosted, real-time **Windows Live Tiles** visual wall for TVs (Google TV, Android TV, Fire TV) and browsers — dynamically composed and updated by **Hermes Agent** (or any MCP-capable AI assistant) over **Streamable HTTP MCP**.

- **Interactive Live Demo**: **https://hermes-dash-demo.pages.dev** *(settings & themes reset on reload)*
- **Automated Bot Install Spec**: [`BOT_INSTALL_GUIDE.md`](BOT_INSTALL_GUIDE.md) or **https://hermes-dash-demo.pages.dev/llms.txt**
- **Prebuilt Android TV / Fire TV App**: [`android/dist/hermes-display.apk`](android/dist/hermes-display.apk)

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

---

## Highlights

- **Authentic Windows Live Tiles Mosaic**: Razor-sharp `0px` corners, `0px` outer margins, `8px` gutters, mathematically verified hole-free `6×4` / `4×2` / `3×2` grids, 3D flip/peek animations, flat Metro loading indicators, zero-idle static background (no wasted GPU loops behind tiles), and automatic vertical + horizontal overflow scrolling.
- **Zero-Effort `auto-*` Live Tiles**: Agents pass a single input key (`{ query }`, `{ url }`, `{ topic }`, `{ location }`, `{ name }`, `{ mode }`) and the server asynchronously resolves clean edge-to-edge photos, GIFs, HD videos, TMDB movies/actors, YouTube videos, NASA APOD/Mars/NEO, Playwright website screenshots, Firecrawl summaries, Open-Meteo weather, OpenStreetMap pins & routes, ESPN scores, crypto prices, dictionary words, books, Wikipedia, subreddits, cocktails, meals, Pokémon, NOAA aurora, USGS earthquakes, and pure-text Jeopardy! clues.
- **Built-in Clocks, Simulations & On-the-Fly Drawing**:
  - `live-digital-clock` — live ticking digital + 3D flipping world clock
  - `live-cellular-automata` — smooth HTML5 Canvas Game of Life, Brian's Brain, HighLife, Rule 30, and Rule 110
  - `live-pixel-pet-world` — animated pixel-art aquarium, cat, dog, bird, and octopus habitats
  - `live-psychedelic-pixel` — smooth 64×44 pixel shaders (`plasma`, `tunnel`, `kaleidoscope`, `lava`)
  - `live-holiday-pixel` — automatic date-aware seasonal pixel art (New Year's, Halloween, Christmas, Valentine's, St. Patrick's, July 4th, Thanksgiving)
  - `live-jumpscare-tile` — playful silent visual-only jumpscare prank tile
  - `live-svg-canvas` — safe sanitized on-the-fly inline SVG vector drawing
  - `live-pixel-canvas` — draw custom single-frame or multi-frame animated pixel art on the fly
- **Zero-Waste Display Director + Optional JEV 2-Stage Router**:
  - Included Hermes plugin ([`hermes-plugin/hermes-display-director/`](hermes-plugin/hermes-display-director/)) checks `/health` for active connected TVs/browsers (`connectedClients > 0`) before spending any tokens, never takes wasteful screenshots on routine updates, and composes a Live Tiles wall with zero voice latency.
  - **Optional JEV Accelerator (`jev_router.py`)**: If you run an OpenCode Go JEV decision gateway (`opencode-jev` in `config.yaml`), the plugin automatically uses `jev-1.16` to score all enabled tiles in ~300ms, drill down into live MCP sub-options & tile counts in ~250ms, and pre-pack a 10-tile `6×4` mosaic for Hermes to fill in one shot. Automatically falls back to standard `get_dashboard_briefing()` if JEV isn't configured or `HERMES_DISPLAY_USE_JEV=0`.
- **Self-Healing Tile Validation & Error Recovery**:
  - Missing required keys, invalid URLs/SVG, disabled tiles, or typo'd slugs throw explicit actionable errors with closest slug suggestions and example payloads.
  - Query load failures return structured `slotErrors` immediately (and trigger a 1-shot silent recovery callback for slower async tiles) so the agent can fix or swap the slot automatically.
- **API-Key Gating, Global Settings & Client-Always-Wins Local Overrides**:
  - Tiles requiring external API keys stay automatically disabled until configured via environment variables or **Settings -> API Keys**.
  - Global settings: tile enable/disable + live preview, custom bot prompt adjunct, user profile, default theme/palette/color profile, custom CSS overrides.
  - Local per device: Day/Night override, 11 theme palettes, screen dimmer (`0–75%`), custom CSS, and **13 Color Profiles** (`grayscale`, `invert`, `grayscale-invert`, `sepia`, `warm-amber`, `night-red`, `nordic-cool`, `cyber-vivid`, `muted-matte`, `high-contrast`, `phosphor-green`) that always override global settings.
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
