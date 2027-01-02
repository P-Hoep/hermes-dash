import { qrLink } from './qr.js';
import { loadingCopy } from './loading-labels.js';
import crypto from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { config } from './config.js';
import { validateSafeRemoteUrl } from './security.js';
import { probeEmbeddability, renderWebpageSnapshot } from './webpage.js';
import { stockSymbol } from './quotes.js';
import { geocodeAddress, getConfiguredMediaProviders, resolveSmartArtifactData, searchAndCacheMedia } from './resolvers.js';

const ELEMENT_TYPES = [
  'markdown',
  'text',
  'headline',
  'card',
  'list',
  'ticker',
  'image',
  'svg',
  'gif',
  'video',
  'audio',
  'stream',
  'camera',
  'clock',
  'countdown',
  'progress',
  'chart',
  'table',
  'diagram',
  'map',
  'webpage',
  'html',
];

const layoutSlotSchema = z
  .object({
    colSpan: z.number().int().min(1).max(12).optional(),
    rowSpan: z.number().int().min(1).max(12).optional(),
    x: z.number().min(0).max(100).optional().describe('Freeform left position in percent (0-100)'),
    y: z.number().min(0).max(100).optional().describe('Freeform top position in percent (0-100)'),
    width: z.number().min(1).max(100).optional().describe('Freeform width in percent (1-100)'),
    height: z.number().min(1).max(100).optional().describe('Freeform height in percent (1-100)'),
    align: z.enum(['left', 'center', 'right']).optional(),
  })
  .passthrough()
  .optional();

const styleSchema = z
  .object({
    background: z.string().optional(),
    color: z.string().optional(),
    accentColor: z.string().optional(),
    fontSize: z.union([z.string(), z.number()]).optional(),
    fontFamily: z.string().optional(),
    borderRadius: z.number().min(0).max(64).optional(),
    borderColor: z.string().optional(),
    opacity: z.number().min(0).max(1).optional(),
    padding: z.number().min(0).max(120).optional(),
    textAlign: z.enum(['left', 'center', 'right']).optional(),
    objectFit: z.enum(['contain', 'cover', 'fill']).optional(),
  })
  .passthrough()
  .optional();

const elementInputSchema = z.object({
  id: z.string().optional().describe('Optional element ID (auto-generated if omitted)'),
  type: z.enum(ELEMENT_TYPES).describe('Visual element type'),
  title: z.string().optional().describe('Optional heading or card title'),
  subtitle: z.string().optional().describe('Optional subtitle or metadata label'),
  content: z
    .any()
    .optional()
    .describe(
      'Primary payload: markdown/text string, list items array, chart dataset, table {headers, rows}, card {value, delta, body, icon}, countdown {targetIso|seconds}, progress {value, max, variant}, diagram {nodes, edges}|svg, html string, etc.'
    ),
  url: z.string().optional().describe('Media/image/video/audio/stream/webpage URL or /assets/<id>'),
  dataKey: z.string().optional().describe('Key in live publish_data store bound to this element'),
  props: z
    .record(z.any())
    .optional()
    .describe('Element-specific behavior options (autoplay, loop, muted, chartType, speed, etc.)'),
  layout: layoutSlotSchema,
  style: styleSchema,
  animation: z
    .enum([
      'none',
      'fade-in',
      'slide-up',
      'slide-left',
      'slide-right',
      'zoom-in',
      'pop',
      'bounce-in',
      'flip-in',
      'float',
      'pulse',
      'sway',
    ])
    .optional(),
  zIndex: z.number().int().min(0).max(1000).optional(),
  overlay: z.boolean().optional().describe('Float this element above the main scene grid'),
  durationSeconds: z
    .number()
    .positive()
    .optional()
    .describe('Auto-remove this element after N seconds'),
});

const backgroundSchema = z
  .union([
    z.string(),
    z
      .object({
        type: z
          .enum([
            'solid',
            'gradient',
            'image',
            'aurora',
            'starfield',
            'particles',
            'waves',
            'nebula',
            'matrix',
            'minimal',
          ])
          .optional(),
        color: z.string().optional(),
        secondaryColor: z.string().optional(),
        accentColor: z.string().optional(),
        gradient: z.string().optional(),
        imageUrl: z.string().optional(),
        opacity: z.number().min(0).max(1).optional(),
      })
      .passthrough(),
  ])
  .optional();

function okJson(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

export function createDisplayMcpServer(store, hooks = {}) {
  const server = new McpServer(
    {
      name: 'hermes-display',
      version: '1.0.0',
    },
    {
      instructions: [
        'Hermes Display controls the shared edge-to-edge Windows Live Tiles visual wall mirrored across connected TVs (Fire TV / Google TV / Android TV) and browsers.',
        '',
        '## Free-Flowing Dynamic Workflow',
        '1. **ALWAYS CHECK WHAT IS ENABLED & READ USER PROMPT FIRST**: Call `get_dashboard_briefing()` (or `search_artifacts`) to see the live list of **currently enabled** tiles (built-in + bot-made), the user\'s global custom **dashboard prompt**, and the active **voice user profile**. Disabled tiles are rejected.',
        '2. **CHOOSE FREELY & DYNAMICALLY**: Pick any creative combination of enabled tiles that fits the topic and fills the TV cleanly — repeat any slug up to 24 times with distinct `slot` names and per-slot `data`.',
        '   - For ANY `auto-*` tile (photos, GIFs, videos, NASA APOD/Mars/asteroids, Firecrawl website summaries, Playwright webshots, OpenCode Go DeepSeek Flash text queries, Jeopardy vector clues, Reddit from any subreddit, TMDB movies, YouTube, Wikipedia, maps, weather, news, sports, crypto, dictionary, books, ISS/launches, cocktails, meals, Pokémon, history, sun/moon, aurora, earthquakes, drive time), pass ONLY its single input key — the server fetches everything asynchronously with a Metro loading spinner!',
        '   - For ANY `mcp-*` tile (Beszel machine stats, qBittorrent, Jellyfin, Audiobookshelf, Navidrome, Docker, ASUS Router, Media Mover, Vector Store, Home Assistant smart plugs, Music Assistant), pass `{}` (or `{ host: "<hostname>" }` for Beszel) — server polls live every 15–60s!',
        '   - NEVER use `show_html` or build a giant single full-screen custom animation! Keep everything inside simple, clean multi-tile `set_panel` mosaics using enabled Live Tiles (including `live-pixel-canvas` for custom pixel art in a tile, `live-svg-canvas` for simple vector drawings in a tile, `auto-*`, and `mcp-*`).',
        '3. **HOLE-FREE GRID**: Use balanced grids (`2x1`, `2x2`, `3x2`, `4x2`, `6x4`). `set_panel` automatically verifies 2D bin-packing and stretches tiles to eliminate empty holes.',
        '4. **CODE & SAVE REUSABLE PARAMETERIZED TILES**: Only when NO enabled tile fits, call `get_artifact_authoring_guide()` then `save_artifact(...)` with generic parameterized `dataKeys` and empty `defaultData: {}`, then verify with `capture_display_screenshot`.',
      ].join('\n'),
    }
  );

  server.resource(
    'artifact-catalog',
    'hermes-display://catalog',
    {
      description: 'Live categorized catalog of all saved reusable artifacts with slugs, tags, descriptions, and expected dataKeys.',
      mimeType: 'application/json',
    },
    async () => {
      const all = store.searchArtifacts({ limit: 100 });
      return {
        contents: [
          {
            uri: 'hermes-display://catalog',
            mimeType: 'application/json',
            text: JSON.stringify({ count: all.length, artifacts: all }, null, 2),
          },
        ],
      };
    }
  );

  server.resource(
    'artifact-authoring-guide',
    'hermes-display://authoring-guide',
    {
      description: 'Step-by-step guide and template for coding, saving, testing, and visually iterating reusable Hermes Display artifacts.',
      mimeType: 'text/markdown',
    },
    async () => ({
      contents: [
        {
          uri: 'hermes-display://authoring-guide',
          mimeType: 'text/markdown',
          text: [
            '# Hermes Display — Windows Live Tile Artifact Authoring Guide',
            '',
            'Call `get_artifact_authoring_guide()` for the complete design spec, CSS boilerplate, auto-scroll & 3D-flip patterns, and copy-pasteable starter JSON for `save_artifact`.',
            '',
            '## Quick Rules (Match Our Existing Live Tiles Style!)',
            '- **Razor-sharp Windows Live Tile look**: `0px` corners, `100vw x 100vh`, bold vibrant Metro gradient (`--bg-dark` / `--bg-light`), NO tiny 1080p multi-panel dashboards crammed into a tile, and NO useless corner badge pills (`HD VIDEO`, `GIPHY`, `LIVE`, `API`).',
            '- **Dynamic typography (`vmin`)**: Always scale text with `clamp(minPx, Nvmin, maxPx)` AND include `@media (max-width: 260px), (max-height: 220px)` so your artifact looks crisp in 1x1 `tiny`, 2x2 `small`, 3x2 `large`, AND fullscreen slots!',
            '- **Full-tile 3D flips & peeks**: `.face` and `.face.back` (or `.peek-pane`) MUST fill `100% x 100%` edge-to-edge with zero double-padding.',
            '- **Auto-scroll overflow**: Make text regions `.mid` / `.face.back` `overflow-y: auto; scrollbar-width: none` and include the lightweight `startAutoScroll()` timer so long copy glides smoothly on TVs automatically.',
            '- **Day/Night reactive**: Read `window.HERMES_DATA.__theme?.isDark` and toggle `body.day` / `body.night`.',
            '- **Sandbox CSP**: Zero external `<script src>`, `<link>`, `@import`, or `fetch()`. Pure HTML/CSS/SVG/Canvas/JS; inject data via `window.HERMES_DATA` + `hermes:data`.',
            '- **Visual QA**: Save with `save_artifact({ ..., showNow: true })` -> inspect with `capture_display_screenshot()` -> iterate with the same `slug`!',
          ].join('\n'),
        },
      ],
    })
  );

  server.tool(
    'get_dashboard_briefing',
    'Get the live dashboard settings for building a TV wall: the exact list of currently ENABLED tile artifacts (built-in + bot-made, excluding any disabled in Settings), what each tile is suitable for and its input keys, the global custom dashboard prompt adjunct from Settings, and the active voice user profile. Always call this before composing a dashboard!',
    {},
    async () => {
      const briefing = store.getDashboardBriefing();
      return okJson({
        ok: true,
        ...briefing,
        gridRules:
          'Choose a balanced grid (e.g. 2x2, 3x2, 4x2, 6x4) whose tile areas fill 100% of grid cells with ZERO empty holes. set_panel automatically validates and stretches tiles to close any gaps.',
      });
    }
  );

  server.tool(
    'get_display_state',
    'Inspect the current shared Hermes Display scene, elements, notifications, avatar expression, live data keys, connected clients, and uploaded assets.',
    {
      includeDataValues: z
        .boolean()
        .optional()
        .describe('Include full live data values (default false returns only keys)'),
      includeAssets: z.boolean().optional().describe('Include list of uploaded assets'),
    },
    async ({ includeDataValues = false, includeAssets = false }) => {
      const summary = store.getSummaryState();
      summary.configuredMediaProviders = getConfiguredMediaProviders();
      if (!includeDataValues) {
        delete summary.data;
      }
      if (includeAssets) {
        summary.assets = store.listAssets();
      }
      return okJson(summary);
    }
  );

  server.tool(
    'show_content',
    'Quickly display a single piece of rich content (markdown, headline, card, list, ticker, image, gif, svg, video, audio, stream, camera, clock, countdown, progress, chart, table, diagram, or map) on the shared display. Supports replacing the scene or overlaying, plus optional durationSeconds auto-restore.',
    {
      type: z
        .enum([
          'markdown',
          'text',
          'headline',
          'card',
          'list',
          'ticker',
          'image',
          'svg',
          'gif',
          'video',
          'audio',
          'stream',
          'camera',
          'clock',
          'countdown',
          'progress',
          'chart',
          'table',
          'diagram',
          'map',
        ])
        .describe('Type of visual content to show'),
      title: z.string().optional().describe('Optional title or heading'),
      subtitle: z.string().optional().describe('Optional subtitle or caption'),
      content: z
        .any()
        .optional()
        .describe(
          'Main content: text/markdown string, array of items, chart data {chartType, labels, series}, table {headers, rows}, card {value, delta, body, icon}, countdown {seconds|targetIso}, progress {value, max, label, variant}, diagram {nodes, edges}|svg string, map {lat, lon, label, zoom}'
        ),
      url: z.string().optional().describe('Media URL or /assets/<id> for image/gif/video/audio/stream/camera'),
      dataKey: z.string().optional().describe('Optional live data key from publish_data'),
      props: z.record(z.any()).optional().describe('Extra element props (loop, autoplay, muted, chartType, etc.)'),
      style: styleSchema,
      background: backgroundSchema,
      animation: z
        .enum([
          'none',
          'fade-in',
          'slide-up',
          'slide-left',
          'slide-right',
          'zoom-in',
          'pop',
          'bounce-in',
          'flip-in',
          'float',
          'pulse',
          'sway',
        ])
        .optional(),
      overlay: z
        .boolean()
        .optional()
        .describe('If true, adds as a floating overlay on top of the current scene instead of replacing it'),
      durationSeconds: z
        .number()
        .positive()
        .optional()
        .describe('Automatically restore previous scene (or remove overlay) after N seconds'),
    },
    async (args) => {
      const element = {
        type: args.type,
        title: args.title,
        subtitle: args.subtitle,
        content: args.content,
        url: args.url,
        dataKey: args.dataKey,
        props: args.props || {},
        style: args.style || {},
        animation: args.animation || 'fade-in',
        overlay: Boolean(args.overlay),
        durationSeconds: args.overlay ? args.durationSeconds : undefined,
      };

      if (args.overlay) {
        const added = store.addElement(element);
        return okJson({ ok: true, mode: 'overlay', element: added });
      }

      const scene = store.setScene({
        title: args.title || args.type,
        layout: 'fullscreen',
        background: args.background,
        transition: 'fade',
        durationSeconds: args.durationSeconds,
        elements: [element],
      });
      return okJson({ ok: true, mode: 'fullscreen', sceneId: scene.id, elementId: scene.elements[0].id });
    }
  );

  server.tool(
    'find_media',
    'Search for REAL high-resolution photos or animated GIFs for any topic (animals, places, space, history, food, art, reactions, memes) using the local SearXNG image engine + Wikipedia fallback, and optionally cache top hits locally as `/assets/<id>` URLs so they load reliably on every TV without hotlink blocking!',
    {
      query: z.string().describe('What to search for (e.g. "giant pacific octopus underwater", "olympus mons mars", "excited celebration gif")'),
      kind: z.enum(['any', 'photo', 'gif']).optional().describe('any (default), photo, or gif (animated GIFs)'),
      limit: z.number().int().min(1).max(12).optional().describe('Number of results to return (default 6)'),
      cacheCount: z
        .number()
        .int()
        .min(0)
        .max(4)
        .optional()
        .describe('Download and cache the top N working images/GIFs into local /assets storage (default 2) so TVs never hit hotlink errors'),
    },
    async ({ query, kind = 'any', limit = 6, cacheCount = 2 }) => {
      const res = await searchAndCacheMedia(store, { query, kind, limit, cacheCount });
      return okJson({ ok: true, ...res });
    }
  );

  server.tool(
    'show_map',
    'Show a live OpenStreetMap location map for any street address, landmark, city, or lat/lon coordinates (automatically geocodes addresses via OpenStreetMap Nominatim). Great for answering "where is...", directions, arrivals, or showing a venue on the TV.',
    {
      address: z.string().optional().describe('Street address, venue name, or city (auto-geocoded via OpenStreetMap)'),
      lat: z.number().min(-90).max(90).optional().describe('Latitude (optional if address is provided)'),
      lon: z.number().min(-180).max(180).optional().describe('Longitude (optional if address is provided)'),
      zoom: z.number().int().min(3).max(18).optional().describe('Map zoom level 3-18 (default 15 for addresses, 12 for cities)'),
      title: z.string().optional().describe('Display title shown on the overlay card'),
      subtitle: z.string().optional().describe('Optional note (e.g. ETA, hours, distance)'),
      overlay: z.boolean().optional().describe('Float as an overlay instead of replacing the scene'),
      durationSeconds: z.number().positive().optional().describe('Auto-restore previous scene after N seconds'),
    },
    async ({ address, lat, lon, zoom, title, subtitle, overlay = false, durationSeconds }) => {
      let resolvedLat = lat;
      let resolvedLon = lon;
      let resolvedAddress = address || '';

      if ((!Number.isFinite(resolvedLat) || !Number.isFinite(resolvedLon)) && address) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
          const res = await fetch(url, {
            signal: controller.signal,
            headers: {
              'User-Agent': 'HermesDisplay/1.0',
              Accept: 'application/json',
            },
          });
          if (!res.ok) throw new Error(`OpenStreetMap geocode failed (HTTP ${res.status})`);
          const hits = await res.json();
          if (!Array.isArray(hits) || hits.length === 0) {
            throw new Error(`Could not find location "${address}" on OpenStreetMap.`);
          }
          resolvedLat = Number(hits[0].lat);
          resolvedLon = Number(hits[0].lon);
          resolvedAddress = hits[0].display_name || address;
        } finally {
          clearTimeout(timer);
        }
      }

      if (!Number.isFinite(resolvedLat) || !Number.isFinite(resolvedLon)) {
        throw new Error('Provide either an address or numeric lat and lon coordinates.');
      }

      const finalZoom = zoom ?? (address ? 15 : 13);
      const element = {
        type: 'map',
        title: title || address || 'Location Map',
        subtitle: subtitle || resolvedAddress,
        content: {
          lat: resolvedLat,
          lon: resolvedLon,
          zoom: finalZoom,
          address: resolvedAddress,
          label: title || address || 'Pinned Location',
          note: subtitle || '',
        },
        overlay,
        durationSeconds: overlay ? durationSeconds : undefined,
      };

      if (overlay) {
        const added = store.addElement(element);
        return okJson({ ok: true, mode: 'overlay', lat: resolvedLat, lon: resolvedLon, resolvedAddress, element: added });
      }
      const scene = store.setScene({
        title: title || address || 'Location Map',
        layout: 'fullscreen',
        durationSeconds,
        elements: [element],
      });
      return okJson({
        ok: true,
        mode: 'fullscreen',
        lat: resolvedLat,
        lon: resolvedLon,
        resolvedAddress,
        sceneId: scene.id,
        elementId: scene.elements[0].id,
      });
    }
  );

  server.tool(
    'show_webpage',
    'Display a live webpage or a high-resolution headless rendered snapshot. In "auto" mode, automatically checks X-Frame-Options/CSP and falls back to a rendered PNG snapshot when embedding is blocked.',
    {
      url: z.string().url().describe('HTTP or HTTPS webpage URL to display'),
      title: z.string().optional().describe('Optional display title'),
      mode: z
        .enum(['auto', 'live', 'snapshot'])
        .optional()
        .describe('auto (default): embed live if allowed, else render snapshot; live: force iframe; snapshot: always render headless screenshot'),
      width: z.number().int().min(640).max(3840).optional().describe('Snapshot viewport width (default 1920)'),
      height: z.number().int().min(360).max(2160).optional().describe('Snapshot viewport height (default 1080)'),
      waitMs: z.number().int().min(500).max(15000).optional().describe('Extra render wait time in ms for snapshot mode'),
      durationSeconds: z.number().positive().optional().describe('Auto-restore previous scene after N seconds'),
      overlay: z.boolean().optional().describe('Add as overlay instead of fullscreen scene'),
    },
    async ({ url, title, mode = 'auto', width, height, waitMs, durationSeconds, overlay = false }) => {
      await validateSafeRemoteUrl(url);
      let resolvedMode = mode;
      let probe = null;

      if (mode === 'auto') {
        probe = await probeEmbeddability(url);
        resolvedMode = probe.embeddable ? 'live' : 'snapshot';
      }

      let element;
      if (resolvedMode === 'snapshot') {
        const pngBuffer = await renderWebpageSnapshot(url, { width, height, waitMs });
        const hostSlug = new URL(url).hostname.replace(/[^a-zA-Z0-9.-]/g, '_');
        const asset = store.saveAsset({
          filename: `snapshot_${hostSlug}.png`,
          mimeType: 'image/png',
          buffer: pngBuffer,
          description: `Rendered snapshot of ${url}`,
        });
        element = {
          type: 'image',
          title: title || new URL(url).hostname,
          subtitle: `${url} (rendered snapshot)`,
          url: asset.url,
          props: { sourceUrl: url, snapshotAssetId: asset.id, fallbackReason: probe?.reason || null },
          style: { objectFit: 'contain' },
          overlay,
          durationSeconds: overlay ? durationSeconds : undefined,
        };
      } else {
        element = {
          type: 'webpage',
          title: title || new URL(url).hostname,
          subtitle: url,
          url,
          props: { allowScripts: true },
          overlay,
          durationSeconds: overlay ? durationSeconds : undefined,
        };
      }

      if (overlay) {
        const added = store.addElement(element);
        return okJson({ ok: true, resolvedMode, probe, element: added });
      }

      const scene = store.setScene({
        title: title || new URL(url).hostname,
        layout: 'fullscreen',
        durationSeconds,
        elements: [element],
      });
      return okJson({
        ok: true,
        resolvedMode,
        probe,
        sceneId: scene.id,
        elementId: scene.elements[0].id,
      });
    }
  );

  server.tool(
    'show_html',
    'DEPRECATED for normal TV boards — DO NOT use to render giant full-screen custom animations or art! Always use `set_panel` with simple Windows Live Tiles (e.g. `live-pixel-canvas` for pixel art inside a tile, `live-svg-canvas` for SVG inside a tile, `auto-*`, `mcp-*`) so the TV stays a clean multi-tile grid.',
    {
      title: z.string().optional().describe('Optional title'),
      html: z.string().describe('HTML body markup or complete HTML document'),
      css: z.string().optional().describe('Optional CSS stylesheet injected into the sandbox'),
      js: z.string().optional().describe('Optional JavaScript executed inside the sandbox'),
      dataKeys: z
        .array(z.string())
        .optional()
        .describe('Optional live data keys forwarded into the sandbox via postMessage'),
      durationSeconds: z.number().positive().optional().describe('Auto-restore previous scene after N seconds'),
      overlay: z.boolean().optional().describe('Show as floating overlay instead of replacing the scene'),
      layout: layoutSlotSchema,
    },
    async ({ title, html, css = '', js = '', dataKeys = [], durationSeconds, overlay = false, layout }) => {
      const element = {
        type: 'html',
        title: title || 'Custom Experience',
        content: { html, css, js },
        props: { dataKeys },
        layout: layout || {},
        overlay,
        durationSeconds: overlay ? durationSeconds : undefined,
      };
      if (overlay) {
        const added = store.addElement(element);
        return okJson({ ok: true, mode: 'overlay', element: added });
      }
      const scene = store.setScene({
        title: title || 'Custom Experience',
        layout: 'fullscreen',
        durationSeconds,
        elements: [element],
      });
      return okJson({ ok: true, mode: 'fullscreen', sceneId: scene.id, elementId: scene.elements[0].id });
    }
  );

  server.tool(
    'set_scene',
    'Low-level scene replacement tool. Prefer `set_panel` for Windows Live Tiles mosaics instead of single full-screen HTML scenes or custom animations.',
    {
      title: z.string().optional().describe('Optional scene title shown in header when appropriate'),
      layout: z
        .enum(['fullscreen', 'grid', 'split', 'dashboard', 'pip', 'freeform'])
        .optional()
        .describe('Scene layout mode (default: grid when multiple elements, fullscreen for single)'),
      columns: z.number().int().min(1).max(6).optional().describe('Grid columns (default 2)'),
      rows: z.number().int().min(1).max(6).optional().describe('Grid rows (default 2)'),
      gap: z.number().int().min(0).max(80).optional().describe('Grid gap in px'),
      padding: z.number().int().min(0).max(120).optional().describe('Outer padding in px'),
      theme: z.enum(['dark', 'midnight', 'light', 'neon', 'warm']).optional(),
      transition: z.enum(['none', 'fade', 'slide', 'zoom']).optional(),
      background: backgroundSchema,
      elements: z.array(elementInputSchema).min(1).describe('Visual elements composing this scene'),
      durationSeconds: z
        .number()
        .positive()
        .optional()
        .describe('Automatically restore previous scene after N seconds'),
    },
    async (args) => {
      const layout = args.layout || (args.elements.length > 1 ? 'grid' : 'fullscreen');
      const scene = store.setScene({ ...args, layout });
      return okJson({
        ok: true,
        sceneId: scene.id,
        layout: scene.layout,
        elementIds: scene.elements.map((e) => e.id),
        revision: store.state.revision,
      });
    }
  );

  server.tool(
    'add_element',
    'Add a new visual element to the current scene without reloading existing elements.',
    elementInputSchema.shape,
    async (args) => {
      const added = store.addElement(args);
      return okJson({ ok: true, element: added, revision: store.state.revision });
    }
  );

  server.tool(
    'update_element',
    'Modify an existing element in-place (content, title, subtitle, url, style, layout, props, animation, or expiration) without reloading the display.',
    {
      id: z.string().describe('ID of the element to update'),
      type: z.enum(ELEMENT_TYPES).optional(),
      title: z.string().nullable().optional(),
      subtitle: z.string().nullable().optional(),
      content: z.any().optional(),
      url: z.string().nullable().optional(),
      dataKey: z.string().nullable().optional(),
      props: z.record(z.any()).optional(),
      layout: layoutSlotSchema,
      style: styleSchema,
      animation: z
        .enum([
          'none',
          'fade-in',
          'slide-up',
          'slide-left',
          'slide-right',
          'zoom-in',
          'pop',
          'bounce-in',
          'flip-in',
          'float',
          'pulse',
          'sway',
        ])
        .optional(),
      zIndex: z.number().int().min(0).max(1000).optional(),
      overlay: z.boolean().optional(),
      durationSeconds: z.number().min(0).optional().describe('Set >0 to auto-remove after N seconds, or 0 to clear timer'),
    },
    async ({ id, ...patch }) => {
      const updated = store.updateElement(id, patch);
      return okJson({ ok: true, element: updated, revision: store.state.revision });
    }
  );

  server.tool(
    'remove_element',
    'Remove one or more elements from the current scene without reloading remaining elements.',
    {
      id: z.string().optional().describe('Single element ID to remove'),
      ids: z.array(z.string()).optional().describe('Multiple element IDs to remove'),
    },
    async ({ id, ids }) => {
      const targets = [...(id ? [id] : []), ...(ids || [])];
      const removed = [];
      for (const target of targets) {
        if (store.removeElement(target)) removed.push(target);
      }
      return okJson({ ok: true, removed, revision: store.state.revision });
    }
  );

  server.tool(
    'notify',
    'Present a temporary or persistent notification banner/toast over any scene, optionally with a synthesized sound effect or spoken TTS announcement.',
    {
      title: z.string().optional().describe('Optional short notification title'),
      message: z.string().describe('Notification body text'),
      level: z.enum(['info', 'success', 'warning', 'error', 'announcement']).optional(),
      icon: z.string().optional().describe('Optional emoji or short icon label'),
      position: z
        .enum(['top-right', 'top-center', 'bottom-center', 'bottom-right', 'center'])
        .optional(),
      durationSeconds: z.number().positive().optional().describe('Auto-dismiss after N seconds (default 8)'),
      persistent: z.boolean().optional().describe('Keep notification visible until dismissed'),
      sound: z.enum(['none', 'chime', 'pop', 'fanfare', 'alert', 'bell', 'whoosh']).optional(),
      speak: z.boolean().optional().describe('Speak the notification aloud on displays that support TTS'),
      dismissId: z.string().optional().describe('If provided, dismisses an existing notification ID instead of creating a new one'),
    },
    async (args) => {
      if (args.dismissId) {
        const dismissed = store.dismissNotification(args.dismissId);
        return okJson({ ok: true, dismissed, id: args.dismissId });
      }
      const notif = store.notify(args);
      return okJson({ ok: true, notification: notif });
    }
  );

  server.tool(
    'set_expression',
    'Display or update the animated Hermes avatar face, expressive mood, gesture, speech bubble, and live captions on the display.',
    {
      visible: z.boolean().optional().describe('Show (true) or hide (false) the avatar (default true)'),
      mood: z
        .enum([
          'neutral',
          'happy',
          'excited',
          'smug',
          'sarcastic',
          'thinking',
          'listening',
          'speaking',
          'curious',
          'sleepy',
          'surprised',
          'proud',
          'alert',
          'love',
        ])
        .optional(),
      gesture: z
        .enum(['none', 'wave', 'nod', 'bounce', 'pulse', 'wink', 'celebrate', 'tilt'])
        .optional(),
      caption: z.string().optional().describe('Subtitle/caption text shown beneath the avatar'),
      speechBubble: z.string().optional().describe('Speech bubble text next to the avatar'),
      position: z.enum(['fullscreen', 'corner', 'sidebar', 'floating']).optional(),
      scale: z.number().min(0.4).max(2.5).optional(),
      color: z.string().optional().describe('Accent glow color (hex)'),
      audioReactive: z.boolean().optional().describe('Animate reactive waveform rings'),
      durationSeconds: z
        .number()
        .positive()
        .optional()
        .describe('Automatically hide the avatar after N seconds'),
    },
    async (args) => {
      const expression = store.setExpression(args);
      return okJson({ ok: true, expression });
    }
  );

  server.tool(
    'trigger_effect',
    'Trigger an immediate visual effect overlay and/or synthesized sound effect over the current display.',
    {
      effect: z
        .enum([
          'confetti',
          'fireworks',
          'sparkles',
          'snow',
          'rain',
          'hearts',
          'pulse',
          'flash',
          'spotlight',
          'matrix_burst',
          'shake',
          'none',
        ])
        .describe('Visual effect to play'),
      intensity: z.number().min(0.2).max(3).optional().describe('Effect intensity multiplier (default 1)'),
      durationMs: z.number().int().min(300).max(15000).optional().describe('Duration in milliseconds (default 3500)'),
      color: z.string().optional().describe('Optional primary tint hex color'),
      sound: z.enum(['none', 'chime', 'pop', 'fanfare', 'alert', 'bell', 'whoosh']).optional(),
      text: z.string().optional().describe('Optional giant celebratory text flash'),
    },
    async (args) => {
      const fx = store.triggerEffect(args);
      return okJson({ ok: true, effect: fx });
    }
  );

  server.tool(
    'publish_data',
    'Publish or update live key-value/structured data bound to charts, cards, tables, progress indicators, tickers, or custom HTML elements without reloading the scene.',
    {
      key: z.string().optional().describe('Single data key to update'),
      value: z.any().optional().describe('Value for the single key'),
      entries: z.record(z.any()).optional().describe('Batch object of multiple key -> value updates'),
      merge: z.boolean().optional().describe('Shallow-merge object values with existing data at each key'),
    },
    async (args) => {
      const result = store.publishData(args);
      return okJson({ ok: true, ...result, revision: store.state.revision });
    }
  );

  server.tool(
    'upload_asset',
    'Store a reusable image, SVG, GIF, WebP, video, audio, or HTML file in persistent display storage (via base64, raw text, or fetching a safe remote URL). Returns a /assets/<id> URL usable in show_content and set_scene.',
    {
      filename: z.string().describe('Filename with extension (e.g. chart.png, art.svg, clip.mp4)'),
      mimeType: z.string().optional().describe('MIME type (e.g. image/png, image/svg+xml, video/mp4, text/html)'),
      base64: z.string().optional().describe('Base64-encoded file bytes'),
      text: z.string().optional().describe('UTF-8 text content (ideal for SVG, HTML, JSON)'),
      sourceUrl: z.string().url().optional().describe('Fetch bytes from a safe public HTTP/HTTPS URL and cache locally'),
      description: z.string().optional(),
    },
    async ({ filename, mimeType, base64, text, sourceUrl, description }) => {
      let buffer;
      let resolvedMime = mimeType;

      if (sourceUrl) {
        await validateSafeRemoteUrl(sourceUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        try {
          const res = await fetch(sourceUrl, { signal: controller.signal, redirect: 'follow' });
          if (res.url && res.url !== sourceUrl) await validateSafeRemoteUrl(res.url);
          if (!res.ok) throw new Error(`Remote fetch failed with HTTP ${res.status}`);
          const len = Number(res.headers.get('content-length') || 0);
          if (len > config.maxUploadBytes) {
            throw new Error(`Remote file exceeds max upload size (${config.maxUploadBytes} bytes).`);
          }
          const arr = new Uint8Array(await res.arrayBuffer());
          buffer = Buffer.from(arr);
          if (!resolvedMime) {
            resolvedMime = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
          }
        } finally {
          clearTimeout(timer);
        }
      } else if (typeof base64 === 'string') {
        const cleaned = base64.replace(/^data:[^;]+;base64,/, '');
        buffer = Buffer.from(cleaned, 'base64');
      } else if (typeof text === 'string') {
        buffer = Buffer.from(text, 'utf8');
        if (!resolvedMime) {
          resolvedMime = filename.endsWith('.svg')
            ? 'image/svg+xml'
            : filename.endsWith('.html')
              ? 'text/html'
              : 'text/plain';
        }
      } else {
        throw new Error('Provide one of: base64, text, or sourceUrl.');
      }

      const asset = store.saveAsset({
        filename,
        mimeType: resolvedMime || 'application/octet-stream',
        buffer,
        description,
      });
      return okJson({ ok: true, asset });
    }
  );

  server.tool(
    'list_assets',
    'List stored persistent media/HTML assets or optionally delete one by ID.',
    {
      deleteId: z.string().optional().describe('Optional asset ID to delete'),
    },
    async ({ deleteId }) => {
      if (deleteId) {
        const deleted = store.deleteAsset(deleteId);
        return okJson({ ok: true, deleted, id: deleteId });
      }
      return okJson({ ok: true, assets: store.listAssets() });
    }
  );

  server.tool(
    'restore_scene',
    'Restore the previous scene from the display history stack.',
    {
      steps: z.number().int().min(1).max(20).optional().describe('How many scenes back to restore (default 1)'),
    },
    async ({ steps = 1 }) => {
      const scene = store.restoreScene(steps);
      return okJson({
        ok: true,
        sceneId: scene.id,
        mode: scene.mode,
        elementsCount: scene.elements.length,
        historyDepth: store.state.history.length,
      });
    }
  );

  server.tool(
    'clear_display',
    'Clear the active scene and return the display to its living ambient state. Optionally customize ambient mode, title, subtitle, clock visibility, or accent color.',
    {
      ambientMode: z
        .enum(['aurora', 'starfield', 'particles', 'waves', 'nebula', 'minimal', 'blank'])
        .optional(),
      showClock: z.boolean().optional(),
      showTitle: z.boolean().optional(),
      title: z.string().optional(),
      subtitle: z.string().optional(),
      accentColor: z.string().optional(),
      keepNotifications: z.boolean().optional(),
      keepExpression: z.boolean().optional(),
    },
    async ({
      ambientMode,
      showClock,
      showTitle,
      title,
      subtitle,
      accentColor,
      keepNotifications = false,
      keepExpression = false,
    }) => {
      const ambientPatch = {};
      if (ambientMode !== undefined) ambientPatch.mode = ambientMode;
      if (showClock !== undefined) ambientPatch.showClock = showClock;
      if (showTitle !== undefined) ambientPatch.showTitle = showTitle;
      if (title !== undefined) ambientPatch.title = title;
      if (subtitle !== undefined) ambientPatch.subtitle = subtitle;
      if (accentColor !== undefined) ambientPatch.accentColor = accentColor;

      const scene = store.clearDisplay({
        ambientPatch: Object.keys(ambientPatch).length > 0 ? ambientPatch : null,
        keepNotifications,
        keepExpression,
      });
      return okJson({ ok: true, sceneId: scene.id, ambient: store.state.ambient });
    }
  );

  server.tool(
    'save_artifact',
    'Code up and save (or update an existing slug to bump version) a reusable Windows Live Tile artifact in persistent storage so any session can search and launch it via `set_panel` or `show_artifact`. IMPORTANT: Call `get_artifact_authoring_guide()` first so your artifact matches our exact Windows Live Tile aesthetic (0px sharp corners, vibrant flat gradients, vmin dynamic font sizing for 1x1 through 3x2 tiles, full-tile 3D flip/peek, smooth auto-scroll on overflow, Day/Night `__theme` support, zero useless corner pills, and honest idle states — NEVER fake placeholder data!). Runs in `<iframe sandbox="allow-scripts">` with strict CSP (NO external scripts/CSS/fonts/fetch). Set `showNow: true` then call `capture_display_screenshot` to visually inspect and refine!',
    {
      slug: z
        .string()
        .optional()
        .describe('Stable identifier slug (e.g. "weather-dashboard", "pomodoro-timer"). Saving with an existing slug updates it and bumps version.'),
      name: z.string().describe('Human-readable artifact name'),
      description: z.string().optional().describe('What this artifact shows and what data keys or parameters it expects'),
      kind: z
        .enum(['html', 'scene', 'element', 'svg'])
        .optional()
        .describe('Artifact kind (default "html")'),
      tags: z.array(z.string()).optional().describe('Searchable tags (e.g. ["weather", "widget", "dashboard"])'),
      html: z.string().optional().describe('HTML markup (for kind="html")'),
      css: z.string().optional().describe('CSS styles (for kind="html")'),
      js: z.string().optional().describe('JavaScript code (for kind="html")'),
      svg: z.string().optional().describe('SVG markup (for kind="svg")'),
      scene: z.record(z.any()).optional().describe('Scene definition object (for kind="scene")'),
      element: z.record(z.any()).optional().describe('Element definition object (for kind="element")'),
      dataKeys: z.array(z.string()).optional().describe('Live publish_data keys this artifact subscribes to'),
      defaultData: z.record(z.any()).optional().describe('Optional default data entries applied when launching the artifact'),
      showNow: z.boolean().optional().describe('If true, immediately display this artifact after saving'),
    },
    async (args) => {
      const kind = args.kind || 'html';
      const meta = store.saveArtifact({ ...args, kind });
      let displayed = null;
      if (args.showNow) {
        displayed = displayArtifactBySlug(store, meta.slug, {});
      }
      return okJson({ ok: true, artifact: meta, displayed });
    }
  );

  server.tool(
    'search_artifacts',
    'Browse or search the library of pre-built and agent-saved reusable display artifacts by text query, tags, or kind. Call with empty arguments `{}` to list the full catalog (grouped with tags, descriptions, and expected dataKeys) so you know exactly what is available before calling show_artifact or coding a new one with save_artifact.',
    {
      query: z.string().optional().describe('Free-text search across slug, name, description, and tags (omit or empty to list all)'),
      tags: z.array(z.string()).optional().describe('Filter to artifacts containing all of these tags'),
      kind: z.enum(['html', 'scene', 'element', 'svg']).optional().describe('Filter by artifact kind'),
      limit: z.number().int().min(1).max(100).optional().describe('Max results (default 50)'),
    },
    async ({ query = '', tags = [], kind, limit = 50 }) => {
      const results = store.searchArtifacts({ query, tags, kind, limit });
      const tagCounts = {};
      for (const a of store.searchArtifacts({ limit: 200 })) {
        for (const t of a.tags || []) {
          tagCounts[t] = (tagCounts[t] || 0) + 1;
        }
      }
      const enriched = results.map((a) => {
        if (a.slug.startsWith('auto-')) {
          return {
            ...a,
            autoResolvedByServer: true,
            inputRule:
              'SERVER AUTO-FETCHES EVERYTHING! Do NOT call get_artifact or curl external APIs — just pass ONLY the single search key (e.g. { name }, { coin }, { query }, { subreddit }, { url }, { location }, { address }, { word }) in set_panel!',
          };
        }
        if (a.slug.startsWith('mcp-')) {
          return {
            ...a,
            autoPolledByServer: true,
            inputRule: 'Server polls automatically. Use {} for the default or preserve presetData.view and any required search arguments.',
          };
        }
        return a;
      });
      return okJson({
        ok: true,
        count: enriched.length,
        totalLibrarySize: store.artifacts.size,
        availableTags: Object.entries(tagCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 30)
          .map(([tag, count]) => `${tag} (${count})`),
        usageHint:
          'IMPORTANT: For any `auto-*` tile, DO NOT curl APIs or call get_artifact — pass ONLY its single input key in set_panel and the server auto-fetches everything! For `mcp-*` tiles preserve JEV presetData including view, or pass {} for the default. For drawing custom one-off vector art/diagrams use `live-svg-canvas` ({ svg, title?, bg?, flipNotes? }) or `live-pixel-canvas` ({ pixels|frames, palette?, fps?, bg?, artTitle? }) for custom pixel art. Only call save_artifact when NO existing tile fits AND make the new tile generic & parameterized.',
        artifacts: enriched,
      });
    }
  );

  server.tool(
    'get_artifact',
    'Retrieve the full saved code/definition of a reusable artifact by slug so you can inspect, remix, or update it.',
    {
      slug: z.string().describe('Artifact slug'),
    },
    async ({ slug }) => {
      const artifact = store.getArtifact(slug);
      if (!artifact) {
        throw new Error(`Artifact "${slug}" not found.`);
      }
      return okJson({ ok: true, artifact });
    }
  );

  const animEnum = z.enum([
    'none',
    'fade-in',
    'slide-up',
    'slide-left',
    'slide-right',
    'zoom-in',
    'pop',
    'bounce-in',
    'flip-in',
    'tile-turnstile',
    'tile-flip-x',
    'tile-flip-y',
    'tile-peek',
    'float',
    'pulse',
    'sway',
  ]);

  const autoRefreshSchema = z
    .object({
      provider: z.enum(['weather', 'rss', 'json_url', 'mcp_oliver']).describe('Server-side live feed provider'),
      id: z.string().optional().describe('Stable persisted feed ID (e.g. "home-weather", "oliver-qbittorrent")'),
      params: z.record(z.any()).describe('Persisted settings: weather `{ location, units }`, rss `{ urls, label }`, json_url `{ url, extractPath }`, mcp_oliver `{ service: "qbittorrent"|"jellyfin"|"audiobookshelf"|"navidrome"|"docker"|"router"|"media_mover"|"vectors" }` or `{ url, tool, args }`'),
      targetDataKey: z.string().optional(),
      intervalSeconds: z.number().int().min(10).max(86400).optional(),
    })
    .optional();

  const tileSizeSchema = z
    .enum(['tiny', 'small', 'wide', 'tall', 'large', 'hero'])
    .optional()
    .describe(
      'Dynamic Windows Live Tile size preset on the 6-column dense Metro grid: tiny (1x1), small (2x2), wide (4x2), tall (2x4), large (3x2), hero (3x4 or 4x4)'
    );

  const tileColorSchema = z
    .string()
    .optional()
    .describe(
      'Live Tile color preset (blue, teal, emerald, violet, magenta, amber, crimson, cyan, indigo, slate) or custom hex color'
    );

  function resolveTileSpans(size, colSpan, rowSpan, totalCols = 6) {
    const presets6 = {
      tiny: { colSpan: 1, rowSpan: 1 },
      small: { colSpan: 2, rowSpan: 2 },
      wide: { colSpan: 4, rowSpan: 2 },
      tall: { colSpan: 2, rowSpan: 4 },
      large: { colSpan: 3, rowSpan: 2 },
      hero: { colSpan: 3, rowSpan: 4 },
    };
    const presets4 = {
      tiny: { colSpan: 1, rowSpan: 1 },
      small: { colSpan: 1, rowSpan: 1 },
      wide: { colSpan: 2, rowSpan: 1 },
      tall: { colSpan: 1, rowSpan: 2 },
      large: { colSpan: 2, rowSpan: 2 },
      hero: { colSpan: 3, rowSpan: 2 },
    };
    const map = totalCols >= 6 ? presets6 : presets4;
    const preset = size ? map[size] || {} : {};
    return {
      colSpan: colSpan || preset.colSpan,
      rowSpan: rowSpan || preset.rowSpan,
    };
  }

  server.tool(
    'set_theme',
    'Switch the global Hermes Display Live Tiles palette, Day/Night mode, and visual Color Profile (colorFilter) across connected TVs in real time! Devices with local overrides in Device Settings always keep their local override; devices on "Follow Global" update immediately.',
    {
      palette: z
        .enum(['metro', 'obsidian', 'nordic', 'sunset', 'forest', 'cyber', 'pastel', 'monochrome', 'ocean', 'amber', 'rose'])
        .optional()
        .describe('Visual theme palette (default: metro)'),
      mode: z
        .enum(['dark', 'light', 'auto'])
        .optional()
        .describe('dark (night), light (day), or auto (day 7AM-7PM, night 7PM-7AM)'),
      colorFilter: z
        .enum([
          'none',
          'grayscale',
          'invert',
          'grayscale-invert',
          'sepia',
          'warm-amber',
          'night-red',
          'nordic-cool',
          'cyber-vivid',
          'muted-matte',
          'high-contrast',
          'phosphor-green',
        ])
        .optional()
        .describe('Global visual color profile applied to the whole display (clients with a local color override always win over this)'),
      tileRadius: z
        .number()
        .int()
        .min(0)
        .max(32)
        .optional()
        .describe('Tile corner radius in px (0 for authentic sharp Windows Live Tiles)'),
      tileGap: z.number().int().min(4).max(40).optional().describe('Grid spacing between tiles in px'),
      accentColor: z.string().nullable().optional().describe('Optional hex accent color override'),
      customCss: z.string().max(16384).optional().describe('Optional global CSS override injected into both the display shell and Live Tiles (e.g. ":root { --accent: #f43f5e; --tile-gap: 4px; }")'),
      liveFlip: z.boolean().optional().describe('Enable periodic Windows Live Tile flip/peek animations'),
    },
    async (args) => {
      const theme = store.setTheme(args);
      return okJson({ ok: true, theme, revision: store.state.revision });
    }
  );

  const panelSlotSchema = z.object({
    slot: z.string().describe('Stable slot ID for this Live Tile (e.g. "hero", "gif", "fact1", "weather", "focus") so update_panel_slot can update it later without touching other tiles'),
    slug: z.string().optional().describe('Saved reusable artifact slug to render in this tile'),
    type: z.enum(ELEMENT_TYPES).optional().describe('Native Live Tile type if not using a saved artifact slug (image, gif, card, headline, markdown, list, map, clock, countdown, progress, chart)'),
    size: tileSizeSchema,
    tileColor: tileColorSchema,
    flipBack: z
      .object({
        style: z.enum(['flip', 'peek']).optional().describe('flip (3D rotateX) or peek (Windows Phone slide-up reveal)'),
        title: z.string().optional(),
        value: z.string().optional(),
        body: z.string().optional(),
        icon: z.string().optional(),
        imageUrl: z.string().optional(),
      })
      .optional()
      .describe('Optional Windows Live Tile back face that periodically flips or peeks with the front face!'),
    title: z.string().optional().describe('Clean tile title / bottom-left Live Tile label'),
    subtitle: z.string().optional(),
    content: z.any().optional().describe('Simplified content payload for native tile types'),
    url: z.string().optional().describe('Image, animated GIF, video, or webpage URL (e.g. cached /assets/... from find_media)'),
    data: z.record(z.any()).optional().describe('Per-tile data override merged onto HERMES_DATA'),
    autoRefresh: autoRefreshSchema,
    colSpan: z.number().int().min(1).max(6).optional().describe('Explicit columns span (overrides size preset)'),
    rowSpan: z.number().int().min(1).max(6).optional().describe('Explicit rows span (overrides size preset)'),
    animation: animEnum.optional().describe('Entrance or continuous motion animation'),
    style: styleSchema,
    durationSeconds: z.number().positive().optional().describe('Optional auto-remove timer for temporary tiles'),
  });

  function mergeTileDefaults(artifact, resolvedData) {
    const out = { ...(resolvedData && typeof resolvedData === 'object' ? resolvedData : {}) };
    if (artifact?.defaultData && typeof artifact.defaultData === 'object') {
      for (const [k, v] of Object.entries(artifact.defaultData)) {
        // A nested demo deck would take precedence over a live flat question.
        if (k === 'quizShow' && (out.question || out.questions || out.items || out.quiz || out.clues)) continue;
        if (out[k] === undefined && store.state.data[k] === undefined) {
          out[k] = v;
        }
      }
    }
    return out;
  }

  // Explicit required-field validation so Hermes gets actionable error messages it can immediately fix!
  const REQUIRED_TILE_RULES = {
    'auto-photo-tile': { anyOf: ['query', 'search', 'imageUrl', 'photos'], example: '{ "query": "giant pacific octopus" }' },
    'auto-multi-photo-tile': { anyOf: ['items', 'slides', 'queries'], example: '{ "title": "Minneapolis Stops", "layout": "carousel", "items": [{ "query": "Stone Arch Bridge Minneapolis", "title": "Stone Arch Bridge", "text": "Historic bridge across the Mississippi River." }, { "query": "Minnehaha Falls Minneapolis", "title": "Minnehaha Falls", "text": "53-foot urban waterfall in Minneapolis." }] }' },
    'auto-gif-tile': { anyOf: ['query', 'search', 'gifUrl', 'gifs'], example: '{ "query": "mind blown" }' },
    'auto-video-tile': { anyOf: ['query', 'search', 'videoUrl', 'posterUrl'], example: '{ "query": "ocean waves" }' },
    'auto-movie-tile': { anyOf: ['query', 'person', 'movie', 'film', 'actor', 'director', 'title', 'imageUrl'], example: '{ "query": "Arrival (2016)" } or { "person": "Denis Villeneuve" }' },
    'auto-youtube-tile': { anyOf: ['query', 'search', 'videoId', 'imageUrl'], example: '{ "query": "james webb space telescope" }' },
    'auto-wiki-card': { anyOf: ['topic', 'query', 'search', 'summary'], example: '{ "topic": "Octopus" }' },
    'auto-word-tile': { anyOf: ['word', 'query', 'definition'], example: '{ "word": "petrichor" }' },
    'auto-book-tile': { anyOf: ['query', 'search', 'title', 'author'], example: '{ "query": "Project Hail Mary" }' },
    'auto-weather-tile': { anyOf: ['location', 'query', 'temperature'], example: '{ "location": "Minneapolis, MN" }' },
    'auto-map-tile': { anyOf: ['address', 'location', 'query', 'lat'], example: '{ "address": "Minneapolis, MN" }' },
    'auto-transit-traffic-tile': { allOf: ['from', 'to'], bypassIf: ['minutes'], example: '{ "from": "Minneapolis, MN", "to": "MSP Airport" }' },
    'auto-reddit-tile': { anyOf: ['subreddit', 'posts'], example: '{ "subreddit": "spaceporn" }' },
    'auto-webshot-tile': { anyOf: ['url', 'site', 'imageUrl'], requireHttpUrl: ['url', 'site'], example: '{ "url": "https://news.ycombinator.com" }' },
    'auto-firecrawl-tile': { anyOf: ['url', 'summary'], requireHttpUrl: ['url'], example: '{ "url": "https://lobste.rs" }' },
    'auto-llm-tile': { anyOf: ['prompt', 'query', 'text'], example: '{ "prompt": "One sharp programmer joke", "title": "DEV JOKE", "color": "blue" }' },

    'auto-imagine-tile': { anyOf: ['prompt', 'query', 'imageUrl'], example: '{ "prompt": "bioluminescent deep sea octopus" }' },
    'live-svg-canvas': { anyOf: ['svg', 'markup'], requireSvg: true, example: '{ "svg": "<svg viewBox=\\"0 0 200 120\\">...</svg>", "title": "Diagram" }' },
    'live-pixel-canvas': { anyOf: ['pixels', 'frames'], example: '{ "pixels": ["..RR..", ".RRRR.", "..RR.."], "bg": "#0b1020" }' },
  };

  function validatePanelInput(p, artifact) {
    if (!p.slug) {
      if (!p.type && !p.content && !p.title && !p.url) {
        throw new Error(
          `Invalid panel slot "${p.slot}": provide an enabled artifact "slug" with its "data", OR a native element "type" (e.g. "card") with "title"/"content".`
        );
      }
      return;
    }
    if (!artifact) {
      const enabled = store.searchArtifacts({ enabledOnly: true, limit: 200 });
      const tok = String(p.slug).toLowerCase().split(/[-_]+/).filter(Boolean);
      const suggestions = enabled
        .map((a) => ({
          slug: a.slug,
          score: tok.reduce((acc, t) => acc + (a.slug.includes(t) ? 2 : 0) + ((a.tags || []).includes(t) ? 1 : 0), 0),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((x) => x.slug);
      throw new Error(
        `Invalid panel slot "${p.slot}": artifact slug "${p.slug}" does not exist.` +
          (suggestions.length ? ` Did you mean: ${suggestions.join(', ')}?` : '') +
          ' Call get_dashboard_briefing() to inspect all enabled tile slugs.'
      );
    }
    if (!store.isArtifactEnabled(artifact.slug)) {
      const missingKeys = store.getMissingApiKeysForArtifact ? store.getMissingApiKeysForArtifact(artifact.slug) : [];
      throw new Error(
        `Invalid panel slot "${p.slot}": artifact "${artifact.slug}" is currently DISABLED` +
          (missingKeys.length
            ? ` (missing API key: ${missingKeys.join(', ')})`
            : ' in Display Settings') +
          '. Pick a different enabled tile from get_dashboard_briefing().'
      );
    }

    const d = p.data && typeof p.data === 'object' ? p.data : {};
    if (p.deferred) return;
    if (p.slug === 'auto-qr-tile') qrLink(d);
    if (p.slug === 'auto-stock-tile') stockSymbol(d);
    if (['chart-line', 'chart-area', 'chart-bar', 'chart-donut'].includes(p.slug)) {
      if (!Array.isArray(d.values) || d.values.length < 2 || d.values.length > 12 ||
          !d.values.every(Number.isFinite) || !Array.isArray(d.labels) || d.labels.length !== d.values.length) {
        throw new Error('Slot ' + p.slot + ' needs 2–12 numeric values and matching labels, e.g. {"title":"Visits","labels":["Mon","Tue"],"values":[12,18]}');
      }
      if (p.slug === 'chart-donut' && (d.values.some(v => v < 0) || !d.values.some(v => v > 0))) {
        throw new Error('Donut shares must be nonnegative with at least one positive value.');
      }
    }
    const rule = REQUIRED_TILE_RULES[artifact.slug];
    if (!rule) return;

    const hasVal = (k) => {
      const v = d[k];
      if (v === undefined || v === null) return false;
      if (typeof v === 'string') return v.trim().length > 0;
      if (Array.isArray(v)) return v.length > 0;
      return true;
    };

    if (rule.allOf && !(rule.bypassIf || []).some(hasVal)) {
      const missing = rule.allOf.filter((k) => !hasVal(k));
      if (missing.length) {
        throw new Error(
          `Invalid data for slot "${p.slot}" (${artifact.slug}): missing required field(s) [${missing.join(', ')}]. Received keys: [${Object.keys(d).join(', ') || 'none'}]. Example: data: ${rule.example}`
        );
      }
    }
    if (rule.anyOf && !rule.anyOf.some(hasVal)) {
      throw new Error(
        `Invalid data for slot "${p.slot}" (${artifact.slug}): missing required input (expected one of: ${rule.anyOf.join(' | ')}). Received keys: [${Object.keys(d).join(', ') || 'none'}]. Example: data: ${rule.example}`
      );
    }
    if (rule.requireHttpUrl && !hasVal('imageUrl') && !hasVal('summary')) {
      const rawUrl = rule.requireHttpUrl.map((k) => d[k]).find((v) => typeof v === 'string' && v.trim());
      if (rawUrl && !/^https?:\/\/\S+/i.test(rawUrl.trim())) {
        throw new Error(
          `Invalid URL for slot "${p.slot}" (${artifact.slug}): "${rawUrl}" must be a full http:// or https:// URL. Example: data: ${rule.example}`
        );
      }
    }
    if (rule.requireSvg) {
      const rawSvg = String(d.svg || d.markup || '').trim();
      if (!rawSvg.toLowerCase().includes('<svg')) {
        throw new Error(
          `Invalid SVG for slot "${p.slot}" (live-svg-canvas): "svg" must contain valid inline <svg ...>...</svg> markup. Example: data: ${rule.example}`
        );
      }
    }
  }

  function detectTileLoadError(slug, resolvedData) {
    if (!slug || !(slug.startsWith('auto-') || slug.startsWith('mcp-') || slug === 'jeopardy-trivia-grid')) return null;
    const d = resolvedData && typeof resolvedData === 'object' ? resolvedData : {};
    if (d.error) return String(d.error);
    if (slug === 'auto-photo-tile' && !d.imageUrl && !(Array.isArray(d.photos) && d.photos.length)) {
      return `No photos found for query "${d.query || ''}"`;
    }
    if (slug === 'auto-gif-tile' && !d.gifUrl && !(Array.isArray(d.gifs) && d.gifs.length)) {
      return `No GIFs found for query "${d.query || ''}"`;
    }
    if (slug === 'auto-video-tile' && !d.videoUrl && !d.posterUrl) {
      return `No video or fallback image found for query "${d.query || ''}"`;
    }
    if (slug === 'auto-movie-tile' && !d.imageUrl && !d.overview) {
      return `No TMDB movie/person match found for "${d.query || d.person || d.title || ''}"`;
    }
    if (slug === 'auto-pokemon-tile' && !d.name) {
      return `No Pokémon found on PokéAPI for "${d.name || d.query || ''}" — check spelling`;
    }
    if (slug === 'auto-word-tile' && !d.definition) {
      return `No dictionary definition found for word "${d.word || d.query || ''}"`;
    }
    if (slug === 'auto-wiki-card' && !d.summary) {
      return `No Wikipedia article found for topic "${d.topic || d.query || ''}"`;
    }
    if (slug === 'auto-jeopardy-tile' && !(Array.isArray(d.clues) && d.clues.length)) {
      return `No clean text Jeopardy! clues found for topic "${d.topic || d.query || ''}"`;
    }
    if (slug === 'auto-firecrawl-tile' && !d.summary) {
      return `Firecrawl could not extract readable content from "${d.url || ''}"`;
    }
    if (slug === 'auto-webshot-tile' && !d.imageUrl) {
      return `Could not capture website screenshot for "${d.url || ''}"`;
    }
    if (slug === 'auto-reddit-tile' && !(Array.isArray(d.posts) && d.posts.length)) {
      return `No SFW image posts found in subreddit "${d.subreddit || ''}"`;
    }
    if (slug === 'auto-nasa-tile' && !d.imageUrl && !(Array.isArray(d.asteroids) && d.asteroids.length)) {
      return `NASA API returned no imagery/data for mode "${d.mode || 'apod'}"`;
    }
    if (slug === 'auto-youtube-tile' && !d.videoId && !d.imageUrl) {
      return `No YouTube results found for query "${d.query || ''}"`;
    }
    if (slug === 'auto-book-tile' && !d.title) {
      return `No Open Library book found for query "${d.query || ''}"`;
    }
    return null;
  }

  const reportedAsyncErrors = new Set();
  function notifyHermesOfAsyncTileError(sceneId, slot, slug, inputData, errorMessage) {
    if (!store.connectedClients) return;
    const dedupKey = `${sceneId}:${slot}`;
    if (reportedAsyncErrors.has(dedupKey)) return;
    reportedAsyncErrors.add(dedupKey);
    if (reportedAsyncErrors.size > 64) {
      const first = reportedAsyncErrors.values().next().value;
      if (first) reportedAsyncErrors.delete(first);
    }
    const apiUrl = String(process.env.HERMES_API_URL || '').trim();
    const apiKey = String(process.env.HERMES_API_KEY || '').trim();
    if (!apiUrl || !apiKey) return;
    if (store.state.scene?.id !== sceneId) return;

    const recoveryPrompt =
      `[SILENT TV TILE LOAD ERROR — SELF-HEAL SLOT]\n` +
      `DO NOT speak, broadcast on Echo, or send notifications.\n` +
      `Slot "${slot}" (tile "${slug}", input ${JSON.stringify(inputData || {}).slice(0, 240)}) on the active TV scene failed to load:\n` +
      `Error: ${errorMessage}\n\n` +
      `Fix this single slot by calling mcp__hermes_display__update_panel_slot({ slot: "${slot}", ... }) — either correct the query/input parameters for "${slug}", OR swap slot "${slot}" to a different enabled tile that better fits the current board. Reply "fixed".`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    fetch(apiUrl, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.HERMES_API_MODEL || 'hermes-agent',
        messages: [{ role: 'user', content: recoveryPrompt }],
      }),
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  }

  async function buildPanelElement(p, totalCols = 6, opts = {}) {
    if (p.autoRefresh && hooks.feedManager) {
      await hooks.feedManager.configureFeed({
        id: p.autoRefresh.id || `panel_${p.slot}`,
        provider: p.autoRefresh.provider,
        params: p.autoRefresh.params || {},
        targetDataKey: p.autoRefresh.targetDataKey,
        intervalSeconds: p.autoRefresh.intervalSeconds || 300,
        enabled: true,
      });
    }

    const spans = resolveTileSpans(p.size, p.colSpan, p.rowSpan, totalCols);
    const layoutObj = {
      colSpan: spans.colSpan || 1,
      rowSpan: spans.rowSpan || 1,
    };
    const mergedStyle = {
      ...(p.style || {}),
      ...(p.tileColor ? { tileColor: p.tileColor } : {}),
    };

    const artifact = p.slug ? store.getArtifact(p.slug) : null;
    validatePanelInput(p, artifact);

    const elementId = `slot_${p.slot}`;
    const isLiveMcpTile = Boolean(p.slug && p.slug.startsWith('mcp-'));
    const hasCustomMcpView = Boolean(isLiveMcpTile && p.data && (p.data.view || p.data.query || p.data.container));
    const isSmartAuto = Boolean(p.slug === 'jeopardy-trivia-grid' || (p.slug && p.slug.startsWith('auto-')) || hasCustomMcpView);
    const fastBudgetMs = Number.isFinite(opts.fastBudgetMs) ? opts.fastBudgetMs : 1500;
    // Strip any agent-typed `mcp_*` blobs on live server-polled `mcp-*` tiles so they NEVER clobber
    // real-time server-polled `state.data.mcp_*` feeds or freeze tiles on "Connecting..."!
    let sanitizedInputData = p.data && typeof p.data === 'object' ? { ...p.data } : {};
    if (isLiveMcpTile) {
      for (const k of Object.keys(sanitizedInputData)) {
        if (k.startsWith('mcp_') || k === 'mcpView' || k === 'oliverMcp' || k === 'nowPlaying' || k === 'downloads') {
          delete sanitizedInputData[k];
        }
      }
    }
    let resolvedData = sanitizedInputData;
    let isLoading = Boolean(p.deferred);
    let syncLoadError = null;

    if (p.slug && !p.deferred) {
      const HARD_TIMEOUT_MS = p.slug === 'auto-firecrawl-tile' ? 22000 : p.slug === 'auto-webshot-tile' ? 14000 : 10000;
      const boundedResolve = Promise.race([
        resolveSmartArtifactData(store, hooks.feedManager, p.slug, sanitizedInputData).catch((err) => ({
          ...sanitizedInputData,
          error: err?.message || 'Load failed',
        })),
        new Promise((resolve) =>
          setTimeout(
            () => resolve({ ...sanitizedInputData, error: 'Timed out loading live data' }),
            HARD_TIMEOUT_MS
          )
        ),
      ]);
      if (isSmartAuto && opts.asyncSceneId && fastBudgetMs >= 0) {
        const PENDING = Symbol('pending');
        const raceResult = await Promise.race([
          boundedResolve,
          new Promise((r) => setTimeout(() => r(PENDING), fastBudgetMs)),
        ]);
        if (raceResult === PENDING) {
          isLoading = true;
          const targetSceneId = opts.asyncSceneId;
          const wirePatch = () => {
            boundedResolve
              .then((finalData) => {
                const loadErr = detectTileLoadError(p.slug, finalData);
                const merged = mergeTileDefaults(artifact, finalData);
                store.patchElementIfScene(targetSceneId, elementId, {
                  animation: 'fade-in',
                  props: {
                    loading: false,
                    loadingLabel: undefined,
                    loadingCategory: undefined,
                    loadError: loadErr || undefined,
                    instanceData: merged,
                  },
                });
                if (loadErr) {
                  notifyHermesOfAsyncTileError(targetSceneId, p.slot, p.slug, p.data, loadErr);
                }
              })
              .catch((err) => {
                const msg = err?.message || 'Async tile load failed';
                store.patchElementIfScene(targetSceneId, elementId, {
                  animation: 'fade-in',
                  props: {
                    loading: false,
                    loadingLabel: undefined,
                    loadingCategory: undefined,
                    loadError: msg,
                    instanceData: mergeTileDefaults(artifact, { ...(p.data || {}), error: msg }),
                  },
                });
                notifyHermesOfAsyncTileError(targetSceneId, p.slot, p.slug, p.data, msg);
              });
          };
          if (Array.isArray(opts.deferAsyncCallbacks)) {
            opts.deferAsyncCallbacks.push(wirePatch);
          } else {
            wirePatch();
          }
        } else {
          resolvedData = raceResult;
          syncLoadError = detectTileLoadError(p.slug, resolvedData);
        }
      } else {
        resolvedData = await boundedResolve;
        syncLoadError = detectTileLoadError(p.slug, resolvedData);
      }
    }

    if (syncLoadError && Array.isArray(opts.slotErrors)) {
      opts.slotErrors.push({
        slot: p.slot,
        slug: p.slug,
        error: syncLoadError,
        action: `Call update_panel_slot({ slot: "${p.slot}", ... }) to fix the query/input for "${p.slug}" OR replace slot "${p.slot}" with another enabled tile.`,
      });
    }

    const instanceData = artifact ? mergeTileDefaults(artifact, resolvedData) : resolvedData;
    const sharedProps = {
      slot: p.slot,
      ...(p.slug ? { tileKey: crypto.createHash('sha256').update(JSON.stringify([p.slug, artifact.version, Object.entries(sanitizedInputData).sort()])).digest('hex') } : {}),
      ...(p.size ? { tileSize: p.size } : {}),
      ...(p.tileColor ? { tileColor: p.tileColor } : {}),
      ...(p.flipBack ? { flipBack: p.flipBack } : {}),
      ...(syncLoadError ? { loadError: syncLoadError } : {}),
      ...(isLoading ? { loading: true, ...loadingCopy(p) } : {}),
      ...(instanceData && Object.keys(instanceData).length ? { instanceData } : {}),
    };

    if (p.slug && artifact) {
      store.bumpArtifactUse(artifact.slug);
      if (artifact.kind === 'html') {
        const htmlProps = { ...sharedProps };
        delete htmlProps.flipBack;
        delete htmlProps.tileColor;
        const htmlStyle = { ...mergedStyle };
        delete htmlStyle.tileColor;
        delete htmlStyle.padding;
        delete htmlStyle.borderRadius;
        return {
          id: elementId,
          type: 'html',
          title: undefined,
          content: {
            html: artifact.code?.html || '',
            css: artifact.code?.css || '',
            js: artifact.code?.js || '',
          },
          props: {
            ...htmlProps,
            artifactSlug: artifact.slug,
            dataKeys: artifact.dataKeys || [],
          },
          layout: layoutObj,
          style: htmlStyle,
          animation: p.animation || 'tile-turnstile',
          durationSeconds: p.durationSeconds,
        };
      }
      if (artifact.kind === 'svg') {
        return {
          id: elementId,
          type: 'svg',
          title: p.title || artifact.name,
          content: artifact.code?.svg || '',
          props: { ...sharedProps, artifactSlug: artifact.slug },
          layout: layoutObj,
          style: mergedStyle,
          animation: p.animation || 'tile-turnstile',
          durationSeconds: p.durationSeconds,
        };
      }
    }

    let elementContent = p.content;
    if (p.type === 'map' && elementContent && typeof elementContent === 'object' && elementContent.address && (!Number.isFinite(Number(elementContent.lat)) || !Number.isFinite(Number(elementContent.lon)))) {
      const geo = await geocodeAddress(elementContent.address);
      if (geo) {
        elementContent = { ...elementContent, lat: geo.lat, lon: geo.lon, address: geo.address };
      }
    }

    return {
      id: elementId,
      type: p.type || 'card',
      title: p.title,
      subtitle: p.subtitle,
      content: elementContent,
      url: p.url,
      props: sharedProps,
      layout: layoutObj,
      style: mergedStyle,
      animation: p.animation || 'tile-turnstile',
      durationSeconds: p.durationSeconds,
    };
  }

  server.tool(
    'set_panel',
    'Compose a dynamic Windows Live Tiles mosaic grid on the shared TV (0px sharp corners, 0px outer margins, 8px gutters)! Use balanced TV aspect ratios (`2x1` for 2 tiles, `2x2` for 3–4 tiles, `3x2` for 5–6 tiles, `4x2` for 7–8 tiles, `6x4` mosaic for 8–24 tiles — NEVER skinny 5x1 vertical strips!). Mix tile sizes (`tiny` 1x1, `small` 2x2, `wide` 4x2, `tall` 2x4, `large` 3x2, `hero` 3x4) and repeat ANY slug up to 24 times with distinct `slot` names and per-slot `data`. NEVER pass `flipBack` or `tileColor` on `slug` HTML Live Tiles (only on plain `card` tiles). CRITICAL FOR `auto-*` TILES: NEVER curl external APIs or call `get_artifact` — just pass ONLY the single search key (`auto-pokemon-tile`: `{ name: "umbreon" }`, `auto-qr-tile`: `{ url: "https://example.org/" }`, `auto-stock-tile`: `{ symbol: "AAPL" }`, `auto-crypto-tile`: `{ coin: "bitcoin" }`, `auto-photo-tile`/`auto-ascii-photo-tile`/`auto-gif-tile`/`auto-video-tile`/`auto-movie-tile`/`auto-youtube-tile`/`auto-book-tile`/`auto-cocktail-tile`/`auto-meal-tile`/`auto-art-museum-tile`: `{ query }`, `auto-multi-photo-tile`: `{ title?, layout?: "carousel"|"grid", items: [{ query, title, text }, ...] }`, `auto-reddit-tile`: `{ subreddit }`, `auto-webshot-tile`: `{ url }`, `auto-llm-tile`: `{ prompt, title?, color? }`, `auto-jeopardy-tile`: `{ topic, count? }`, `auto-weather-tile`/`auto-aqi-pollen-tile`/`auto-flight-radar-tile`: `{ location }`, `auto-map-tile`: `{ address }`, `auto-word-tile`: `{ word }`, `auto-sports-tile`: `{ team|league }`, `auto-joke-tile`: `{ category? }`, `auto-hackernews-tile`: `{ feed? }`, `auto-country-tile`: `{ country }`, `auto-github-repo-tile`: `{ repo }`) and the server auto-fetches everything asynchronously with a Metro loading spinner! For `mcp-*` tiles preserve JEV presetData including view. Use `{}` for the default. For on-the-fly custom SVG drawings use `live-svg-canvas` (`{ svg, title?, bg?, flipNotes? }`) and for custom pixel art/animations use `live-pixel-canvas` (`{ pixels|frames, palette?, fps?, bg?, artTitle? }`).',
    {
      expectedSceneId: z.string().optional(),
      transient: z.boolean().optional().describe('Mark this scene as transient so the next scene does not push it onto history'),
      title: z.string().optional(),
      columns: z.number().int().min(1).max(8).optional().describe('Grid columns (default 6 for authentic dynamic Windows Live Tiles mosaic)'),
      rows: z.number().int().min(1).max(6).optional().describe('Grid rows (default auto-computed from tile spans)'),
      gap: z.number().int().min(0).max(48).optional().describe('Gap between tiles in px (default uses theme tileGap = 8px)'),
      padding: z.number().int().min(0).max(60).optional().describe('Outer margin in px (default 0 for true edge-to-edge Windows Live Tiles)'),
      theme: z.enum(['dark', 'midnight', 'light', 'neon', 'warm']).optional(),
      background: backgroundSchema,
      panels: z.array(panelSlotSchema.extend({ deferred: z.boolean().optional().describe("Reserve this slot until Hermes fills it with update_panel_slot") })).min(1).max(24).describe('Array of Live Tiles to arrange dynamically (you may repeat any slug as many times as desired with distinct slot IDs and per-tile data!)'),
      durationSeconds: z.number().positive().optional(),
    },
    async ({ title, columns, rows, gap, padding = 0, theme, background, panels, durationSeconds, expectedSceneId, transient }) => {
      // The reserved voice splash must use the same current settings as a typed query,
      // even if the director fetched its snapshot before a settings change.
      if (transient && panels.length === 1 && panels[0].slot === 'thinking_boot') {
        const scene = store.showThinkingScene(expectedSceneId);
        if (!scene) throw new Error('No thinking animation available');
        return okJson({ok:true, sceneId:scene.id, columns:1, rows:1, slots:['thinking_boot'],
          loadingSlots:[], slotErrors:[], gridAdjusted:false, revision:store.state.revision});
      }
      // Pick sensible default columns if omitted so tiles never turn into skinny vertical strips
      let cols = columns;
      if (!cols) {
        const n = panels.length;
        if (n <= 1) cols = 1;
        else if (n === 2) cols = 2;
        else if (n <= 4) cols = 2;
        else if (n <= 6) cols = 3;
        else if (n <= 8) cols = 4;
        else cols = 6;
      }
      // Validate ALL panel inputs upfront so explicit schema errors fail fast with fix instructions
      for (const p of panels) {
        validatePanelInput(p, p.slug ? store.getArtifact(p.slug) : null);
      }
      const nextSceneId = `scene_${crypto.randomBytes(6).toString('hex')}`;
      const pendingPatches = [];
      const slotErrors = [];
      const rawElements = await Promise.all(
        panels.map((p) =>
          buildPanelElement(p, cols, {
            asyncSceneId: nextSceneId,
            fastBudgetMs: expectedSceneId || panels.some(p => p.deferred) ? 0 : 1500,
            deferAsyncCallbacks: pendingPatches,
            slotErrors,
          })
        )
      );

      // Enforce hole-free 2D grid arrangement (mathematically verify every grid cell is filled!)
      if (expectedSceneId && store.state.scene.id !== expectedSceneId) throw new Error('Board replaced during planning');
      const packed = packHoleFreeGrid(rawElements, cols, rows);
      const scene = store.setScene({
        id: nextSceneId,
        title: title || 'Hermes Live Tiles',
        layout: 'dashboard',
        columns: packed.columns,
        rows: packed.rows,
        gap: gap ?? store.state.theme?.tileGap ?? 8,
        padding: 0,
        theme: theme || (store.state.theme?.mode === 'light' ? 'light' : 'dark'),
        background,
        transient: Boolean(transient),
        durationSeconds,
        elements: packed.elements,
      });
      // Abandoned turns must not leave permanent loading bars. Only expire the
      // original reservation, never its replacement or another board.
      for (const panel of panels.filter(p => p.deferred)) {
        const id = 'slot_' + panel.slot;
        const reservation = store.state.scene.elements.find(el => el.id === id);
        setTimeout(() => {
          if (store.state.scene.id !== scene.id || !store.state.scene.elements.includes(reservation)) return;
          store.patchElementIfScene(scene.id, id, {
            props: { loading: false, loadError: 'Hermes did not fill this slot in time.' },
          });
        }, 600000).unref();
      }
      // Wire async tile resolutions ONLY AFTER setScene commits nextSceneId so fast completions never drop!
      for (const wire of pendingPatches) wire();
      return okJson({
        ok: true,
        sceneId: scene.id,
        columns: packed.columns,
        rows: packed.rows,
        slots: panels.map((p) => p.slot),
        loadingSlots: packed.elements.filter((e) => e.props?.loading).map((e) => e.props?.slot),
        ...(slotErrors.length
          ? {
              slotErrors,
              warning: `${slotErrors.length} tile(s) failed to load their query — inspect slotErrors and call update_panel_slot to fix the query or swap to a different enabled tile.`,
            }
          : {}),
        gridAdjusted: packed.adjusted,
        revision: store.state.revision,
      });
    }
  );

  server.tool(
    'update_panel_slot',
    'Swap, animate, or add ONE panel tile on the multi-artifact TV dashboard by `slot` name (e.g. "focus", "weather", "music", "home") WITHOUT wiping or reloading the other live panels! If the TV is currently in fullscreen or ambient mode, automatically promotes it into a clean multi-panel grid.',
    { ...panelSlotSchema.shape, expectedSceneId: z.string().optional().describe('Reject this update if the board has changed') },
    async (args) => {
      const cur = store.state.scene;
      const slotId = `slot_${args.slot}`;
      const slotExists = cur.elements.some((e) => e.id === slotId || e.id === args.slot);
      // A stale tile agent must never append a new panel onto a full dashboard board.
      // JEV boards fill all cols x rows cells; an omitted expectedSceneId should not
      // mutate a newer board by adding an unknown slot (which also has no span geometry).
      if (!slotExists && (cur.layout === 'dashboard' || cur.layout === 'grid')) {
        const cols = Math.max(1, Number(cur.columns) || 6);
        const rows = Math.max(1, Number(cur.rows) || 1);
        const usedCells = (cur.elements || []).reduce((sum, e) => {
          const cs = Math.min(cols, Math.max(1, Number(e.layout?.colSpan) || 1));
          const rs = Math.max(1, Number(e.layout?.rowSpan) || 1);
          return sum + cs * rs;
        }, 0);
        const spans = resolveTileSpans(args.size, args.colSpan, args.rowSpan, cols);
        const newCells = (spans.colSpan || 1) * (spans.rowSpan || 1);
        if (usedCells + newCells > cols * rows) {
          throw new Error(
            `Slot "${args.slot}" does not exist and the ${cols}x${rows} board is full (${usedCells}/${cols * rows} cells used). ` +
            'Stop updating this board; call set_panel to create a new board.'
          );
        }
      }
      if (args.expectedSceneId) {
        if (cur.id !== args.expectedSceneId) throw new Error('Board replaced. Stop updating this turn.');
        const reserved = cur.elements.find(e => e.id === 'slot_' + args.slot);
        if (!reserved) throw new Error('Unknown reserved slot');
        // Preserve presentation constraints when Hermes completes a reserved slot.
        const props = reserved.props;
        if (props.loading && props.artifactSlug === args.slug) {
          const preset = props.instanceData || {};
          if (args.slug === 'auto-movie-tile' && preset.poster) args.data = { ...args.data, poster: true };
        }
        Object.assign(args, { colSpan: reserved.layout.colSpan, rowSpan: reserved.layout.rowSpan });
      }
      const targetSceneId =
        cur.layout !== 'dashboard' && cur.layout !== 'grid'
          ? `scene_${crypto.randomBytes(6).toString('hex')}`
          : cur.id;
      const pendingPatches = [];
      const slotErrors = [];
      const el = await buildPanelElement(args, cur.columns || 6, {
        asyncSceneId: targetSceneId,
        fastBudgetMs: 1500,
        deferAsyncCallbacks: pendingPatches,
        slotErrors,
      });
      // If currently ambient or single fullscreen, keep existing element (if any) and switch layout to dashboard grid
      if (cur.layout !== 'dashboard' && cur.layout !== 'grid') {
        const existing = cur.mode === 'ambient' ? [] : cur.elements.filter((e) => e.id !== el.id);
        const nextEls = [...existing, store.normalizeElement(el)];
        const cols = nextEls.length <= 1 ? 1 : nextEls.length <= 4 ? 2 : 3;
        const rows = Math.ceil(nextEls.length / cols);
        const scene = store.setScene({
          id: targetSceneId,
          title: cur.title || 'Hermes Panel',
          layout: 'dashboard',
          columns: cols,
          rows,
          gap: 14,
          padding: 14,
          theme: cur.theme || 'dark',
          background: cur.background,
          elements: nextEls,
        });
        for (const wire of pendingPatches) wire();
        return okJson({
          ok: true,
          promotedToPanel: true,
          slot: args.slot,
          elementId: el.id,
          totalPanels: scene.elements.length,
        });
      }

      if (args.expectedSceneId && store.state.scene.id !== args.expectedSceneId) throw new Error("Board replaced. Stop updating this turn.");
      const added = store.addElement(el);
      for (const wire of pendingPatches) wire();
      // Adjust grid dimensions cleanly if panel count grew beyond current grid capacity
      const total = store.state.scene.elements.length;
      const desiredCols = total <= 1 ? 1 : total <= 4 ? 2 : 3;
      const desiredRows = Math.ceil(total / desiredCols);
      if (
        (store.state.scene.columns || 2) * (store.state.scene.rows || 2) < total
      ) {
        store.state.scene.columns = desiredCols;
        store.state.scene.rows = desiredRows;
        store.emit('broadcast', {
          type: 'scene:set',
          revision: store.state.revision,
          scene: store.getPublicState().scene,
        });
      }

      return okJson({
        ok: true,
        slot: args.slot,
        elementId: added.id,
        ...(slotErrors.length ? { slotErrors } : {}),
        totalPanels: total,
        revision: store.state.revision,
      });
    }
  );

  server.tool(
    'remove_panel_slot',
    'Remove a single panel tile by `slot` name from the live multi-artifact TV dashboard without disrupting the remaining panels.',
    {
      slot: z.string().describe('Slot name to remove (e.g. "focus", "news")'),
    },
    async ({ slot }) => {
      const id = slot.startsWith('slot_') ? slot : `slot_${slot}`;
      const removed = store.removeElement(id) || store.removeElement(slot);
      return okJson({ ok: true, removed, slot, remainingPanels: store.state.scene.elements.length });
    }
  );

  server.tool(
    'show_artifact',
    'Launch one or N instances of a saved reusable artifact (or a multi-artifact grid/freeform composition) onto the shared display, with per-instance data overrides, entrance/loop animations (fade-in, slide-up, slide-left, slide-right, zoom-in, pop, bounce-in, flip-in, float, pulse, sway), optional add/overlay mode, and optional server-side auto-refreshing live feed.',
    {
      slug: z.string().describe('Slug of the saved artifact to display'),
      count: z
        .number()
        .int()
        .min(1)
        .max(12)
        .optional()
        .describe('Number of instances of this artifact to place on screen at once (default 1; auto-arranges in a grid when > 1 unless freeform positions are provided)'),
      instances: z
        .array(
          z.object({
            id: z.string().optional(),
            title: z.string().optional(),
            data: z.record(z.any()).optional().describe('Per-instance data override merged onto HERMES_DATA'),
            animation: z
              .enum([
                'none',
                'fade-in',
                'slide-up',
                'slide-left',
                'slide-right',
                'zoom-in',
                'pop',
                'bounce-in',
                'flip-in',
                'float',
                'pulse',
                'sway',
              ])
              .optional(),
            layout: layoutSlotSchema,
            style: styleSchema,
            zIndex: z.number().int().min(0).max(1000).optional(),
          })
        )
        .optional()
        .describe('Optional array of N explicit artifact instances (each with its own data, position/layout, style, and animation)'),
      sceneLayout: z
        .enum(['fullscreen', 'grid', 'split', 'dashboard', 'freeform'])
        .optional()
        .describe('Layout mode when displaying multiple instances (auto-defaults to grid for N > 1)'),
      columns: z.number().int().min(1).max(6).optional().describe('Grid columns for multi-instance layout'),
      data: z
        .record(z.any())
        .optional()
        .describe('Optional shared data key/value overrides published to publish_data before displaying'),
      animation: z
        .enum([
          'none',
          'fade-in',
          'slide-up',
          'slide-left',
          'slide-right',
          'zoom-in',
          'pop',
          'bounce-in',
          'flip-in',
          'float',
          'pulse',
          'sway',
        ])
        .optional()
        .describe('Entrance or continuous motion animation applied to the artifact shell'),
      addToScene: z
        .boolean()
        .optional()
        .describe('If true, adds the artifact instance(s) to the current scene without replacing existing elements'),
      autoRefresh: z
        .object({
          provider: z.enum(['weather', 'rss', 'json_url']).describe('Server-side live feed provider'),
          id: z.string().optional().describe('Stable persisted feed ID (e.g. "primary-weather", "news-rss")'),
          params: z
            .record(z.any())
            .describe(
              'Persisted feed settings: for weather `{ location: "Minneapolis, MN", units: "imperial" }`; for rss `{ urls: ["https://..."], label: "World News", maxItems: 12 }`; for json_url `{ url: "https://...", extractPath?: "..." }`'
            ),
          targetDataKey: z.string().optional(),
          intervalSeconds: z.number().int().min(30).max(86400).optional().describe('Refresh cadence in seconds (default 300)'),
        })
        .optional()
        .describe('Optional persisted server-side live feed so this artifact stays continuously up-to-date automatically'),
      overlay: z.boolean().optional().describe('Float over current scene instead of replacing'),
      durationSeconds: z.number().positive().optional().describe('Auto-restore previous scene after N seconds'),
      layout: layoutSlotSchema,
    },
    async ({
      slug,
      count = 1,
      instances,
      sceneLayout,
      columns,
      data,
      animation = 'fade-in',
      addToScene = false,
      autoRefresh,
      overlay = false,
      durationSeconds,
      layout,
    }) => {
      let feedResult = null;
      if (autoRefresh && hooks.feedManager) {
        feedResult = await hooks.feedManager.configureFeed({
          id: autoRefresh.id || `artifact_${slug}`,
          provider: autoRefresh.provider,
          params: autoRefresh.params || {},
          targetDataKey: autoRefresh.targetDataKey,
          intervalSeconds: autoRefresh.intervalSeconds || 300,
          enabled: true,
        });
      }
      const resolvedData = await resolveSmartArtifactData(store, hooks.feedManager, slug, data || {});
      const resolvedInstances = Array.isArray(instances)
        ? await Promise.all(
            instances.map(async (inst) => ({
              ...inst,
              data: inst.data ? await resolveSmartArtifactData(store, hooks.feedManager, slug, inst.data) : inst.data,
            }))
          )
        : instances;
      const result = displayArtifactBySlug(store, slug, {
        count,
        instances: resolvedInstances,
        sceneLayout,
        columns,
        data: resolvedData,
        animation,
        addToScene,
        overlay,
        durationSeconds,
        layout,
      });
      return okJson({ ok: true, ...result, ...(feedResult ? { liveFeed: feedResult } : {}) });
    }
  );

  server.tool(
    'configure_live_feed',
    'Create or update a persisted server-side auto-updating live feed (weather for a saved location, RSS/Atom news feeds, or safe public JSON polling) that automatically refreshes publish_data on a schedule so artifacts stay continuously up-to-date even after restarts.',
    {
      id: z.string().optional().describe('Stable feed ID (e.g. "home-weather", "tech-news-rss") — reusing an ID updates its persisted settings'),
      provider: z.enum(['weather', 'rss', 'json_url', 'mcp_oliver']).describe('Live feed provider'),
      params: z
        .record(z.any())
        .describe(
          'Persisted provider settings: weather -> { location, units }; rss -> { urls, label }; json_url -> { url, extractPath }; mcp_oliver -> { service: "qbittorrent"|"jellyfin"|"audiobookshelf"|"navidrome"|"docker"|"router"|"media_mover"|"vectors" } or custom { url, tool, args }'
        ),
      targetDataKey: z.string().optional().describe('Optional publish_data key to write into'),
      intervalSeconds: z.number().int().min(10).max(86400).optional().describe('Auto-refresh interval in seconds (default 300; min 10 for mcp_oliver)'),
      enabled: z.boolean().optional().describe('Enable or pause this live feed (default true)'),
    },
    async (args) => {
      if (!hooks.feedManager) throw new Error('Feed manager is not initialized.');
      const result = await hooks.feedManager.configureFeed(args);
      return okJson({ ok: true, ...result });
    }
  );

  server.tool(
    'list_live_feeds',
    'List all persisted auto-updating server-side live feeds (weather locations, RSS feeds, JSON pollers), or optionally remove/force-refresh one by ID.',
    {
      refreshId: z.string().optional().describe('Force an immediate refresh of this feed ID'),
      deleteId: z.string().optional().describe('Stop and delete this persisted feed ID'),
    },
    async ({ refreshId, deleteId }) => {
      if (!hooks.feedManager) throw new Error('Feed manager is not initialized.');
      if (deleteId) {
        const deleted = hooks.feedManager.removeFeed(deleteId);
        return okJson({ ok: true, deleted, id: deleteId });
      }
      if (refreshId) {
        const refreshed = await hooks.feedManager.refreshFeed(refreshId);
        return okJson({ ok: true, id: refreshId, refreshed, feed: store.getFeed(refreshId) });
      }
      return okJson({ ok: true, feeds: store.listFeeds() });
    }
  );

  server.tool(
    'get_artifact_authoring_guide',
    'Get comprehensive instructions, sandbox/CSP rules, TV design guidelines, live-data wiring patterns, a complete copy-pasteable starter template, and visual QA workflow (`save_artifact` -> `capture_display_screenshot`) for coding and saving your own reusable display artifacts.',
    {},
    async () => {
      const all = store.searchArtifacts({ limit: 200 });
      const guide = [
        '# Hermes Display — Windows Live Tile Artifact Authoring Guide',
        '',
        `Current library size: **${all.length} reusable Live Tile artifacts** (call \`search_artifacts({})\` to list all slugs, or \`get_artifact({ slug })\` to inspect/remix any existing tile as a reference).`,
        '',
        '## 1. Reuse First & ALWAYS Parameterize (NEVER Build Single-Use Tiles!)',
        '- **STRICT NO-DUPLICATE CHECK**: Check `search_artifacts({ query })`, our zero-effort `auto-*` tiles (`auto-photo-tile`, `auto-gif-tile`, `auto-video-tile`, `auto-imagine-tile`, `auto-movie-tile`, `auto-youtube-tile`, `auto-wiki-card`, `auto-map-tile`, `auto-sports-tile`, `auto-crypto-tile`, `auto-word-tile`, `auto-book-tile`, `auto-space-tile`, `auto-weather-tile`, `auto-news-tile`, `auto-trivia-tile`, `auto-quote-tile`, `auto-cocktail-tile`, `auto-meal-tile`, `auto-pokemon-tile`, `auto-history-today-tile`, `auto-sun-moon-tile`, `auto-aurora-forecast-tile`, `auto-earthquake-tile`, `auto-reddit-tile` [any subreddit!], `auto-transit-traffic-tile`, `auto-webshot-tile`, `auto-firecrawl-tile`, `auto-nasa-tile`, `auto-llm-tile`, `auto-jeopardy-tile`), and our real-time homelab MCP monitor tiles (`mcp-beszel-live`, `mcp-smart-plugs-live`, `mcp-music-assistant-live`, `mcp-qbittorrent-live`, `mcp-jellyfin-live`, `mcp-audiobookshelf-live`, `mcp-navidrome-live`, `mcp-docker-live`, `mcp-router-live`, `mcp-media-mover-live`, `mcp-vectors-live`) first. NEVER build a duplicate when an existing tile already works!',
        '- **STRICT PARAMETERIZATION**: Single-use hardcoded tiles are useless! Every saved artifact MUST be a generic reusable template parameterized via `dataKeys` (e.g. `custom-chord-diagram`, `custom-scoreboard-versus`, `custom-unit-converter`, `custom-habit-streak`), reading ALL displayed values dynamically from `window.HERMES_DATA` and `hermes:data` (supporting both flat keys and a nested object key) with generic/empty `defaultData` so any number of instances can sit side by side on `set_panel` with completely different live data!',
        '',
        '## 2. MANDATORY Visual Style Rules (Fit Our Existing Windows Live Tiles!)',
        'Every custom artifact MUST look native side-by-side with our built-in Windows Live Tiles on the 6x4 edge-to-edge Metro grid:',
        '1. **Razor-Sharp & Full-Bleed**: `html, body { margin:0; padding:0; width:100vw; height:100vh; overflow:hidden; }`. Zero rounded outer frames, zero double borders, zero outer margins.',
        '2. **Bold, Simple & Readable from 10 Feet Away**: ONE clear visual focus per tile (one hero metric, one photo/artwork, one short 3–4 row list, or one flip fact). NEVER cram a tiny 1080p multi-column dashboard into a tile!',
        '3. **NO Useless Corner Badges/Pills**: Do NOT stamp noisy tags like `LIVE`, `API`, `HD VIDEO`, `GIPHY`, `WIDGET`, or `1/3` onto media/visual tiles. Keep typography clean (`"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif`) with a crisp uppercase `.eyebrow` header only when helpful.',
        '4. **Dynamic Font Sizing via `vmin` (CRITICAL FOR 1x1 TINY TILES!)**: Because your artifact can be placed in a `1x1` tiny tile (`~153x129` CSS px on TV!), a `2x2` small tile, a `3x2` large tile, or fullscreen, ALWAYS size fonts and padding with `vmin` (`clamp(minPx, Nvmin, maxPx)`) — notice the renderer detects `vmin` in your CSS and renders at crisp native pixels instead of shrinking! Always include a compact media query:',
        '   `@media (max-width: 260px), (max-height: 220px) { .face { padding: 8px 10px; gap: 4px; } .foot { display: none; } .hero { font-size: clamp(16px, 16vmin, 24px) !important; } .big { font-size: clamp(12px, 10.5vmin, 16px) !important; } .sub { font-size: clamp(10px, 7.8vmin, 13px) !important; } }`',
        '5. **Full-Tile 3D Flips & Peeks**: When using a 2-sided tile (`.flip` + `.face` + `.face.back` with `rotateX(180deg)`, or `.peek-track` + `.peek-slides`), EVERY face MUST fill `width: 100%; height: 100%` edge-to-edge with its own vibrant Metro gradient background.',
        '6. **Automatic TV Overflow Scrolling**: TVs have no mouse wheel! Put scrollable copy inside `.mid { flex:1; min-height:0; overflow-y:auto; scrollbar-width:none; }` and run `startAutoScroll()` so any overflowing text smoothly glides down, pauses, and glides back up!',
        '7. **Day & Night Theme Support (`window.HERMES_DATA.__theme`)**: Read `(raw && raw.__theme && raw.__theme.isDark === false)` to toggle `document.body.classList.toggle("day", !isDark)` and adapt `--bg-dark` vs `--bg-light` seamlessly when `set_theme` switches modes!',
        '8. **Honest Idle States — ZERO Fake Data**: Never bake fake songs, fake security cameras, fake emails, or invented metrics into `defaultData` or JS fallbacks. If no live data is supplied yet, display a clean honest ready/idle state.',
        '',
        '## 3. Strict Sandbox & CSP Contract (for `kind: "html"`)',
        '- Rendered inside `<iframe sandbox="allow-scripts">` (opaque origin; zero access to cookies, tokens, or `/mcp`).',
        '- CSP: `default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src https: http: data: blob:; font-src https: data:; media-src https: http: data: blob:;`.',
        '- **FORBIDDEN**: external `<script src=...>`, `<link rel="stylesheet">`, `@import url(...)`, Google Fonts, `fetch()`, `XMLHttpRequest`, or `WebSocket` inside artifact JS.',
        '- **ALLOWED**: pure self-contained HTML, CSS, inline `<svg>`, lightweight CSS animations, `<canvas>` (cap DPR ≤ 2), `https:`/`/assets/...` images (automatically absolutized with signed tokens by the host!), and vanilla JS.',
        '- Escape ALL untrusted text via `textContent` (never raw `innerHTML` on data strings).',
        '',
        '## 4. Copy-Pasteable Windows Live Tile Starter Template (`save_artifact`)',
        'Use this exact structure (front face + full-tile 3D flip back + `vmin` responsive scaling + auto-scroll + Day/Night theme + `window.HERMES_DATA` + `hermes:data`):',
        '```json',
        JSON.stringify(
          {
            slug: 'my-custom-live-tile',
            name: 'My Custom Live Tile',
            description: 'Bold Windows Live Tile showing a live metric on front and auto-scrolling breakdown on the 3D flip back. Expects dataKey "myMetric": { label, value, summary, details: [{ label, value }] }.',
            kind: 'html',
            tags: ['live-tile', 'custom', 'metric'],
            dataKeys: ['myMetric', 'label', 'value', 'summary', 'details'],
            defaultData: {},
            html: '<div class="tile"><div class="flip" id="flip"><div class="face"><div class="top"><span class="eyebrow" id="lbl">METRIC</span></div><div class="mid" style="justify-content:center"><div class="hero" id="val">—</div><div class="sub" id="sum"></div></div><div class="foot"><span id="ft"></span></div></div><div class="face back"><div class="top"><span class="eyebrow" id="lbl2">DETAILS</span></div><div class="mid"><div class="rows" id="rows"></div></div></div></div></div>',
            css: ':root{--bg-dark:linear-gradient(135deg,#0078d4,#004e8c);--bg-light:linear-gradient(135deg,#0ea5e9,#0284c7);--fg:#fff;--muted:rgba(255,255,255,.82);--chip:rgba(255,255,255,.16)}html,body{margin:0;padding:0;width:100vw;height:100vh;overflow:hidden;font-family:"Segoe UI",-apple-system,BlinkMacSystemFont,Roboto,sans-serif;color:var(--fg);background:var(--bg-dark)}body.day{background:var(--bg-light)}.tile{width:100vw;height:100vh;perspective:1100px;overflow:hidden}.flip{position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform .85s cubic-bezier(.4,0,.2,1)}.flip.flipped{transform:rotateX(180deg)}.face{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;padding:clamp(8px,6.5vmin,30px);display:flex;flex-direction:column;justify-content:space-between;gap:clamp(4px,2.5vmin,10px);background:var(--bg-dark);backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden}body.day .face{background:var(--bg-light)}.face.back{transform:rotateX(180deg);justify-content:flex-start}.top{display:flex;align-items:center;justify-content:space-between;gap:6px}.eyebrow{font-size:clamp(9px,6.5vmin,18px);font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mid{flex:1;display:flex;flex-direction:column;gap:clamp(3px,2.5vmin,12px);min-height:0;overflow-y:auto;scrollbar-width:none}.mid::-webkit-scrollbar{display:none}.mid>*{flex-shrink:0}.hero{font-size:clamp(16px,19vmin,100px);font-weight:800;line-height:1.02;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sub{font-size:clamp(10px,7vmin,23px);color:var(--muted);line-height:1.35}.foot{font-size:clamp(9px,5.2vmin,17px);font-weight:600;opacity:.85}.rows{display:flex;flex-direction:column;gap:clamp(5px,1.5vmin,12px)}.row{display:flex;justify-content:space-between;gap:10px;padding:clamp(6px,1.8vmin,12px) clamp(10px,2.4vmin,16px);border-radius:4px;background:var(--chip);font-size:clamp(11px,6.5vmin,21px);font-weight:600}@media (max-width:260px),(max-height:220px){.face{padding:8px 10px;gap:4px}.foot{display:none!important}.eyebrow{font-size:10px!important}.hero{font-size:clamp(16px,16vmin,24px)!important}.sub{font-size:clamp(10px,7.8vmin,13px)!important}}',
            js: 'let hasBack=false;function setText(id,v){const e=document.getElementById(id);if(e)e.textContent=v==null?"":String(v);}function applyTheme(d){const dark=!d||!d.__theme||d.__theme.isDark!==false;document.body.classList.toggle("day",!dark);}function render(raw){applyTheme(raw);const d=(raw&&raw.myMetric)||raw||{};setText("lbl",d.label||"METRIC");setText("lbl2",d.label||"DETAILS");setText("val",d.value??"—");setText("sum",d.summary||"");setText("ft",d.footer||"");const list=Array.isArray(d.details)?d.details:[];hasBack=list.length>0;const rows=document.getElementById("rows");rows.innerHTML="";list.slice(0,6).forEach(it=>{const r=document.createElement("div");r.className="row";const a=document.createElement("span");a.textContent=String(it.label||"");const b=document.createElement("span");b.textContent=String(it.value||"");r.append(a,b);rows.appendChild(r);});}render(window.HERMES_DATA||{});window.addEventListener("hermes:data",e=>render(e.detail||{}));setInterval(()=>{if(hasBack)document.getElementById("flip").classList.toggle("flipped");},7500);setTimeout(()=>{document.querySelectorAll(".mid,.face.back").forEach(box=>{let dir=1,p=18;setInterval(()=>{const m=box.scrollHeight-box.clientHeight;if(m<=4)return;if(p>0){p--;return;}const n=box.scrollTop+dir*1.1;if(n>=m){box.scrollTop=m;dir=-1;p=22;}else if(n<=0){box.scrollTop=0;dir=1;p=26;}else box.scrollTop=n;},45);});},500);',
            showNow: true,
          },
          null,
          2
        ),
        '```',
        '',
        '## 5. Visual QA & Iteration Loop (Always Inspect What You Built!)',
        '1. Save & test on screen: `save_artifact({ ..., showNow: true })` (or drop it into a multi-size `set_panel` slot like `size: "tiny"` and `size: "small"` to verify dynamic scaling!).',
        '2. Inspect live render: `capture_display_screenshot({ width: 1280, height: 720 })` — returns a real PNG right in the tool response!',
        '3. Check for clipped text, contrast in both Day and Night modes, and overflow scrolling; refine by calling `save_artifact` again with the **same `slug`** (auto-bumps version and refreshes all TVs).',
        '4. Update live values anytime without reloading via `publish_data({ entries: { myMetric: { value: "99.4%" } }, merge: true })`.',
        '',
        '## 6. Auto-Updating Live Feeds (Weather Location, RSS Feeds, JSON Pollers)',
        '- Pass `autoRefresh` in `set_panel` / `show_artifact` or call `configure_live_feed`:',
        '  - **Weather**: `configure_live_feed({ id: "home-weather", provider: "weather", params: { location: "Minneapolis, MN", units: "imperial" }, intervalSeconds: 600 })`',
        '  - **RSS / Atom News**: `configure_live_feed({ id: "news-rss", provider: "rss", params: { urls: ["https://feeds.bbci.co.uk/news/world/rss.xml"], label: "World News" }, intervalSeconds: 300 })`',
        '  - **Public JSON**: `configure_live_feed({ id: "custom-json", provider: "json_url", params: { url: "https://...", extractPath: "data" }, targetDataKey: "myKey", intervalSeconds: 120 })`.',
        '- Call `list_live_feeds({})` to inspect, force-refresh, or remove persisted live feeds.',
      ].join('\n');

      return {
        content: [{ type: 'text', text: guide }],
      };
    }
  );

  server.tool(
    'delete_artifact',
    'Delete a saved reusable artifact by slug.',
    {
      slug: z.string().describe('Slug of the artifact to delete'),
    },
    async ({ slug }) => {
      const deleted = store.deleteArtifact(slug);
      return okJson({ ok: true, deleted, slug });
    }
  );

  server.tool(
    'capture_display_screenshot',
    'Capture a live PNG screenshot of what the Hermes Display website currently looks like so you can visually inspect layout, typography, colors, and custom HTML/CSS/JS artifacts and iterate on them.',
    {
      width: z.number().int().min(640).max(3840).optional().describe('Viewport width in px (default 1280)'),
      height: z.number().int().min(360).max(2160).optional().describe('Viewport height in px (default 720)'),
      waitMs: z
        .number()
        .int()
        .min(500)
        .max(10000)
        .optional()
        .describe('Extra render/animation settle time in ms (default 2500)'),
      saveAsAsset: z
        .boolean()
        .optional()
        .describe('Also save the captured PNG into /assets storage and return its URL'),
    },
    async ({ width = 1280, height = 720, waitMs = 2500, saveAsAsset = false }) => {
      if (typeof hooks.captureLiveScreenshot !== 'function') {
        throw new Error('Live screenshot capture hook is not configured on this server.');
      }
      const pngBuffer = await hooks.captureLiveScreenshot({ width, height, waitMs });
      let asset = null;
      if (saveAsAsset) {
        asset = store.saveAsset({
          filename: `display_screenshot_r${store.state.revision}.png`,
          mimeType: 'image/png',
          buffer: pngBuffer,
          description: `Live display screenshot at revision ${store.state.revision}`,
        });
      }
      const meta = {
        ok: true,
        revision: store.state.revision,
        sceneId: store.state.scene?.id,
        sceneMode: store.state.scene?.mode,
        width,
        height,
        bytes: pngBuffer.length,
        ...(asset ? { asset } : {}),
      };
      return {
        content: [
          { type: 'text', text: JSON.stringify(meta, null, 2) },
          {
            type: 'image',
            data: pngBuffer.toString('base64'),
            mimeType: 'image/png',
          },
        ],
      };
    }
  );

  server.tool(
    'get_auto_query_schedule',
    'Inspect the Hermes Display idle Auto-Query Scheduler (/auto): enabled state, mode (shuffle | sequential | timed), inactivity wait (idleMinutes), rotation interval (intervalMinutes), all scheduled queries with IDs/cadences/run counts, countdown to next auto-run, recent run history, and auto-tile API cache stats.',
    {},
    async () => {
      if (!hooks.autoScheduler) {
        throw new Error('Auto-query scheduler is not configured on this server.');
      }
      const snap = hooks.autoScheduler.getSnapshot();
      const cache = hooks.apiCache ? hooks.apiCache.getStats() : null;
      return okJson({ ok: true, ...snap, ...(cache ? { cache } : {}) });
    }
  );

  server.tool(
    'manage_auto_query_schedule',
    'Add, edit, toggle, delete, or configure automatic idle queries on the Hermes Display Auto-Query Scheduler (/auto). Use this whenever the user asks to schedule recurring dashboard queries, add/remove items from the idle rotation, change shuffle vs sequential vs timed mode, adjust idle/interval minutes, or pause/resume auto-queries.',
    {
      action: z
        .enum(['configure', 'add', 'update', 'delete', 'reset_defaults'])
        .describe('Action to perform on the auto-query schedule'),
      // For action="configure"
      enabled: z.boolean().optional().describe('Enable or pause the auto-query scheduler (for configure) or enable/disable a specific query (for add/update)'),
      mode: z.enum(['shuffle', 'sequential', 'timed']).optional().describe('Rotation mode: shuffle (random non-repeating), sequential (in order), or timed (per-query everyMinutes)'),
      idleMinutes: z.number().int().min(1).max(240).optional().describe('Minutes of user inactivity before automatic queries begin'),
      intervalMinutes: z.number().int().min(1).max(240).optional().describe('Minutes between automatic queries in shuffle/sequential mode'),
      requireActiveViewer: z.boolean().optional().describe('Only run automatic queries when at least one TV/browser viewer is connected'),
      // For action="add" | "update" | "delete"
      id: z.string().optional().describe('Query ID (required for update/delete; call get_auto_query_schedule first to find IDs)'),
      label: z.string().max(80).optional().describe('Short display label for the scheduled query'),
      category: z.string().max(32).optional().describe('Short category tag (e.g. Local, Homelab, Sports, News, Media, Science)'),
      query: z.string().max(1000).optional().describe('Natural-language query that Hermes will run automatically to refresh the TV tiles'),
      everyMinutes: z.number().int().min(1).max(1440).optional().describe('Per-query cadence in minutes (used in timed mode; default 15)'),
    },
    async (args) => {
      const sched = hooks.autoScheduler;
      if (!sched) throw new Error('Auto-query scheduler is not configured on this server.');

      if (args.action === 'configure') {
        const snap = sched.updateConfig({
          ...(args.enabled !== undefined ? { enabled: args.enabled } : {}),
          ...(args.mode !== undefined ? { mode: args.mode } : {}),
          ...(args.idleMinutes !== undefined ? { idleMinutes: args.idleMinutes } : {}),
          ...(args.intervalMinutes !== undefined ? { intervalMinutes: args.intervalMinutes } : {}),
          ...(args.requireActiveViewer !== undefined ? { requireActiveViewer: args.requireActiveViewer } : {}),
        });
        return okJson({ ok: true, action: 'configure', config: snap.config, status: snap.status });
      }
      if (args.action === 'add') {
        if (!args.query || !args.query.trim()) {
          throw new Error('action="add" requires a non-empty query string.');
        }
        const item = sched.addQuery({
          label: args.label,
          category: args.category,
          query: args.query,
          everyMinutes: args.everyMinutes,
          enabled: args.enabled,
        });
        return okJson({ ok: true, action: 'add', item, totalQueries: sched.config.queries.length });
      }
      if (args.action === 'update') {
        if (!args.id) throw new Error('action="update" requires id.');
        const item = sched.updateQuery(args.id, {
          ...(args.label !== undefined ? { label: args.label } : {}),
          ...(args.category !== undefined ? { category: args.category } : {}),
          ...(args.query !== undefined ? { query: args.query } : {}),
          ...(args.everyMinutes !== undefined ? { everyMinutes: args.everyMinutes } : {}),
          ...(args.enabled !== undefined ? { enabled: args.enabled } : {}),
        });
        if (!item) throw new Error(`Scheduled query "${args.id}" not found.`);
        return okJson({ ok: true, action: 'update', item });
      }
      if (args.action === 'delete') {
        if (!args.id) throw new Error('action="delete" requires id.');
        const deleted = sched.deleteQuery(args.id);
        if (!deleted) throw new Error(`Scheduled query "${args.id}" not found.`);
        return okJson({ ok: true, action: 'delete', id: args.id, totalQueries: sched.config.queries.length });
      }
      if (args.action === 'reset_defaults') {
        const snap = sched.resetDefaults();
        return okJson({ ok: true, action: 'reset_defaults', totalQueries: snap.config.queries.length });
      }
      throw new Error(`Unsupported action: ${args.action}`);
    }
  );

  server.tool(
    'run_auto_query_now',
    'Trigger a scheduled auto-query immediately on the Hermes Display Auto-Query Scheduler (/auto). Pass an optional query id, or omit id to run the next query in the active rotation.',
    {
      id: z.string().optional().describe('Optional scheduled query ID to run immediately; omit to run the next scheduled query'),
    },
    async ({ id }) => {
      const sched = hooks.autoScheduler;
      if (!sched) throw new Error('Auto-query scheduler is not configured on this server.');
      const target = id
        ? sched.config.queries.find((q) => q.id === id)
        : sched.config.queries.find((q) => q.enabled);
      if (!target) throw new Error(id ? `Scheduled query "${id}" not found.` : 'No enabled queries available.');
      if (sched.isAutoJobActive() || (typeof sched.isHermesJobRunning === 'function' && sched.isHermesJobRunning())) {
        return okJson({ ok: false, error: 'A Hermes query is already running.' });
      }
      sched.runQueryNow(id || null, 'mcp-now').catch((err) => {
        console.warn('[auto-scheduler] mcp run failed:', err.message);
      });
      return okJson({ ok: true, started: true, queryId: target.id, label: target.label, query: target.query });
    }
  );

  return server;
}

function packHoleFreeGrid(elements, requestedCols = 6, requestedRows = null) {
  if (!Array.isArray(elements) || elements.length === 0) {
    return { columns: 1, rows: 1, elements: [], adjusted: false };
  }
  const n = elements.length;
  // Prevent skinny 1-row strips when agent asks for 5x1 or 6x1 on uniform 1x1 tiles
  const allUnit = elements.every((e) => (Number(e.layout?.colSpan) || 1) === 1 && (Number(e.layout?.rowSpan) || 1) === 1);
  let cols = Math.max(1, Math.min(8, Number(requestedCols) || 3));
  let adjusted = false;
  if (allUnit && cols >= 5 && n <= cols && (requestedRows === 1 || !requestedRows)) {
    cols = n <= 4 ? 2 : n <= 6 ? 3 : 4;
    adjusted = true;
  }

  // Clamp each element's spans to valid bounds
  const items = elements.map((el) => ({
    ...el,
    layout: {
      ...(el.layout || {}),
      colSpan: Math.max(1, Math.min(cols, Number(el.layout?.colSpan) || 1)),
      rowSpan: Math.max(1, Math.min(6, Number(el.layout?.rowSpan) || 1)),
    },
  }));

  function simulateDense(list, numCols) {
    const grid = [];
    const placements = [];
    const ensureRows = (needed) => {
      while (grid.length < needed) grid.push(new Array(numCols).fill(-1));
    };
    const canPlace = (r, c, cs, rs) => {
      if (c + cs > numCols) return false;
      ensureRows(r + rs);
      for (let rr = r; rr < r + rs; rr++) {
        for (let cc = c; cc < c + cs; cc++) {
          if (grid[rr][cc] !== -1) return false;
        }
      }
      return true;
    };
    for (let idx = 0; idx < list.length; idx++) {
      const cs = list[idx].layout.colSpan;
      const rs = list[idx].layout.rowSpan;
      let placed = false;
      for (let r = 0; !placed && r < 24; r++) {
        for (let c = 0; !placed && c < numCols; c++) {
          if (canPlace(r, c, cs, rs)) {
            for (let rr = r; rr < r + rs; rr++) {
              for (let cc = c; cc < c + cs; cc++) grid[rr][cc] = idx;
            }
            placements.push({ idx, r, c, cs, rs });
            placed = true;
          }
        }
      }
    }
    // Trim trailing completely empty rows
    while (grid.length > 1 && grid[grid.length - 1].every((v) => v === -1)) grid.pop();
    return { grid, placements, rows: Math.max(1, grid.length) };
  }

  // Iteratively fill any empty cells by expanding adjacent tiles horizontally or vertically
  for (let pass = 0; pass < 16; pass++) {
    const sim = simulateDense(items, cols);
    let hole = null;
    for (let r = 0; r < sim.rows && !hole; r++) {
      for (let c = 0; c < cols && !hole; c++) {
        if (sim.grid[r][c] === -1) hole = { r, c };
      }
    }
    if (!hole) {
      return { columns: cols, rows: sim.rows, elements: items, adjusted };
    }

    let filled = false;
    // Try expanding a tile immediately to the left of the hole across its entire height
    if (hole.c > 0) {
      const leftIdx = sim.grid[hole.r][hole.c - 1];
      if (leftIdx >= 0) {
        const pl = sim.placements.find((p) => p.idx === leftIdx);
        if (pl && pl.c + pl.cs === hole.c) {
          let allFree = true;
          for (let rr = pl.r; rr < pl.r + pl.rs; rr++) {
            if (!sim.grid[rr] || sim.grid[rr][hole.c] !== -1) {
              allFree = false;
              break;
            }
          }
          if (allFree) {
            items[leftIdx].layout.colSpan += 1;
            adjusted = true;
            filled = true;
          }
        }
      }
    }
    // Otherwise try expanding a tile immediately above the hole down by 1 row
    if (!filled && hole.r > 0) {
      const topIdx = sim.grid[hole.r - 1][hole.c];
      if (topIdx >= 0) {
        const pl = sim.placements.find((p) => p.idx === topIdx);
        if (pl && pl.r + pl.rs === hole.r) {
          let allFree = true;
          for (let cc = pl.c; cc < pl.c + pl.cs; cc++) {
            if (!sim.grid[hole.r] || sim.grid[hole.r][cc] !== -1) {
              allFree = false;
              break;
            }
          }
          if (allFree) {
            items[topIdx].layout.rowSpan += 1;
            adjusted = true;
            filled = true;
          }
        }
      }
    }
    // Fallback: widen the last element placed on the same row or adjust column count
    if (!filled) {
      const onRow = sim.placements.filter((p) => p.r <= hole.r && p.r + p.rs > hole.r);
      if (onRow.length > 0) {
        const last = onRow[onRow.length - 1];
        if (items[last.idx].layout.colSpan < cols) {
          items[last.idx].layout.colSpan += 1;
          adjusted = true;
          filled = true;
        }
      }
    }
    if (!filled) break;
  }

  // Final check — if any hole remains with weird mixed spans, cleanly pack into exact balanced grid
  const finalSim = simulateDense(items, cols);
  let hasRemainingHole = false;
  for (let r = 0; r < finalSim.rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (finalSim.grid[r][c] === -1) hasRemainingHole = true;
    }
  }
  if (hasRemainingHole) {
    const cleanCols = n <= 1 ? 1 : n === 2 ? 2 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
    const cleanRows = Math.ceil(n / cleanCols);
    const rem = cleanCols * cleanRows - n;
    items.forEach((it, i) => {
      it.layout.colSpan = i === n - 1 ? 1 + rem : 1;
      it.layout.rowSpan = 1;
    });
    return { columns: cleanCols, rows: cleanRows, elements: items, adjusted: true };
  }
  return { columns: cols, rows: finalSim.rows, elements: items, adjusted };
}

function displayArtifactBySlug(
  store,
  slug,
  {
    count = 1,
    instances = null,
    sceneLayout = null,
    columns = null,
    data = null,
    animation = 'fade-in',
    addToScene = false,
    overlay = false,
    durationSeconds,
    layout,
  } = {}
) {
  const artifact = store.getArtifact(slug);
  if (!artifact) {
    throw new Error(`Artifact "${slug}" not found.`);
  }
  if (!store.isArtifactEnabled(artifact.slug)) {
    throw new Error(`Artifact "${artifact.slug}" is disabled in Display Settings. Call get_dashboard_briefing() to pick an enabled tile.`);
  }

  const mergedData = {
    ...(artifact.defaultData && typeof artifact.defaultData === 'object' ? artifact.defaultData : {}),
    ...(data && typeof data === 'object' ? data : {}),
  };
  if (Object.keys(mergedData).length > 0) {
    store.publishData({ entries: mergedData, merge: true });
  }

  store.bumpArtifactUse(artifact.slug);

  if (artifact.kind === 'scene' && (!instances || instances.length <= 1) && count <= 1) {
    const sceneDef = {
      ...(artifact.code?.scene || {}),
      title: artifact.code?.scene?.title || artifact.name,
      durationSeconds: durationSeconds ?? artifact.code?.scene?.durationSeconds,
    };
    const scene = store.setScene(sceneDef);
    return { slug: artifact.slug, kind: 'scene', sceneId: scene.id, elementsCount: scene.elements.length };
  }

  const specs =
    Array.isArray(instances) && instances.length > 0
      ? instances
      : Array.from({ length: Math.max(1, Math.min(Number(count) || 1, 12)) }, () => ({}));

  const elements = specs.map((spec, idx) => {
    const perData = spec.data && typeof spec.data === 'object' ? spec.data : null;
    const baseLayout = { ...(layout || {}), ...(spec.layout || {}) };
    const anim = spec.animation || animation || 'fade-in';
    const baseStyle = { ...(spec.style || {}) };

    if (artifact.kind === 'html') {
      return {
        id: spec.id,
        type: 'html',
        title: spec.title || undefined,
        content: {
          html: artifact.code?.html || '',
          css: artifact.code?.css || '',
          js: artifact.code?.js || '',
        },
        props: {
          dataKeys: artifact.dataKeys || [],
          artifactSlug: artifact.slug,
          instanceIndex: idx,
          ...(perData || ['auto-stock-tile', 'auto-qr-tile'].includes(artifact.slug) || data?.weatherKey || data?.newsKey ?
            { instanceData: perData || data } : {}),
          ...((perData || data)?.error ? { loadError: (perData || data).error } : {}),
        },
        layout: baseLayout,
        style: baseStyle,
        animation: anim,
        zIndex: spec.zIndex,
        overlay,
        durationSeconds: overlay || addToScene ? durationSeconds : undefined,
      };
    }
    if (artifact.kind === 'svg') {
      return {
        id: spec.id,
        type: 'svg',
        title: spec.title || artifact.name,
        content: artifact.code?.svg || '',
        props: { artifactSlug: artifact.slug, instanceIndex: idx },
        layout: baseLayout,
        style: baseStyle,
        animation: anim,
        zIndex: spec.zIndex,
        overlay,
        durationSeconds: overlay || addToScene ? durationSeconds : undefined,
      };
    }
    return {
      ...(artifact.code?.element || { type: 'card', title: artifact.name }),
      id: spec.id,
      layout: { ...(artifact.code?.element?.layout || {}), ...baseLayout },
      style: { ...(artifact.code?.element?.style || {}), ...baseStyle },
      animation: anim,
      zIndex: spec.zIndex,
      overlay,
      durationSeconds: overlay || addToScene ? durationSeconds : undefined,
    };
  });

  if (overlay || addToScene) {
    const addedIds = elements.map((el) => store.addElement(el).id);
    return {
      slug: artifact.slug,
      kind: artifact.kind,
      mode: overlay ? 'overlay' : 'added',
      count: addedIds.length,
      elementIds: addedIds,
      elementId: addedIds[0],
    };
  }

  const hasFreeform = elements.some(
    (e) => e.layout && (e.layout.x !== undefined || e.layout.y !== undefined)
  );
  const resolvedLayout =
    sceneLayout ||
    (hasFreeform ? 'freeform' : elements.length > 1 ? 'grid' : 'fullscreen');
  const resolvedCols =
    columns ||
    (elements.length <= 1 ? 1 : elements.length === 2 ? 2 : elements.length <= 4 ? 2 : 3);

  const scene = store.setScene({
    title: artifact.name,
    layout: resolvedLayout,
    columns: resolvedCols,
    durationSeconds,
    elements,
  });
  return {
    slug: artifact.slug,
    kind: artifact.kind,
    mode: resolvedLayout,
    count: scene.elements.length,
    sceneId: scene.id,
    elementIds: scene.elements.map((e) => e.id),
    elementId: scene.elements[0].id,
  };
}
