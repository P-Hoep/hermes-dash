export const TEST_IMG =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#0f766e"/></linearGradient></defs>' +
      '<rect width="640" height="420" fill="url(#g)"/><circle cx="320" cy="210" r="95" fill="#fbbf24" opacity="0.8"/>' +
      '</svg>'
  ).toString('base64');

export const SAMPLE_PAYLOADS = {
  'comparison-versus-tile': {
    title: 'ARRIVAL vs DUNE',
    left: { name: 'Arrival (2016)', badge: '★ 7.9', points: ['Intimate sci-fi', 'Linguistics focus', '116 min'] },
    right: { name: 'Dune: Part Two', badge: '★ 8.5', points: ['Epic desert scale', 'IMAX spectacle', '166 min'] },
    rows: [{ label: 'Director', left: 'D. Villeneuve', right: 'D. Villeneuve' }],
    verdict: 'Both sci-fi masterpieces',
  },
  'timeline-milestones-tile': {
    title: 'SPACEFLIGHT TIMELINE',
    events: [
      { year: '1957', title: 'Sputnik 1', detail: 'First orbital satellite' },
      { year: '1969', title: 'Apollo 11', detail: 'First Moon landing' },
      { year: '2021', title: 'JWST Launch', detail: 'Infrared deep-space telescope' },
    ],
  },
  'checklist-itinerary-tile': {
    title: 'TOKYO DAY 1',
    subtitle: 'Shibuya & Meiji Shrine',
    items: [
      { time: '09:00', label: 'Meiji Jingu Shrine', done: true },
      { time: '14:00', label: 'Shibuya Sky Deck', done: false },
      { time: '19:00', label: 'Omoide Yokocho', done: false },
    ],
  },
  'pros-cons-matrix-tile': {
    title: 'OLED TV UPGRADE',
    pros: ['Infinite contrast', 'Instant response', 'Wide viewing angle'],
    cons: ['Higher price', 'Dimmer in bright rooms'],
    verdict: 'Top pick for movie nights',
  },
  'ascii-table-tile': {
    title: 'LOCAL LLM SPEED',
    badge: 'GPU',
    headers: ['Model', 'Tok/s', 'VRAM'],
    rows: [
      ['Llama-3 8B', 142, '5.2G'],
      ['Qwen-2.5 14B', 84, '9.1G'],
      ['DeepSeek-R1', 61, '12.4G'],
    ],
    barColumn: 1,
    footer: 'Measured locally',
  },
  'auto-joke-tile': {
    jokes: [{ category: 'DAD JOKE', setup: 'Why did the scarecrow win an award?', punchline: 'He was outstanding in his field.' }],
  },
  'auto-aqi-pollen-tile': {
    location: 'Minneapolis',
    aqi: 28,
    category: 'GOOD',
    pm25: 6.4,
    uv: 2.1,
    ozone: 42,
    hourly: [{ hour: '13:00', aqi: 30, uv: 2.4 }],
    updatedAt: new Date().toISOString(),
  },
  'auto-flight-radar-tile': {
    location: 'Minneapolis',
    radiusKm: 110,
    status: 'LIVE',
    flights: [
      { callsign: 'DAL412', country: 'United States', altFt: 34000, speedKt: 462, heading: 95, dx: 0.25, dy: -0.3 },
      { callsign: 'SCX108', country: 'United States', altFt: 11200, speedKt: 285, heading: 215, dx: -0.4, dy: 0.22 },
    ],
  },
  'auto-art-museum-tile': {
    title: 'The Great Wave off Kanagawa',
    artist: 'Katsushika Hokusai',
    year: 'c. 1831',
    medium: 'Polychrome woodblock print',
    origin: 'Japan',
    museum: 'Art Institute of Chicago',
    imageUrl: TEST_IMG,
  },
  'auto-hackernews-tile': {
    label: 'HACKER NEWS · TOP',
    stories: [
      { title: 'Show HN: Self-hosted Windows Live Tiles Wall for AI Agents', points: 412, comments: 89, author: 'phoep', domain: 'github.com' },
      { title: 'Writing a CRT Terminal Skin in Pure CSS', points: 274, comments: 51, author: 'dev', domain: 'furr.ai' },
    ],
  },
  'auto-country-tile': {
    name: 'Japan',
    officialName: 'Japan',
    code: 'JP',
    capital: 'Tokyo',
    population: '124.5M',
    areaKm2: '377,975',
    region: 'Eastern Asia · Asia',
    currencies: 'Japanese yen (¥)',
    languages: 'Japanese',
    timezone: 'UTC+09:00',
    flagUrl: TEST_IMG,
  },
  'auto-github-repo-tile': {
    fullName: 'P-Hoep/hermes-dash',
    owner: 'P-Hoep',
    name: 'hermes-dash',
    description: 'Self-hosted Windows Live Tiles visual wall controlled by AI over MCP.',
    stars: '1.2k',
    forks: '84',
    issues: '3',
    language: 'JavaScript',
    license: 'MIT',
    latestRelease: 'v2.4.0',
    topics: ['mcp', 'dashboard', 'live-tiles'],
  },
  'mcp-jackett-search-tile': {
    mcp_jackett: {
      count: 12,
      indexers: [
        { id: 'thepiratebay', name: 'The Pirate Bay', lastError: null },
        { id: 'yts', name: 'YTS', lastError: null },
        { id: 'nyaasi', name: 'Nyaa.si', lastError: null },
      ],
      updatedAt: new Date().toISOString(),
    },
  },
  'mcp-docker-logs-tile': {
    mcp_docker_logs: {
      since: '1h',
      totalErrors: 14,
      containers: [
        { host: 'oliver', container: 'hermes-agent', count: 8 },
        { host: 'oliver', container: 'searxng', count: 6 },
      ],
      recentErrors: [{ container: 'hermes-agent', line: 'Upstream fetch timeout — retrying' }],
      updatedAt: new Date().toISOString(),
    },
  },
  'live-ascii-clock-tile': {
    timezone: 'America/Chicago',
    label: 'SYS // CLOCK',
  },
  'auto-multi-photo-tile': {
    title: 'MINNEAPOLIS HIGHLIGHTS',
    layout: 'carousel',
    intervalSec: 6,
    items: [
      { query: 'Stone Arch Bridge', title: 'Stone Arch Bridge', text: '1883 granite viaduct over the Mississippi River.', imageUrl: TEST_IMG },
      { query: 'Minnehaha Falls', title: 'Minnehaha Falls', text: '53-foot urban waterfall in Minnehaha Park.', imageUrl: TEST_IMG },
      { query: 'Lake of the Isles', title: 'Chain of Lakes', text: '22 miles of connected shoreline trails.', imageUrl: TEST_IMG },
    ],
  },
};
