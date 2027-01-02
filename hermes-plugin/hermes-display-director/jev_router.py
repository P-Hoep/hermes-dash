"""Three-stage intent / coverage / relevance JEV router for Hermes Display.

Uses OpenCode Go's JEV decision model (`jev-1.16` by default via
`opencode-jev-gateway`'s `POST /api/v1/decide` endpoint, $0 output cost):

  Stage 1 — Intent & Coverage Classification (before thinking about tiles):
    - Fetch live enabled tiles/settings and MCP state.
    - Classify the user's primary objective and score each coverage category
      (direct answer, itinerary, flights, weather, map, attractions, telemetry,
      etc.) against the user's EXPLICIT intent. Loose thematic association or
      filling the configured tile range does not earn coverage priority.

  Stage 2 — Strict Candidate Selection & Detail Expansion:
    - Evaluate all enabled tiles with explicit DIRECT / TASK-RELEVANT /
      SUPPORTING / AMBIENT criteria: only direct, task-relevant, or exceptionally
      valuable supporting tiles earn a YES. Coverage priority is included in
      the prompt and irrelevant-coverage candidates are filtered out.
    - Expand coverage-relevant MCP read-only views, per-host Beszel tiles, mode
      choices, and repeat counts. Generate a broad candidate pool with
      coverage-category representation before final scoring.

  Stage 3 — Relevance Scoring (0..4) + Redundancy Penalty + Composition:
    - Score candidates 0-4: 0 irrelevant, 1 tangential/ambient/redundant,
      2 useful supporting, 3 task-relevant, 4 explicitly requested/essential.
      The evaluator sees the candidate pool and penalizes duplicate coverage.
    - Select tiles by relevance plus coverage needs with strict per-category
      budgets (e.g. one weather tile, one news tile) and two-phase expansion so
      repeated instances never crowd out distinct relevant candidates.
    - Build a full ranked candidate pool up to `tileCountMax`, then pick a random
      target count N inside the configured `tileCountMin..tileCountMax` range
      and force the output to the top N ranked tiles. Slots are ordered from
      most relevant (`t1`) to least relevant (`tN`), with the largest mosaic
      spans assigned to the highest-ranked tiles. Uncovered required categories
      are reported in `uncoveredCoverage`.
    - Pack the selected N tiles into an exact hole-free 6x4 mosaic using final score weights.

Zero third-party Python dependencies (pure stdlib).
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import os
import random
import re
import time
import urllib.request
from typing import Any

DEFAULT_JEV_MODEL = os.environ.get("HERMES_DISPLAY_JEV_MODEL", "jev-1.16").strip() or "jev-1.16"
DEFAULT_TOP_K_STAGE1 = int(os.environ.get("HERMES_DISPLAY_JEV_STAGE1_TOP", "22"))
DEFAULT_MIN_SCORE = float(os.environ.get("HERMES_DISPLAY_JEV_MIN_SCORE", "0.20"))
JEV_CACHE_TTL_SEC = int(os.environ.get("HERMES_DISPLAY_JEV_CACHE_TTL_SEC", "21600"))
JEV_CACHE_MAX_ENTRIES = int(os.environ.get("HERMES_DISPLAY_JEV_CACHE_MAX", "128"))
JEV_CACHE_DISABLED = os.environ.get("HERMES_DISPLAY_JEV_CACHE_DISABLE", "").strip().lower() in ("1", "true", "yes")
JEV_CACHE_PATH = os.environ.get("HERMES_DISPLAY_JEV_CACHE_PATH", "/opt/data/cache/jev_plan_cache.json").strip()


def _resolve_cache_path() -> str:
    candidates = [JEV_CACHE_PATH, "/tmp/jev_plan_cache.json"]
    for p in candidates:
        if not p:
            continue
        try:
            d = os.path.dirname(p)
            if d:
                os.makedirs(d, exist_ok=True)
            return p
        except Exception:
            continue
    return "/tmp/jev_plan_cache.json"


def _catalog_fingerprint(enabled_tiles: list[dict[str, Any]]) -> str:
    items = sorted(
        (
            str(t.get("slug") or ""),
            str(t.get("name") or ""),
            str(t.get("description") or ""),
        )
        for t in (enabled_tiles or [])
        if t.get("slug")
    )
    raw = json.dumps(items, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _plan_cache_key(
    user_msg: str,
    assistant_reply: str,
    tool_notes: str,
    catalog_fp: str,
    tile_min: int,
    tile_max: int,
    voice_profile: str,
    director_prompt: str,
    model: str,
) -> str:
    norm_user = re.sub(r"\s+", " ", (user_msg or "").strip().lower())
    norm_reply = re.sub(r"\s+", " ", (assistant_reply or "").strip().lower())[:800]
    norm_tools = re.sub(r"\s+", " ", (tool_notes or "").strip().lower())[:300]
    payload = json.dumps(
        {
            "v": 5,
            "u": norm_user,
            "r": hashlib.sha256(norm_reply.encode("utf-8")).hexdigest()[:16] if norm_reply else "",
            "t": hashlib.sha256(norm_tools.encode("utf-8")).hexdigest()[:12] if norm_tools else "",
            "cat": catalog_fp,
            "min": tile_min,
            "max": tile_max,
            "vp": (voice_profile or "").strip(),
            "dp": (director_prompt or "").strip(),
            "m": model,
        },
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _load_plan_cache() -> dict[str, Any]:
    path = _resolve_cache_path()
    try:
        if not os.path.exists(path):
            return {}
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_plan_cache(cache: dict[str, Any]) -> None:
    path = _resolve_cache_path()
    now = time.time()
    cleaned = {
        k: v
        for k, v in cache.items()
        if isinstance(v, dict) and float(v.get("expiresAt", 0)) > now
    }
    if len(cleaned) > JEV_CACHE_MAX_ENTRIES:
        ordered = sorted(cleaned.items(), key=lambda kv: float(kv[1].get("lastHitAt", kv[1].get("createdAt", 0))))
        cleaned = dict(ordered[-JEV_CACHE_MAX_ENTRIES:])
    try:
        tmp = f"{path}.{os.getpid()}.tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(cleaned, fh, separators=(",", ":"))
        os.replace(tmp, path)
    except Exception:
        pass


def _lookup_cached_plan(cache_key: str) -> tuple[dict[str, Any] | None, int]:
    if JEV_CACHE_DISABLED or JEV_CACHE_TTL_SEC <= 0:
        return None, 0
    cache = _load_plan_cache()
    entry = cache.get(cache_key)
    now = time.time()
    if not isinstance(entry, dict) or float(entry.get("expiresAt", 0)) <= now:
        return None, 0
    plan = entry.get("plan")
    if not isinstance(plan, dict) or not plan.get("mosaicSlots"):
        return None, 0
    entry["lastHitAt"] = now
    entry["hits"] = int(entry.get("hits", 0)) + 1
    _save_plan_cache(cache)
    age_sec = max(0, int(now - float(entry.get("createdAt", now))))
    return copy.deepcopy(plan), age_sec


def _store_cached_plan(cache_key: str, plan: dict[str, Any]) -> None:
    if JEV_CACHE_DISABLED or JEV_CACHE_TTL_SEC <= 0:
        return
    if not isinstance(plan, dict) or not plan.get("mosaicSlots"):
        return
    cache = _load_plan_cache()
    now = time.time()
    cache[cache_key] = {
        "createdAt": now,
        "lastHitAt": now,
        "expiresAt": now + JEV_CACHE_TTL_SEC,
        "hits": 0,
        "plan": copy.deepcopy(plan),
    }
    _save_plan_cache(cache)

# All read-only display views exposed by each MCP tile (ZERO CRUD / write actions!)
MCP_READONLY_VIEWS: dict[str, dict[str, dict[str, Any]]] = {
    "mcp-router-live": {
        "overview": {"desc": "Router uptime, CPU load, RAM %, connected client count, and VPN up/idle summary", "preset": {}},
        "wifi": {"desc": "Wi-Fi 2.4GHz & 5GHz band status, SSIDs, channels, and wireless radio health", "preset": {"view": "wifi"}},
        "security": {"desc": "Router SPI firewall status, AiProtection status, and blocked devices list", "preset": {"view": "security"}},
        "vpn": {"desc": "VPN server status, OpenVPN/WireGuard tunnels, and VPN routing policies", "preset": {"view": "vpn"}},
        "devices": {"desc": "Full LAN network device list with IP addresses and static DHCP reservations", "preset": {"view": "devices"}},
        "logs": {"desc": "Recent ASUS router system log (syslog) lines for network diagnostics", "preset": {"view": "logs"}},
    },
    "mcp-music-assistant-live": {
        "now_playing": {"desc": "Live NOW PLAYING track, artist, album cover art, active speaker & volume", "preset": {}},
        "queue": {"desc": "Up Next music playback queue on the active speaker", "preset": {"view": "queue"}},
        "recent": {"desc": "Recently played tracks listening history in Music Assistant", "preset": {"view": "recent"}},
        "favorites": {"desc": "Saved favorite tracks/albums in Music Assistant", "preset": {"view": "favorites"}},
        "playlists": {"desc": "Available playlists in Music Assistant", "preset": {"view": "playlists"}},
    },
    "mcp-navidrome-live": {
        "now_playing": {"desc": "Live NOW PLAYING music track with album art, library track count, and newest albums", "preset": {}},
        "playlists": {"desc": "Navidrome playlists in the personal music library", "preset": {"view": "playlists"}},
        "artists": {"desc": "Artists roster in the personal Navidrome music library", "preset": {"view": "artists"}},
        "genres": {"desc": "Music genres breakdown in the Navidrome library", "preset": {"view": "genres"}},
        "random": {"desc": "Random shuffle song discovery picks from Navidrome", "preset": {"view": "random"}},
        "search": {"desc": "Search personal Navidrome library for a specific song, artist, or album (requires query)", "preset": {"view": "search"}, "needsQuery": True},
    },
    "mcp-jellyfin-live": {
        "now_playing": {"desc": "Live active Jellyfin movie/TV streams, viewers, and recently added media", "preset": {}},
        "continue_watching": {"desc": "Jellyfin Continue Watching resume queue with watch progress", "preset": {"view": "continue_watching"}},
        "libraries": {"desc": "Jellyfin media libraries list (Movies, TV Shows, etc.)", "preset": {"view": "libraries"}},
        "search": {"desc": "Search local Jellyfin server for a specific movie or TV show (requires query)", "preset": {"view": "search"}, "needsQuery": True},
    },
    "mcp-audiobookshelf-live": {
        "progress": {"desc": "Active audiobook listening progress, total listening hours, and in-progress shelf", "preset": {}},
        "series": {"desc": "Audiobook series catalog in Audiobookshelf", "preset": {"view": "series"}},
        "authors": {"desc": "Audiobook authors list in Audiobookshelf", "preset": {"view": "authors"}},
        "collections": {"desc": "Audiobook collections and playlists in Audiobookshelf", "preset": {"view": "collections"}},
        "search": {"desc": "Search Audiobookshelf library for a specific book, author, or narrator (requires query)", "preset": {"view": "search"}, "needsQuery": True},
    },
    "mcp-docker-live": {
        "fleet": {"desc": "Total running Docker containers per host and 1-hour error counts summary", "preset": {}},
        "errors": {"desc": "Live recent Docker container error log lines across hosts (last 1h)", "preset": {"view": "errors"}},
        "container": {"desc": "Live log tail for one specifically mentioned Docker container (requires container name)", "preset": {"view": "container"}, "needsContainer": True},
    },
    "mcp-smart-plugs-live": {
        "plugs": {"desc": "Home Assistant smart plugs, switches, and lights ON/OFF states", "preset": {}},
        "sensors": {"desc": "Home Assistant live temperature, climate, door/lock, and motion sensors", "preset": {"view": "sensors"}},
        "todo": {"desc": "Home Assistant shopping / to-do list items", "preset": {"view": "todo"}},
        "repairs": {"desc": "Home Assistant system repair issues and warnings", "preset": {"view": "repairs"}},
        "automations": {"desc": "Home Assistant automations list and enabled/disabled states", "preset": {"view": "automations"}},
    },
    "mcp-qbittorrent-live": {
        "overview": {"desc": "qBittorrent live download/upload speeds, active count, free disk space, and DHT", "preset": {}},
        "active": {"desc": "Filtered list of currently downloading torrents with progress %", "preset": {"view": "active"}},
        "seeding": {"desc": "Filtered list of currently seeding/uploading torrents", "preset": {"view": "seeding"}},
        "categories": {"desc": "Configured qBittorrent download categories", "preset": {"view": "categories"}},
    },
    "mcp-vectors-live": {
        "libraries": {"desc": "Semantic vector-store libraries and indexed record counts", "preset": {}},
        "search": {"desc": "Semantic search inside a vector-store library (requires library and query)", "preset": {"view": "search"}, "needsQuery": True},
    },
    "mcp-media-mover-live": {
        "downloads": {"desc": "Completed downloads waiting to be filed into media libraries", "preset": {}},
        "destinations": {"desc": "Configured media-mover target library destinations", "preset": {"view": "destinations"}},
    },
    "mcp-beszel-live": {
        "overview": {"desc": "All-servers Beszel fleet CPU, RAM, Disk, and Temperature overview", "preset": {}},
    },
    "mcp-jackett-search-tile": {
        "indexers": {"desc": "Configured Jackett torrent indexers and health status", "preset": {}},
        "search": {"desc": "Search torrents across Jackett indexers for a specific movie, show, or file (requires query)", "preset": {"view": "search"}, "needsQuery": True},
    },
    "mcp-docker-logs-tile": {
        "errors": {"desc": "1-hour Docker container error counts summary and recent Loki error tail", "preset": {}},
        "container": {"desc": "Live log tail for one specific Docker container (requires container name)", "preset": {"view": "container"}, "needsContainer": True},
    },
}

REPEATABLE_SLUGS = {
    "auto-movie-tile",
    "auto-pokemon-tile",
    "auto-photo-tile",
    "auto-multi-photo-tile",
    "auto-ascii-photo-tile",
    "auto-book-tile",
    "auto-crypto-tile",
    "auto-stock-tile",
    "auto-sports-tile",
    "auto-news-tile",
    "auto-llm-tile",
    "auto-cocktail-tile",
    "auto-meal-tile",
    "auto-youtube-tile",
    "auto-art-museum-tile",
    "auto-country-tile",
    "auto-github-repo-tile",
    "auto-aqi-pollen-tile",
    "auto-flight-radar-tile",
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

PRIMARY_INTENT_CHOICES: dict[str, str] = {
    "status_monitor": "Check live status/telemetry: servers, network, devices, containers, home, downloads, or services.",
    "travel_planning": "Plan a trip, itinerary, vacation, outing, schedule, or travel logistics.",
    "explain_learn": "Explain or teach a concept, summarize facts, or help the user understand something.",
    "compare_decide": "Compare options, products, stocks, prices, or performance to make a decision.",
    "howto_step": "Recipe, cooking, DIY, setup, or step-by-step procedure.",
    "media_discover": "Find or browse movies, TV, music, books, games, or entertainment.",
    "news_research": "Find current news, live world data, weather, sports, or research a topic.",
    "creative_fun": "Generate creative content, play a game/trivia, draw, or have fun.",
    "general_help": "General assistant request that does not fit the categories above.",
}

# Coverage categories the query may need. JEV classifies their priority before
# candidate tiles are considered; tile selection then covers the needed categories
# instead of rewarding mere thematic association.
COVERAGE_CATEGORIES: dict[str, str] = {
    "direct_answer": "Concise written answer, summary, explanation, or primary text response to the user.",
    "itinerary_plan": "Day-by-day plan, itinerary, schedule, agenda, checklist, or ordered steps for the task.",
    "flights": "Flights, airports, airfare, flight status, or air travel logistics.",
    "ground_transport": "Driving routes, drive time, trains, transit, or local transportation.",
    "weather": "Current weather, forecast, precipitation, temperature, or wind for the relevant place.",
    "daylight": "Sunrise, sunset, golden hour, or daylight timing for the relevant place.",
    "map_location": "Map or geographic location context for a place, venue, route, or destination.",
    "attractions_activities": "Things to do, sights, attractions, activities, or events at a destination.",
    "lodging": "Hotels, accommodation, or where to stay.",
    "food_drink": "Meals, recipes, restaurants, cocktails, or food/drink explicitly relevant to the request.",
    "live_telemetry": "Live status or telemetry for servers, network, devices, containers, home, downloads, or services.",
    "media_visuals": "Photos, videos, artwork, movie/TV media, music, or entertainment visuals.",
    "news_current": "Current headlines or recent news specifically needed for the request.",
    "data_chart": "Chart, trend, or numeric comparison needed to answer the request.",
    "stocks_crypto": "Live stock or cryptocurrency quotes.",
    "reference_facts": "Encyclopedia, dictionary, book, or factual background needed to answer.",
    "learning_study": "Flashcards, quizzes, or study practice only when explicitly requested.",
    "time_clock": "Clock, local time, world clock, or timezone awareness only when explicitly needed.",
    "space_science": "NASA, astronomy, aurora, earthquakes, or space/science data.",
    "sports": "Live sports scores, teams, or leagues.",
    "history_trivia": "History or trivia content only when explicitly requested.",
    "diagram_visual": "Diagram, illustration, or visual explanation requested or clearly useful for understanding.",
    "web_link": "Website screenshot, web summary, link, or QR code for a provided URL.",
    "ambient_decor": "Decorative or ambient entertainment with no informational task value.",
}

COVERAGE_TILE_CAPS: dict[str, int] = {
    "direct_answer": 2,
    "itinerary_plan": 1,
    "flights": 1,
    "ground_transport": 1,
    "weather": 1,
    "daylight": 1,
    "map_location": 1,
    "attractions_activities": 2,
    "lodging": 1,
    "food_drink": 2,
    "live_telemetry": 16,
    "media_visuals": 4,
    "news_current": 1,
    "data_chart": 2,
    "stocks_crypto": 2,
    "reference_facts": 2,
    "learning_study": 2,
    "time_clock": 1,
    "space_science": 3,
    "sports": 2,
    "history_trivia": 1,
    "diagram_visual": 1,
    "web_link": 2,
    "ambient_decor": 1,
    "unmapped": 2,
}

COVERAGE_BY_SLUG: dict[str, list[str]] = {
    "hermes-answer-tile": ["direct_answer"],
    "auto-llm-tile": ["direct_answer", "itinerary_plan"],
    "recipe-step-chef": ["food_drink"],
    "kitchen-timer-multi": ["food_drink"],
    "world-clock-calendar": ["time_clock"],
    "live-digital-clock": ["time_clock"],
    "glance-analog": ["time_clock"],
    "glance-world": ["time_clock"],
    "glance-calendar": ["time_clock"],
    "glance-week": ["time_clock"],
    "live-countdown-flip": ["time_clock"],
    "glance-sun": ["daylight"],
    "auto-sun-moon-tile": ["daylight", "space_science"],
    "custom-moon-phase": ["daylight", "space_science"],
    "glance-rain": ["weather"],
    "glance-trend": ["weather"],
    "glance-wind": ["weather"],
    "rain-next-hours": ["weather"],
    "auto-weather-tile": ["weather"],
    "weather-current-hero": ["weather"],
    "weather-severe-alert": ["weather"],
    "auto-map-tile": ["map_location"],
    "auto-transit-traffic-tile": ["ground_transport"],
    "auto-news-tile": ["news_current"],
    "news-ticker": ["news_current"],
    "morning-daily-briefing": ["weather", "news_current", "time_clock"],
    "flashcard-study-deck": ["learning_study"],
    "quiz-trivia-show": ["learning_study"],
    "auto-trivia-tile": ["learning_study"],
    "auto-jeopardy-tile": ["learning_study"],
    "jeopardy-trivia-grid": ["learning_study"],
    "auto-history-today-tile": ["history_trivia"],
    "auto-meal-tile": ["food_drink"],
    "auto-cocktail-tile": ["food_drink"],
    "auto-nasa-tile": ["space_science"],
    "auto-space-tile": ["space_science"],
    "auto-aurora-forecast-tile": ["space_science"],
    "auto-earthquake-tile": ["space_science"],
    "auto-stock-tile": ["stocks_crypto"],
    "auto-crypto-tile": ["stocks_crypto"],
    "chart-line": ["data_chart"],
    "chart-bar": ["data_chart"],
    "chart-area": ["data_chart"],
    "chart-donut": ["data_chart"],
    "auto-photo-tile": ["media_visuals", "attractions_activities"],
    "auto-multi-photo-tile": ["media_visuals", "attractions_activities"],
    "auto-ascii-photo-tile": ["media_visuals"],
    "auto-gif-tile": ["media_visuals"],
    "auto-imagine-tile": ["media_visuals"],
    "auto-video-tile": ["media_visuals"],
    "auto-youtube-tile": ["media_visuals"],
    "auto-movie-tile": ["media_visuals"],
    "auto-pokemon-tile": ["media_visuals"],
    "auto-reddit-tile": ["media_visuals", "news_current"],
    "auto-wiki-card": ["reference_facts", "attractions_activities"],
    "auto-word-tile": ["reference_facts"],
    "auto-book-tile": ["reference_facts"],
    "auto-quote-tile": ["reference_facts"],
    "auto-sports-tile": ["sports"],
    "auto-qr-tile": ["web_link"],
    "auto-firecrawl-tile": ["web_link"],
    "auto-webshot-tile": ["web_link"],
    "custom-video-player": ["media_visuals"],
    "live-svg-canvas": ["diagram_visual"],
    "live-pixel-canvas": ["diagram_visual"],
    "live-cellular-automata": ["ambient_decor"],
    "live-pixel-pet-world": ["ambient_decor"],
    "live-psychedelic-pixel": ["ambient_decor"],
    "live-holiday-pixel": ["ambient_decor"],
    "live-jumpscare-tile": ["ambient_decor"],
    "live-poll-vote-board": ["ambient_decor"],
    "live-ascii-clock-tile": ["time_clock", "ambient_decor"],
    "comparison-versus-tile": ["reference_facts"],
    "timeline-milestones-tile": ["history_trivia", "reference_facts"],
    "checklist-itinerary-tile": ["attractions_activities"],
    "pros-cons-matrix-tile": ["reference_facts"],
    "ascii-table-tile": ["data_chart", "reference_facts"],
    "auto-joke-tile": ["ambient_decor"],
    "auto-aqi-pollen-tile": ["weather"],
    "auto-flight-radar-tile": ["ground_transport", "map_location"],
    "auto-art-museum-tile": ["media_visuals", "attractions_activities"],
    "auto-hackernews-tile": ["news_current"],
    "auto-country-tile": ["reference_facts", "attractions_activities"],
    "auto-github-repo-tile": ["reference_facts", "web_link"],
    "mcp-jackett-search-tile": ["live_telemetry"],
    "mcp-docker-logs-tile": ["live_telemetry"],
    "mcp-music-assistant-live": ["live_telemetry", "media_visuals"],
    "mcp-navidrome-live": ["live_telemetry", "media_visuals"],
    "mcp-jellyfin-live": ["live_telemetry", "media_visuals"],
    "mcp-audiobookshelf-live": ["live_telemetry", "media_visuals"],
    "library-bridge-health": ["live_telemetry"],
    "automation-repairs-health": ["live_telemetry"],
    "entry-lock-timeline": ["live_telemetry"],
    "speaker-health-map": ["live_telemetry"],
    "download-filing-guard": ["live_telemetry"],
    "blender-render-studio": ["live_telemetry"],
    "hermes-task-pipeline": ["live_telemetry"],
    "delayed-jobs-board": ["live_telemetry", "time_clock"],
    "voice-memory-profile": ["direct_answer"],
    "voice-choice-board": ["direct_answer"],
    "misheard-name-resolver": ["direct_answer"],
}

COVERAGE_ACTIVE_MIN = 0.5
COVERAGE_ESSENTIAL_MIN = 0.8
STAGE2_MIN_TILE_PROB = 0.25
STAGE2_MCP_TILE_PROB_MIN = 0.12
STAGE2_VIEW_PROB_MIN = 0.18
FINAL_RAW_SCORE_MIN = 1.7
FINAL_UNMAPPED_RAW_MIN = 2.8


def _coverage_for_tile(slug: str) -> list[str]:
    s = str(slug or "").lower()
    if s in COVERAGE_BY_SLUG:
        return list(COVERAGE_BY_SLUG[s])
    if s.startswith("mcp-"):
        return ["live_telemetry"]
    if s.startswith("thinking-"):
        return ["ambient_decor"]
    if s.startswith("chart-"):
        return ["data_chart"]
    if s.startswith("glance-"):
        return ["time_clock"]
    if any(k in s for k in ("weather", "rain", "wind", "storm")):
        return ["weather"]
    if any(k in s for k in ("sun", "moon", "aurora", "nasa", "space", "earthquake")):
        return ["space_science"]
    if any(k in s for k in ("news", "briefing", "ticker")):
        return ["news_current"]
    if any(k in s for k in ("movie", "video", "photo", "gif", "imagine", "youtube", "music")):
        return ["media_visuals"]
    return []


_LOCATION = os.environ.get("HERMES_DISPLAY_LOCATION", "Minneapolis, MN")
AMBIENT_ACCENT_POOL = [
    ("glance-analog", {}),
    ("glance-world", {"timezone": os.environ.get("HERMES_DISPLAY_SECOND_ZONE", "Europe/London")}),
    ("glance-calendar", {}),
    ("glance-week", {}),
    ("glance-sun", {"location": _LOCATION}),
    ("glance-trend", {"location": _LOCATION}),
    ("glance-rain", {"location": _LOCATION}),
    ("glance-wind", {"location": _LOCATION}),
    ("live-digital-clock", {"clockLabel": "LOCAL TIME"}),
    ("auto-weather-tile", {"location": _LOCATION}),
    ("auto-sun-moon-tile", {"location": _LOCATION}),
    ("live-pixel-pet-world", {"scene": "aquarium"}),
    ("live-cellular-automata", {"rule": "life", "palette": "cyan"}),
    ("live-holiday-pixel", {"holiday": "auto"}),
    ("live-psychedelic-pixel", {"mode": "plasma"}),
    ("auto-aurora-forecast-tile", {}),
    ("auto-history-today-tile", {}),
]

# Mathematically verified hole-free 6x4 (24-cell) Windows Live Tiles Start-Screen mosaic templates for EVERY count 1..24
MOSAIC_6X4_TEMPLATES: dict[int, list[tuple[int, int]]] = {
    1: [(6, 4)],
    2: [(3, 4), (3, 4)],
    3: [(4, 4), (2, 2), (2, 2)],
    4: [(3, 2), (3, 2), (3, 2), (3, 2)],
    5: [(3, 2), (3, 2), (2, 2), (2, 2), (2, 2)],
    6: [(3, 2), (3, 2), (2, 2), (2, 2), (2, 1), (2, 1)],
    7: [(3, 2), (2, 2), (1, 2), (2, 2), (2, 2), (2, 1), (2, 1)],
    8: [(3, 2), (2, 2), (1, 2), (2, 2), (2, 2), (2, 1), (1, 1), (1, 1)],
    9: [(3, 2), (2, 2), (1, 1), (1, 1), (2, 2), (2, 1), (2, 1), (2, 1), (2, 1)],
    10: [(3, 2), (2, 2), (1, 1), (1, 1), (2, 2), (2, 1), (2, 1), (2, 1), (1, 1), (1, 1)],
    11: [(3, 2), (2, 2), (1, 1), (1, 1), (2, 2), (2, 1), (2, 1), (1, 1), (1, 1), (1, 1), (1, 1)],
    12: [(3, 2), (2, 1), (1, 1), (2, 1), (1, 1), (2, 2), (2, 1), (2, 1), (1, 1), (1, 1), (1, 1), (1, 1)],
}

# Counts 13..24 fallback templates (used only if the importance solver ever exhausts its node budget)
for _tile_count in range(13, 25):
    _dominoes = 24 - _tile_count
    MOSAIC_6X4_TEMPLATES[_tile_count] = [(2, 1)] * _dominoes + [(1, 1)] * (24 - 2 * _dominoes)


# =============================================================================
# Importance-weighted hole-free 6x4 (24-cell) mosaic packer
# =============================================================================
_GRID_COLS = 6
_GRID_ROWS = 4
_GRID_CELLS = _GRID_COLS * _GRID_ROWS
_FULL_MASK_6X4 = (1 << _GRID_CELLS) - 1

# Visually balanced TV Live Tile spans: (colSpan, rowSpan, shapePenalty, maxNAllowed)
_IMPORTANCE_SPANS_6X4: list[tuple[int, int, float, int]] = [
    (6, 4, 0.00, 1),   # 24 cells (full screen)
    (4, 4, 0.04, 3),   # 16 cells (dominant hero on 2-3 tile boards)
    (4, 3, 0.00, 12),  # 12 cells (half-screen super-hero)
    (3, 4, 0.16, 12),  # 12 cells (tall super-hero)
    (6, 2, 0.55, 4),   # 12 cells (wide banner on small boards)
    (3, 3, 0.00, 16),  # 9 cells  (hero tile, works even up to 16 tiles!)
    (4, 2, 0.10, 17),  # 8 cells  (wide hero tile)
    (2, 4, 0.45, 4),   # 8 cells  (tall column on small boards)
    (3, 2, 0.00, 19),  # 6 cells  (classic 16:9 large Live Tile)
    (2, 3, 0.18, 19),  # 6 cells  (tall large Live Tile)
    (2, 2, 0.00, 21),  # 4 cells  (classic square medium Live Tile)
    (3, 1, 0.50, 22),  # 3 cells  (wide strip when packing calls for it)
    (2, 1, 0.03, 23),  # 2 cells  (classic wide Live Tile)
    (1, 2, 0.28, 23),  # 2 cells  (vertical domino when packing calls for it)
    (1, 1, 0.00, 24),  # 1 cell   (compact Live Tile)
]

# Precompute row-major placement bitmasks for each span matching CSS grid-auto-flow: dense
# and server/src/mcp.js's simulateDense(list, 6).
_SPAN_PLACEMENTS_6X4: dict[tuple[int, int], list[int]] = {}
for _cs, _rs, _pen, _max_n in _IMPORTANCE_SPANS_6X4:
    _masks: list[int] = []
    for _r in range(_GRID_ROWS - _rs + 1):
        for _c in range(_GRID_COLS - _cs + 1):
            _m = 0
            for _rr in range(_r, _r + _rs):
                for _cc in range(_c, _c + _cs):
                    _m |= 1 << (_rr * _GRID_COLS + _cc)
            _masks.append(_m)
    _SPAN_PLACEMENTS_6X4[(_cs, _rs)] = _masks


def _dense_place_6x4(mask: int, cs: int, rs: int) -> int | None:
    """Place one (cs, rs) span at the first row-major opening in 6x4; return new mask or None."""
    for pm in _SPAN_PLACEMENTS_6X4.get((cs, rs), ()):
        if (mask & pm) == 0:
            return mask | pm
    return None


def _fits_dense_6x4(spans: list[tuple[int, int]]) -> bool:
    """Verify a span list packs 100% hole-free into 6x4 under CSS grid-auto-flow: dense."""
    if not spans:
        return False
    if sum(cs * rs for cs, rs in spans) != _GRID_CELLS:
        return False
    mask = 0
    for cs, rs in spans:
        nxt = _dense_place_6x4(mask, cs, rs)
        if nxt is None:
            return False
        mask = nxt
    return mask == _FULL_MASK_6X4


def _standout_count(slots: list[dict[str, Any]]) -> int:
    """Find a leading group of up to three clearly separated high scores."""
    scores = [float(s.get("_rankScore", s.get("scoreRaw", 0))) for s in slots[:4]]
    for k in range(1, len(scores)):
        if scores[k - 1] >= 3.25 and scores[k - 1] - scores[k] >= 0.5:
            return k
    return 0


def _layout_count_limit(slots: list[dict[str, Any]], minimum: int) -> int:
    # Reserve a 2x2 footprint per standout before drawing the random tile count.
    return max(minimum, min(len(slots), _GRID_CELLS - 3 * _standout_count(slots)))


def _compute_importance_targets(expanded_slots: list[dict[str, Any]]) -> tuple[list[float], list[float]]:
    """Convert JEV final ranking scores into normalized weights and 24-cell target areas.

    Super-important top tiles (high Stage 3 score and/or clear lead over lower tiles)
    receive aggressively larger cell budgets while lower-ranked and fill tiles compress
    cleanly around them.
    """
    n = len(expanded_slots)
    if n <= 0:
        return [], []
    if n == 1:
        return [1.0], [float(_GRID_CELLS)]
    if n >= _GRID_CELLS:
        w = [1.0 / n] * n
        return w, [1.0] * n

    raws = [max(0.0, float(s.get("_rankScore", s.get("scoreRaw", 0.0)))) for s in expanded_slots]
    s_max = max(raws) if raws else 0.0

    weights: list[float] = []
    if s_max <= 0.05:
        for i in range(n):
            weights.append(1.0 / (1.0 + 0.55 * i))
    else:
        gap0 = (raws[0] - raws[1]) if n >= 2 else 0.0
        hero_cluster_k = _standout_count(expanded_slots)
        for i, raw in enumerate(raws):
            abs_norm = min(1.0, raw / 4.0)
            rel_norm = raw / s_max
            role = str(expanded_slots[i].get("role") or "topic")
            fill_mult = 0.60 if (role == "fill" and raw < 2.5) else 1.0
            if raw >= 3.60:
                conv_mult = 1.85
            elif raw >= 3.20:
                conv_mult = 1.42
            elif raw >= 2.60:
                conv_mult = 1.12
            else:
                conv_mult = 1.0
            lead_mult = 1.0
            if i == 0 and raw >= 3.0 and gap0 >= 0.45:
                lead_mult = 1.0 + min(1.35, (gap0 - 0.30) * 1.05)
            cluster_mult = 1.35 if (hero_cluster_k > 0 and i < hero_cluster_k) else 1.0
            base = (0.55 * abs_norm + 0.45 * rel_norm) ** 3.4
            w_i = max(1e-4, fill_mult * conv_mult * lead_mult * cluster_mult * base)
            if i > 0:
                w_i = min(w_i, weights[-1])
            weights.append(w_i)

    w_sum = sum(weights) or 1.0
    norm_w = [w / w_sum for w in weights]

    # Maximum area a single tile can take while still leaving room for remaining tiles
    if n <= 3:
        max_single = 16.0
    elif n <= 12:
        max_single = 12.0
    else:
        max_single = float(min(9, _GRID_CELLS - (n - 1)))

    # Water-filling allocation of extra_budget = 24 - n cells so sum(targets) == 24.0
    extra_budget = float(_GRID_CELLS - n)
    targets = [1.0] * n
    unclamped = list(range(n))
    remaining_extra = extra_budget
    for _ in range(n):
        if not unclamped or remaining_extra <= 1e-6:
            break
        u_wsum = sum(weights[i] for i in unclamped) or float(len(unclamped))
        any_clamped = False
        next_unclamped: list[int] = []
        used_extra = 0.0
        for i in unclamped:
            share = remaining_extra * (weights[i] / u_wsum)
            proposed = targets[i] + share
            if proposed > max_single + 1e-6:
                used_extra += max_single - targets[i]
                targets[i] = max_single
                any_clamped = True
            else:
                next_unclamped.append(i)
        if not any_clamped:
            for i in unclamped:
                targets[i] += remaining_extra * (weights[i] / u_wsum)
            remaining_extra = 0.0
            break
        remaining_extra = max(0.0, remaining_extra - used_extra)
        unclamped = next_unclamped

    return norm_w, targets


def _solve_importance_mosaic_6x4(
    expanded_slots: list[dict[str, Any]],
    *,
    node_limit: int = 8000,
) -> tuple[list[tuple[int, int]], list[float], list[float]]:
    """Find the optimal hole-free 6x4 span sequence matching JEV's importance targets.

    Guarantees:
      1. Exact 24/24 cell coverage with zero holes under CSS grid-auto-flow: dense
      2. Monotonically non-increasing tile areas from rank #1 to #N
      3. High-importance hero tile(s) receive dramatically larger spans while lower
         tiles pack neatly around them
    """
    n = len(expanded_slots)
    norm_w, targets = _compute_importance_targets(expanded_slots)
    if n <= 0:
        return [], [], []
    if n == 1:
        return [(6, 4)], norm_w, targets
    if n >= _GRID_CELLS:
        return [(1, 1)] * n, norm_w, targets

    leaders = _standout_count(expanded_slots)
    spare = _GRID_CELLS - n
    min_leader_area = 4 if spare >= 3 * leaders else 2
    leaders = min(leaders, spare)
    max_target = max(targets) or 1.0
    prio = [1.0 + 1.25 * (t / max_target) for t in targets]
    unit_suffix_loss = [0.0] * (n + 1)
    for i in range(n - 1, -1, -1):
        unit_suffix_loss[i] = unit_suffix_loss[i + 1] + prio[i] * ((1.0 - targets[i]) ** 2)

    allowed = [
        (cs, rs, cs * rs, pen)
        for cs, rs, pen, max_n in _IMPORTANCE_SPANS_6X4
        if n <= max_n
    ]

    best_loss = float("inf")
    best_spans: list[tuple[int, int]] | None = None
    nodes = 0
    cur_spans: list[tuple[int, int]] = []

    def dfs(idx: int, mask: int, free_cells: int, max_area: int, loss_so_far: float) -> None:
        nonlocal best_loss, best_spans, nodes
        if loss_so_far >= best_loss:
            return
        rem = n - idx
        if rem == 0:
            if mask == _FULL_MASK_6X4 and loss_so_far < best_loss:
                best_loss = loss_so_far
                best_spans = list(cur_spans)
            return
        # Fast-forward: if free_cells == rem, all remaining tiles MUST be 1x1,
        # which ALWAYS fills every remaining open cell in 6x4 hole-free!
        if free_cells == rem and idx >= leaders:
            total_loss = loss_so_far + unit_suffix_loss[idx]
            if total_loss < best_loss:
                best_loss = total_loss
                best_spans = list(cur_spans) + [(1, 1)] * rem
            return

        nodes += 1
        if nodes > node_limit:
            return

        reserved = max(0, leaders - idx - 1) * (min_leader_area - 1)
        hi_area = min(max_area, free_cells - (rem - 1) - reserved)
        lo_area = (free_cells + rem - 1) // rem  # ceil(free_cells / rem)
        if idx < leaders:
            lo_area = max(lo_area, min_leader_area)
        if hi_area < lo_area:
            return

        t_i = targets[idx]
        p_i = prio[idx]
        # Order candidate spans by immediate fit to target_area[idx] so branch-and-bound
        # reaches near-optimal leaves immediately and prunes heavily.
        candidates = []
        for cs, rs, area, pen in allowed:
            if area < lo_area or area > hi_area:
                continue
            step_loss = p_i * ((area - t_i) ** 2) + pen
            if loss_so_far + step_loss >= best_loss:
                continue
            candidates.append((step_loss, cs, rs, area))
        candidates.sort(key=lambda x: x[0])

        for step_loss, cs, rs, area in candidates:
            nxt_mask = _dense_place_6x4(mask, cs, rs)
            if nxt_mask is None:
                continue
            cur_spans.append((cs, rs))
            dfs(idx + 1, nxt_mask, free_cells - area, area, loss_so_far + step_loss)
            cur_spans.pop()
            if nodes > node_limit:
                return

    dfs(0, 0, _GRID_CELLS, _GRID_CELLS, 0.0)

    if best_spans is not None and _fits_dense_6x4(best_spans):
        return best_spans, norm_w, targets

    # Safe deterministic fallback (should never be reached for 1..24)
    fallback = MOSAIC_6X4_TEMPLATES.get(n, MOSAIC_6X4_TEMPLATES[min(24, max(1, n))])
    return sorted(fallback, key=lambda x: -(x[0] * x[1])), norm_w, targets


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
        "/opt/data/profiles/display-director/config.yaml",
        os.path.join(hermes_home, "config.yaml"),
        "/opt/data/config.yaml",
        "/opt/data/profiles/voice/config.yaml",
    ]
    env_map = _load_dotenv_vars([
        "/opt/data/profiles/display-director/.env",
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
    hdrs = {"User-Agent": "hermes-jev-router/2.0", **(headers or {})}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")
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
        {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "jev-router", "version": "2.0"}},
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

    # Always overlay the live settings from the display's no-cache REST briefing so
    # tile count ranges (and prompt/profile) edited in the UI apply to the very next
    # JEV route call, even if an MCP client reuses a session or cached tool payload.
    try:
        b_headers = {"Authorization": f"Bearer {ep['display_token']}"} if ep["display_token"] else {}
        live_briefing = _http_json(ep["display_base"] + "/api/director/briefing", headers=b_headers, timeout=5.0)
        if isinstance(live_briefing, dict):
            for live_key in ("tileCountMin", "tileCountMax", "voiceProfile", "directorPrompt", "enabledTiles"):
                if live_briefing.get(live_key) is not None:
                    briefing[live_key] = live_briefing[live_key]
    except Exception:
        pass

    state_data: dict[str, Any] = {}
    try:
        headers = {"Authorization": f"Bearer {ep['display_token']}"} if ep["display_token"] else {}
        st = _http_json(ep["display_base"] + "/api/state", headers=headers, timeout=8.0)
        state_data = st.get("data") or {}
    except Exception:
        pass
    return briefing, state_data


def _jev_decide(ep: dict[str, str], state: dict[str, Any], questions: dict[str, Any], model: str = DEFAULT_JEV_MODEL) -> tuple[dict[str, Any], int]:
    t0 = time.time()
    if not _http_json(ep["display_base"] + "/health", timeout=1).get("connectedClients", 0):
        raise RuntimeError("No active dashboard viewers")
    headers = {"Authorization": f"Bearer {ep['jev_token']}"} if ep["jev_token"] else {}
    res = _http_json(
        ep["jev_decide_url"],
        {"model": model, "state": state, "questions": questions},
        headers=headers,
        timeout=25.0,
    )
    return res, int((time.time() - t0) * 1000)


def _expected_score(ans: dict[str, Any], scale: float | None = None) -> float:
    """Extract normalized 0..1 expected score from a JEV `score` answer.

    If `scale` is omitted, infer the maximum rubric index from the returned legend /
    probability keys so both the old 0..3 rubric and the new 0..4 rubric work.
    """
    if not isinstance(ans, dict):
        return 0.0
    probs = ans.get("probabilities") or ans.get("distribution")
    raw: float | None = None
    if "score" in ans and ans["score"] is not None:
        raw = float(ans["score"])
    elif "expected_score" in ans and ans["expected_score"] is not None:
        raw = float(ans["expected_score"])
    if raw is not None:
        if scale is None:
            legend = ans.get("legend")
            if isinstance(legend, dict) and legend:
                try:
                    scale = max(float(k) for k in legend.keys())
                except Exception:
                    scale = float(len(legend) - 1)
            elif isinstance(probs, dict) and probs:
                try:
                    scale = max(float(k) for k in probs.keys())
                except Exception:
                    scale = None
            elif isinstance(probs, list) and probs:
                scale = float(len(probs) - 1)
        return raw / (scale if scale else 1.0)
    if isinstance(probs, dict):
        total = 0.0
        for k, v in probs.items():
            try:
                total += float(k) * float(v)
            except Exception:
                pass
        denom = scale or max(1.0, max((float(k) for k in probs.keys()), default=1.0))
        return total / denom
    if isinstance(probs, list) and probs:
        return sum(i * float(p) for i, p in enumerate(probs)) / max(1, len(probs) - 1)
    return float(ans.get("noul", 0.0))


_RE_STANDALONE_LLM = re.compile(r"\b(?:joke|poem|haiku|riddle|limerick|roast|story|quote me)\b", re.I)
_RE_HAS_URL_OR_WEB = re.compile(r"https?://|\b(?:website|webpage|web page|site|url|link|scrape|screenshot|article at|\.com|\.org|\.net|\.io|\.ai)\b", re.I)
_RE_HAS_VIDEO_URL = re.compile(r"\.(?:mp4|webm|m3u8|mov)\b|https?://[^\s]+\.(?:mp4|webm)", re.I)
_RE_WANTS_TRIVIA_STUDY = re.compile(r"\b(?:jeopardy|trivia|quiz|flashcard|flashcards|study|test me|practice|learn|memorize)\b", re.I)
_RE_WANTS_CHART = re.compile(
    r"\b(?:chart|charts|graph|graphs|plot|bar chart|line chart|area chart|pie|donut|breakdown|trend|stock|stocks|crypto|prices?|metrics?|budget|usage|expenses?|revenue|sales)\b|\b\d+(?:\.\d+)?\s*(?:%|kwh|miles?|mi|km|steps?|hrs?|hours?|mins?|minutes?|gb|tb|\$|usd|°)\b",
    re.I,
)
_RE_WANTS_MULTI_CHART = re.compile(r"\b(?:charts|graphs|plots|bar and line|line and bar|both charts)\b", re.I)
_RE_WANTS_DRAW = re.compile(r"\b(?:draw|svg|diagram|illustrat(?:e|ion)|sketch|schematic|pixel art|sprite|architecture|how .* works)\b", re.I)
_RE_WANTS_DIAGRAM = re.compile(r"\b(?:diagram|flowchart|svg|illustrat(?:e|ion)|schematic|architecture|how .* works)\b", re.I)
_RE_WANTS_PIXEL_ART = re.compile(r"\b(?:pixel\s*art|sprite|8[- ]bit|pixel)\b", re.I)
_RE_WANTS_PLAN_DETAIL = re.compile(
    r"\b(?:itinerary|day[- ]by[- ]day|multi[- ]day|\d+[- ]day|travel plan|trip plan|"
    r"plan (?:a|my|the) .{0,30}(?:trip|vacation|visit|weekend)|schedule|checklist)\b",
    re.I,
)


QUIZ_TILES = {"auto-jeopardy-tile", "jeopardy-trivia-grid", "quiz-trivia-show", "auto-trivia-tile"}


def _one_quiz_per_board(ranked, message=""):
    """Two simultaneous decks can reveal each other's answers."""
    omit_cards = any(c["slug"] in QUIZ_TILES for c in ranked) and not re.search(r"\bflash\s*cards?\b", message, re.I)
    seen = False
    for candidate in ranked:
        if omit_cards and candidate["slug"] == "flashcard-study-deck":
            continue
        if candidate["slug"] in QUIZ_TILES:
            if seen:
                continue
            seen = True
        yield candidate


def _quiz_surround(slots, catalog):
    """Use local visuals for low-scoring filler so it cannot echo the quiz."""
    if not slots or slots[0]["slug"] not in QUIZ_TILES:
        return slots
    keep = [s for s in slots if s.get("role") != "fill" or s["scoreRaw"] >= FINAL_RAW_SCORE_MIN]
    used = {s["slug"] for s in keep}
    pool = [(slug, data) for slug, data in AMBIENT_ACCENT_POOL
            if slug in catalog and slug not in used and slug != "auto-history-today-tile"]
    if not pool:
        return slots
    # Mix clocks and weather with graphics instead of clustering similar cards.
    pool = pool[::2] + pool[1::2]
    for i in range(len(slots) - len(keep)):
        slug, data = pool[i % len(pool)]
        keep.append({"role": "accent", "slug": slug, "presetData": dict(data),
                     "dataKeys": catalog[slug].get("dataKeys") or [],
                     "coverage": _coverage_for_tile(slug), "primaryCoverage": "ambient_decor",
                     "scoreRaw": 0.0, "score": 0.0, "_rankScore": 0.0})
    return keep


def _distinct_views(finalists, message):
    """Deduplicate overlapping tiles and drop tiles missing required inputs (URLs, data, etc.)."""
    slugs = {f["slug"] for f in finalists}
    drop = set()

    # Prefer hermes-answer-tile over auto-llm-tile (zero redundant server LLM call),
    # except allow auto-llm-tile as a dedicated detailed itinerary/plan tile when the
    # user explicitly asks for a multi-day/multi-step plan.
    if (
        "hermes-answer-tile" in slugs
        and not _RE_STANDALONE_LLM.search(message)
        and not _RE_WANTS_PLAN_DETAIL.search(message)
    ):
        drop.add("auto-llm-tile")

    # Gate URL-dependent tiles when no URL/website is referenced
    if not _RE_HAS_URL_OR_WEB.search(message):
        drop.update({"auto-firecrawl-tile", "auto-webshot-tile"})
    if not _RE_HAS_VIDEO_URL.search(message):
        drop.add("custom-video-player")

    # Gate Jeopardy / pure trivia tiles unless requested
    wants_study = bool(_RE_WANTS_TRIVIA_STUDY.search(message))
    if not wants_study:
        drop.update({"jeopardy-trivia-grid", "auto-jeopardy-tile", "auto-trivia-tile"})

    # Movie posters: avoid stock photos and excessive duplicate wiki stubs
    if "auto-movie-tile" in slugs and re.search(r"\b(?:films?|movies?|posters?|cinema)\b", message, re.I):
        drop.update({"auto-photo-tile", "auto-imagine-tile", "flashcard-study-deck", "quiz-trivia-show"})
        for f in finalists:
            if f["slug"] == "auto-movie-tile" and re.search(r"\bposters?\b", message, re.I):
                f["presetData"]["poster"] = True
            elif f["slug"] == "auto-wiki-card":
                f["count"] = 2

    # Map style auto-detection (Esri ArcGIS street/satellite/topo/dark)
    if "auto-map-tile" in slugs:
        style = None
        if re.search(r"\b(?:satellite|aerial|imagery)\b", message, re.I):
            style = "satellite"
        elif re.search(r"\bdark\s*map\b", message, re.I):
            style = "dark"
        elif re.search(r"\b(?:topo|topographic|terrain)\b", message, re.I):
            style = "topo"
        if style:
            for f in finalists:
                if f["slug"] == "auto-map-tile":
                    f["presetData"]["style"] = style

    # Gate charts: only keep when prompt actually wants a chart/finance/numeric comparison; cap to 1 unless multi requested
    wants_chart = bool(_RE_WANTS_CHART.search(message))
    wants_multi_chart = bool(_RE_WANTS_MULTI_CHART.search(message))
    if not wants_chart:
        drop.update({"chart-bar", "chart-line", "chart-area", "chart-donut"})
    if any(s.startswith("chart-") for s in slugs) and not re.search(r"\bsvg\b", message, re.I):
        drop.add("live-svg-canvas")

    # Gate custom SVG / pixel drawings unless actually requested
    if not _RE_WANTS_DRAW.search(message):
        drop.update({"live-svg-canvas", "live-pixel-canvas"})
    elif _RE_WANTS_DIAGRAM.search(message) and not _RE_WANTS_PIXEL_ART.search(message):
        # Explainers/diagrams should use vector SVG, not a pixel-art canvas
        drop.add("live-pixel-canvas")
    elif _RE_WANTS_PIXEL_ART.search(message) and not _RE_WANTS_DIAGRAM.search(message):
        drop.add("live-svg-canvas")

    # Deduplicate overlapping clocks, weather, moon, speakers, trivia
    if "world-clock-calendar" in slugs and "live-digital-clock" in slugs:
        drop.add("world-clock-calendar")
    if "auto-weather-tile" in slugs and "weather-current-hero" in slugs:
        drop.add("weather-current-hero")
    if "rain-next-hours" in slugs and "glance-rain" in slugs:
        drop.add("glance-rain")
    if "auto-sun-moon-tile" in slugs and "custom-moon-phase" in slugs:
        drop.add("custom-moon-phase")
    if any(f["slug"] == "mcp-music-assistant-live" and f.get("view") == "now_playing" for f in finalists):
        drop.add("speaker-health-map")
    if "auto-jeopardy-tile" in slugs and re.search(r"\bjeopardy\b", message, re.I):
        drop.update({"jeopardy-trivia-grid", "quiz-trivia-show", "flashcard-study-deck", "auto-trivia-tile"})
    links = re.findall(r"""https?://[^\s<>"']+""", message, re.I)
    if len(links) == 1 and re.search(r"\bqr\b", message, re.I):
        for f in finalists:
            if f["slug"] == "auto-qr-tile":
                f["presetData"]["url"] = links[0].rstrip(".,")
                f["count"] = 1
                drop.update({"auto-webshot-tile", "auto-firecrawl-tile", "live-svg-canvas", "auto-photo-tile"})
                break

    kept = []
    chart_kept = 0
    study_kept = 0
    for f in finalists:
        if f["slug"] in drop:
            continue
        if f["slug"].startswith("chart-"):
            if chart_kept >= (2 if wants_multi_chart else 1):
                continue
            chart_kept += 1
        if f["slug"] in {"flashcard-study-deck", "quiz-trivia-show"}:
            if study_kept >= (2 if wants_study else 1):
                continue
            study_kept += 1
        kept.append(f)
    return kept


def route_tiles(
    user_msg: str,
    assistant_reply: str,
    tool_notes: str = "",
    *,
    model: str = DEFAULT_JEV_MODEL,
    top_k_stage1: int = DEFAULT_TOP_K_STAGE1,
    min_score: float = DEFAULT_MIN_SCORE,
    use_cache: bool = True,
) -> dict[str, Any]:
    """Run 3-stage intent / coverage / relevance JEV router:
      Stage 1: Intent + coverage classification (primary objective, coverage priorities, palette).
      Stage 2: Strict candidate selection against intent + coverage (all enabled tiles plus
               MCP views/modes/repeat counts for coverage-relevant MCP tiles).
      Stage 3: 0..4 relevance scoring with redundancy penalty and coverage-aware selection.
               Builds a full ranked candidate pool up to the configured maximum, then picks
               a random target N inside tileCountMin..tileCountMax and returns the top N
               tiles in a hole-free 6x4 mosaic, ranked most relevant to least relevant.
    """
    t_start = time.time()
    servers = parse_mcp_servers_from_config()
    ep = _discover_endpoints(servers)
    briefing, state_data = _fetch_briefing_and_state(ep)
    enabled_tiles: list[dict[str, Any]] = briefing.get("enabledTiles") or []
    tile_by_slug = {t["slug"]: t for t in enabled_tiles if t.get("slug")}

    try:
        tile_min = max(1, min(24, int(briefing.get("tileCountMin") if briefing.get("tileCountMin") is not None else 6)))
    except Exception:
        tile_min = 6
    try:
        tile_max = max(tile_min, min(24, int(briefing.get("tileCountMax") if briefing.get("tileCountMax") is not None else 10)))
    except Exception:
        tile_max = max(tile_min, 10)
    range_label = f"{tile_min}" if tile_min == tile_max else f"{tile_min}-{tile_max}"

    # Check catalog-fingerprinted JEV plan cache (auto-invalidates whenever enabled tiles or settings change)
    catalog_fp = _catalog_fingerprint(enabled_tiles)
    cache_key = _plan_cache_key(
        user_msg=user_msg,
        assistant_reply=assistant_reply,
        tool_notes=tool_notes,
        catalog_fp=catalog_fp,
        tile_min=tile_min,
        tile_max=tile_max,
        voice_profile=briefing.get("voiceProfile") or "",
        director_prompt=briefing.get("directorPrompt") or "",
        model=model,
    )
    if use_cache:
        cached_plan, age_sec = _lookup_cached_plan(cache_key)
        if cached_plan is not None:
            cached_plan["cacheHit"] = True
            cached_plan["cacheAgeSec"] = age_sec
            cached_plan["catalogFingerprint"] = catalog_fp[:12]
            cached_plan["stage1Ms"] = 0
            cached_plan["stage2Ms"] = 0
            cached_plan["stage3Ms"] = 0
            cached_plan["totalMs"] = int((time.time() - t_start) * 1000)
            return cached_plan

    eval_state = {
        "user_said": user_msg[:1200],
        "assistant_replied": assistant_reply[:1600],
        "tool_notes": tool_notes[:600] if tool_notes else "",
        "user_profile": briefing.get("voiceProfile") or "",
        "dashboard_preferences": briefing.get("directorPrompt") or "",
        "requested_tile_range": {
            "min": tile_min,
            "max": tile_max,
            "display_grid": "6x4 (24 cells)",
            "note": "The minimum is a soft preference for workspace, never a quota to fill with irrelevant tiles. Actual tile count should follow relevance and available coverage.",
        },
    }

    # =========================================================================
    # STAGE 1: Intent & Coverage Classification (before thinking about tiles)
    # =========================================================================
    s1_questions: dict[str, Any] = {}
    s1_questions["intent:primary"] = {
        "type": "choice",
        "instructions": (
            f'Classify the primary objective of this user request: "{user_msg[:600]}". '
            "Choose the single category that best describes what the user actually wants, "
            "not a tangential theme. Treat the request as the only source of intent."
        ),
        "criteria": PRIMARY_INTENT_CHOICES,
    }
    for cat, cat_desc in COVERAGE_CATEGORIES.items():
        s1_questions[f"cov:{cat}"] = {
            "type": "score",
            "instructions": (
                f'User request: "{user_msg[:700]}". '
                f'How much does successfully satisfying this request NEED the information category '
                f'"{cat}" ({cat_desc})? Judge strictly against the user\'s explicit intent and primary objective. '
                "0 = irrelevant or merely thematically associated; 1 = optional/marginal nice-to-have; "
                "2 = genuinely useful supporting information that materially improves the primary task/decision; "
                "3 = explicitly requested or essential to complete the primary task. "
                "Do NOT give 2 or 3 merely because a tile is loosely related to the topic. "
                "Do not mark food, flashcards, study, clocks, daylight, generic news, trivia, or ambient content "
                "unless the user explicitly asks for it or it is truly essential to the primary task. "
                f"The configured range is {range_label}; never inflate coverage just to fill tile slots."
            ),
            "criteria": [
                "0 - Irrelevant / thematic stretch",
                "1 - Optional / marginal",
                "2 - Supporting (materially helps the primary objective)",
                "3 - Essential / explicitly requested",
            ],
        }
    s1_questions["meta:palette"] = {
        "type": "choice",
        "instructions": "Choose the single best visual theme palette for the mood of this conversation.",
        "criteria": {
            "metro": "Bright classic vibrant colors (general, fun, pop culture, games)",
            "obsidian": "Sleek dark technical dashboard (servers, homelab, router, docker, code)",
            "ocean": "Deep marine/cosmic blue-teal (oceans, space, astronomy, science)",
            "sunset": "Warm amber/coral cozy vibe (food, cocktails, holidays, evening)",
            "cyber": "Neon sci-fi violet/magenta (cyberpunk, movies, music, psychedelic)",
            "forest": "Natural green earthy vibe (nature, weather, wildlife, outdoors)",
        },
    }

    s1_res, s1_ms = _jev_decide(ep, eval_state, s1_questions, model=model)
    s1_answers = s1_res.get("answers") or {}
    primary_intent = (s1_answers.get("intent:primary") or {}).get("choice") or "general_help"
    palette = (s1_answers.get("meta:palette") or {}).get("choice") or "metro"
    coverage_scores: dict[str, float] = {}
    for cat in COVERAGE_CATEGORIES:
        ans = s1_answers.get(f"cov:{cat}") or {}
        coverage_scores[cat] = round(max(0.0, min(1.0, _expected_score(ans, scale=3.0))), 3)

    active_coverage: dict[str, float] = {
        cat: score for cat, score in coverage_scores.items() if score >= COVERAGE_ACTIVE_MIN
    }
    if not active_coverage:
        top_cov = sorted(coverage_scores.items(), key=lambda kv: kv[1], reverse=True)[:3]
        active_coverage = {k: v for k, v in top_cov if v > 0.0} or {"direct_answer": 0.5}
    essential_coverage = {
        cat: score for cat, score in coverage_scores.items() if score >= COVERAGE_ESSENTIAL_MIN
    }
    active_coverage_label = ", ".join(sorted(active_coverage))
    coverage_priority_text = ", ".join(
        f"{cat}={coverage_scores.get(cat, 0.0):.2f}"
        for cat in sorted(coverage_scores, key=lambda c: coverage_scores.get(c, 0.0), reverse=True)[:10]
    )

    # =========================================================================
    # STAGE 2: Strict Candidate Selection & Detail Expansion (intent-scoped)
    # =========================================================================
    s2_questions: dict[str, Any] = {}
    has_answer_tile = "hermes-answer-tile" in tile_by_slug
    wants_standalone_llm = bool(_RE_STANDALONE_LLM.search(user_msg))
    has_url_or_web = bool(_RE_HAS_URL_OR_WEB.search(user_msg))
    has_video_url = bool(_RE_HAS_VIDEO_URL.search(user_msg))

    def _coverage_active_for(slug: str) -> bool:
        cats = _coverage_for_tile(slug)
        return (not cats) or any(c in active_coverage for c in cats)

    for t in enabled_tiles:
        slug = t["slug"]
        if slug.startswith("thinking-"):
            continue
        if slug == "auto-llm-tile" and has_answer_tile and not wants_standalone_llm and not _RE_WANTS_PLAN_DETAIL.search(user_msg):
            continue
        if slug in {"auto-firecrawl-tile", "auto-webshot-tile"} and not has_url_or_web:
            continue
        if slug == "auto-qr-tile" and not (has_url_or_web or re.search(r"\bqr\b", user_msg, re.I)):
            continue
        if slug == "custom-video-player" and not has_video_url:
            continue
        summary = (t.get("summary") or t.get("name") or slug)[:210]
        kws = ", ".join((t.get("keywords") or [])[:8])
        cats = _coverage_for_tile(slug)
        cov_txt = ", ".join(f"{c} (priority {coverage_scores.get(c, 0.0):.2f})" for c in cats) or "unmapped/general"
        s2_questions[f"tile:{slug}"] = {
            "type": "noul",
            "instructions": (
                f'User request: "{user_msg[:600]}". Primary intent: {primary_intent}. '
                f'Active coverage categories: {active_coverage_label}. '
                f'Determine whether "{slug}" ({t.get("name")}: {summary}; tags: {kws}; coverage: {cov_txt}) '
                "DESERVES DISPLAY SPACE on the user's dashboard. "
                "Evaluate against these priorities: "
                "1 DIRECT = explicitly requested by the user; "
                "2 TASK-RELEVANT = directly helps accomplish the user's primary objective; "
                "3 SUPPORTING = genuinely useful information that materially improves understanding or decision-making; "
                "4 AMBIENT = entertainment, decoration, or unrelated information. "
                "Answer YES only if it is DIRECT, TASK-RELEVANT, or EXCEPTIONALLY VALUABLE SUPPORTING. "
                "Do NOT answer yes merely because it is thematically associated with the query. "
                "A tile must contribute distinct information that cannot already be adequately provided by another selected tile. "
                "Do not interpret a broad topic association as evidence of usefulness. "
                "If its coverage category is not active/needed, answer NO. "
                f"Configured tile range: {range_label}; the minimum is a soft preference and must never be filled with unrelated tiles."
            ),
        }

    beszel_hosts = [
        m["name"] for m in ((state_data.get("mcp_beszel") or {}).get("machines") or [])
        if isinstance(m, dict) and m.get("name") and m.get("up", True)
    ]
    vector_libs = [
        l["slug"] for l in ((state_data.get("mcp_vectors") or {}).get("libraries") or [])
        if isinstance(l, dict) and l.get("slug")
    ]

    for t in enabled_tiles:
        slug = t["slug"]
        if not _coverage_active_for(slug):
            continue
        if slug in MCP_READONLY_VIEWS:
            for vname, vspec in MCP_READONLY_VIEWS[slug].items():
                s2_questions[f"mcpview:{slug}:{vname}"] = {
                    "type": "noul",
                    "instructions": (
                        f'User request: "{user_msg[:500]}". Primary intent: {primary_intent}; active coverage: {active_coverage_label}. '
                        f'For MCP tile "{slug}", does the "{vname}" read-only view ({vspec["desc"]}) '
                        "directly help the user's primary objective or an active coverage category? "
                        "Answer yes only if this specific view is genuinely needed or requested, not merely available."
                    ),
                }
            if slug == "mcp-beszel-live" and beszel_hosts:
                for h in beszel_hosts:
                    s2_questions[f"beszel_host:{h}"] = {
                        "type": "noul",
                        "instructions": (
                            f'User request: "{user_msg[:500]}". Should we show a dedicated telemetry tile for server "{h}"? '
                            "Answer yes only if the user asked about that specific server or a per-server breakdown is needed."
                        ),
                    }
            if slug == "mcp-vectors-live" and vector_libs:
                s2_questions["vector_lib"] = {
                    "type": "choice",
                    "instructions": "If searching vector-store, which library fits best?",
                    "criteria": {lib: f'Vector library "{lib}"' for lib in vector_libs[:8]},
                }
        if slug in MODE_CHOICES:
            mc = MODE_CHOICES[slug]
            s2_questions[f"mode:{slug}"] = {
                "type": "choice",
                "instructions": mc["instructions"],
                "criteria": mc["criteria"],
            }
        if slug in REPEATABLE_SLUGS:
            s2_questions[f"count:{slug}"] = {
                "type": "choice",
                "instructions": (
                    f'How many separate instances of "{slug}" are truly needed to cover distinct subjects '
                    "explicitly mentioned in the request? Choose 1 unless the user explicitly names multiple distinct subjects."
                ),
                "criteria": {
                    "1": "1 tile (single subject)",
                    "2": "2 tiles (two distinct subjects mentioned)",
                    "3": "3 tiles (three distinct subjects mentioned)",
                    "4": "4 tiles (list/collection of 4+ distinct subjects mentioned)",
                },
            }

    stage2_state = {
        **eval_state,
        "primary_intent": primary_intent,
        "active_coverage": {c: round(coverage_scores.get(c, 0.0), 3) for c in sorted(active_coverage)},
        "essential_coverage": sorted(essential_coverage),
        "coverage_priority_snapshot": coverage_priority_text,
        "coverage_guidance": (
            "Candidate selection must follow the user's explicit intent and active coverage categories. "
            "Do not select tiles merely because they are thematically associated. "
            "The minimum tile count is never a reason to select an irrelevant tile."
        ),
    }
    s2_res, s2_ms = _jev_decide(ep, stage2_state, s2_questions, model=model)
    s2_answers = s2_res.get("answers") or {}

    tile_probs: dict[str, float] = {}
    ranked_tile_probs: list[tuple[float, str]] = []
    for key, val in s2_answers.items():
        if key.startswith("tile:"):
            p = float((val or {}).get("noul", 0.0))
            slug = key[5:]
            tile_probs[slug] = p
            ranked_tile_probs.append((p, slug))
    ranked_tile_probs.sort(reverse=True)

    finalists: list[dict[str, Any]] = []
    mcp_stage2_summary: dict[str, list[dict[str, Any]]] = {}
    max_views_per_mcp = 4 if tile_max <= 12 else 6

    for t in enabled_tiles:
        slug = t["slug"]
        if slug.startswith("thinking-") or slug not in tile_probs:
            continue
        prob = tile_probs[slug]
        cats = _coverage_for_tile(slug)
        if cats and not any(c in active_coverage for c in cats):
            continue
        tmeta = t
        cats_active = any(c in active_coverage for c in cats)
        if slug in MCP_READONLY_VIEWS:
            if prob < STAGE2_MCP_TILE_PROB_MIN:
                continue
            v_ranked: list[tuple[float, str, dict[str, Any], str]] = []
            for vname, vspec in MCP_READONLY_VIEWS[slug].items():
                vp = float((s2_answers.get(f"mcpview:{slug}:{vname}") or {}).get("noul", 0.0))
                preset = dict(vspec["preset"])
                if slug == "mcp-vectors-live" and vname == "search" and "vector_lib" in s2_answers:
                    preset["library"] = s2_answers["vector_lib"].get("choice") or "jeopardy"
                v_ranked.append((vp, vname, preset, vspec["desc"]))
            if slug == "mcp-beszel-live" and beszel_hosts:
                for h in beszel_hosts:
                    hp = float((s2_answers.get(f"beszel_host:{h}") or {}).get("noul", 0.0))
                    v_ranked.append((hp, f"host:{h}", {"host": h}, f"Dedicated Beszel CPU/RAM/Disk/Temp telemetry for host {h}"))
            v_ranked.sort(key=lambda x: x[0], reverse=True)
            mcp_stage2_summary[slug] = [{"view": vn, "score": round(vp, 3)} for vp, vn, _, _ in v_ranked]
            picked_views = [x for x in v_ranked if x[0] >= STAGE2_VIEW_PROB_MIN]
            if not picked_views and prob >= 0.35 and v_ranked:
                picked_views = v_ranked[:1]
            for vp, vname, preset, vdesc in picked_views[:max_views_per_mcp]:
                needs_q = bool(MCP_READONLY_VIEWS[slug].get(vname, {}).get("needsQuery"))
                needs_c = bool(MCP_READONLY_VIEWS[slug].get(vname, {}).get("needsContainer"))
                dkeys = []
                if needs_q:
                    dkeys.append("query")
                if needs_c:
                    dkeys.append("container")
                if slug == "mcp-beszel-live" and "host" in preset:
                    dkeys.append("host")
                finalists.append({
                    "id": f"{slug}__{vname}",
                    "slug": slug,
                    "view": vname,
                    "label": f"{slug} [{vname}]: {vdesc}",
                    "coverage": cats,
                    "tileProb": round(prob, 3),
                    "viewProb": round(vp, 3),
                    "stage1Score": round(prob, 3),
                    "stage2Score": round(vp, 3),
                    "dataKeys": dkeys,
                    "presetData": preset,
                    "count": 1,
                })
        else:
            # Keep every tile serving an active coverage category as a candidate so
            # Stage 3 can judge relevance; otherwise require a minimum Stage-2 signal.
            if not cats_active and slug != "hermes-answer-tile" and prob < STAGE2_MIN_TILE_PROB:
                continue
            preset: dict[str, Any] = {}
            label_extra = ""
            if f"mode:{slug}" in s2_answers and slug in MODE_CHOICES:
                mc = MODE_CHOICES[slug]
                chosen_mode = (s2_answers[f"mode:{slug}"] or {}).get("choice")
                if chosen_mode:
                    preset[mc["param"]] = chosen_mode
                    label_extra = f" [{mc['param']}={chosen_mode}]"
            cnt = 1
            if f"count:{slug}" in s2_answers:
                try:
                    cnt = max(1, min(4, int((s2_answers[f"count:{slug}"] or {}).get("choice") or 1)))
                except Exception:
                    cnt = 1
            finalists.append({
                "id": slug,
                "slug": slug,
                "view": "",
                "label": f"{slug}{label_extra}: {(tmeta.get('summary') or tmeta.get('name') or slug)[:160]}",
                "coverage": cats,
                "tileProb": round(prob, 3),
                "stage1Score": round(prob, 3),
                "stage2Score": round(prob, 3),
                "dataKeys": tmeta.get("dataKeys") or [],
                "presetData": preset,
                "count": cnt,
            })

    finalists = _distinct_views(finalists, user_msg)

    def _pre_score(fin: dict[str, Any]) -> float:
        cats = [c for c in (fin.get("coverage") or []) if c in active_coverage]
        cov_best = max((coverage_scores.get(c, 0.0) for c in cats), default=0.0)
        base = float(fin.get("tileProb", fin.get("stage1Score", 0.0)))
        if fin.get("view"):
            base = 0.5 * base + 0.5 * float(fin.get("viewProb", 0.0))
        return base + 0.35 * cov_best

    candidates_sorted = sorted(finalists, key=_pre_score, reverse=True)
    max_stage3 = max(12, min(40, max(top_k_stage1, tile_max + 20)))
    chosen: list[dict[str, Any]] = []
    chosen_ids: set[str] = set()
    for cat in sorted(active_coverage, key=lambda c: coverage_scores.get(c, 0.0), reverse=True):
        added = 0
        for fin in candidates_sorted:
            if fin["id"] in chosen_ids:
                continue
            if cat in (fin.get("coverage") or []):
                chosen.append(fin)
                chosen_ids.add(fin["id"])
                added += 1
                if added >= 2:
                    break
    for fin in candidates_sorted:
        if len(chosen) >= max_stage3:
            break
        if fin["id"] in chosen_ids:
            continue
        chosen.append(fin)
        chosen_ids.add(fin["id"])
    finalists = chosen[:max_stage3]
    finalists.sort(key=_pre_score, reverse=True)

    # =========================================================================
    # STAGE 3: 0..4 Relevance Scoring + Redundancy Penalty
    # =========================================================================
    s3_ms = 0
    if finalists:
        s3_questions: dict[str, Any] = {}
        active_text = ", ".join(
            f"{c} (priority {coverage_scores.get(c, 0.0):.2f})"
            for c in sorted(active_coverage, key=lambda c: coverage_scores.get(c, 0.0), reverse=True)
        )
        candidate_pool = [
            {
                "id": f["id"],
                "slug": f["slug"],
                "coverage": f.get("coverage") or [],
                "label": f["label"],
            }
            for f in finalists
        ]
        stage3_state = {
            **eval_state,
            "primary_intent": primary_intent,
            "active_coverage": {
                c: round(coverage_scores.get(c, 0.0), 3)
                for c in sorted(active_coverage, key=lambda c: coverage_scores.get(c, 0.0), reverse=True)
            },
            "candidate_pool": candidate_pool,
            "redundancy_rule": (
                "If another candidate in candidate_pool already covers the same information need "
                "better or a tile repeats the same subject/coverage, score the redundant tile lower."
            ),
            "tile_count_rule": (
                f"Configured range is {range_label}. The minimum is NOT a quota: only tiles scoring "
                "4, 3, or exceptionally valuable 2 should use display space. Never reward a tile just to fill space."
            ),
        }
        s3_criteria = [
            "0 - Completely irrelevant",
            "1 - Tangentially related / ambient / redundant",
            "2 - Useful supporting information",
            "3 - Directly relevant to the task",
            "4 - Explicitly requested / essential",
        ]
        for idx, fin in enumerate(finalists):
            fin_cov = ", ".join(
                f"{c} (priority {coverage_scores.get(c, 0.0):.2f})"
                for c in (fin.get("coverage") or [])
            ) or "unmapped"
            s3_questions[f"fin:{idx}"] = {
                "type": "score",
                "instructions": (
                    f'User request: "{user_msg[:600]}". Primary intent: {primary_intent}. '
                    f'Active coverage priorities: {active_text}. '
                    f'Candidate tile: "{fin["label"]}" (slug={fin["slug"]}, coverage={fin_cov}). '
                    "Score how much this tile deserves display space on the user's dashboard using the rubric: "
                    "0 Completely irrelevant; "
                    "1 Tangentially related, ambient, or redundant filler; "
                    "2 Useful supporting information that materially improves the primary task; "
                    "3 Directly relevant to the task, helping accomplish the primary objective; "
                    "4 Explicitly requested by the user or essential to the core answer. "
                    "Only DIRECT, TASK-RELEVANT, or exceptionally valuable SUPPORTING tiles deserve space. "
                    "Apply a REDUNDANCY PENALTY: if another candidate in candidate_pool already covers the same "
                    "information need better, or this tile repeats the same subject/coverage, score it lower (0-1). "
                    "Do not reward thematic association, and do not reward a tile merely because tile count needs filling. "
                    f"The configured range is {range_label}; actual count follows relevance, never quota."
                ),
                "criteria": s3_criteria,
            }
        s3_res, s3_ms = _jev_decide(ep, stage3_state, s3_questions, model=model)
        s3_answers = s3_res.get("answers") or {}
        for idx, fin in enumerate(finalists):
            raw = _expected_score(s3_answers.get(f"fin:{idx}") or {}, scale=4.0) * 4.0
            raw = max(0.0, min(4.0, raw))
            fin["stage3Raw"] = round(raw, 3)
            fin["stage3Score"] = round(raw / 4.0, 3)
    else:
        for fin in finalists:
            raw = float(fin.get("stage2Score", fin.get("stage1Score", 0.5))) * 4.0
            fin["stage3Raw"] = round(raw, 3)
            fin["stage3Score"] = round(raw / 4.0, 3)

    # =========================================================================
    # Coverage-aware composition: relevance first, strict category budgets,
    # redundancy caps, and no forced filler tiles for the configured minimum.
    # =========================================================================
    expanded_slots: list[dict[str, Any]] = []
    cat_counts: dict[str, int] = {}
    slug_counts: dict[str, int] = {}
    covered_categories: set[str] = set()

    def _primary_coverage(fin: dict[str, Any]) -> str:
        cats = [c for c in (fin.get("coverage") or []) if c in active_coverage]
        if not cats:
            return "unmapped"
        return max(cats, key=lambda c: (coverage_scores.get(c, 0.0), -cats.index(c)))

    def _effective_score(fin: dict[str, Any]) -> float:
        cats = [c for c in (fin.get("coverage") or []) if c in active_coverage]
        cov_best = max((coverage_scores.get(c, 0.0) for c in cats), default=0.0)
        return float(fin.get("stage3Raw", 0.0)) + 0.25 * cov_best

    sorted_finalists = sorted(
        finalists,
        key=lambda f: (_effective_score(f), float(f.get("stage3Raw", 0.0)), float(f.get("stage2Score", 0.0))),
        reverse=True,
    )

    sorted_finalists = list(_one_quiz_per_board(sorted_finalists, user_msg))

    default_preset_by_slug = {slug: preset for slug, preset in AMBIENT_ACCENT_POOL}

    def _make_entry(
        fin: dict[str, Any],
        pcat: str,
        note: str | None = None,
        role: str = "topic",
        rank_score: float | None = None,
    ) -> dict[str, Any]:
        raw = float(fin.get("stage3Raw", 0.0))
        entry: dict[str, Any] = {
            "role": role,
            "slug": fin["slug"],
            "coverage": list(fin.get("coverage") or []),
            "primaryCoverage": pcat,
            "score": round(float(fin.get("stage3Score", raw / 4.0)), 3),
            "scoreRaw": round(raw, 3),
            "dataKeys": fin.get("dataKeys") or [],
            "_rankScore": float(rank_score if rank_score is not None else raw),
        }
        if fin.get("view"):
            entry["view"] = fin["view"]
        if fin.get("presetData") is not None and (fin.get("presetData") or fin["slug"] in MCP_READONLY_VIEWS):
            entry["presetData"] = dict(fin["presetData"])
        if note:
            entry["note"] = note
        return entry

    selected_for_repeat: list[tuple[dict[str, Any], str, int]] = []

    # Phase 1: pick distinct relevant tiles first so repeated instances can never
    # crowd out another distinct candidate (e.g. answer summary vs repeated plan tile).
    for fin in sorted_finalists:
        if len(expanded_slots) >= tile_max:
            break
        cats = [c for c in (fin.get("coverage") or []) if c in active_coverage]
        if fin.get("coverage") and not cats:
            continue
        raw = float(fin.get("stage3Raw", 0.0))
        if raw < FINAL_RAW_SCORE_MIN:
            continue
        if not fin.get("coverage") and raw < FINAL_UNMAPPED_RAW_MIN:
            continue
        pcat = _primary_coverage(fin)
        cap = int(COVERAGE_TILE_CAPS.get(pcat, 2))
        if cat_counts.get(pcat, 0) >= cap:
            continue
        if fin["slug"].startswith("mcp-") and slug_counts.get(fin["slug"], 0) >= max_views_per_mcp:
            continue
        entry = _make_entry(fin, pcat)
        expanded_slots.append(entry)
        cat_counts[pcat] = cat_counts.get(pcat, 0) + 1
        slug_counts[fin["slug"]] = slug_counts.get(fin["slug"], 0) + 1
        covered_categories.update(cats)
        try:
            declared = max(1, min(4, int(fin.get("count") or 1)))
        except Exception:
            declared = 1
        if fin["slug"] in REPEATABLE_SLUGS and declared > 1:
            selected_for_repeat.append((fin, pcat, declared))

    # Phase 2: expand explicitly requested repeat counts only after distinct tiles.
    for fin, pcat, declared in selected_for_repeat:
        if len(expanded_slots) >= tile_max:
            break
        cap = int(COVERAGE_TILE_CAPS.get(pcat, 2))
        extra = min(declared - 1, cap - cat_counts.get(pcat, 0), tile_max - len(expanded_slots))
        for extra_idx in range(extra):
            if extra_idx == 0 and fin["slug"] == "auto-llm-tile":
                # One detailed AI plan tile is enough; never duplicate a generated itinerary.
                break
            if cat_counts.get(pcat, 0) >= cap or len(expanded_slots) >= tile_max:
                break
            note = f"Distinct item #{extra_idx + 2} of {declared} for {fin['slug']}"
            expanded_slots.append(_make_entry(fin, pcat, note=note))
            cat_counts[pcat] = cat_counts.get(pcat, 0) + 1
            slug_counts[fin["slug"]] = slug_counts.get(fin["slug"], 0) + 1

    # Build a full ranked pool up to tileCountMax. A random target N in the
    # configured min..max range is chosen below and the top N are returned;
    # remaining slots are filled with next-best candidates while preserving
    # strict relevance ranking from best to worst.
    selected_keys: set[tuple[str, str]] = {
        (s["slug"], s.get("view", "")) for s in expanded_slots
    }
    if len(expanded_slots) < tile_max:
        for fin in sorted_finalists:
            if len(expanded_slots) >= tile_max:
                break
            key = (fin["slug"], fin.get("view", ""))
            if key in selected_keys:
                continue
            pcat = _primary_coverage(fin)
            entry = _make_entry(fin, pcat, role="fill")
            expanded_slots.append(entry)
            selected_keys.add(key)
            covered_categories.update(fin.get("coverage") or [])

    if len(expanded_slots) < tile_max:
        selected_slugs = {s["slug"] for s in expanded_slots}
        fallback_pool: list[tuple[float, str]] = []
        for prob, slug in ranked_tile_probs:
            if slug == "flashcard-study-deck" and selected_slugs.intersection(QUIZ_TILES):
                continue
            if slug in selected_slugs or slug in QUIZ_TILES or slug not in tile_by_slug or slug.startswith("thinking-"):
                continue
            if slug in {"auto-firecrawl-tile", "auto-webshot-tile", "auto-qr-tile", "custom-video-player"} and not has_url_or_web:
                continue
            cats = _coverage_for_tile(slug)
            cov_best = max((coverage_scores.get(c, 0.0) for c in cats if c in active_coverage), default=0.0)
            est = min(1.6, 4.0 * float(prob) + 0.25 * cov_best)
            fallback_pool.append((est, slug))
        fallback_pool.sort(key=lambda x: x[0], reverse=True)
        for est, slug in fallback_pool:
            if len(expanded_slots) >= tile_max:
                break
            if slug in selected_slugs:
                continue
            cats = _coverage_for_tile(slug)
            pcat = (
                max(
                    [c for c in cats if c in active_coverage] or ["unmapped"],
                    key=lambda c: (coverage_scores.get(c, 0.0), -(cats.index(c) if c in cats else 0)),
                )
            )
            tmeta = tile_by_slug[slug]
            expanded_slots.append({
                "role": "fill",
                "slug": slug,
                "coverage": cats,
                "primaryCoverage": pcat,
                "score": round(est / 4.0, 3),
                "scoreRaw": round(est, 3),
                "dataKeys": tmeta.get("dataKeys") or [],
                "presetData": dict(default_preset_by_slug.get(slug, {})),
                "_rankScore": est,
            })
            selected_slugs.add(slug)
            covered_categories.update(cats)

    if len(expanded_slots) < tile_max:
        # Last-resort fill if the catalog has fewer distinct tiles than tile_max.
        base_entries = list(expanded_slots)
        extra_round = 2
        while len(expanded_slots) < tile_max and base_entries:
            progressed = False
            for base in base_entries:
                if len(expanded_slots) >= tile_max:
                    break
                entry = dict(base)
                entry["role"] = "fill"
                entry["note"] = f"Additional instance #{extra_round} for {base['slug']}"
                entry["_rankScore"] = 0.0
                entry["scoreRaw"] = 0.0
                entry["score"] = 0.0
                expanded_slots.append(entry)
                progressed = True
            if not progressed:
                break
            extra_round += 1

    if not expanded_slots:
        slug = "hermes-answer-tile" if "hermes-answer-tile" in tile_by_slug else next(iter(tile_by_slug), "hermes-answer-tile")
        tmeta = tile_by_slug.get(slug) or {}
        expanded_slots.append({
            "role": "fill",
            "slug": slug,
            "coverage": ["direct_answer"],
            "primaryCoverage": "direct_answer",
            "score": 0.0,
            "scoreRaw": 0.0,
            "dataKeys": tmeta.get("dataKeys") or ["title", "summary", "bullets"],
            "presetData": {},
            "_rankScore": 0.0,
        })

    # Fill any final gaps if the catalog itself was smaller than tile_max.
    while len(expanded_slots) < tile_max:
        seed = expanded_slots[-1] if expanded_slots else {"slug": "hermes-answer-tile", "coverage": [], "dataKeys": [], "score": 0.0, "scoreRaw": 0.0}
        expanded_slots.append({
            "role": "fill",
            "slug": seed.get("slug", "hermes-answer-tile"),
            "coverage": list(seed.get("coverage") or []),
            "primaryCoverage": seed.get("primaryCoverage", "unmapped"),
            "score": 0.0,
            "scoreRaw": 0.0,
            "dataKeys": seed.get("dataKeys") or [],
            "presetData": {},
            "note": "Additional fill instance",
            "_rankScore": 0.0,
        })

    expanded_slots = expanded_slots[:tile_max]
    expanded_slots.sort(key=lambda s: float(s.get("_rankScore", s.get("scoreRaw", 0.0))), reverse=True)

    layout_max = _layout_count_limit(expanded_slots, tile_min)
    n_slots = random.SystemRandom().randint(tile_min, layout_max)
    expanded_slots = _quiz_surround(expanded_slots[:n_slots], tile_by_slug)

    # Assign importance-weighted hole-free 6x4 spans from JEV's final ranking scores:
    # super-important top tile(s) get noticeably larger spans and the remaining tiles
    # pack cleanly around them in strict relevance order (t1 = most relevant .. tN).
    spans_desc, imp_weights, target_cells = _solve_importance_mosaic_6x4(expanded_slots)
    mosaic_slots: list[dict[str, Any]] = []
    for idx, (slot_data, (cs, rs), imp_w, tgt_c) in enumerate(
        zip(expanded_slots, spans_desc, imp_weights, target_cells), 1
    ):
        slot_data.pop("_rankScore", None)
        slot_data["colSpan"] = cs
        slot_data["rowSpan"] = rs
        slot_data["areaCells"] = cs * rs
        slot_data["importanceWeight"] = round(imp_w, 3)
        slot_data["targetCells"] = round(tgt_c, 2)
        slot_data["slot"] = f"t{idx}"
        slot_data["relevanceRank"] = idx
        mosaic_slots.append(slot_data)

    covered_categories = set()
    for slot in mosaic_slots:
        covered_categories.update(slot.get("coverage") or [])
    uncovered_coverage = [
        {"category": cat, "priority": round(coverage_scores.get(cat, 0.0), 3)}
        for cat in sorted(active_coverage, key=lambda c: coverage_scores.get(c, 0.0), reverse=True)
        if cat not in covered_categories
    ]

    selected_keys = {(s["slug"], s.get("view", "")) for s in expanded_slots}
    final_coverage_counts: dict[str, int] = {}
    for slot in mosaic_slots:
        pcat = str(slot.get("primaryCoverage") or "unmapped")
        final_coverage_counts[pcat] = final_coverage_counts.get(pcat, 0) + 1
    result_plan = {
        "model": model,
        "pipeline": "3-stage-intent-coverage",
        "cacheHit": False,
        "catalogFingerprint": catalog_fp[:12],
        "palette": palette,
        "primaryIntent": primary_intent,
        "coverageScores": {c: round(coverage_scores.get(c, 0.0), 3) for c in COVERAGE_CATEGORIES},
        "activeCoverage": {
            c: round(coverage_scores.get(c, 0.0), 3)
            for c in sorted(active_coverage, key=lambda c: coverage_scores.get(c, 0.0), reverse=True)
        },
        "essentialCoverage": sorted(essential_coverage, key=lambda c: coverage_scores.get(c, 0.0), reverse=True),
        "uncoveredCoverage": uncovered_coverage,
        "coverageCounts": final_coverage_counts,
        "tileSelectionMode": "random-in-range-top-n-ranked",
        "layoutStrategy": "importance-weighted-6x4",
        "selectedTileCount": n_slots,
        "tileCountChoice": {
            "min": tile_min,
            "max": tile_max,
            "chosen": n_slots,
            "layoutMax": layout_max,
            "source": "random",
        },
        "voiceProfile": briefing.get("voiceProfile") or "",
        "directorPrompt": briefing.get("directorPrompt") or "",
        "tileCountRange": {"min": tile_min, "max": tile_max},
        "actualTileCount": len(mosaic_slots),
        "catalogCount": len(enabled_tiles),
        "stage1Ms": s1_ms,
        "stage2Ms": s2_ms,
        "stage3Ms": s3_ms,
        "totalMs": int((time.time() - t_start) * 1000),
        "grid": {"columns": 6, "rows": 4, "gap": 8, "padding": 0},
        "mosaicSlots": mosaic_slots,
        "stage1Top10": [{"slug": s, "score": round(p, 3)} for p, s in ranked_tile_probs[:10]],
        "stage2McpViews": mcp_stage2_summary,
        "stage3Tournament": [
            {
                "id": f["id"],
                "slug": f["slug"],
                "coverage": f.get("coverage") or [],
                "stage1": f.get("stage1Score"),
                "stage2": f.get("stage2Score"),
                "stage3Raw": f.get("stage3Raw"),
                "stage3Score": f.get("stage3Score"),
                "selected": (f["slug"], f.get("view", "")) in selected_keys,
            }
            for f in sorted_finalists[:20]
        ],
        "tiles": sorted_finalists[:12],
    }
    if use_cache:
        _store_cached_plan(cache_key, result_plan)
    return result_plan
def main() -> None:
    parser = argparse.ArgumentParser(description="Run 3-stage hierarchical JEV tile & MCP view router.")
    parser.add_argument("--user", required=True, help="User prompt text")
    parser.add_argument("--reply", default="", help="Assistant reply text")
    parser.add_argument("--tools", default="", help="Optional tool notes")
    parser.add_argument("--model", default=DEFAULT_JEV_MODEL, help="JEV model ID (default: jev-1.16)")
    parser.add_argument("--no-cache", action="store_true", help="Bypass the JEV plan cache")
    args = parser.parse_args()
    plan = route_tiles(args.user, args.reply, args.tools, model=args.model, use_cache=not args.no_cache)
    print(json.dumps(plan, indent=2))


if __name__ == "__main__":
    main()
