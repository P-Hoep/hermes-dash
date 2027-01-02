import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_FILE = path.resolve(__dirname, '../seed-artifacts/09-learning-quizzes-games.json');
const CHROME = process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function loadQuizArtifact() {
  const list = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  const tile = list.find((a) => a.slug === 'quiz-trivia-show');
  assert.ok(tile, 'quiz-trivia-show seed artifact must exist');
  return tile;
}

function makeDoc(tile, data) {
  const safeJson = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${tile.css}</style></head><body>${tile.html}<script>
    window.HERMES_DATA = ${safeJson};
    window.addEventListener('message', e => {
      if (e.data && e.data.type === 'hermes:data') {
        window.HERMES_DATA = e.data.data || {};
        window.dispatchEvent(new CustomEvent('hermes:data', { detail: window.HERMES_DATA }));
      }
    });
    ${tile.js}
  </script></body></html>`;
}

describe('quiz-trivia-show live tile', () => {
  it('renders multi-question quizShow.questions payload, flips to reveal answer, and supports single-question choices', async () => {
    const tile = loadQuizArtifact();
    assert.ok(tile.dataKeys.includes('quizShow'));
    assert.ok(tile.dataKeys.includes('questions'));

    const browser = await chromium.launch({ executablePath: CHROME });
    try {
      const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      // 1) Multi-question Dad Joke Quiz Show payload (exact shape sent by live tile agent)
      const dadJokePayload = {
        quizShow: {
          title: 'Dad Joke Quiz Show',
          subtitle: 'Guess the punchline',
          questions: [
            { question: 'Why did the scarecrow win an award?', answer: 'He was outstanding in his field.' },
            { question: "Why don't scientists trust atoms?", answer: 'Because they make up everything.' },
            { question: "I told my computer I needed a break, and now it won't stop sending me what?", answer: 'KitKat ads.' },
          ],
        },
      };
      await page.setContent(makeDoc(tile, dadJokePayload));
      await page.waitForTimeout(100);

      const q1 = await page.evaluate(() => ({
        cat: document.getElementById('cat')?.textContent,
        idx: document.getElementById('idx')?.textContent,
        q: document.getElementById('q')?.textContent,
        ans: document.getElementById('ans')?.textContent,
        sub: document.getElementById('sub')?.textContent,
        flipped: document.getElementById('flip')?.classList.contains('flipped'),
      }));
      assert.equal(q1.cat, 'Dad Joke Quiz Show');
      assert.equal(q1.idx, 'Q1/3');
      assert.equal(q1.q, 'Why did the scarecrow win an award?');
      assert.equal(q1.ans, 'He was outstanding in his field.');
      assert.equal(q1.sub, 'Guess the punchline');
      assert.equal(q1.flipped, false);

      // Wait for automatic 3D flip to answer (6.5s interval)
      await page.waitForFunction(() => document.getElementById('flip')?.classList.contains('flipped'), null, { timeout: 8500 });

      // 2) Classic single-question + choices + explicit revealed:true
      await page.evaluate(() => {
        window.postMessage(
          {
            type: 'hermes:data',
            data: {
              quizShow: {
                category: 'ASTRONOMY',
                question: 'Which planet has the most prominent ring system?',
                choices: ['Mars', 'Saturn', 'Venus', 'Mercury'],
                answer: 'Saturn',
                explanation: 'Saturn’s icy rings span 175,000 miles.',
                revealed: true,
              },
            },
          },
          '*'
        );
      });
      await page.waitForTimeout(100);

      const single = await page.evaluate(() => ({
        cat: document.getElementById('cat')?.textContent,
        q: document.getElementById('q')?.textContent,
        ans: document.getElementById('ans')?.textContent,
        exp: document.getElementById('exp')?.textContent,
        choices: [...document.querySelectorAll('#ch .row')].map((el) => el.textContent),
        flipped: document.getElementById('flip')?.classList.contains('flipped'),
      }));
      assert.equal(single.cat, 'ASTRONOMY');
      assert.equal(single.q, 'Which planet has the most prominent ring system?');
      assert.equal(single.ans, 'Saturn');
      assert.equal(single.exp, 'Saturn’s icy rings span 175,000 miles.');
      assert.deepEqual(single.choices, ['A. Mars', 'B. Saturn', 'C. Venus', 'D. Mercury']);
      assert.equal(single.flipped, true);
      assert.equal(errors.length, 0, `Unexpected errors: ${errors.join('; ')}`);
    } finally {
      await browser.close();
    }
  });
});
