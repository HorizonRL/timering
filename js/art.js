// Quiet line-art. Everything uses currentColor / CSS variables so it follows light and dark.

/** Ensō — a brush circle, left slightly open. */
export const ENSO = `<svg class="art enso" viewBox="0 0 120 120" aria-hidden="true">
  <path d="M84 20 C62 8 30 14 18 40 C6 66 22 98 52 104 C82 110 106 90 106 62 C106 44 98 32 88 25"
    fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" opacity="0.85"/>
  <path d="M80 18 C60 10 34 16 22 38" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" opacity="0.35" transform="translate(3 4)"/>
  <path d="M104 70 C100 92 78 106 54 102" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.3" transform="translate(-3 3)"/>
</svg>`;

/** Layered hills with a low sun — sits faintly at the bottom of the home screen. */
export const HILLS = `<svg class="art hills" viewBox="0 0 600 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle cx="430" cy="78" r="22" class="sun"/>
  <path class="h1" d="M0 120 C70 92 120 88 180 100 C250 114 290 70 360 74 C430 78 470 104 520 100 C560 97 585 88 600 86 L600 160 L0 160 Z"/>
  <path class="h2" d="M0 136 C60 122 130 112 200 124 C270 136 330 116 400 118 C470 120 530 138 600 128 L600 160 L0 160 Z"/>
  <path class="h3" d="M0 150 C90 140 170 138 260 146 C350 154 440 142 520 146 C560 148 585 150 600 150 L600 160 L0 160 Z"/>
</svg>`;

/** Lotus — for the empty home screen. */
export const LOTUS = `<svg class="art lotus" viewBox="0 0 140 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
  <path d="M70 18 C58 32 58 52 70 66 C82 52 82 32 70 18 Z"/>
  <path d="M70 66 C56 60 44 46 42 30 C54 34 64 44 70 66 Z"/>
  <path d="M70 66 C84 60 96 46 98 30 C86 34 76 44 70 66 Z"/>
  <path d="M70 66 C52 66 34 58 24 44 C40 44 56 52 70 66 Z"/>
  <path d="M70 66 C88 66 106 58 116 44 C100 44 84 52 70 66 Z"/>
  <path d="M20 76 C46 70 94 70 120 76" opacity="0.5"/>
  <path d="M36 84 C58 80 82 80 104 84" opacity="0.3"/>
</svg>`;

/**
 * Cairn — one stone per milestone reached, plus a faint outline for the next one.
 * Stones get smaller toward the top and sit slightly off-centre, like a real stack.
 */
export function cairn(done, total) {
  const shown = Math.min(total, done + (done < total ? 1 : 0));
  const W = 120;
  const stones = [];
  let y = 0;
  for (let i = 0; i < Math.max(shown, 1); i++) {
    const t = total > 1 ? i / (total - 1) : 0;
    const w = 66 - t * 40; // 66 → 26
    const h = 17 - t * 6; // 17 → 11
    const x = W / 2 + (i % 2 ? 3 : -2) * (1 - t * 0.5);
    stones.push({ x, y: y + h / 2, w, h, ghost: i >= done });
    y += h - 2.5;
  }
  const H = y + 6;
  const body = stones
    .map((s) => `<ellipse cx="${s.x.toFixed(1)}" cy="${(H - s.y - 3).toFixed(1)}" rx="${(s.w / 2).toFixed(1)}" ry="${(s.h / 2).toFixed(1)}" class="${s.ghost ? 'ghost' : 'stone'}"/>`)
    .join('');
  return `<svg class="art cairn" viewBox="0 0 ${W} ${H.toFixed(1)}" style="height:${Math.round(H * 1.25)}px" aria-hidden="true">
    <path d="M18 ${H - 1} H102" class="ground"/>${body}</svg>`;
}
