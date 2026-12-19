// "What else could that time have been?" — funny, but true-ish.
// m = minutes it takes for one unit. Figures are rough real-world averages.
import { MIN, hashStr, rng, fmtDur } from './utils.js';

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

/* ---------- hobbies: "what you could have done" in the user's own terms ---------- */
// k = keywords (English + Hebrew) matched against what the user typed.
const HOBBIES = [
  { k: ['guitar', 'גיטרה'], u: [
    { m: 120, one: 'learned a new song on guitar', many: 'learned {n} new songs on guitar' },
    { m: 20, one: 'done a solid guitar practice', many: 'done {n} guitar practice sessions' } ] },
  { k: ['piano', 'keyboard', 'פסנתר', 'קלידים'], u: [
    { m: 120, one: 'learned a new piece on piano', many: 'learned {n} new pieces on piano' },
    { m: 20, one: 'done a focused piano practice', many: 'done {n} piano practice sessions' } ] },
  { k: ['music', 'sing', 'drum', 'violin', 'ukulele', 'מוזיקה', 'שירה', 'תופים', 'כינור', 'יוקלילי'], u: [
    { m: 120, one: 'learned a whole new song', many: 'learned {n} new songs' },
    { m: 20, one: 'done a music practice session', many: 'done {n} music practice sessions' } ] },
  { k: ['read', 'book', 'קריאה', 'ספר', 'ספרים'], u: [
    { m: 2, one: 'read a page', many: 'read {n} pages' },
    { m: 25, one: 'read a full chapter', many: 'read {n} chapters' },
    { m: 360, one: 'finished a whole book', many: 'finished {n} books', pct: 'read {p}% of a book' } ] },
  { k: ['run', 'jog', 'ריצה', 'לרוץ'], u: [
    { m: 6, one: 'run a kilometre', many: 'run {n} km' },
    { m: 30, one: 'run a 5K', many: 'run {n} 5Ks' },
    { m: 1500, one: 'trained for a half-marathon', many: 'trained for {n} half-marathons', pct: 'done {p}% of a half-marathon training plan' } ] },
  { k: ['gym', 'workout', 'fitness', 'lift', 'crossfit', 'כושר', 'חדר כושר', 'אימון', 'משקולות'], u: [
    { m: 45, one: 'finished a full workout', many: 'finished {n} full workouts' },
    { m: 1 / 30, one: 'done a push-up', many: 'done {n} push-ups', big: true } ] },
  { k: ['yoga', 'pilates', 'יוגה', 'פילאטיס'], u: [
    { m: 60, one: 'taken a full class', many: 'taken {n} full classes' },
    { m: 15, one: 'done a short flow', many: 'done {n} short 15-minute flows' } ] },
  { k: ['swim', 'שחייה', 'לשחות'], u: [
    { m: 30, one: 'swum a kilometre', many: 'swum {n} km' },
    { m: 1.5, one: 'swum a 50 m lap', many: 'swum {n} laps (50 m)' } ] },
  { k: ['bike', 'cycl', 'אופניים', 'רכיבה'], u: [
    { m: 3, one: 'ridden a kilometre', many: 'ridden {n} km' },
    { m: 120, one: 'done a proper long ride', many: 'done {n} long rides' } ] },
  { k: ['hike', 'hiking', 'walk', 'טיול', 'טיולים', 'הליכה', 'טרק'], u: [
    { m: 15, one: 'hiked a kilometre', many: 'hiked {n} km' },
    { m: 9600, one: 'walked the entire Israel National Trail', many: 'walked the Israel National Trail {n} times', pct: 'walked {p}% of the Israel National Trail' } ] },
  { k: ['draw', 'sketch', 'paint', 'art', 'ציור', 'רישום', 'אמנות', 'סקיצה'], u: [
    { m: 20, one: 'made a sketch', many: 'made {n} sketches' },
    { m: 180, one: 'finished a full painting', many: 'finished {n} paintings' } ] },
  { k: ['cook', 'bak', 'בישול', 'אפייה', 'לבשל', 'לאפות'], u: [
    { m: 45, one: 'cooked a proper meal', many: 'cooked {n} proper meals' },
    { m: 240, one: 'baked a loaf of bread', many: 'baked {n} loaves of bread' },
    { m: 30, one: 'learned a new recipe', many: 'learned {n} new recipes' } ] },
  { k: ['language', 'spanish', 'english', 'french', 'german', 'arabic', 'japanese', 'שפה', 'שפות', 'ספרדית', 'אנגלית', 'צרפתית', 'גרמנית', 'ערבית', 'יפנית'], u: [
    { m: 15, one: 'done a language lesson', many: 'done {n} language lessons' },
    { m: 2, one: 'learned a new word', many: 'learned {n} new words', big: true },
    { m: 36000, one: 'reached conversational level', many: 'reached conversational level {n} times', pct: 'gotten {p}% of the way to conversational' } ] },
  { k: ['code', 'coding', 'program', 'develop', 'תכנות', 'פיתוח', 'קוד'], u: [
    { m: 30, one: 'solved a coding challenge', many: 'solved {n} coding challenges' },
    { m: 240, one: 'shipped a small side-project feature', many: 'shipped {n} side-project features' } ] },
  { k: ['chess', 'שחמט'], u: [
    { m: 20, one: 'played a rapid chess game', many: 'played {n} rapid chess games' },
    { m: 30, one: 'studied an opening', many: 'studied {n} chess openings' } ] },
  { k: ['photo', 'צילום'], u: [
    { m: 60, one: 'gone on a photo walk', many: 'gone on {n} photo walks' },
    { m: 15, one: 'edited a great shot', many: 'edited {n} great shots' } ] },
  { k: ['writ', 'blog', 'poem', 'כתיבה', 'לכתוב', 'שירים', 'בלוג'], u: [
    { m: 1 / 17, one: 'written a word', many: 'written {n} words', big: true },
    { m: 60, one: 'written a full blog post', many: 'written {n} blog posts' } ] },
  { k: ['dance', 'ריקוד', 'לרקוד'], u: [
    { m: 60, one: 'taken a dance class', many: 'taken {n} dance classes' },
    { m: 120, one: 'learned a full choreography', many: 'learned {n} choreographies' } ] },
  { k: ['meditat', 'mindful', 'מדיטציה'], u: [
    { m: 10, one: 'meditated for 10 minutes', many: 'meditated {n} times' } ] },
  { k: ['garden', 'plant', 'גינון', 'גינה', 'צמחים'], u: [
    { m: 15, one: 'planted something new', many: 'planted {n} new plants' },
    { m: 90, one: 'redone a whole garden bed', many: 'redone {n} garden beds' } ] },
  { k: ['surf', 'גלישה'], u: [
    { m: 90, one: 'had a surf session', many: 'had {n} surf sessions' } ] },
  { k: ['climb', 'boulder', 'טיפוס', 'בולדר'], u: [
    { m: 10, one: 'climbed a route', many: 'climbed {n} routes' },
    { m: 120, one: 'had a full climbing session', many: 'had {n} climbing sessions' } ] },
  { k: ['football', 'soccer', 'basketball', 'tennis', 'padel', 'כדורגל', 'כדורסל', 'טניס', 'פאדל'], u: [
    { m: 60, one: 'played a full game', many: 'played {n} games' },
    { m: 30, one: 'done a skills drill', many: 'done {n} skills drills' } ] },
  { k: ['friend', 'family', 'kids', 'חברים', 'משפחה', 'ילדים'], u: [
    { m: 20, one: 'called someone you love', many: 'called someone you love {n} times' },
    { m: 120, one: 'had a long dinner with them', many: 'had {n} long dinners with them' } ] },
];
const HOBBY_GENERIC = [
  { generic: true, m: 30, one: 'had a half-hour of {h}', many: 'had {n} half-hour sessions of {h}' },
  { generic: true, m: 60, one: 'spent an hour on {h}', many: 'spent {n} hours on {h}' },
];

function hobbyUnits(hobby) {
  const t = hobby.toLowerCase();
  const match = HOBBIES.find((x) => x.k.some((k) => t.includes(k)));
  return (match ? [...match.u, ...HOBBY_GENERIC] : HOBBY_GENERIC).map((u) => ({ ...u, h: hobby }));
}

/* ---------- addiction types: what that time *in the addiction* adds up to ---------- */
export const KINDS = [
  { id: 'social', label: 'Social media', noun: 'social media', u: [
    { m: 0.1, one: 'scrolled past a post', many: 'scrolled past ~{n} posts', big: true },
    { m: 1 / 3, one: 'scrolled a metre of feed', many: 'scrolled ~{n} metres of feed with your thumb', big: true } ] },
  { id: 'shorts', label: 'Short videos (Reels / TikTok / Shorts)', noun: 'short videos', u: [
    { m: 0.5, one: 'watched a short video', many: 'watched ~{n} short videos', big: true } ] },
  { id: 'gaming', label: 'Gaming', noun: 'gaming', u: [
    { m: 20, one: 'played a match', many: 'played ~{n} matches' },
    { m: 2400, one: 'played through a whole 40-hour game', many: 'played through {n} full 40-hour games', pct: 'played {p}% of a 40-hour game' } ] },
  { id: 'streaming', label: 'TV & streaming', noun: 'TV', u: [
    { m: 45, one: 'watched an episode', many: 'watched ~{n} episodes' },
    { m: 450, one: 'binged a full season', many: 'binged {n} full seasons', pct: 'binged {p}% of a season' } ] },
  { id: 'smoking', label: 'Smoking', noun: 'smoking', u: [
    { m: 6, one: 'smoked a cigarette', many: 'smoked ~{n} cigarettes' },
    { m: 120, one: 'smoked a whole pack', many: 'smoked ~{n} packs', pct: 'smoked {p}% of a pack' },
    { fmt: (ms) => `lost about ${fmtDur((ms / 6) * 20)} of life expectancy (≈20 min per cigarette)` } ] },
  { id: 'vaping', label: 'Vaping', noun: 'vaping', u: [
    { m: 5, one: 'took a vape break', many: 'took ~{n} vape breaks' },
    { m: 0.5, one: 'took a puff', many: 'took ~{n} puffs of nicotine', big: true } ] },
  { id: 'alcohol', label: 'Drinking', noun: 'drinking', u: [
    { m: 20, one: 'had a drink', many: 'had ~{n} drinks' },
    { fmt: (ms) => (ms >= 20 * MIN ? `took in ~${Math.round((ms / (20 * MIN)) * 150).toLocaleString('en')} empty calories from drinks` : null) } ] },
  { id: 'gambling', label: 'Gambling / betting', noun: 'gambling', u: [
    { m: 1 / 12, one: 'placed a bet', many: 'placed ~{n} bets / spins', big: true } ] },
  { id: 'porn', label: 'Porn & masturbation', noun: 'porn', u: [
    { m: 0.5, one: 'opened a tab looking for “one more”', many: 'opened ~{n} tabs looking for “one more”', big: true },
    { m: 4, one: 'clicked through a video', many: 'clicked through ~{n} videos', big: true },
    { m: 20, one: 'rode one dopamine spike and crash', many: 'rode ~{n} dopamine spikes and crashes' },
    { m: 45, one: 'spent an evening alone with a screen instead of with real people', many: 'spent ~{n} evenings alone with a screen instead of with real people' } ] },
  { id: 'shopping', label: 'Online shopping', noun: 'online shopping', u: [
    { m: 0.5, one: 'browsed a product page', many: 'browsed ~{n} product pages', big: true } ] },
  { id: 'news', label: 'News / doomscrolling', noun: 'the news', u: [
    { m: 3, one: 'read an article you won’t remember tomorrow', many: 'read ~{n} articles you won’t remember tomorrow' },
    { m: 0.2, one: 'skimmed a headline', many: 'skimmed ~{n} headlines', big: true } ] },
  { id: 'phone', label: 'Phone / screen time', noun: 'your phone', u: [
    { m: 0.1, one: 'swiped once', many: 'swiped or tapped ~{n} times', big: true } ] },
  { id: 'procrastination', label: 'Procrastination', noun: 'procrastinating', u: [
    { m: 25, one: 'put off a focused 25-minute work block', many: 'put off ~{n} focused 25-minute work blocks' } ] },
];
const TOLL_GENERIC = [
  { generic: true, m: 960, one: 'gave a full waking day to {h}', many: 'gave {n} full waking days to {h}', pct: 'gave {p}% of a waking day to {h}' },
  { generic: true, m: 2400, one: 'spent a full work week on {h}', many: 'spent {n} full work weeks on {h}', pct: 'spent {p}% of a work week on {h}' },
];

export const kindLabel = (h) =>
  h.kind === 'custom' ? (h.kindText || '').trim() : KINDS.find((k) => k.id === h.kind)?.label || '';

/* ---------- engine ---------- */
const fill = (s, u) => s.replace('{h}', u.h ?? '');

function candidates(units, ms) {
  const minutes = ms / MIN;
  const out = [];
  for (const t of units) {
    if (t.fmt) {
      const text = t.fmt(ms);
      if (text) out.push({ text, score: 2 });
      continue;
    }
    const n = minutes / t.m;
    if (n >= 0.95) {
      const r = Math.max(1, Math.round(n));
      let score = 0;
      if (r <= 12) score = 3;
      else if (r <= 60) score = 2;
      else if (t.big && r <= 100000) score = 2;
      else if (r <= 400) score = 1;
      if (!score) continue;
      if (t.generic) score = Math.max(1, score - 1); // prefer the specific ones
      const text = r === 1 ? t.one : t.many.replace('{n}', r.toLocaleString('en'));
      out.push({ text: fill(text, t), score });
    } else if (t.pct && n >= 0.01) {
      const p = n * 100;
      const ps = p < 10 ? p.toFixed(1).replace(/\.0$/, '') : String(Math.round(p));
      out.push({ text: fill(t.pct.replace('{p}', ps), t), score: p >= 5 && !t.generic ? 2 : 1 });
    }
  }
  return out;
}

function choose(list, seed, shift) {
  const rand = rng(hashStr(seed));
  const ordered = [3, 2, 1].flatMap((score) =>
    list
      .filter((c) => c.score === score)
      .map((c) => ({ c, k: rand() }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.c),
  );
  return { pick: ordered[((shift % ordered.length) + ordered.length) % ordered.length], rand };
}

const OPENERS = ['You could have {x}.', 'That’s enough time to have {x}.', 'Instead, you could have {x}.'];
const TAILS = ['', '', ' Just saying.', ' No pressure.', ' Food for thought.'];
const TOLL_OPENERS = ['In that time, you {x}.'];
const TOLL_TAILS = ['', '', ' Worth it?', ' Every minute counts.'];

/**
 * "What you could have done" with that time. Uses the user's hobbies when they set any.
 * `seed` keeps the sentence stable; `shift` cycles to another one.
 */
export function compare(ms, seed = '', shift = 0, hobbies = []) {
  if (ms < MIN) return 'Barely a blink. Keep it that way.';
  let list = candidates(hobbies.flatMap(hobbyUnits), ms);
  if (!list.length) list = candidates(THINGS, ms);
  if (!list.length) return 'That’s a lot of time. Seriously.';
  const { pick, rand } = choose(list, seed, shift);
  return OPENERS[Math.floor(rand() * OPENERS.length)].replace('{x}', pick.text) + TAILS[Math.floor(rand() * TAILS.length)];
}

/** What that much time *in this addiction* adds up to. Null when the habit has no type. */
export function toll(ms, seed, shift, habit) {
  const label = kindLabel(habit);
  if (!habit.kind || !label || ms < MIN) return null;
  const def = KINDS.find((k) => k.id === habit.kind);
  const h = def?.noun || label;
  const units = [...(def?.u || []), ...TOLL_GENERIC].map((u) => ({ ...u, h }));
  const list = candidates(units, ms);
  if (!list.length) return null;
  const { pick, rand } = choose(list, seed + ':toll', shift);
  const opener = TOLL_OPENERS[Math.floor(rand() * TOLL_OPENERS.length)];
  return opener.replace('{x}', pick.text) + TOLL_TAILS[Math.floor(rand() * TOLL_TAILS.length)];
}
