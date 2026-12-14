// "What else could that time have been?" — funny, but true-ish.
// m = minutes it takes for one unit. Figures are rough real-world averages.
import { MIN, hashStr, rng } from './utils.js';

const THINGS = [
  { m: 2, one: 'read a page of a good book', many: 'read {n} pages of a good book' },
  { m: 360, one: 'read an entire novel', many: 'read {n} entire novels', pct: 'read {p}% of a novel' },
  { m: 12, one: 'walked a kilometre', many: 'walked {n} km' },
  { m: 30, one: 'run a 5K', many: 'run {n} 5Ks' },
  { m: 30, one: 'swum a full kilometre', many: 'swum {n} km' },
  { m: 15, one: 'done a language lesson', many: 'done {n} language lessons' },
  { m: 36000, one: 'reached conversational Spanish (~600 h)', many: 'learned conversational Spanish {n} times over', pct: 'gotten {p}% of the way to conversational Spanish' },
  { m: 20, one: 'called someone you love', many: 'called someone you love {n} times' },
  { m: 45, one: 'cooked a proper meal from scratch', many: 'cooked {n} proper meals from scratch' },
  { m: 240, one: 'baked a loaf of sourdough', many: 'baked {n} loaves of sourdough' },
  { m: 20, one: 'taken a real power nap', many: 'taken {n} power naps' },
  { m: 10, one: 'meditated for 10 minutes', many: 'meditated {n} times' },
  { m: 45, one: 'finished a full workout', many: 'finished {n} full workouts' },
  { m: 1 / 30, one: 'done a push-up', many: 'done {n} push-ups', big: true },
  { m: 120, one: 'learned a new song on guitar', many: 'learned {n} new songs on guitar' },
  { m: 60, one: 'written a 1,000-word blog post', many: 'written {n} blog posts' },
  { m: 4700, one: 'written a whole novel draft', many: 'written {n} novel drafts', pct: 'written {p}% of a novel draft' },
  { m: 480, one: 'slept a full night', many: 'slept {n} full nights' },
  { m: 420, one: 'flown New York → London', many: 'flown New York → London {n} times' },
  { m: 2700, one: 'driven coast to coast across the USA', many: 'driven across the USA {n} times', pct: 'driven {p}% of the way across the USA' },
  { m: 9600, one: 'walked the entire Camino de Santiago', many: 'walked the Camino de Santiago {n} times', pct: 'walked {p}% of the Camino de Santiago' },
  { m: 480900, one: 'walked around the entire planet', many: 'walked around the Earth {n} times', pct: 'walked {p}% of the way around the Earth' },
  { m: 4560, one: 'flown to the Moon (Apollo 11 took ~76 h)', many: 'flown to the Moon {n} times', pct: 'covered {p}% of the trip to the Moon' },
  { m: 7200, one: 'completed a full university course', many: 'completed {n} university courses', pct: 'completed {p}% of a university course' },
  { m: 600000, one: 'put in the 10,000 hours to master a craft', many: 'mastered {n} crafts', pct: 'put in {p}% of the 10,000 hours it takes to master a craft' },
  { m: 1200, one: 'learned to touch-type', many: 'learned to touch-type {n} times over', pct: 'gotten {p}% of the way to touch-typing' },
  { m: 90, one: 'assembled a flat-pack bookshelf', many: 'assembled {n} flat-pack bookshelves' },
  { m: 15, one: 'planted a tree', many: 'planted {n} trees' },
  { m: 240, one: 'painted a whole room', many: 'painted {n} rooms' },
  { m: 20, one: 'written a handwritten letter', many: 'written {n} handwritten letters' },
  { m: 1920, one: 'read War and Peace cover to cover', many: 'read War and Peace {n} times', pct: 'read {p}% of War and Peace' },
  { m: 2400, one: 'climbed Kilimanjaro', many: 'climbed Kilimanjaro {n} times', pct: 'climbed {p}% of Kilimanjaro' },
  { m: 30, one: 'learned a magic trick', many: 'learned {n} magic tricks' },
  { m: 480, one: 'gotten first-aid certified', many: 'gotten first-aid certified {n} times' },
  { m: 5, one: 'had a proper stretch', many: 'had {n} proper stretch breaks' },
  { m: 25, one: 'tidied a whole room', many: 'tidied {n} rooms' },
  { m: 180, one: 'volunteered a shift at a food bank', many: 'volunteered {n} shifts at a food bank' },
  { m: 3, one: 'brewed a perfect cup of tea', many: 'brewed {n} perfect cups of tea' },
];

const OPENERS = ['You could have {x}.', 'That’s enough time to have {x}.', 'Instead, you could have {x}.'];
const TAILS = ['', '', ' Just saying.', ' No pressure.', ' Food for thought.'];

function candidates(ms) {
  const minutes = ms / MIN;
  const out = [];
  for (const t of THINGS) {
    const n = minutes / t.m;
    if (n >= 0.95) {
      const r = Math.max(1, Math.round(n));
      let score = 0;
      if (r <= 12) score = 3;
      else if (r <= 60) score = 2;
      else if (t.big && r <= 3000) score = 2;
      else if (r <= 400) score = 1;
      if (!score) continue;
      const text = r === 1 ? t.one : t.many.replace('{n}', r.toLocaleString('en'));
      out.push({ text, score });
    } else if (t.pct && n >= 0.01) {
      const p = n * 100;
      const ps = p < 10 ? p.toFixed(1).replace(/\.0$/, '') : String(Math.round(p));
      out.push({ text: t.pct.replace('{p}', ps), score: p >= 5 ? 2 : 1 });
    }
  }
  return out;
}

/** Returns a sentence for a duration. `seed` keeps it stable; `shift` cycles to another one. */
export function compare(ms, seed = '', shift = 0) {
  if (ms < MIN) return 'Barely a blink. Keep it that way.';
  const list = candidates(ms);
  if (!list.length) return 'That’s a lot of time. Seriously.';
  const rand = rng(hashStr(seed));
  const tiers = [3, 2, 1].flatMap((score) =>
    list
      .filter((c) => c.score === score)
      .map((c) => ({ c, k: rand() }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.c),
  );
  const pick = tiers[((shift % tiers.length) + tiers.length) % tiers.length];
  const opener = OPENERS[Math.floor(rand() * OPENERS.length)];
  const tail = TAILS[Math.floor(rand() * TAILS.length)];
  return opener.replace('{x}', pick.text) + tail;
}
