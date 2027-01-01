"""Hermes Display Director plugin.

After a completed interactive voice turn (unless the main turn already called a
``mcp__hermes_display__*`` tool or was an internal background review), spawns an
asynchronous background Hermes sub-thread. That thread queries
``get_dashboard_briefing`` for the live list of currently ENABLED tiles, the
user's global custom prompt adjunct, and the active voice user profile, then
freely composes a hole-free edge-to-edge Windows Live Tiles wall and exits
silently without ever speaking on Echo or sending push notifications.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import subprocess
import threading
import time
import urllib.request
from collections import OrderedDict
from typing import Any

logger = logging.getLogger(__name__)

_ENV_GUARD = "HERMES_DISPLAY_DIRECTOR"
_USE_JEV_ROUTER = os.environ.get("HERMES_DISPLAY_USE_JEV", "1").strip().lower() not in {"0", "false", "no", "off"}
_LOCK = threading.Lock()
_TURN_TOOLS: "OrderedDict[str, list[dict[str, str]]]" = OrderedDict()
_HANDLED_TURNS: "OrderedDict[str, float]" = OrderedDict()
_RECENT_PROMPTS: "OrderedDict[str, float]" = OrderedDict()
_MAX_TRACKED = 64
_DEDUP_WINDOW_SECONDS = 90.0
_ACTIVE_PROC_LOCK = threading.Lock()
_ACTIVE_PROC: subprocess.Popen | None = None


def _trim(d: OrderedDict) -> None:
    while len(d) > _MAX_TRACKED:
        d.popitem(last=False)


def _on_post_tool_call(**kwargs: Any) -> None:
    if os.environ.get(_ENV_GUARD) == "1":
        return
    turn_id = str(kwargs.get("turn_id") or kwargs.get("session_id") or "default")
    tool_name = str(kwargs.get("tool_name") or kwargs.get("name") or "")
    result = kwargs.get("result")
    snippet = str(result or "")[:500]
    with _LOCK:
        bucket = _TURN_TOOLS.setdefault(turn_id, [])
        bucket.append({"tool": tool_name, "snippet": snippet})
        _trim(_TURN_TOOLS)


def _already_touched_display(turn_id: str, history: list[Any]) -> bool:
    with _LOCK:
        tools = _TURN_TOOLS.get(turn_id, [])
        if any("hermes_display" in (t.get("tool") or "") for t in tools):
            return True

    for msg in reversed(history or []):
        if not isinstance(msg, dict):
            continue
        if msg.get("role") == "user":
            break
        tname = str(msg.get("tool_name") or msg.get("name") or "")
        if "hermes_display" in tname:
            return True
        for tc in msg.get("tool_calls") or []:
            fn = (tc.get("function") or {}).get("name", "") if isinstance(tc, dict) else ""
            if "hermes_display" in str(fn):
                return True
    return False


def _extract_turn_context(turn_id: str, history: list[Any]) -> str:
    snippets: list[str] = []
    with _LOCK:
        for item in _TURN_TOOLS.get(turn_id, [])[-4:]:
            t = item.get("tool") or ""
            s = (item.get("snippet") or "").strip()
            if t and t != "tool_describe":
                snippets.append(f"- {t}: {s[:350]}")

    if not snippets and history:
        for msg in reversed(history):
            if not isinstance(msg, dict):
                continue
            if msg.get("role") == "user":
                break
            if msg.get("role") == "tool":
                t = str(msg.get("tool_name") or msg.get("name") or "tool")
                if t == "tool_describe":
                    continue
                c = str(msg.get("content") or "")[:350].replace("\n", " ")
                snippets.append(f"- {t}: {c}")
    return "\n".join(snippets[-4:])


def _is_internal_turn(user_msg: str, kwargs: dict[str, Any]) -> bool:
    origin = str(kwargs.get("origin") or "").lower()
    if origin in {"background_review", "skill_review", "memory_review", "cron"}:
        return True
    low = user_msg.lstrip().lower()
    if low.startswith("review the conversation above"):
        return True
    if low.startswith("[silent tv dashboard query") or low.startswith("[silent tv tile load error") or low.startswith("[display director"):
        return True
    return False


def _build_jev_director_prompt(
    user_msg: str,
    assistant_reply: str,
    tool_notes: str,
    plan: dict[str, Any],
) -> str:
    mosaic = plan.get("mosaicSlots") or plan.get("tiles") or []
    grid = plan.get("grid") or {"columns": 6, "rows": 4, "gap": 8, "padding": 0}
    tiles_json = json.dumps(mosaic, indent=2)
    palette = plan.get("palette") or "metro"
    director_prompt = plan.get("directorPrompt") or ""
    voice_profile = plan.get("voiceProfile") or ""
    extra_prefs = ""
    if voice_profile:
        extra_prefs += f"\n- Active user profile: `{voice_profile}`"
    if director_prompt:
        extra_prefs += f"\n- User global dashboard prompt: {director_prompt}"

    return f"""[DISPLAY DIRECTOR BACKGROUND THREAD — JEV-ROUTED 6x4 LIVE TILES MOSAIC]
JEV (`{plan.get('model', 'jev-1.16')}`) has ALREADY evaluated all {plan.get('catalogCount', 0)} enabled tiles in {plan.get('totalMs', 0)}ms and pre-packed a rich, hole-free `{grid['columns']}x{grid['rows']}` Windows Live Tiles Start-Screen mosaic ({len(mosaic)} mixed-size tiles: heroes, medium cards, and small accent tiles like clock/weather/pixel pets!).
Your ONLY job is to fill in the concrete `data` parameters for EVERY slot in `mosaicSlots` below (keeping their exact `slot`, `slug`, `colSpan`, `rowSpan`) and execute ONE `mcp__hermes_display__set_panel` call (with `columns: {grid['columns']}, rows: {grid['rows']}, gap: 8, padding: 0`) plus `set_theme({{ palette: "{palette}" }})`, then exit silently!

STRICT RULES:
1. NEVER speak to the user, NEVER call Echo/Home Assistant/notify tools, NEVER run shell `curl`, NEVER call `show_html`, and NEVER call `capture_display_screenshot`!
2. DO NOT call `get_dashboard_briefing` — JEV already selected enabled tiles and pre-packed the exact `{grid['columns']}x{grid['rows']}` layout!
3. Include ALL {len(mosaic)} slots with their exact `colSpan` and `rowSpan` so the `{grid['columns']}x{grid['rows']}` grid fills 100% of all 24 cells with mixed hero + medium + small Live Tiles!
4. NEVER pass `flipBack`, `tileColor`, or outer `title` on `slug` HTML tiles. For `auto-*` tiles pass ONLY their input key (`query`, `name`, `location`, `topic`, `mode`, `prompt`, `url`, etc.). If `presetData` is given on a slot, pass it directly as `data` (extending only if needed).{extra_prefs}

JEV 6x4 MOSAIC PLAN:
- Recommended palette: `{palette}`
- Grid: `columns: {grid['columns']}, rows: {grid['rows']}, gap: 8, padding: 0`
- Pre-packed slots (`mosaicSlots`):
```json
{tiles_json}
```

CONVERSATION CONTEXT:
User said:
{user_msg[:1200]}

Assistant replied:
{assistant_reply[:1600]}

Tool snippets from this turn:
{tool_notes or "(none)"}

Batch `tool_describe` for `mcp__hermes_display__set_panel`, `mcp__hermes_display__update_panel_slot`, and `mcp__hermes_display__set_theme`, execute them in ONE step using the JEV 6x4 mosaic above. If `set_panel` returns any `slotErrors` or validation errors, immediately fix/swap that slot with `update_panel_slot` before replying "done".
"""


def _build_director_prompt(user_msg: str, assistant_reply: str, tool_notes: str) -> str:
    return f"""[DISPLAY DIRECTOR BACKGROUND THREAD — SILENT VISUAL WALL]
You are an ephemeral background Display Director spawned automatically after a spoken reply.
Your ONLY job is to update the shared TV dashboard (`mcp__hermes_display__*`) with a visually rich, hole-free Windows Live Tiles wall inspired by the conversation, then exit silently.

STRICT SAFETY RULES:
1. NEVER speak to the user, NEVER call any Home Assistant / Echo / broadcast / announce / mobile notification tool, and NEVER run shell `curl` commands. ONLY use `mcp__hermes_display__*` tools!
2. NEVER call `capture_display_screenshot`! Taking screenshots wastes tokens — trust `set_panel`'s return value and exit immediately after calling `set_panel`.
3. NEVER display fake/invented metrics, fake songs, or disabled tiles.
4. NEVER call `show_html` or giant single-tile full-screen custom animations! Always compose a clean, simple multi-tile Windows Live Tiles mosaic via `set_panel`.

3-STEP DYNAMIC WORKFLOW:
- **Step 1**: Batch `tool_describe` in ONE call for:
  `mcp__hermes_display__get_dashboard_briefing`, `mcp__hermes_display__set_panel`, `mcp__hermes_display__set_theme`
- **Step 2**: Call `mcp__hermes_display__get_dashboard_briefing()` FIRST!
  It returns:
  - The exact list of **currently ENABLED tiles** (built-in + bot-made) and what each tile is suitable for + its input keys. ONLY use slugs present in `enabledTiles`!
  - The user's global **`directorPrompt`** (honor any style/content instructions in it!).
  - The active **`voiceProfile`** (tailor your visual choices to that person!).
- **Step 3**: Freely and creatively compose ONE `mcp__hermes_display__set_panel` call!
  - Understand what each enabled tile is good for and dynamically pick ANY combination that best illuminates the topic — you can mix varied visual/data tiles OR repeat any slug multiple times with distinct `slot` names and per-slot `data`.
  - For `auto-*` tiles, pass ONLY their single input key (the server fetches photos, GIFs, videos, NASA space shots, Firecrawl website summaries, Playwright webshots, DeepSeek Flash text queries, Jeopardy clues, Reddit posts, maps, weather, movies, YouTube, Wikipedia, etc. asynchronously with a loading spinner).
  - For `mcp-*` tiles (Beszel machine stats, qBittorrent, Jellyfin, Audiobookshelf, Navidrome, Docker, router, smart plugs, Music Assistant, vectors), pass `{{}}` (or `{{ host: "<hostname>" }}` for Beszel).
  - For custom inline vector drawings/diagrams on the fly, use `live-svg-canvas` if enabled.
  - For custom retro pixel art or multi-frame pixel animations on the fly, use `live-pixel-canvas` (`{{ pixels|frames, palette?, fps?, bg?, artTitle? }}`) if enabled!
  - Use a balanced, airy, hole-free grid (`2x2`, `3x2`, `4x2`, or `6x4` mosaic with `padding: 0, gap: 8`) with **4 to 8 tiles** so every tile stays tall and readable on a 16:9 TV (NEVER stack 10–12 tiles into skinny 6x8 or 6x12 strips!). Make sure tile areas cover 100% of cells with ZERO empty gaps.
  - Optionally call `mcp__hermes_display__set_theme({{ palette?, mode?, colorFilter? }})` when the mood calls for a palette (`metro`, `obsidian`, `nordic`, `sunset`, `forest`, `cyber`, `pastel`, `monochrome`, `ocean`, `amber`, `rose`) or color profile (`none`, `warm-amber`, `sepia`, `night-red`, `nordic-cool`, `cyber-vivid`, `muted-matte`, `high-contrast`, `grayscale`, `invert`, `grayscale-invert`, `phosphor-green`). Individual TVs with local overrides always keep their own override.
  - NEVER pass `flipBack`, `tileColor`, or outer `title` on `slug` HTML Live Tiles (only on plain text `card` tiles). Strip profanity from on-screen text.

CONVERSATION CONTEXT:
User said:
{user_msg[:1200]}

Assistant replied:
{assistant_reply[:1600]}

Tool snippets from this turn:
{tool_notes or "(none)"}

Call `get_dashboard_briefing`, compose ONE creative hole-free `set_panel` from enabled tiles, and reply "done".
"""


def _spawn_director(prompt: str) -> None:
    global _ACTIVE_PROC
    try:
        hermes_home = os.environ.get("HERMES_HOME") or "/opt/data/profiles/voice"
        log_dir = os.path.join(hermes_home, "logs")
        os.makedirs(log_dir, exist_ok=True)
        log_path = os.path.join(log_dir, "display-director.log")

        env = os.environ.copy()
        env[_ENV_GUARD] = "1"
        env["HERMES_HOME"] = hermes_home

        with _ACTIVE_PROC_LOCK:
            if _ACTIVE_PROC is not None and _ACTIVE_PROC.poll() is None:
                try:
                    _ACTIVE_PROC.terminate()
                except Exception:
                    pass

            log_fh = open(log_path, "a", encoding="utf-8")
            log_fh.write(f"\n--- [{time.strftime('%Y-%m-%d %H:%M:%S')}] spawning display director ---\n")
            log_fh.flush()

            proc = subprocess.Popen(
                [
                    "hermes",
                    "chat",
                    "--oneshot",
                    "-Q",
                    "--max-turns",
                    "10",
                    "--run-budget",
                    "95",
                    "--ignore-rules",
                    "--query-file",
                    "-",
                ],
                stdin=subprocess.PIPE,
                stdout=log_fh,
                stderr=log_fh,
                env=env,
                text=True,
                start_new_session=True,
            )
            _ACTIVE_PROC = proc

        try:
            assert proc.stdin is not None
            proc.stdin.write(prompt)
            proc.stdin.close()
        except Exception as exc:
            logger.warning("[display-director] failed writing prompt: %s", exc)
    except Exception as exc:
        logger.warning("[display-director] failed to spawn background thread: %s", exc)


def _discover_display_health_urls() -> list[str]:
    urls: list[str] = []
    env_url = os.environ.get("HERMES_DISPLAY_HEALTH_URL", "").strip()
    if env_url:
        urls.append(env_url)

    # Derive /health automatically from hermes-display MCP server URL in config.yaml
    hermes_home = os.environ.get("HERMES_HOME") or "/opt/data"
    for cfg_path in (
        os.path.join(hermes_home, "config.yaml"),
        "/opt/data/config.yaml",
        "/opt/data/profiles/voice/config.yaml",
    ):
        try:
            with open(cfg_path, "r", encoding="utf-8", errors="ignore") as fh:
                lines = fh.readlines()
            in_display = False
            for line in lines:
                stripped = line.strip()
                if stripped.startswith("hermes-display:") or stripped.startswith("hermes_display:"):
                    in_display = True
                    continue
                if in_display:
                    if stripped.startswith("url:"):
                        raw = stripped.split(":", 1)[1].strip().strip('"').strip("'")
                        if raw:
                            base = raw[:-4] if raw.endswith("/mcp") else raw.rstrip("/")
                            h_url = base + "/health"
                            if h_url not in urls:
                                urls.append(h_url)
                        break
                    if stripped and not stripped.startswith("#") and not line.startswith((" ", "\t")):
                        in_display = False
        except Exception:
            continue

    for fallback in ("http://127.0.0.1:8460/health", "http://host.docker.internal:8460/health"):
        if fallback not in urls:
            urls.append(fallback)
    return urls


def _has_connected_clients() -> bool:
    """Check Hermes Display /health for active WebSocket viewers before spending LLM tokens."""
    for url in _discover_display_health_urls():
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "hermes-display-director/1.0"})
            with urllib.request.urlopen(req, timeout=2.5) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                if "connectedClients" in data:
                    return int(data.get("connectedClients") or 0) > 0
                return True
        except Exception:
            continue
    # If the health endpoint couldn't be reached at all, skip wasting tokens
    return False


def _on_post_llm_call(**kwargs: Any) -> None:
    if os.environ.get(_ENV_GUARD) == "1":
        return

    user_message = str(kwargs.get("user_message") or "").strip()
    assistant_response = str(kwargs.get("assistant_response") or "").strip()
    history = kwargs.get("conversation_history") or []

    if not user_message or not assistant_response:
        return
    if _is_internal_turn(user_message, kwargs):
        return
    if not _has_connected_clients():
        logger.info("[display-director] skipping turn (0 connected TV/browser clients)")
        return

    turn_id = str(kwargs.get("turn_id") or "")
    session_id = str(kwargs.get("session_id") or "")
    key = turn_id or f"{session_id}:{hashlib.sha1(user_message.encode('utf-8', 'ignore')).hexdigest()[:12]}"
    msg_sig = f"{session_id}:{hashlib.sha1(user_message[:200].encode('utf-8', 'ignore')).hexdigest()[:12]}"
    now = time.time()

    with _LOCK:
        if key in _HANDLED_TURNS:
            return
        prev_ts = _RECENT_PROMPTS.get(msg_sig)
        if prev_ts and (now - prev_ts) < _DEDUP_WINDOW_SECONDS:
            return
        _HANDLED_TURNS[key] = now
        _RECENT_PROMPTS[msg_sig] = now
        _trim(_HANDLED_TURNS)
        _trim(_RECENT_PROMPTS)

    if _already_touched_display(turn_id or session_id, history):
        logger.info("[display-director] skipping turn %s (main turn already updated display)", key)
        return

    tool_notes = _extract_turn_context(turn_id or session_id, history)
    prompt = None
    if _USE_JEV_ROUTER:
        try:
            import importlib.util

            router_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jev_router.py")
            spec = importlib.util.spec_from_file_location("hermes_display_jev_router", router_path)
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                plan = mod.route_tiles(user_message, assistant_response, tool_notes)
                if plan.get("tiles"):
                    logger.info(
                        "[display-director] JEV routed %d/%d tiles in %dms (palette=%s): %s",
                        len(plan["tiles"]),
                        plan.get("catalogCount", 0),
                        plan.get("totalMs", 0),
                        plan.get("palette"),
                        [(t["slug"], t["score"], t.get("count", 1)) for t in plan["tiles"]],
                    )
                    prompt = _build_jev_director_prompt(user_message, assistant_response, tool_notes, plan)
        except Exception as exc:
            logger.warning("[display-director] JEV router fallback to full briefing: %s", exc)

    if not prompt:
        prompt = _build_director_prompt(user_message, assistant_response, tool_notes)
    _spawn_director(prompt)


def register(ctx) -> None:
    ctx.register_hook("post_tool_call", _on_post_tool_call)
    ctx.register_hook("post_llm_call", _on_post_llm_call)
