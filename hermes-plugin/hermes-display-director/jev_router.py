"""Two-stage JEV System One tile & MCP sub-option router for Hermes Display.

Uses OpenCode Go's JEV decision model (`jev-1.16` by default via
`opencode-jev-gateway`'s `POST /api/v1/decide` endpoint) to:

  Stage 1 (~250-350ms, 1 single API call):
    - Fetch the live list of currently ENABLED tiles + user settings directly
      from Hermes Display (`get_dashboard_briefing`), plus live MCP sub-options
      from `/api/state`.
    - Ask JEV one calibrated `noul` (yes/no probability) question per enabled
      tile in parallel, plus a `choice` question for the visual theme palette.

  Stage 2 (~220-300ms, 1 single API call):
    - For the top-scoring tiles selected in Stage 1:
      * If any `mcp-*` tiles were picked, give JEV all live options inside
        those MCPs (e.g. Beszel hosts, Home Assistant smart plugs/lights,
        Docker hosts, Vector Store libraries, Jellyfin sessions, Router devices,
        and live MCP tool lists when configured) so JEV picks the exact
        sub-options / hosts / focus!
      * For mode-driven tiles (`auto-nasa-tile`, `auto-space-tile`,
        `live-pixel-pet-world`, `live-cellular-automata`, `live-psychedelic-pixel`,
        `live-holiday-pixel`), ask JEV to choose the exact mode.
      * For repeatable subject tiles (`auto-movie-tile`, `auto-pokemon-tile`,
        `auto-photo-tile`, `auto-wiki-card`, `auto-book-tile`, `auto-crypto-tile`,
        `auto-sports-tile`, `auto-llm-tile`), ask JEV how many instances (`1..4`)
        fit the conversation.

Returns a compact, structured routing plan so Hermes only has to fill in
concrete parameters and make ONE `set_panel` call (zero wasted turns browsing
80+ tiles). Zero third-party Python dependencies (pure stdlib).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import time
import urllib.request
from typing import Any

DEFAULT_JEV_MODEL = os.environ.get("HERMES_DISPLAY_JEV_MODEL", "jev-1.16").strip() or "jev-1.16"
DEFAULT_MIN_SCORE = float(os.environ.get("HERMES_DISPLAY_JEV_MIN_SCORE", "0.28"))
DEFAULT_MAX_TILES = int(os.environ.get("HERMES_DISPLAY_JEV_MAX_TILES", "8"))

# Pool of crisp small accent/companion tiles that give every 6x4 board the rich
# authentic Windows Live Tiles Start-Screen feel (mixed sizes: 3x2, 2x2, 2x1, 1x1!)
AMBIENT_ACCENT_POOL = [
    ("live-digital-clock", {"clockLabel": "LOCAL TIME"}),
    ("auto-weather-tile", {"location": "Minneapolis, MN"}),
    ("auto-sun-moon-tile", {"location": "Minneapolis, MN"}),
    ("live-pixel-pet-world", None),
    ("live-cellular-automata", None),
    ("live-holiday-pixel", {"holiday": "auto"}),
    ("live-psychedelic-pixel", None),
    ("auto-aurora-forecast-tile", {}),
    ("auto-crypto-tile", {"coin": "bitcoin"}),
    ("auto-history-today-tile", {}),
]

# Mathematically verified hole-free 6x4 (24-cell) Windows Live Tiles Start-Screen mosaic templates!
# Each template is a list of (colSpan, rowSpan) summing to EXACTLY 24 cells and packing 100% hole-free in 6x4.
MOSAIC_6X4_TEMPLATES: dict[int, list[tuple[int, int]]] = {
    # 9 tiles: 1 hero (3x2), 2 medium (2x2), 2 wide (2x1), 2 medium-small (2x1), 2 tiny (1x1) -> 6+4+4+2+2+2+2+1+1 = 24
    9: [(3, 2), (2, 2), (1, 1), (1, 1), (2, 2), (2, 1), (2, 1), (2, 1), (2, 1)],
    # 10 tiles: 1 hero (3x2), 2 medium (2x2), 3 wide (2x1), 4 small (1x1) -> 6+4+4+2+2+2+1+1+1+1 = 24
    10: [(3, 2), (2, 2), (1, 1), (1, 1), (2, 2), (2, 1), (2, 1), (2, 1), (1, 1), (1, 1)],
    # 11 tiles: 1 hero (3x2), 1 medium (2x2), 4 wide (2x1), 5 small (1x1) -> 6+4+2+2+2+2+1+1+1+1+1+1? Let's keep exact 24:
    # Row 0-1 (12 cells): (3,2) + (2,2) + (1,1) + (1,1) = 12
    # Row 2-3 (12 cells): (2,2) + (2,1) + (2,1) + (1,1) + (1,1) + (1,1) + (1,1) = 12 -> 11 tiles total!
    11: [(3, 2), (2, 2), (1, 1), (1, 1), (2, 2), (2, 1), (2, 1), (1, 1), (1, 1), (1, 1), (1, 1)],
    # 12 tiles: Row 0-1: (2,2) + (2,2) + (1,1) + (1,1) + (1,1) + (1,1) = 12; Row 2-3: (2,2) + (2,1) + (2,1) + (1,1) + (1,1) + (1,1) + (1,1) = 12 -> wait 13.
    # Exact 12 tiles summing to 24:
    # Row 0-1: (3,2) + (2,1) + (1,1) + (2,1) + (1,1) = 12 (5 tiles)
    # Row 2-3: (2,2) + (2,1) + (2,1) + (1,1) + (1,1) + (1,1) + (1,1) = 12 (7 tiles) -> 12 tiles!
    12: [(3, 2), (2, 1), (1, 1), (2, 1), (1, 1), (2, 2), (2, 1), (2, 1), (1, 1), (1, 1), (1, 1), (1, 1)],
    # 8 tiles: Row 0-1: (3,2) + (3,2) = 12; Row 2-3: (2,2) + (2,1) + (2,1) + (1,1) + (1,1) + (2,1)? Wait exact:
    # Row 0-1: (3,2) + (2,2) + (1,2) = 12; Row 2-3: (2,2) + (2,2) + (1,1) + (1,1) + (2,1)? No: (2,2)+(2,1)+(2,1)+(2,1)+(1,1)+(1,1)=12 -> 9 tiles.
    # Exact 8 tiles: Row 0-1: (3,2) + (2,2) + (1,2) = 12 (3 tiles); Row 2-3: (2,2) + (2,2) + (2,1) + (1,1) + (1,1) = 12 (5 tiles) -> 8 tiles!
    8: [(3, 2), (2, 2), (1, 2), (2, 2), (2, 2), (2, 1), (1, 1), (1, 1)],
}

# Map display `mcp-*` tile slugs to their live data key in `/api/state` and optional MCP server name
MCP_TILE_META: dict[str, dict[str, str]] = {
    "mcp-beszel-live": {"state_key": "mcp_beszel", "mcp_name": "beszel"},
    "mcp-smart-plugs-live": {"state_key": "mcp_smart_plugs", "mcp_name": "homeassistant"},
    "mcp-docker-live": {"state_key": "mcp_docker", "mcp_name": "docker-logs"},
    "mcp-qbittorrent-live": {"state_key": "mcp_qbittorrent", "mcp_name": "qbittorrent"},
    "mcp-jellyfin-live": {"state_key": "mcp_jellyfin", "mcp_name": "jellyfin"},
    "mcp-audiobookshelf-live": {"state_key": "mcp_audiobookshelf", "mcp_name": "audiobookshelf"},
    "mcp-navidrome-live": {"state_key": "mcp_navidrome", "mcp_name": "navidrome"},
    "mcp-router-live": {"state_key": "mcp_router", "mcp_name": "asus-router"},
    "mcp-media-mover-live": {"state_key": "mcp_media_mover", "mcp_name": "media-mover"},
    "mcp-vectors-live": {"state_key": "mcp_vectors", "mcp_name": "vector-db"},
    "mcp-music-assistant-live": {"state_key": "mcp_music_assistant", "mcp_name": "music-assistant"},
}

REPEATABLE_SLUGS = {
    "auto-movie-tile",
    "auto-pokemon-tile",
    "auto-photo-tile",
    "auto-wiki-card",
    "auto-book-tile",
    "auto-crypto-tile",
    "auto-sports-tile",
    "auto-llm-tile",
    "auto-cocktail-tile",
    "auto-meal-tile",
    "auto-reddit-tile",
    "auto-youtube-tile",
}

MODE_CHOICES: dict[str, dict[str, Any]] = {
    "auto-nasa-tile": {
        "param": "mode",
        "instructions": "Which NASA tile mode best matches this conversation?",
        "criteria": {
            "apod": "Astronomy Picture of the Day, nebulae, galaxies, JWST, or general space",
            "mars": "Mars, Perseverance, Curiosity, rovers, or the Red Planet",
            "neo": "Asteroids, comets, or Near-Earth Objects",
        },
    },
    "auto-space-tile": {
        "param": "mode",
        "instructions": "Which live space tracker mode best matches?",
        "criteria": {
            "iss": "International Space Station live position & astronauts",
            "launch": "Upcoming SpaceX/NASA rocket launches and countdowns",
        },
    },
    "live-pixel-pet-world": {
        "param": "scene",
        "instructions": "Which animated pixel-art animal habitat fits best?",
        "criteria": {
            "aquarium": "Fish tank, coral, tropical fish, general aquatic ambiance",
            "cat": "Cat, kitten, feline",
            "dog": "Dog, puppy, canine",
            "bird": "Bird, parrot, feathers, flying",
            "octopus": "Octopus, squid, cephalopod, deep sea",
        },
    },
    "live-cellular-automata": {
        "param": "rule",
        "instructions": "Which cellular automaton rule best matches?",
        "criteria": {
            "life": "Conway's Game of Life (B3/S23)",
            "brians-brain": "Brian's Brain 3-state neural gliders",
            "highlife": "HighLife replicators (B36/S23)",
            "rule30": "Wolfram Rule 30 1D chaotic triangles",
            "rule110": "Wolfram Rule 110 Turing-complete 1D structures",
        },
    },
    "live-psychedelic-pixel": {
        "param": "mode",
        "instructions": "Which smooth psychedelic pixel shader mode matches best?",
        "criteria": {
            "plasma": "Liquid colorful plasma waves",
            "tunnel": "Hypnotic neon depth tunnel",
            "kaleidoscope": "Symmetric glowing mandala",
            "lava": "Warm glowing lava lamp blobs",
        },
    },
    "live-holiday-pixel": {
        "param": "holiday",
        "instructions": "Which holiday scene fits best (or auto for current date)?",
        "criteria": {
            "auto": "Automatic based on today's date",
            "new-years": "New Year's Eve / fireworks",
            "halloween": "Halloween / spooky / pumpkins",
            "christmas": "Christmas / winter snow / tree",
            "valentine": "Valentine's Day / hearts",
            "st-patricks": "St. Patrick's Day / rainbow",
            "july4": "July 4th / fireworks",
            "thanksgiving": "Thanksgiving / autumn harvest",
        },
    },
}

_MCP_TOOLS_CACHE: dict[str, tuple[float, list[str]]] = {}
_MCP_TOOLS_TTL_SEC = 600.0


def _load_dotenv_vars(paths: list[str]) -> dict[str, str]:
    merged = dict(os.environ)
    for p in paths:
        if not os.path.exists(p):
            continue
        try:
            with open(p, "r", encoding="utf-8", errors="ignore") as fh:
                for line in fh:
                    s = line.strip()
                    if not s or s.startswith("#") or "=" not in s:
                        continue
                    k, v = s.split("=", 1)
                    k = k.strip()
                    v = v.strip().strip('"').strip("'")
                    if k and k not in merged:
                        merged[k] = v
        except Exception:
            continue
    return merged


def _expand_env(val: str, env_map: dict[str, str]) -> str:
    return re.sub(r"\$\{([A-Za-z_][A-Za-z0-9_]*)\}", lambda m: env_map.get(m.group(1), m.group(0)), val)


def parse_mcp_servers_from_config(config_paths: list[str] | None = None) -> dict[str, dict[str, str]]:
    """Pure-stdlib parser extracting `{ server_name: { url, bearer } }` from Hermes `config.yaml`."""
    hermes_home = os.environ.get("HERMES_HOME") or "/opt/data"
    paths = config_paths or [
        os.path.join(hermes_home, "config.yaml"),
        "/opt/data/config.yaml",
        "/opt/data/profiles/voice/config.yaml",
    ]
    env_map = _load_dotenv_vars([
        os.path.join(hermes_home, ".env"),
        "/opt/data/.env",
        "/opt/data/profiles/voice/.env",
    ])
    servers: dict[str, dict[str, str]] = {}
    for cfg_path in paths:
        if not os.path.exists(cfg_path):
            continue
        try:
            with open(cfg_path, "r", encoding="utf-8", errors="ignore") as fh:
                lines = fh.readlines()
        except Exception:
            continue

        in_mcp = False
        cur_name: str | None = None
        for raw in lines:
            stripped = raw.strip()
            if not stripped or stripped.startswith("#"):
                continue
            indent = len(raw) - len(raw.lstrip(" "))
            if indent == 0:
                in_mcp = stripped.startswith("mcp_servers:")
                cur_name = None
                continue
            if not in_mcp:
                continue
            if indent == 2 and stripped.endswith(":"):
                cur_name = stripped[:-1].strip().strip('"').strip("'")
                servers.setdefault(cur_name, {})
                continue
            if cur_name and indent >= 4:
                if stripped.startswith("url:"):
                    val = _expand_env(stripped.split(":", 1)[1].strip().strip('"').strip("'"), env_map)
                    if val and not servers[cur_name].get("url"):
                        servers[cur_name]["url"] = val
                elif stripped.lower().startswith("authorization:"):
                    val = _expand_env(stripped.split(":", 1)[1].strip().strip('"').strip("'"), env_map)
                    m = re.match(r"(?i)^bearer\s+(.+)$", val)
                    if m and not servers[cur_name].get("bearer"):
                        servers[cur_name]["bearer"] = m.group(1).strip()
    return servers


def _http_json(url: str, payload: dict[str, Any] | None = None, headers: dict[str, str] | None = None, timeout: float = 15.0) -> Any:
    hdrs = {"User-Agent": "hermes-jev-router/1.0", **(headers or {})}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")
    # Support both plain JSON and Streamable HTTP SSE (`data: {...}`)
    if raw.lstrip().startswith("event:") or "\ndata: " in raw or raw.startswith("data: "):
        for line in raw.splitlines():
            if line.startswith("data: "):
                return json.loads(line[6:])
    return json.loads(raw)


def _mcp_rpc(mcp_url: str, bearer: str, method: str, params: dict[str, Any], req_id: int = 1, timeout: float = 12.0) -> Any:
    headers = {"Accept": "application/json, text/event-stream"}
    if bearer:
        headers["Authorization"] = f"Bearer {bearer}"
    return _http_json(
        mcp_url,
        {"jsonrpc": "2.0", "id": req_id, "method": method, "params": params},
        headers=headers,
        timeout=timeout,
    )


def _discover_endpoints(servers: dict[str, dict[str, str]]) -> dict[str, str]:
    disp = servers.get("hermes-display") or servers.get("hermes_display") or {}
    jev = servers.get("opencode-jev") or servers.get("opencode_jev") or servers.get("jev") or {}

    disp_mcp = os.environ.get("HERMES_DISPLAY_MCP_URL", "").strip() or disp.get("url", "http://127.0.0.1:8460/mcp")
    disp_base = disp_mcp[:-4] if disp_mcp.endswith("/mcp") else disp_mcp.rstrip("/")
    disp_token = os.environ.get("HERMES_DISPLAY_TOKEN", "").strip() or disp.get("bearer", "")

    jev_url = os.environ.get("JEV_GATEWAY_URL", "").strip()
    if not jev_url:
        raw_jev = jev.get("url", "http://127.0.0.1:8350/mcp")
        jev_base = raw_jev[:-4] if raw_jev.endswith("/mcp") else raw_jev.rstrip("/")
        jev_url = jev_base + "/api/v1/decide"
    elif not jev_url.endswith("/decide") and not jev_url.endswith("/systemone"):
        jev_url = jev_url.rstrip("/") + "/api/v1/decide"
    jev_token = os.environ.get("JEV_API_TOKEN", "").strip() or jev.get("bearer", "")

    return {
        "display_mcp": disp_mcp,
        "display_base": disp_base,
        "display_token": disp_token,
        "jev_decide_url": jev_url,
        "jev_token": jev_token,
    }


def _fetch_briefing_and_state(ep: dict[str, str]) -> tuple[dict[str, Any], dict[str, Any]]:
    _mcp_rpc(
        ep["display_mcp"],
        ep["display_token"],
        "initialize",
        {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "jev-router", "version": "1.0"}},
        req_id=1,
    )
    res = _mcp_rpc(
        ep["display_mcp"],
        ep["display_token"],
        "tools/call",
        {"name": "get_dashboard_briefing", "arguments": {}},
        req_id=2,
    )
    text = (((res or {}).get("result") or {}).get("content") or [{}])[0].get("text", "{}")
    briefing = json.loads(text)

    state_data: dict[str, Any] = {}
    try:
        headers = {"Authorization": f"Bearer {ep['display_token']}"} if ep["display_token"] else {}
        st = _http_json(ep["display_base"] + "/api/state", headers=headers, timeout=8.0)
        state_data = st.get("data") or {}
    except Exception:
        pass
    return briefing, state_data


def _list_mcp_server_tools(server_cfg: dict[str, str], cache_key: str) -> list[str]:
    """Optional fast cached MCP tools/list discovery so JEV can pick concrete MCP actions too."""
    now = time.time()
    cached = _MCP_TOOLS_CACHE.get(cache_key)
    if cached and (now - cached[0]) < _MCP_TOOLS_TTL_SEC:
        return cached[1]
    url = server_cfg.get("url", "")
    if not url or url.endswith("/sse"):
        return []
    try:
        res = _mcp_rpc(url, server_cfg.get("bearer", ""), "tools/list", {}, req_id=1, timeout=4.0)
        tools = [t.get("name") for t in ((res or {}).get("result") or {}).get("tools") or [] if t.get("name")]
        _MCP_TOOLS_CACHE[cache_key] = (now, tools[:20])
        return tools[:20]
    except Exception:
        return []


def _jev_decide(ep: dict[str, str], state: dict[str, Any], questions: dict[str, Any], model: str = DEFAULT_JEV_MODEL) -> tuple[dict[str, Any], int]:
    t0 = time.time()
    headers = {"Authorization": f"Bearer {ep['jev_token']}"} if ep["jev_token"] else {}
    res = _http_json(
        ep["jev_decide_url"],
        {"model": model, "state": state, "questions": questions},
        headers=headers,
        timeout=25.0,
    )
    return res, int((time.time() - t0) * 1000)


def _extract_mcp_options(slug: str, state_data: dict[str, Any], servers: dict[str, dict[str, str]]) -> dict[str, Any]:
    """Inspect live MCP cache + optional server tools to build concrete sub-options for JEV."""
    meta = MCP_TILE_META.get(slug) or {}
    raw = state_data.get(meta.get("state_key", "")) or {}
    opts: dict[str, Any] = {}

    if slug == "mcp-beszel-live":
        hosts = [m["name"] for m in (raw.get("machines") or []) if isinstance(m, dict) and m.get("name")]
        if hosts:
            opts["hosts"] = hosts
    elif slug == "mcp-smart-plugs-live":
        plugs = [p["name"] for p in (raw.get("plugs") or []) if isinstance(p, dict) and p.get("name")]
        lights = [l["name"] for l in (raw.get("lights") or []) if isinstance(l, dict) and l.get("name")]
        if plugs:
            opts["plugs"] = plugs
        if lights:
            opts["lights"] = lights
    elif slug == "mcp-docker-live":
        hosts = [h["host"] for h in (raw.get("hosts") or []) if isinstance(h, dict) and h.get("host")]
        if hosts:
            opts["docker_hosts"] = hosts
    elif slug == "mcp-vectors-live":
        libs = [l["slug"] for l in (raw.get("libraries") or []) if isinstance(l, dict) and l.get("slug")]
        if libs:
            opts["libraries"] = libs
    elif slug == "mcp-music-assistant-live":
        players = [g["name"] for g in (raw.get("groups") or []) if isinstance(g, dict) and g.get("name")]
        if players:
            opts["players"] = players
    elif slug == "mcp-jellyfin-live":
        users = sorted({s["user"] for s in (raw.get("sessions") or []) if isinstance(s, dict) and s.get("user")})
        if users:
            opts["users"] = users

    mcp_name = meta.get("mcp_name")
    if mcp_name and mcp_name in servers:
        tools = _list_mcp_server_tools(servers[mcp_name], mcp_name)
        if tools:
            opts["mcp_tools"] = tools
    return opts


def route_tiles(
    user_msg: str,
    assistant_reply: str,
    tool_notes: str = "",
    *,
    model: str = DEFAULT_JEV_MODEL,
    min_score: float = DEFAULT_MIN_SCORE,
    max_tiles: int = DEFAULT_MAX_TILES,
) -> dict[str, Any]:
    """Run two-stage JEV routing over live enabled tiles + MCP sub-options."""
    t_start = time.time()
    servers = parse_mcp_servers_from_config()
    ep = _discover_endpoints(servers)
    briefing, state_data = _fetch_briefing_and_state(ep)
    enabled_tiles: list[dict[str, Any]] = briefing.get("enabledTiles") or []
    tile_by_slug = {t["slug"]: t for t in enabled_tiles if t.get("slug")}

    eval_state = {
        "user_said": user_msg[:1200],
        "assistant_replied": assistant_reply[:1600],
        "tool_notes": tool_notes[:600] if tool_notes else "",
        "user_profile": briefing.get("voiceProfile") or "",
        "dashboard_preferences": briefing.get("directorPrompt") or "",
    }

    # ---- STAGE 1: Score ALL enabled tiles + visual palette in ONE JEV call ----
    s1_questions: dict[str, Any] = {}
    for t in enabled_tiles:
        slug = t["slug"]
        summary = (t.get("summary") or t.get("name") or slug)[:210]
        kws = ", ".join((t.get("keywords") or [])[:8])
        s1_questions[f"tile:{slug}"] = {
            "type": "noul",
            "instructions": (
                f'Should the TV Live Tiles dashboard include "{slug}" '
                f'({t.get("name")}: {summary}; tags: {kws}) for this conversation? '
                f"Answer yes if directly relevant, matches an active media/playback/homelab/search action, or genuinely enriches the wall."
            ),
        }

    s1_questions["meta:palette"] = {
        "type": "choice",
        "instructions": "Choose the single best visual theme palette for the mood of this conversation.",
        "criteria": {
            "metro": "Bright classic vibrant colors (general, fun, pop culture, games)",
            "obsidian": "Sleek dark technical dashboard (servers, homelab, code, data)",
            "ocean": "Deep marine/cosmic blue-teal (oceans, space, astronomy, science)",
            "sunset": "Warm amber/coral cozy vibe (food, cocktails, holidays, evening)",
            "cyber": "Neon sci-fi violet/magenta (cyberpunk, movies, synth, psychedelic)",
            "forest": "Natural green earthy vibe (nature, weather, wildlife, outdoors)",
        },
    }

    s1_res, s1_ms = _jev_decide(ep, eval_state, s1_questions, model=model)
    s1_answers = s1_res.get("answers") or {}

    ranked: list[tuple[float, str]] = []
    for key, val in s1_answers.items():
        if key.startswith("tile:"):
            slug = key[5:]
            prob = float(val.get("noul", 0.0))
            ranked.append((prob, slug))
    ranked.sort(reverse=True)

    # Pick top tiles above threshold; if only 1-2 tiles cleared threshold, allow slightly softer secondary tiles (>= 0.22)
    selected = [(p, s) for p, s in ranked if p >= min_score][:max_tiles]
    if not selected:
        selected = ranked[:4]
    elif len(selected) < 3:
        # Include secondary tiles only if they are genuinely plausible (>= 0.22), avoiding unrelated noise
        extras = [(p, s) for p, s in ranked if s not in {x[1] for x in selected} and p >= 0.22]
        selected = (selected + extras)[:max_tiles]

    palette = (s1_answers.get("meta:palette") or {}).get("choice") or "metro"

    # ---- STAGE 2: Drill down into MCP sub-options, tile modes & repeat counts in ONE JEV call ----
    s2_questions: dict[str, Any] = {}
    mcp_options_by_slug: dict[str, dict[str, Any]] = {}

    for prob, slug in selected:
        # Mode choice for built-in mode tiles
        if slug in MODE_CHOICES:
            mc = MODE_CHOICES[slug]
            s2_questions[f"mode:{slug}"] = {
                "type": "choice",
                "instructions": mc["instructions"],
                "criteria": mc["criteria"],
            }

        # Multiplicity for top repeatable tiles
        if slug in REPEATABLE_SLUGS and prob >= 0.45:
            s2_questions[f"count:{slug}"] = {
                "type": "choice",
                "instructions": f'How many separate instances of "{slug}" should appear on the TV wall (each for a distinct subject mentioned in the conversation)?',
                "criteria": {
                    "1": "1 tile (single subject)",
                    "2": "2 tiles (two distinct subjects mentioned)",
                    "3": "3 tiles (three distinct subjects mentioned)",
                    "4": "4 tiles (a list/collection of 4 or more distinct items mentioned)",
                },
            }

        # MCP sub-option drill-down
        if slug in MCP_TILE_META:
            mopts = _extract_mcp_options(slug, state_data, servers)
            mcp_options_by_slug[slug] = mopts
            if slug == "mcp-beszel-live" and mopts.get("hosts"):
                s2_questions["mcp:beszel_mode"] = {
                    "type": "choice",
                    "instructions": "For mcp-beszel-live, show an all-servers overview, dedicated per-host tiles for specific mentioned machines, or both?",
                    "criteria": {
                        "overview": "Single all-hosts overview tile",
                        "per_host": "Dedicated tile per specifically mentioned host",
                        "both": "Overview tile plus mentioned host tiles",
                    },
                }
                for h in mopts["hosts"]:
                    s2_questions[f"mcp:beszel_host:{h}"] = {
                        "type": "noul",
                        "instructions": f'Was server host "{h}" specifically asked about or highlighted in this conversation?',
                    }
            elif slug == "mcp-smart-plugs-live":
                for p_name in (mopts.get("plugs") or [])[:8]:
                    s2_questions[f"mcp:plug:{p_name}"] = {
                        "type": "noul",
                        "instructions": f'Was smart plug "{p_name}" specifically mentioned or highlighted?',
                    }
            elif slug == "mcp-docker-live" and mopts.get("docker_hosts"):
                for dh in mopts["docker_hosts"]:
                    s2_questions[f"mcp:docker_host:{dh}"] = {
                        "type": "noul",
                        "instructions": f'Was Docker host "{dh}" specifically asked about?',
                    }
            elif slug == "mcp-vectors-live" and mopts.get("libraries"):
                s2_questions["mcp:vector_library"] = {
                    "type": "choice",
                    "instructions": "Which vector-store library best matches this conversation?",
                    "criteria": {lib: f'Vector library "{lib}"' for lib in mopts["libraries"][:8]},
                }
            elif slug == "mcp-qbittorrent-live":
                s2_questions["mcp:qbit_focus"] = {
                    "type": "choice",
                    "instructions": "What aspect of qBittorrent is most relevant?",
                    "criteria": {
                        "active": "Active downloads and transfer speeds",
                        "completed": "Completed or seeding torrents",
                        "all": "General torrent fleet overview",
                    },
                }
            # Also let JEV pick relevant MCP tools if the MCP server exposed tools
            if mopts.get("mcp_tools"):
                for tool_name in mopts["mcp_tools"][:8]:
                    s2_questions[f"mcptool:{slug}:{tool_name}"] = {
                        "type": "noul",
                        "instructions": f'For MCP tile "{slug}", is MCP tool "{tool_name}" directly relevant to the user request?',
                    }

    s2_answers: dict[str, Any] = {}
    s2_ms = 0
    if s2_questions:
        s2_res, s2_ms = _jev_decide(ep, eval_state, s2_questions, model=model)
        s2_answers = s2_res.get("answers") or {}

    # Assemble clean structured blueprint per selected tile
    blueprint: list[dict[str, Any]] = []
    for prob, slug in selected:
        tmeta = tile_by_slug.get(slug) or {}
        is_mcp_live = slug in MCP_TILE_META
        item: dict[str, Any] = {
            "slug": slug,
            "score": round(prob, 3),
            # Never expose internal `mcp_*` feed keys as inputs so Hermes always passes `{}` (or `{ host }` for Beszel)
            "dataKeys": (["host"] if slug == "mcp-beszel-live" else []) if is_mcp_live else (tmeta.get("dataKeys") or []),
            "count": 1,
        }
        if is_mcp_live and slug != "mcp-beszel-live":
            item["presetData"] = {}
        if f"count:{slug}" in s2_answers:
            try:
                item["count"] = int(s2_answers[f"count:{slug}"].get("choice") or 1)
            except ValueError:
                item["count"] = 1
        if f"mode:{slug}" in s2_answers and slug in MODE_CHOICES:
            mc = MODE_CHOICES[slug]
            item["presetData"] = {mc["param"]: s2_answers[f"mode:{slug}"].get("choice")}

        # Attach JEV-picked MCP sub-options
        if slug in MCP_TILE_META:
            mcp_pick: dict[str, Any] = {}
            if slug == "mcp-beszel-live":
                bmode = (s2_answers.get("mcp:beszel_mode") or {}).get("choice") or "overview"
                hosts = [
                    k.split("mcp:beszel_host:", 1)[1]
                    for k, v in s2_answers.items()
                    if k.startswith("mcp:beszel_host:") and float(v.get("noul", 0)) >= 0.45
                ]
                mcp_pick["mode"] = bmode
                if hosts:
                    mcp_pick["hosts"] = hosts
                    if bmode in ("per_host", "both"):
                        item["count"] = len(hosts) + (1 if bmode == "both" else 0)
            elif slug == "mcp-smart-plugs-live":
                plugs = [
                    k.split("mcp:plug:", 1)[1]
                    for k, v in s2_answers.items()
                    if k.startswith("mcp:plug:") and float(v.get("noul", 0)) >= 0.45
                ]
                if plugs:
                    mcp_pick["highlightedPlugs"] = plugs
            elif slug == "mcp-docker-live":
                dhosts = [
                    k.split("mcp:docker_host:", 1)[1]
                    for k, v in s2_answers.items()
                    if k.startswith("mcp:docker_host:") and float(v.get("noul", 0)) >= 0.45
                ]
                if dhosts:
                    mcp_pick["hosts"] = dhosts
            elif slug == "mcp-vectors-live" and "mcp:vector_library" in s2_answers:
                mcp_pick["library"] = s2_answers["mcp:vector_library"].get("choice")
            elif slug == "mcp-qbittorrent-live" and "mcp:qbit_focus" in s2_answers:
                mcp_pick["focus"] = s2_answers["mcp:qbit_focus"].get("choice")

            picked_tools = [
                k.split(f"mcptool:{slug}:", 1)[1]
                for k, v in s2_answers.items()
                if k.startswith(f"mcptool:{slug}:") and float(v.get("noul", 0)) >= 0.5
            ]
            if picked_tools:
                mcp_pick["relevantMcpTools"] = picked_tools
            if mcp_pick:
                item["mcpOptions"] = mcp_pick

        blueprint.append(item)

    # ---- Expand into concrete 6x4 Start-Screen Windows Live Tiles mosaic (9-11 mixed-size tiles!) ----
    # 1) Expand primary topic tiles according to their JEV-chosen `count` / Beszel hosts (up to 7 topic slots)
    expanded_slots: list[dict[str, Any]] = []
    used_slugs: set[str] = set()
    for item in blueprint:
        slug = item["slug"]
        used_slugs.add(slug)
        mopts = item.get("mcpOptions") or {}
        if slug == "mcp-beszel-live" and mopts.get("hosts") and mopts.get("mode") in ("per_host", "both"):
            if mopts.get("mode") == "both":
                expanded_slots.append({
                    "role": "topic",
                    "slug": slug,
                    "score": item["score"],
                    "dataKeys": item["dataKeys"],
                    "presetData": {},
                    "note": "All-servers Beszel overview",
                })
            for h in mopts["hosts"][:3]:
                expanded_slots.append({
                    "role": "topic",
                    "slug": slug,
                    "score": item["score"],
                    "dataKeys": item["dataKeys"],
                    "presetData": {"host": h},
                    "note": f"Dedicated Beszel stats for host {h}",
                })
        else:
            cnt = max(1, min(4, int(item.get("count") or 1)))
            for idx in range(cnt):
                if len(expanded_slots) >= 7:
                    break
                slot_entry: dict[str, Any] = {
                    "role": "topic",
                    "slug": slug,
                    "score": item["score"],
                    "dataKeys": item["dataKeys"],
                }
                if item.get("presetData"):
                    slot_entry["presetData"] = dict(item["presetData"])
                if mopts:
                    slot_entry["mcpOptions"] = mopts
                if cnt > 1:
                    slot_entry["note"] = f"Distinct item #{idx + 1} of {cnt} for {slug}"
                expanded_slots.append(slot_entry)
        if len(expanded_slots) >= 7:
            break

    # 2) Fill out to a rich 9-11 tile Windows Live Tiles mosaic using JEV's own Stage 1 scores
    #    on the enabled ambient/accent companion pool (clock, weather, pixel pets, automata, sun/moon, etc.)
    target_total = 10
    score_by_slug = {s: p for p, s in ranked}
    accent_candidates: list[tuple[float, str, dict[str, Any] | None]] = []
    for a_slug, default_preset in AMBIENT_ACCENT_POOL:
        if a_slug not in tile_by_slug or a_slug in used_slugs:
            continue
        # Give live-digital-clock a gentle boost so the Start-Screen wall frequently has a crisp live clock tile!
        boost = 0.25 if a_slug == "live-digital-clock" else (0.12 if a_slug in ("auto-weather-tile", "live-pixel-pet-world", "live-cellular-automata") else 0.0)
        accent_candidates.append((score_by_slug.get(a_slug, 0.0) + boost, a_slug, default_preset))
    accent_candidates.sort(reverse=True)

    # Also keep runner-up topic tiles (>= 0.16) as candidates alongside crisp small ambient accents
    for _, a_slug, default_preset in accent_candidates:
        if len(expanded_slots) >= target_total:
            break
        tmeta = tile_by_slug[a_slug]
        acc_entry: dict[str, Any] = {
            "role": "accent",
            "slug": a_slug,
            "score": round(score_by_slug.get(a_slug, 0.0), 3),
            "dataKeys": tmeta.get("dataKeys") or [],
        }
        if default_preset is not None:
            acc_entry["presetData"] = dict(default_preset)
        elif a_slug == "live-pixel-pet-world":
            acc_entry["presetData"] = {"scene": "aquarium"}
        elif a_slug == "live-cellular-automata":
            acc_entry["presetData"] = {"rule": "life", "palette": "cyan"}
        elif a_slug == "live-psychedelic-pixel":
            acc_entry["presetData"] = {"mode": "plasma"}
        expanded_slots.append(acc_entry)
        used_slugs.add(a_slug)

    # 3) Assign exact mathematically hole-free 6x4 (24-cell) spans:
    #    Topic tiles get the larger hero/medium spans (3x2, 2x2, 2x1); accents get the crisp small 1x1 / 2x1 tiles!
    n_slots = max(8, min(12, len(expanded_slots)))
    expanded_slots = expanded_slots[:n_slots]
    template = MOSAIC_6X4_TEMPLATES.get(n_slots, MOSAIC_6X4_TEMPLATES[10])
    # Sort template spans biggest-first for topic tiles, smallest for accent tiles, while preserving grid packing order
    indexed_spans = list(enumerate(template))
    big_first = sorted(indexed_spans, key=lambda x: -(x[1][0] * x[1][1]))
    slot_grid_order: list[dict[str, Any] | None] = [None] * len(template)
    for slot_data, (pos_idx, (cs, rs)) in zip(expanded_slots, big_first):
        slot_data["colSpan"] = cs
        slot_data["rowSpan"] = rs
        slot_grid_order[pos_idx] = slot_data
    mosaic_slots = [s for s in slot_grid_order if s is not None]
    for idx, s in enumerate(mosaic_slots, 1):
        s["slot"] = f"t{idx}"

    return {
        "model": model,
        "palette": palette,
        "voiceProfile": briefing.get("voiceProfile") or "",
        "directorPrompt": briefing.get("directorPrompt") or "",
        "catalogCount": len(enabled_tiles),
        "stage1Ms": s1_ms,
        "stage2Ms": s2_ms,
        "totalMs": int((time.time() - t_start) * 1000),
        "grid": {"columns": 6, "rows": 4, "gap": 8, "padding": 0},
        "mosaicSlots": mosaic_slots,
        "tiles": blueprint,
        "topScores": [{"slug": s, "score": round(p, 3)} for p, s in ranked[:10]],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Test JEV two-stage tile & MCP sub-option router.")
    parser.add_argument("--user", required=True, help="User prompt text")
    parser.add_argument("--reply", default="", help="Assistant reply text")
    parser.add_argument("--tools", default="", help="Optional tool notes")
    parser.add_argument("--model", default=DEFAULT_JEV_MODEL, help="JEV model ID (default: jev-1.16)")
    args = parser.parse_args()
    plan = route_tiles(args.user, args.reply, args.tools, model=args.model)
    print(json.dumps(plan, indent=2))


if __name__ == "__main__":
    main()
