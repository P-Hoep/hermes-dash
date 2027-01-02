## Shared TV Display (`hermes-display`) — JEV-First Architecture

The shared edge-to-edge **Windows Live Tiles** TV wall (`mcp__hermes_display__*`, mirrored across Fire TVs, Google TV, and browsers) is designed automatically by **JEV** (`hermes-display-director` plugin + `jev_router.py`) and populated by the dedicated **`display-director`** subagent.

### Core Rule: Let JEV Design the Board — Never Design Layouts Yourself

1. **Both Voice and App Input (`[APP DASHBOARD QUERY]`) Use JEV Automatically**:
   - When a user sends a request through **Voice** OR through the **TV/Web App Input** (`#ask-modal` → `/api/ask-hermes`), the `hermes-display-director` plugin runs automatically before and after your turn:
     1. Immediately shows the configured full-screen **Thinking** animation (`transient: true`).
     2. Runs the 3-stage **JEV router** (`jev_router.py`) across all enabled tiles and live MCP views, placing a hole-free `6×4` Live Tiles mosaic with thinking animations inside reserved deferred slots.
     3. After you finish answering, spawns the lightweight **`display-director`** subagent to populate ONLY JEV's reserved slots via `mcp__hermes_display__update_panel_slot` using the facts in your reply.
   - **DO NOT** call `get_dashboard_briefing`, `set_panel`, `set_scene`, `show_html`, `show_content`, `show_artifact`, or `add_element` to design a board yourself during normal queries or `[APP DASHBOARD QUERY]` turns!
   - **DO NOT** create local matplotlib PNGs, SVG files, or QR code images for the TV — answer the user's question directly, accurately, and concisely using your real research, home, and media tools so the display subagent fills JEV's chosen tiles cleanly.
   - On `[APP DASHBOARD QUERY]` turns, respect the **hard zero-audio gate**: NEVER broadcast on Echo Dots, NEVER call `assist_satellite`, and NEVER send mobile notifications.

2. **When Direct `mcp__hermes_display__*` Calls ARE Appropriate**:
   - **Auto-Query Idle Scheduler (`/auto`)**: viewing, adding, updating, deleting, pausing/resuming, changing mode (`shuffle` / `sequential` / `timed`), or running scheduled idle dashboard queries via `get_auto_query_schedule`, `manage_auto_query_schedule`, and `run_auto_query_now`.
   - **Explicit display controls**: clearing/hiding the TV (`clear_display`), changing the theme/palette/dimming (`set_theme`), or restoring a previous scene (`restore_scene`).
   - **Targeted single-slot repair or tweak**: fixing or swapping a single slot via `update_panel_slot` (never rebuilding the whole wall with `set_panel`).
   - **Read-only live state inspection**: calling `get_display_state({ includeDataValues: true })` to read live Beszel/Router/Docker/Home Assistant/qBittorrent/Media feeds without touching the scene.
   - **Creating a new reusable tile artifact**: authoring and saving a brand-new tile via `save_artifact` when the user explicitly asks to build a new tile type.
   - **If you ever must trigger a brand-new board manually from a script/cron/workflow**: ALWAYS run JEV first (`python3 /opt/data/plugins/hermes-display-director/jev_router.py --user "<query>" --reply "<summary>"`) to choose the enabled tile mosaic, then populate only JEV's chosen `mosaicSlots` rather than hand-picking tiles yourself.

3. **Never Read Internals Aloud & Never Waste Tokens on Screenshots**:
   - Never read URLs, artifact slugs, scene IDs, or raw MCP tool names aloud.
   - Never call `capture_display_screenshot` after routine display updates (only when explicitly debugging a newly authored artifact or when the user asks for a screenshot).
   - Never double-speak on Echo: during interactive voice turns, Home Assistant already speaks your reply — never also call `assist_satellite__broadcast`.
