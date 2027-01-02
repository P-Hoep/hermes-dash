# Hermes Display — Automated Bot Installation & Integration Guide

> **Audience**: AI coding / ops agents (**Hermes Agent**, Claude Code, Codex, OpenCode, etc.) asked by a user to install, configure, and integrate **Hermes Display** (`https://github.com/P-Hoep/hermes-dash`) — especially when **Hermes Agent is already installed** on the host.
> **Plain-text mirror**: `https://hermes-dash-demo.pages.dev/llms.txt`

## What Hermes Display Is

Hermes Display is a self-hosted, real-time **Windows Live Tiles** visual wall for TVs (Google TV, Android TV, Fire TV) and browsers, controlled by AI assistants over **Streamable HTTP MCP** (`/mcp`).

Key capabilities:
- **Dynamic Live Tiles Mosaic**: Razor-sharp `0px` corners, `0px` outer margins, `8px` gutters, mathematically verified hole-free `6×4` / `4×2` / `3×2` grids, 3D flip/peek animations, flat Metro loading indicators, zero-idle static background, and automatic vertical + horizontal overflow scrolling.
- **Zero-Effort `auto-*` Live Tiles**: Agents pass a single input key (e.g. `{ query }`, `{ url }`, `{ topic }`, `{ location }`, `{ name }`, `{ mode }`) and the server asynchronously fetches and caches clean edge-to-edge photos, GIFs, HD videos, TMDB movies/actors, YouTube videos, NASA APOD/Mars/NEO imagery, Playwright website screenshots, Firecrawl page summaries, Open-Meteo weather, OpenStreetMap routes, sports scores, crypto prices, dictionary words, books, Wikipedia, subreddits, cocktails, meals, Pokémon, NOAA aurora, USGS earthquakes, and pure-text Jeopardy! clues.
- **Built-in Live Clocks, Simulations, Pixel Art & Companions**: `live-digital-clock`, `live-cellular-automata` (Conway's Game of Life, Brian's Brain, HighLife, Rule 30, Rule 110), `live-pixel-pet-world` (animated pixel aquarium, cat, dog, bird, octopus), `live-psychedelic-pixel` (plasma, tunnel, kaleidoscope, lava), `live-holiday-pixel` (date-aware seasonal pixel art), `live-jumpscare-tile` (silent visual prank), `live-svg-canvas` (arbitrary sanitized inline SVG drawing), and `live-pixel-canvas` (custom single-frame & multi-frame animated pixel art).
- **Display Director and optional three-stage JEV routing**
  - With a display connected, the director starts ranking tiles from the incoming request while Hermes prepares the reply. JEV shortlists up to ten artifacts, ranks the available read-only MCP views, then compares the finalists for a 6×4 board.
  - Live feeds start immediately. Tiles that need the answer reserve a loading slot. Hermes fills those slots using `update_panel_slot` and the board’s `expectedSceneId`. Matching tiles keep their iframe when the layout changes.
  - The eight `glance-*` tiles cover analog and world clocks, a rolling calendar, week progress, daylight, precipitation, wind and temperature trend. The forecast tiles share Open-Meteo data. Set `HERMES_DISPLAY_LOCATION` and `HERMES_DISPLAY_SECOND_ZONE` in the Hermes environment to change the Minneapolis and Europe/London defaults.
  - MCP views refresh every 15–60 seconds while displayed. An idle player or empty queue keeps polling. If a refresh fails, the display flags the last confirmed reading and retries.
- **Self-Healing Tile Validation & Error Recovery**: Invalid/missing tile fields throw explicit actionable exceptions with closest slug suggestions and example payloads; query load errors return `slotErrors` immediately (and trigger a 1-shot silent recovery callback for slower async tiles).
- **Custom Bot-Authored Tiles**: Agents can author, save, visually inspect via Playwright (`capture_display_screenshot`), and reuse custom parameterized HTML/CSS/JS tiles (`save_artifact`, tagged `BOT-MADE` in Settings and deletable from the UI).
- **API-Key Gating**: Any tile requiring an external API key (`GIPHY_API_KEY`, `PIXABAY_API_KEY`, `TMDB_API_KEY`, `YOUTUBE_API_KEY`, `GEMINI_API_KEY`, `NASA_API_KEY`, `OPENCODE_GO_API_KEY`, `FIRECRAWL_MCP_TOKEN`) is **automatically disabled** until configured via environment variables or the **Settings -> API Keys** tab.
- **Global Settings + Client-Always-Wins Local Overrides**:
  - Global: enabled/disabled tiles, custom dashboard bot prompt adjunct, active user profile, default theme palette/mode/color profile, global custom CSS.
  - Per-Device Local (`localStorage`): Day/Night override, 11 theme palettes, screen dimmer (`0–75%`), local custom CSS, and 13 visual Color Profiles (`grayscale`, `invert`, `grayscale-invert`, `sepia`, `warm-amber`, `night-red`, `nordic-cool`, `cyber-vivid`, `muted-matte`, `high-contrast`, `phosphor-green`) that **always override** global/bot settings.
- **TV Remote D-Pad & Silent Ask Hermes (`💬` / `/`)**: Arrow keys navigate tiles, **OK/Enter** expands any tile fullscreen, pressing **Down** past the bottom row focuses the bottom-right control pill (`Ask`, `Settings`, `Fullscreen`, `Sign out`), and `S` / `Menu` opens Settings directly.

---

## Step 1: Clone & Generate Secrets

```bash
git clone https://github.com/P-Hoep/hermes-dash.git
cd hermes-dash
mkdir -p private data
chmod 700 private
```

1. **Generate the MCP Bearer token** (`private/auth_token`):
```bash
openssl rand -hex 32 > private/auth_token
chmod 600 private/auth_token
```

2. **Generate viewer login credentials** (`private/users.json`) using Node's built-in `scrypt` (replace `<USERNAME>` and `<PASSWORD>`):
```bash
node -e '
const crypto = require("crypto");
const user = process.argv[1];
const pass = process.argv[2];
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(pass, salt, 64).toString("hex");
console.log(JSON.stringify([{ username: user, passwordHash: `scrypt$${salt}$${hash}` }], null, 2));
' "<USERNAME>" "<PASSWORD>" > private/users.json
chmod 600 private/users.json
```

3. **Create optional API keys & Hermes bridge env file** (`private/media-apis.env` — can start empty; users can also enter any media API key later in the web UI under **Settings -> API Keys**):
```bash
cat <<'EOF' > private/media-apis.env
# Optional API keys (tiles requiring a key stay safely disabled until set here or in Settings -> API Keys)
# GIPHY_API_KEY=
# PIXABAY_API_KEY=
# TMDB_API_KEY=
# YOUTUBE_API_KEY=
# GEMINI_API_KEY=
# NASA_API_KEY=
# OPENCODE_GO_API_KEY=
# OPENCODE_GO_BASE_URL=https://opencode.ai/zen/go/v1
# FIRECRAWL_MCP_URL=
# FIRECRAWL_MCP_TOKEN=

# Optional: enables Silent Ask Hermes button on the TV/web UI + async tile error self-healing
# HERMES_API_URL=http://host.docker.internal:8642/v1/chat/completions
# HERMES_API_KEY=

# Optional: enables live Beszel / homelab MCP monitor tiles
# BESZEL_URL=http://host.docker.internal:8090
# VECTOR_STORE_MCP_URL=http://host.docker.internal:8340/mcp
EOF
chmod 600 private/media-apis.env
```

---

## Step 2: Configure `.env` (Optional) & Start Docker

Create a local `.env` (gitignored) if you want custom host bindings or a public reverse-proxy URL:
```bash
cat <<'EOF' > .env
PUBLIC_URL=http://localhost:8460
BIND_HOST=0.0.0.0
PORT=8460
EOF
```

Build and start the display server:
```bash
docker compose up -d --build hermes-dash
```

Verify health:
```bash
curl -fsS http://127.0.0.1:8460/health
# Expected: {"status":"ok","service":"hermes-display","connectedClients":0}
```

If you also run an optional `cloudflared` tunnel sidecar (`network_mode: "service:hermes-dash"`), start it right after rebuilding `hermes-dash`:
```bash
docker compose up -d cloudflared
```

---

## Step 3: Connect an Existing Hermes Agent (or Any MCP Client)

### 3A. Register the Streamable HTTP MCP Server

Add `HERMES_DISPLAY_TOKEN=<CONTENTS_OF_private/auth_token>` to your Hermes `.env`, then add `hermes-display` to your Hermes `config.yaml` (replace `http://127.0.0.1:8460/mcp` with `http://host.docker.internal:8460/mcp` or your HTTPS URL if Hermes runs inside Docker):

```yaml
mcp_servers:
  hermes-display:
    url: http://127.0.0.1:8460/mcp
    headers:
      Authorization: Bearer ${HERMES_DISPLAY_TOKEN}
```

Or in standard `mcpServers` JSON format (Claude Code / Codex / OpenCode):
```json
{
  "mcpServers": {
    "hermes-display": {
      "type": "http",
      "url": "http://127.0.0.1:8460/mcp",
      "headers": {
        "Authorization": "Bearer <CONTENTS_OF_private/auth_token>"
      }
    }
  }
}
```

### 3B. Install the Automatic Display Director Plugin (Hermes Agent)

Install the plugin in each profile that should drive a display. Deploy the matching display server first so it understands reserved slots and scene checks.

1. Locate your Hermes data directory (`HERMES_HOME`, typically `~/.hermes` on bare metal or `/opt/data` inside Docker; also repeat for any voice profile such as `$HERMES_HOME/profiles/voice/`).

2. Copy all three plugin files (`__init__.py`, `jev_router.py`, `plugin.yaml`):
```bash
HERMES_HOME="${HERMES_HOME:-$HOME/.hermes}"
mkdir -p "$HERMES_HOME/plugins/hermes-display-director"
cp hermes-plugin/hermes-display-director/__init__.py "$HERMES_HOME/plugins/hermes-display-director/"
cp hermes-plugin/hermes-display-director/jev_router.py "$HERMES_HOME/plugins/hermes-display-director/"
cp hermes-plugin/hermes-display-director/plugin.yaml "$HERMES_HOME/plugins/hermes-display-director/"
```

3. Enable `hermes-display-director` in `$HERMES_HOME/config.yaml`:
```yaml
plugins:
  enabled:
    - hermes-display-director
```

4. Copy the companion display instructions into your agent's skills/instructions directory so direct TV requests follow the exact same Live Tiles rules:
```bash
mkdir -p "$HERMES_HOME/skills/hermes-display"
cp hermes-plugin/skills/voice-home-control-display-section.md "$HERMES_HOME/skills/hermes-display/SKILL.md"
```

5. Restart the gateway that hosts the profile to register `pre_llm_call`, `post_tool_call` and `post_llm_call`.

> Configure `opencode-jev` under `mcp_servers` or set `JEV_GATEWAY_URL` and `JEV_API_TOKEN`. To route only after a reply, set `HERMES_DISPLAY_PREVIEW=0`. To skip JEV entirely, set `HERMES_DISPLAY_USE_JEV=0`. Restart the gateway after changing its environment. Without a reachable JEV gateway the director falls back to the standard dashboard briefing.

### Core MCP Tools Your Agent Uses
1. `get_dashboard_briefing()` — Returns all currently enabled tiles (excluding disabled or missing-API-key tiles), structured category notes & keywords, the user's custom dashboard prompt adjunct, and active user profile.
2. `set_panel({ title, columns, rows, gap: 8, padding: 0, panels: [...] })` — Composes a hole-free Live Tiles mosaic. Validates required input keys upfront with explicit error messages, resolves `auto-*` tiles asynchronously with a flat Metro loading tile, and returns `slotErrors` if any fast query fails.
3. `set_theme({ palette?, mode?, colorFilter? })` — Sets global palette (`metro`, `obsidian`, `nordic`, `sunset`, `forest`, `cyber`, `pastel`, `monochrome`, `ocean`, `amber`, `rose`), Day/Night mode (`dark`, `light`, `auto`), and Color Profile. Local client overrides always win.
4. `update_panel_slot(...)` / `remove_panel_slot(...)` — Patch, fix, or remove one tile without reloading the rest of the wall.
5. `get_artifact_authoring_guide()` + `save_artifact(...)` + `capture_display_screenshot(...)` — Create, visually QA, and persist reusable parameterized custom Live Tiles.

---

## Step 4: Install the Android TV / Fire TV App (Prebuilt APK Included)

A prebuilt Android TV / Google TV / Fire TV Stick kiosk wrapper APK is included directly in this repository at:
- **`android/dist/hermes-display.apk`**

Sideload onto any Android TV / Google TV / Fire TV device with ADB debugging enabled:
```bash
adb connect <TV_IP>:5555
adb -s <TV_IP>:5555 install -r android/dist/hermes-display.apk
adb -s <TV_IP>:5555 shell monkey -p com.hermes.display -c android.intent.category.LAUNCHER 1
```

On first launch, enter your server URL (e.g. `http://<HOST_IP>:8460` or `https://display.example.com`) and viewer credentials. Use the TV remote D-Pad to browse tiles, press **OK** to expand any tile fullscreen, or press **Down** past the bottom row to reach the control pill (`💬 Ask`, `⚙ Settings`, `⛶ Fullscreen`).

---

## Step 5: Verification Checklist for Bots

After installation, run these exact checks:
1. **Server health**: `curl -fsS http://127.0.0.1:8460/health` returns `{"status":"ok","service":"hermes-display","connectedClients":...}`.
2. **Plugin syntax**: `python3 -m py_compile "$HERMES_HOME/plugins/hermes-display-director/__init__.py" "$HERMES_HOME/plugins/hermes-display-director/jev_router.py"` exits `0`.
3. **MCP briefing**: Calling `mcp__hermes_display__get_dashboard_briefing({})` returns the live enabled tile list and category notes.
4. **Live tile render**: Open `http://<HOST_IP>:8460` (so `connectedClients >= 1`), then call `set_panel(...)` with `live-digital-clock`, `live-cellular-automata`, `live-pixel-pet-world`, `live-pixel-canvas`, and `auto-weather-tile` and confirm all tiles render cleanly.
5. **Security hygiene**: Confirm `private/`, `data/`, and `.env` are untracked and never committed to Git.
