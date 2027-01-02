import { SAMPLE_PAYLOADS } from './extended-samples.mjs';
// Tiny local valid SVG data URI for image-based tiles so tests never depend on external CDNs
const TEST_IMG =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs>' +
      '<rect width="640" height="480" fill="url(#g)"/><circle cx="320" cy="240" r="120" fill="#38bdf8" opacity="0.6"/>' +
      '</svg>'
  ).toString('base64');

const TEST_QR =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/>' +
      '<rect x="2" y="2" width="5" height="5" fill="#000"/><rect x="14" y="2" width="5" height="5" fill="#000"/>' +
      '<rect x="2" y="14" width="5" height="5" fill="#000"/><rect x="9" y="9" width="3" height="3" fill="#000"/></svg>'
  ).toString('base64');

const BILL_CLINTON_DECK = {
  topic: 'Bill Clinton',
  flashcardDeck: [
    { front: "What is Bill Clinton's full name?", back: 'William Jefferson Clinton, born William Jefferson Blythe III on August 19, 1946' },
    { front: 'Which presidency number and years?', back: '42nd President of the United States, 1993 to 2001' },
    { front: 'Which state is he from?', back: 'Arkansas' },
    { front: 'Who did he defeat for president?', back: 'George H. W. Bush (1992), then Bob Dole (1996)' },
    { front: 'Who is he married to?', back: 'Hillary Clinton' },
  ],
};

const MULTI_JEOPARDY_CLUES = [
  { category: 'SOLAR SYSTEM', value: 200, clue: 'This seventh planet from the Sun rotates on its side at a 98-degree tilt.', response: 'What is Uranus?', year: 2021 },
  { category: 'SOLAR SYSTEM', value: 400, clue: 'Olympus Mons, the tallest volcano in the solar system, rises on this planet.', response: 'What is Mars?', year: 2020 },
  { category: 'SOLAR SYSTEM', value: 600, clue: 'A giant hexagonal jet-stream storm swirls over this ringed planet’s north pole.', response: 'What is Saturn?', year: 2022 },
  { category: 'SOLAR SYSTEM', value: 800, clue: 'Named for a sea god, this ice giant has supersonic winds exceeding 1,200 mph.', response: 'What is Neptune?', year: 2019 },
];

function sampleDataFor(slug) {
  const nowIso = new Date().toISOString();
  const baseWeather = {
    location: 'Minneapolis, MN',
    temperature: 42,
    feelsLike: 37,
    high: 48,
    low: 29,
    condition: 'cloudy',
    conditionText: 'Partly Cloudy',
    windSpeed: 8,
    windUnit: 'mph',
    windDir: 'NW',
    windGust: 14,
    humidity: 64,
    unit: '°F',
    sunriseIso: new Date(Date.now() - 2 * 3600e3).toISOString(),
    sunsetIso: new Date(Date.now() + 5 * 3600e3).toISOString(),
    hourly: Array.from({ length: 12 }, (_, i) => ({
      time: new Date(Date.now() + i * 3600e3).toISOString(),
      hour_label: `${(9 + i) % 12 || 12} ${9 + i >= 12 ? 'PM' : 'AM'}`,
      temp: 40 + (i % 5),
      precipProb: i * 5,
    })),
    days: [
      { day: 'Mon', high: 48, low: 30, condition: 'sunny', precipProb: 10 },
      { day: 'Tue', high: 51, low: 33, condition: 'cloudy', precipProb: 20 },
      { day: 'Wed', high: 45, low: 28, condition: 'rain', precipProb: 70 },
    ],
    updatedAt: nowIso,
  };

  const map = {
    'hermes-answer-tile': {
      title: 'POUR-OVER RATIO',
      badge: 'SUMMARY',
      summary: 'Use a 1:16 coffee-to-water ratio (20g medium-fine coffee to 320g water at 200°F) for a balanced cup.',
      bullets: ['Bloom with 45g water for 45 seconds', 'Finish total pour around 2:45–3:15', 'Grind finer if sour, coarser if bitter'],
      footer: 'Hermes Summary',
      color: 'teal',
    },
    'auto-qr-tile': { url: 'https://github.com/P-Hoep/hermes-dash', qrImage: TEST_QR },
    'auto-photo-tile': { query: 'aurora', imageUrl: TEST_IMG, photos: [{ url: TEST_IMG, title: 'Aurora' }] },
    'auto-ascii-photo-tile': { query: 'aurora', style: 'color', imageUrl: TEST_IMG, photos: [{ url: TEST_IMG, title: 'Aurora', source: 'pixabay' }] },
    'auto-gif-tile': { query: 'cat', gifUrl: TEST_IMG },
    'auto-video-tile': { query: 'ocean', posterUrl: TEST_IMG },
    'auto-movie-tile': { query: 'Arrival', title: 'Arrival', year: '2016', rating: '★ 7.9', overview: 'A linguist works to communicate with aliens.', imageUrl: TEST_IMG },
    'auto-imagine-tile': { prompt: 'cyberpunk city', imageUrl: TEST_IMG },
    'auto-youtube-tile': { query: 'space', videoId: 'abc', title: 'Exploring Deep Space', channel: 'Cosmos Lab', description: 'Journey beyond the solar system.', imageUrl: TEST_IMG },
    'auto-wiki-card': { topic: 'Octopus', title: 'Octopus', subtitle: 'Marine mollusk', summary: 'Octopuses are soft-bodied eight-limbed mollusks with three hearts and blue copper-based blood.', imageUrl: TEST_IMG },
    'auto-weather-tile': { location: 'Minneapolis, MN', ...baseWeather },
    'auto-news-tile': { label: 'Tech News', headlines: [{ title: 'New telescope captures distant exoplanet', source: 'Science Daily' }, { title: 'Open-source display project ships live tiles', source: 'Dev Wire' }], updatedAt: nowIso },
    'auto-trivia-tile': { questions: [{ category: 'Science', question: 'What is the chemical symbol for gold?', answer: 'Au' }, { category: 'Space', question: 'Which planet is closest to the Sun?', answer: 'Mercury' }] },
    'auto-map-tile': { title: 'Minneapolis', address: 'Minneapolis, MN', lat: 44.9778, lon: -93.265 },
    'auto-sports-tile': { league: 'NFL', games: [{ league: 'NFL', status: 'Final', away: 'GB', awayScore: 17, home: 'MIN', homeScore: 24, name: 'GB @ MIN' }] },
    'auto-crypto-tile': { coin: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', price: 94250, change24h: 3.4, marketCap: 1.85e12, sparkline: [90, 91, 93, 92, 94, 95] },
    'auto-stock-tile': { symbol: 'AAPL', price: 237.45, percent: 0.91, high: 239.1, low: 234.8, asOf: nowIso },
    'auto-word-tile': { word: 'Petrichor', phonetic: '/ˈpɛt.rɪ.kɔːr/', partOfSpeech: 'noun', definition: 'A pleasant smell that frequently accompanies the first rain after dry weather.', example: 'The warm petrichor rose from the garden path.' },
    'auto-book-tile': { query: 'Dune', title: 'Dune', author: 'Frank Herbert', year: '1965', rating: '★ 4.7', blurb: 'On the desert planet Arrakis, Paul Atreides leads a desert revolution.', coverUrl: TEST_IMG },
    'auto-space-tile': { mode: 'launch', provider: 'SpaceX', status: 'Go', mission: 'Starlink Group 12', pad: 'LC-39A', net: new Date(Date.now() + 7200e3).toISOString() },
    'auto-joke-tile': { setup: 'Why do octopuses never lose a fight?', punchline: 'Because they are always well-armed.' },
    'auto-quote-tile': { quote: 'Somewhere, something incredible is waiting to be known.', author: 'Carl Sagan' },
    'auto-cocktail-tile': { title: 'Old Fashioned', subtitle: 'Classic Whiskey', imageUrl: TEST_IMG, ingredients: [{ item: 'Bourbon', amount: '2 oz' }, { item: 'Bitters', amount: '2 dashes' }], instructions: 'Stir over a large ice cube and garnish with orange peel.' },
    'auto-meal-tile': { title: 'Pad Thai', subtitle: 'Thai · Noodles', imageUrl: TEST_IMG, ingredients: [{ item: 'Rice Noodles', amount: '8 oz' }, { item: 'Tamarind', amount: '2 tbsp' }], instructions: 'Stir-fry noodles with tamarind sauce, egg, and peanuts.' },
    'auto-pokemon-tile': { id: 94, name: 'Gengar', types: ['ghost', 'poison'], genus: 'Shadow Pokémon', heightM: 1.5, weightKg: 40.5, flavor: 'Lurks in shadows to steal warmth.', stats: { hp: 60, atk: 65, def: 60, spd: 110 }, imageUrl: TEST_IMG },
    'auto-history-today-tile': { dateLabel: 'JAN 1', events: [{ year: 1863, text: 'The Emancipation Proclamation takes effect.', imageUrl: TEST_IMG }, { year: 1983, text: 'ARPANET officially adopts TCP/IP.', imageUrl: TEST_IMG }] },
    'auto-sun-moon-tile': { location: 'Minneapolis, MN', sunriseIso: baseWeather.sunriseIso, sunsetIso: baseWeather.sunsetIso, moon: { name: 'Waxing Gibbous', phase: 0.35, illumination: 78 } },
    'auto-aurora-forecast-tile': { kp: 5.2, storm: 'G1 MINOR', verdict: 'Visible on northern horizon', history: [2, 3, 4, 5.2, 4.8, 3.9] },
    'auto-earthquake-tile': { total24h: 42, top: { mag: 5.8, place: '62 km W of Anchorage, AK', depthKm: 34, lat: 61.2, lon: -149.9 }, quakes: [{ place: 'Anchorage, AK', mag: 5.8 }, { place: 'Honshu, Japan', mag: 5.1 }] },
    'auto-reddit-tile': { subreddit: 'r/EarthPorn', posts: [{ title: 'Sunrise over Banff Lake', score: 14200, imageUrl: TEST_IMG }] },
    'auto-transit-traffic-tile': { from: 'Minneapolis', to: 'MSP Airport', minutes: 18, miles: 12.4, lat: 44.88, lon: -93.22, updatedAt: nowIso },
    'auto-webshot-tile': { url: 'https://example.com', domain: 'example.com', title: 'Example Domain', imageUrl: TEST_IMG, capturedAt: nowIso },
    'auto-llm-tile': { title: 'SPACE FACT', text: 'A day on Venus is longer than a year on Venus.', backTitle: 'WHY?', backText: 'Venus spins backward once every 243 Earth days, slower than its 225-day orbit.' },
    'auto-jeopardy-tile': { topic: 'Solar System', clues: MULTI_JEOPARDY_CLUES },
    'jeopardy-trivia-grid': {
      jeopardyBoard: {
        categories: ['SOLAR SYSTEM', 'SCIENCE', 'HISTORY'],
        clues: MULTI_JEOPARDY_CLUES.map(c => ({ category: c.category, value: `$${c.value}`, clue: c.clue, answer: c.response })),
      },
    },
    'flashcard-study-deck': BILL_CLINTON_DECK,
    'auto-nasa-tile': { mode: 'apod', title: 'Pillars of Creation', date: '2027-01-01', copyright: 'NASA / JWST', explanation: 'Towering columns of interstellar gas and dust in the Eagle Nebula.', imageUrl: TEST_IMG },
    'auto-firecrawl-tile': { url: 'https://example.com', domain: 'example.com', title: 'Weekly Digest', summary: 'Top engineering releases and benchmarks from this week.', points: ['Faster rendering pipeline', 'Lower memory usage'], scrapedAt: nowIso },
    'live-svg-canvas': { title: 'VECTOR', svg: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40" fill="#38bdf8"/></svg>', flipNotes: 'Rendered cleanly in sandbox.' },
    'live-cellular-automata': { rule: 'life', palette: 'cyan', simTitle: 'Conway Heading Should Stay Hidden' },
    'live-pixel-canvas': { artTitle: 'OCTOPUS', pixels: ['..PPPP..', '.PPPPPP.', '.PWPPWP.', '.PPPPPP.', '..P..P..'] },
    'chart-bar': { title: 'Bike Rides', unit: 'mi', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], values: [12, 7, 18, 10, 15] },
    'chart-line': { title: 'Temp Trend', unit: '°F', labels: ['9a', '12p', '3p', '6p'], values: [38, 45, 49, 41] },
    'chart-area': { title: 'CPU Load', unit: '%', labels: ['1m', '2m', '3m', '4m'], values: [22, 35, 29, 41] },
    'chart-donut': { title: 'Storage', unit: 'GB', labels: ['Movies', 'Music', 'Books', 'Free'], values: [420, 120, 45, 315] },
    'chart-spark': { title: 'Latency', unit: 'ms', values: [14, 16, 12, 18, 13, 15] },
    'glance-sun': baseWeather,
    'glance-trend': baseWeather,
    'glance-rain': baseWeather,
    'glance-wind': baseWeather,
    'glance-world': { timezone: 'Europe/London', label: 'London' },
    'rain-next-hours': { rainHours: { verdict: 'Dry next 4 hours', hours: baseWeather.hourly.slice(0, 4) } },
    'weather-severe-alert': { weatherAlert: { severity: 'Advisory', headline: 'Winter Weather Advisory', area: 'Twin Cities Metro', expires: '6:00 PM' } },
    'morning-daily-briefing': { weather: baseWeather, news: { headlines: [{ title: 'Clear skies expected this afternoon' }] } },
    'kitchen-timer-multi': { kitchenTimers: { timers: [{ label: 'Pasta', seconds: 420 }, { label: 'Sauce', seconds: 900 }] } },
    'hermes-task-pipeline': { pipeline: { name: 'Build Pipeline', status: 'Running', percent: 65, steps: [{ label: 'Compile', done: true }, { label: 'Test', active: true }] } },
    'recipe-step-chef': { recipe: { name: 'Carbonara', stepNumber: 2, totalSteps: 5, instruction: 'Whisk egg yolks with Pecorino Romano and black pepper.', ingredients: [{ name: 'Eggs', amount: '4' }, { name: 'Pecorino', amount: '1 cup' }] } },
    'delayed-jobs-board': { delayedJobs: { jobs: [{ label: 'Morning alarm', nextRun: '7:00 AM', state: 'Armed' }] } },
    'download-filing-guard': { filingGuard: { items: [{ name: 'Dune.2021.mkv', stage: 'Ready' }] } },
    'voice-memory-profile': { voiceMemory: { items: [{ key: 'City', value: 'Minneapolis' }, { key: 'Units', value: 'Imperial' }] } },
    'voice-choice-board': { voiceChoice: { prompt: 'Say a number', candidates: [{ title: 'Arrival', subtitle: '2016' }, { title: 'Interstellar', subtitle: '2014' }] } },
    'misheard-name-resolver': { resolver: { spoken: 'Doon', candidates: [{ title: 'Dune', provider: 'Jellyfin' }] } },
    'speaker-health-map': { satellites: [{ name: 'Living Room Echo', state: 'Idle', volume: 40 }] },
    'library-bridge-health': { bridges: [{ name: 'Jellyfin', status: 'OK' }, { name: 'Navidrome', status: 'OK' }] },
    'automation-repairs-health': { automations: [{ name: 'Night Dim', state: 'On' }] },
    'entry-lock-timeline': { entries: [{ name: 'Front Door', state: 'Locked' }] },
    'blender-render-studio': { blender: { scene: 'Spaceship.blend', status: 'Rendering', percent: 72, frame: 72, totalFrames: 100, eta: '2m 15s' } },
  };

  if (SAMPLE_PAYLOADS[slug]) return SAMPLE_PAYLOADS[slug];
  if (map[slug]) return map[slug];
  if (slug.startsWith('mcp-')) {
    return {
      mcpView: {
        title: slug.replace('mcp-', '').replace('-live', '').toUpperCase(),
        subtitle: 'Live Test View',
        status: 'ONLINE',
        hero: '42',
        rows: [
          { label: 'Primary Service', value: 'Healthy' },
          { label: 'Active Items', value: '12' },
          { label: 'Latency', value: '14 ms' },
        ],
        footer: 'Verified Live',
        updatedAt: nowIso,
      },
    };
  }
  return null;
}
export { BILL_CLINTON_DECK, MULTI_JEOPARDY_CLUES, sampleDataFor };
