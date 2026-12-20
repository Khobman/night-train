// Draws the Night Train in the flat, moonlit style of the original concept:
// a low train on a snowy stone viaduct, a dark forest, straight-edged
// mountains with snow caps, a river below and a big moon.
// Everything is SVG built as strings. Logical scene: 580 units tall.

import { esc } from "./md.js";

export const H = 580;
export const VH = 660;   // visible height in logical units; more than H shows extra sky and a smaller train
export const RAIL = 376; // top of the rails
export const TILE = 2080; // scenery strip width; each strip repeats seamlessly

// ---------- helpers ----------

export function rng(seed) {
  let a = typeof seed === "number" ? seed : hash(seed);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function toHex(v) { return "#" + v.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join(""); }
export function mix(a, b, t) { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); }
const darken = (c, t) => mix(c, "#000000", t);
const f = n => Math.round(n * 10) / 10;

// ---------- time of day, season, journey stage ----------

/** light: 0 at night, 1 in full day. warmth: peaks at dawn and dusk. */
export function phase(now) {
  const h = now.getHours() + now.getMinutes() / 60;
  const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  const light = h < 12 ? ramp(h, 5.5, 8.5) : 1 - ramp(h, 17, 20);
  const warmth = Math.max(0, 1 - Math.abs(h - 7) / 1.6, 1 - Math.abs(h - 18.5) / 1.6);
  return { h, light, warmth };
}

export function season(now) {
  const m = now.getMonth();
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}

export const STAGES = [
  { from: 0, name: "Pine forest" },
  { from: 2, name: "Foothills" },
  { from: 5, name: "High mountains" },
  { from: 9, name: "The coast" },
];

export function stageFor(distance) {
  let i = 0;
  STAGES.forEach((s, k) => { if (distance >= s.from) i = k; });
  return i;
}

// Colours as [night, day]. Night values are the concept art's.
const PAL = {
  sky0: ["#0D1530", "#5F95CF"], sky1: ["#2B3D66", "#9CC3E6"], sky2: ["#5E5E8E", "#DCEAF4"],
  mountain: ["#3B4672", "#7F93BC"], cap: ["#C9D0E8", "#F7FAFD"],
  forest: ["#1E2A48", "#2F5243"], ground: ["#1A2440", "#3F6248"],
  river: ["#22325A", "#5C8DBE"], ripple: ["#3A4E80", "#A9CBE6"],
  deck: ["#5A5470", "#A79C92"], pier: ["#4A4460", "#958A80"], joint: ["#3E3854", "#7E746B"],
  snow: ["#E4E9F4", "#FFFFFF"], sea: ["#1C2B55", "#4E87B9"],
};
const SEASON_FOREST = {
  winter: ["#1E2A48", "#2F5243"], spring: ["#21304a", "#4F8A4C"],
  summer: ["#1B2C40", "#3C7440"], autumn: ["#33283a", "#B0642C"],
};

export function palette(now) {
  const { light, warmth } = phase(now);
  const s = season(now);
  const pick = ([n, d]) => mix(n, d, light);
  const c = {};
  for (const [k, v] of Object.entries(PAL)) c[k] = pick(v);
  c.forest = pick(SEASON_FOREST[s]);
  if (s !== "winter") c.ground = mix(c.ground, c.forest, 0.35);
  c.sky2 = mix(c.sky2, "#F0A07A", warmth * 0.7);
  c.sky1 = mix(c.sky1, "#B07A9A", warmth * 0.4);
  c.mountain = mix(c.mountain, "#8A6A8A", warmth * 0.25);
  return { ...c, light, warmth, season: s, winter: s === "winter" };
}

// ---------- sky (static) ----------

/** Moon or sun position for the current hour, in a scene `w` wide. */
function bodyPos(w, now) {
  const { h, light } = phase(now);
  const t = light > 0.5 ? (h - 6) / 14 : ((h + 24 - 18) % 24) / 12;
  const c = Math.max(0, Math.min(1, t));
  return { x: w * (0.12 + 0.76 * c), y: 150 - Math.sin(Math.PI * c) * 60, sun: light > 0.5 };
}

export function skySVG(w, now) {
  const p = palette(now);
  const r = rng(7);
  const starAlpha = Math.max(0, 1 - p.light * 1.8);
  let stars = "";
  for (let i = 0; i < Math.round(w / 9); i++) {
    stars += `<circle cx="${f(r() * w)}" cy="${f(H - VH + r() * (240 + VH - H))}" r="${[0.8, 1.1, 1.4][Math.floor(r() * 3)]}" opacity="${[0.5, 0.8, 1][Math.floor(r() * 3)]}"/>`;
  }
  const b = bodyPos(w, now);
  const body = b.sun
    ? `<circle cx="${f(b.x)}" cy="${f(b.y)}" r="120" fill="url(#g-sun)"/><circle cx="${f(b.x)}" cy="${f(b.y)}" r="36" fill="#FFF3CF"/>`
    : `<circle cx="${f(b.x)}" cy="${f(b.y)}" r="120" fill="url(#g-moon)"/><circle cx="${f(b.x)}" cy="${f(b.y)}" r="42" fill="#F6EEDB"/>
       <circle cx="${f(b.x - 14)}" cy="${f(b.y - 10)}" r="8" fill="#E8DEC4"/><circle cx="${f(b.x + 14)}" cy="${f(b.y + 14)}" r="6" fill="#E8DEC4"/>`;
  return `<svg viewBox="0 ${H - VH} ${f(w)} ${VH}" preserveAspectRatio="none" class="layer">
    <defs>
      <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky0}"/><stop offset=".6" stop-color="${p.sky1}"/><stop offset="1" stop-color="${p.sky2}"/></linearGradient>
      <radialGradient id="g-moon"><stop offset="0" stop-color="#F6EEDB" stop-opacity=".5"/><stop offset="1" stop-color="#F6EEDB" stop-opacity="0"/></radialGradient>
      <radialGradient id="g-sun"><stop offset="0" stop-color="#FFF0C0" stop-opacity=".7"/><stop offset="1" stop-color="#FFF0C0" stop-opacity="0"/></radialGradient>
    </defs>
    <rect y="${H - VH}" width="100%" height="${VH}" fill="url(#g-sky)"/>
    <g fill="#E4E9F4" opacity="${f(starAlpha)}">${stars}</g>${body}
  </svg>`;
}

/** The moon's (or sun's) reflection on the water. Static, like the sky. */
export function glintSVG(w, now) {
  const b = bodyPos(w, now);
  const p = palette(now);
  return `<svg viewBox="0 ${H - VH} ${f(w)} ${VH}" preserveAspectRatio="none" class="layer">
    <ellipse cx="${f(b.x)}" cy="520" rx="34" ry="5" fill="#F6EEDB" opacity="${f(0.35 * (1 - p.light * 0.5))}"/>
    <ellipse cx="${f(b.x + 6)}" cy="536" rx="18" ry="3" fill="#F6EEDB" opacity="${f(0.22 * (1 - p.light * 0.5))}"/></svg>`;
}

// ---------- scenery strips (scrolling) ----------

/** Straight-edged peaks at seeded spots, drawn twice so the strip loops cleanly. */
function mountains(p, seed, n, top, bottom) {
  const r = rng(seed);
  const step = TILE / n;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const x = i * step + r() * step * 0.35;
    pts.push({ x, y: top + r() * (bottom - top), peak: true });
    pts.push({ x: x + step * (0.45 + r() * 0.2), y: bottom + 25 + r() * 30, peak: false });
  }
  // Close the loop: repeat the first peak one tile later.
  const loop = [...pts, { ...pts[0], x: pts[0].x + TILE }];
  let d = `M${f(loop[0].x)} 345`;
  for (const q of loop) d += ` L${f(q.x)} ${f(q.y)}`;
  d += ` L${f(loop[loop.length - 1].x)} 345 Z`;
  let caps = "";
  for (let i = 0; i < loop.length - 1; i += 2) {
    const q = loop[i], next = loop[i + 1], prev = i > 0 ? loop[i - 1] : { x: q.x - (next.x - q.x), y: next.y };
    if (q.y > bottom - 15) continue;
    const k = 0.24;
    const a = { x: q.x + (prev.x - q.x) * k, y: q.y + (prev.y - q.y) * k };
    const b = { x: q.x + (next.x - q.x) * k, y: q.y + (next.y - q.y) * k };
    caps += `M${f(q.x)} ${f(q.y)} L${f(b.x)} ${f(b.y)} L${f((q.x + b.x) / 2 + 2)} ${f(b.y - 3)} L${f((q.x + a.x) / 2)} ${f(a.y + 3)} L${f(a.x)} ${f(a.y)} Z `;
  }
  const shape = `<path d="${d}" fill="${p.mountain}"/><path d="${caps}" fill="${p.cap}"/>`;
  return `${shape}<g transform="translate(-${TILE} 0)">${shape}</g>`;
}

function farContent(stage, now) {
  const p = palette(now);
  if (stage >= 3) {
    // The coast: open sea under the sky, a headland and a lighthouse.
    let g = `<rect x="0" y="296" width="${TILE}" height="60" fill="${p.sea}"/>`;
    const r = rng(3);
    for (let i = 0; i < 40; i++) g += `<rect x="${f(r() * TILE)}" y="${f(302 + r() * 40)}" width="${f(20 + r() * 50)}" height="1.5" rx="1" fill="${p.ripple}" opacity=".6"/>`;
    g += `<path d="M1300 298 L1390 258 L1480 268 L1560 298 Z" fill="${p.mountain}"/>`;
    g += `<g transform="translate(1440 266)"><rect x="-6" y="-46" width="12" height="46" fill="#EFE6D3"/><rect x="-6" y="-34" width="12" height="6" fill="#A23B3B"/><rect x="-6" y="-18" width="12" height="6" fill="#A23B3B"/><rect x="-8" y="-54" width="16" height="8" fill="#2A2D45"/><circle cy="-50" r="3.5" fill="#FFE9A6"/>
      <path class="beam" d="M0 -50 L-200 -74 L-200 -26 Z" fill="#FFE9A6" opacity="${f(0.35 * (1 - p.light))}"/></g>`;
    return g;
  }
  if (stage === 0) return mountains(p, 41, 9, 240, 290);
  if (stage === 1) return mountains(p, 42, 9, 170, 260);
  return mountains(p, 43, 8, 100, 220);
}

function forest(p, seed) {
  const r = rng(seed);
  let tr = "", snow = "";
  for (let x = 0; x < TILE; x += 14) {
    const h = 26 + r() * 22;
    tr += `M${f(x - 9)} 342 L${f(x)} ${f(342 - h)} L${f(x + 9)} 342 Z `;
    snow += `M${f(x)} ${f(342 - h)} L${f(x + 2.6)} ${f(342 - h + 7)} L${f(x - 2.6)} ${f(342 - h + 7)} Z `;
  }
  return `<path d="${tr}" fill="${p.forest}"/>${p.winter ? `<path d="${snow}" fill="${p.cap}" opacity=".5"/>` : ""}`;
}

function midContent(stage, now) {
  const p = palette(now);
  let g = forest(p, stage * 7 + 5);
  g += `<rect x="0" y="340" width="${TILE}" height="${H - 340}" fill="${p.ground}"/>`;
  g += `<rect x="0" y="470" width="${TILE}" height="${H - 470}" fill="${stage >= 3 ? p.sea : p.river}"/>`;
  const r = rng(17);
  for (let i = 0; i < 50; i++) g += `<rect x="${f(r() * TILE)}" y="${f(480 + r() * 90)}" width="${f(20 + r() * 50)}" height="2" rx="1" fill="${p.ripple}" opacity=".6"/>`;
  return g;
}


/** The view from a compartment window: sky, mountains and forest. */
export function windowSVG(stage, now) {
  const p = palette(now);
  return `<svg viewBox="0 140 ${TILE} 240" preserveAspectRatio="xMinYMid slice" class="tile">
    <defs><linearGradient id="g-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky0}"/><stop offset="1" stop-color="${p.sky2}"/></linearGradient></defs>
    <rect x="0" y="140" width="${TILE}" height="240" fill="url(#g-win)"/>${farContent(stage, now)}${midContent(stage, now)}</svg>`;
}

/** The stone viaduct, as in the concept: snowy deck, dark arches. */
function viaContent(now) {
  const p = palette(now);
  let g = `<rect x="0" y="${RAIL + 2}" width="${TILE}" height="26" fill="${p.deck}"/>`;
  g += `<rect x="0" y="${RAIL - 2}" width="${TILE}" height="6" fill="${p.winter ? p.snow : p.joint}"/>`;
  let arches = "";
  for (let x = 0; x < TILE; x += 130) {
    arches += `M${x} 404 L${x} 480 L${x + 18} 480 Q${x + 18} 418 ${x + 65} 418 Q${x + 112} 418 ${x + 112} 480 L${x + 130} 480 L${x + 130} 404 Z `;
  }
  g += `<path d="${arches}" fill="${p.pier}"/>`;
  let joints = "";
  for (let x = 0; x < TILE; x += 26) joints += `M${x} 386 V404 `;
  g += `<path d="${joints}" stroke="${p.joint}" stroke-width="1.5"/>`;
  return g;
}

/** Vertical extent of each scrolling strip, in scene units. Cropping keeps the images small. */
export const STRIPS = {
  far: { y0: 60, y1: 352 },
  mid: { y0: 280, y1: 580 },
  via: { y0: 368, y1: 482 },
};

/**
 * One scrolling strip as a standalone SVG document, sized in device pixels.
 * The app turns it into an image once and slides that image along a canvas,
 * which WebKit handles far more smoothly than animating huge SVG layers.
 */
export function stripMarkup(key, stage, now, pxW, pxH) {
  const content = key === "far" ? farContent(stage, now) : key === "mid" ? midContent(stage, now) : viaContent(now);
  const { y0, y1 } = STRIPS[key];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" height="${pxH}" viewBox="0 ${y0} ${TILE} ${y1 - y0}" preserveAspectRatio="none">${content}</svg>`;
}

// ---------- the train ----------

const CAR_W = 176, IDEA_W = 140, ENGINE_W = 184, GAP = 10;
const TOP = 300, BOTTOM = 364; // carriage body

const DETAILS = ["plant", "reader", "cat", "lamp", "books", "steam"];

function detail(d, wx) {
  switch (d) {
    case "plant": return `<path d="M${wx + 8} 338 v-6 h8 v6 Z" fill="#8E4A3A"/><circle cx="${wx + 12}" cy="328" r="5" fill="#4E7A4E"/>`;
    case "reader": return `<circle cx="${wx + 18}" cy="322" r="4" fill="#5A3A28"/><path d="M${wx + 12} 338 q6 -12 12 0 Z" fill="#5A3A28"/><rect x="${wx + 8}" y="326" width="7" height="5" fill="#F4E6D4"/>`;
    case "cat": return `<path d="M${wx + 6} 338 q2 -9 10 -9 l2 -4 l2 4 q4 2 4 9 Z" fill="#3A2A22"/>`;
    case "lamp": return `<path d="M${wx + 10} 324 h10 l-3 -6 h-4 Z" fill="#C46A4A"/><rect x="${wx + 14}" y="324" width="2" height="12" fill="#5A3A28"/>`;
    case "books": return `<rect x="${wx + 5}" y="328" width="4" height="10" fill="#6B8FBF"/><rect x="${wx + 10}" y="326" width="4" height="12" fill="#9E4F4F"/><rect x="${wx + 15}" y="329" width="4" height="9" fill="#6E9A63"/>`;
    case "steam": return `<rect x="${wx + 10}" y="330" width="8" height="8" rx="2" fill="#E8D6BF"/><path class="steam" d="M${wx + 13} 328 q-3 -4 0 -8" stroke="#FFFFFF" stroke-width="1.5" fill="none" opacity=".7"/>`;
    default: return "";
  }
}

function wheels(xs, r, fill = "#1E2236") {
  return xs.map(x => `<g class="wheel"><circle cx="${x}" cy="${BOTTOM + 4}" r="${r}" fill="${fill}"/><circle cx="${x}" cy="${BOTTOM + 4}" r="${f(r * 0.36)}" fill="#8A8EA8"/><path d="M${x} ${f(BOTTOM + 4 - r + 2)} V${f(BOTTOM + 4 - r * 0.4)}" stroke="#3A3E58" stroke-width="1.5"/></g>`).join("");
}

function pill(cx, y, text, opts = {}) {
  const w = Math.max(40, text.length * 6.4 + 24);
  const fill = opts.fill || "#FFF6EA", ink = opts.ink || "#2A1A11";
  return `<g class="pill"><rect x="${f(cx - w / 2)}" y="${y}" width="${f(w)}" height="22" rx="11" fill="${fill}" opacity=".95"/>
    <text x="${f(cx)}" y="${y + 15}" text-anchor="middle" class="pill-text" fill="${ink}">${esc(text)}</text></g>`;
}

function coach(p, w, kind) {
  const liv = kind === "finished" ? darken(p.__livery, 0.25) : p.__livery;
  const gold = "#E9C46A";
  let g = "";
  if (kind === "idea") {
    g += `<rect x="0" y="${TOP}" width="${w}" height="62" rx="8" fill="${liv}" fill-opacity=".18" stroke="#C9D0E8" stroke-width="2" stroke-dasharray="6 5"/>`;
    for (let k = 0; k < 3; k++) g += `<rect x="${14 + k * 40}" y="312" width="30" height="26" rx="4" fill="none" stroke="#C9D0E8" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    g += `<g transform="translate(${w - 12} ${TOP - 4})" class="lantern"><circle r="13" fill="url(#g-halo)"/><rect x="-4" y="-5" width="8" height="10" rx="2" fill="#FFC46B"/></g>`;
    g += wheels([26, w - 26], 8, "#2A3050");
    return g;
  }
  g += `<g class="body">`;
  g += `<rect x="0" y="${TOP}" width="${w}" height="64" rx="9" fill="${liv}"/>`;
  g += `<rect x="4" y="${TOP - 8}" width="${w - 8}" height="12" rx="6" fill="#1E2236"/>`;
  g += `<rect x="6" y="${TOP - 12}" width="${w - 12}" height="6" rx="3" fill="${kind === "finished" ? gold : p.__roof}"/>`;
  g += `<rect x="0" y="346" width="${w}" height="4" fill="${kind === "finished" ? gold : p.__trim}" opacity="${kind === "finished" ? 1 : 0.75}"/>`;
  const r = rng(p.slug);
  for (let k = 0; k < 4; k++) {
    const wx = 12 + k * 40;
    if (p.curtains && kind !== "finished") {
      g += `<rect x="${wx}" y="312" width="30" height="26" rx="4" fill="#C46A4A"/><path d="M${wx + 15} 312 v26" stroke="#9E4A3A" stroke-width="2"/>`;
      continue;
    }
    const pane = kind === "finished" ? "#FFE3A0" : p.lit ? "#FFC46B" : "#E8A65A";
    if (p.lit || kind === "finished") g += `<rect x="${wx - 10}" y="302" width="50" height="46" fill="url(#g-halo)" class="glow"/>`;
    g += `<rect x="${wx}" y="312" width="30" height="26" rx="4" fill="${pane}"/>`;
    if (r() < 0.8) g += detail(DETAILS[Math.floor(r() * DETAILS.length)], wx);
  }
  if (kind === "finished") {
    for (const sx of [6, w - 6]) g += `<path transform="translate(${sx} 356) scale(.8)" d="M0 -5 L1.5 -1.5 L5 -1.5 L2.2 .8 L3.2 4.5 L0 2.3 L-3.2 4.5 L-2.2 .8 L-5 -1.5 L-1.5 -1.5 Z" fill="${gold}"/>`;
  }
  g += `</g>`;
  g += wheels([30, w - 30], 9);
  return g;
}

function engine(p) {
  let g = "";
  g += `<polygon points="178,326 1100,250 1100,420 178,336" fill="url(#g-beam)" class="beam-light"/>`;
  g += `<g class="body">`;
  g += `<path d="M0 364 L0 300 Q0 282 18 282 L90 282 L90 300 L150 300 Q172 300 176 330 L180 364 Z" fill="#2A2E44"/>`;
  g += `<rect x="6" y="276" width="88" height="10" rx="5" fill="${p.__roof}"/>`;
  g += `<rect x="4" y="284" width="88" height="46" fill="url(#g-halo)" class="glow"/>`;
  g += `<rect x="14" y="294" width="30" height="26" rx="4" fill="#FFC46B"/><rect x="52" y="294" width="30" height="26" rx="4" fill="#FFC46B"/>`;
  g += `<circle cx="67" cy="305" r="4" fill="#5A3A28"/><path d="M60 320 q7 -11 14 0 Z" fill="#5A3A28"/>`;
  g += `<rect x="120" y="270" width="18" height="30" fill="#2A2E44"/><rect x="116" y="266" width="26" height="6" fill="#3A3E58"/>`;
  g += `<rect x="0" y="346" width="180" height="4" fill="${mix(p.__livery, "#C44A4A", 0.5)}"/>`;
  g += `<circle cx="176" cy="330" r="16" fill="url(#g-lamp)"/><circle cx="176" cy="330" r="7" fill="#FFF0C0"/>`;
  g += `</g>`;
  g += wheels([30, 80, 140], 11);
  // Soft steam clouds drifting back along the train.
  let puffs = "";
  for (let i = 0; i < 7; i++) puffs += `<circle cx="129" cy="258" r="${16 + i * 2}" class="puff" style="animation-delay:${f(i * 0.9)}s"/>`;
  g += `<g fill="url(#g-puff)">${puffs}</g>`;
  return g;
}

const DEFS = `<defs>
  <radialGradient id="g-lamp"><stop offset="0" stop-color="#FFF0C0" stop-opacity=".8"/><stop offset="1" stop-color="#FFF0C0" stop-opacity="0"/></radialGradient>
  <radialGradient id="g-puff"><stop offset="0" stop-color="#C9D0E8" stop-opacity=".9"/><stop offset=".6" stop-color="#C9D0E8" stop-opacity=".5"/><stop offset="1" stop-color="#C9D0E8" stop-opacity="0"/></radialGradient>
  <radialGradient id="g-halo"><stop offset="0" stop-color="#FFC46B" stop-opacity=".55"/><stop offset="1" stop-color="#FFC46B" stop-opacity="0"/></radialGradient>
  <linearGradient id="g-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFE6A8" stop-opacity=".55"/><stop offset="1" stop-color="#FFE6A8" stop-opacity="0"/></linearGradient>
</defs>`;

/** Lays out the whole train. Returns the SVG and its width. */
export function trainSVG(train, now = new Date()) {
  const roof = season(now) === "winter" ? "#F3F6FA" : "#8A8FA8";
  const groups = Object.fromEntries(train.groups.map(g => [g.key, g]));
  const bySlug = Object.fromEntries(train.projects.map(p => [p.slug, p]));
  const cars = train.order.map(slug => {
    const p = bySlug[slug];
    const g = groups[p.group] || { livery: "#2E3E6A", trim: "#E9C46A", name: "" };
    p.__livery = g.livery;
    p.__trim = g.trim;
    p.__roof = roof;
    const kind = slug === train.engine ? "engine" : p.status === "finished" ? "finished" : p.status === "idea" ? "idea" : "coach";
    return { p, g, kind, w: kind === "engine" ? ENGINE_W : kind === "idea" ? IDEA_W : CAR_W };
  });

  const left = 60, right = 260, phW = IDEA_W;
  const total = left + phW + GAP + cars.reduce((s, c) => s + c.w + GAP, 0) - GAP + right;

  const placed = [];
  let x = total - right;
  for (const c of cars) { x -= c.w; placed.push({ ...c, x }); x -= GAP; }

  let joins = "";
  for (let i = 0; i < placed.length; i++) {
    const back = i + 1 < placed.length ? placed[i + 1].x + placed[i + 1].w : left + phW;
    joins += `<rect x="${f(back - 2)}" y="340" width="${f(placed[i].x - back + 4)}" height="5" fill="#1E2236"/>`;
  }
  let body = "";
  let prevGroup = null;
  for (let i = placed.length - 1; i >= 0; i--) {
    const c = placed[i];
    const inner = c.kind === "engine" ? engine(c.p) : coach(c.p, c.w, c.kind);
    const label = c.kind === "engine" ? `${c.p.name} · pulling the train` : c.p.name;
    // A small italic group name above the first carriage of each group.
    let caption = "";
    if (c.kind === "coach" && c.p.group && c.p.group !== prevGroup) caption = `<text x="${c.w / 2}" y="236" text-anchor="middle" class="group-caption">${esc(c.g.name || c.p.group)}</text>`;
    if (c.kind === "coach") prevGroup = c.p.group;
    const labelY = c.kind === "engine" ? 234 : 252;
    const hitTop = caption ? 222 : labelY - 4;
    const fill = c.kind === "finished" ? { fill: "#E9C46A" } : c.kind === "idea" ? { fill: "#C9D0E8" } : {};
    body += `<g class="car car-${c.kind}" data-slug="${esc(c.p.slug)}" transform="translate(${f(c.x)} 0)" style="--d:${f((hash(c.p.slug) % 100) / 60)}s" tabindex="0" role="button" aria-label="${esc(c.p.name)}">
      <rect class="hit" x="-4" y="${hitTop}" width="${c.w + 8}" height="${BOTTOM + 14 - hitTop}" fill="transparent"/>
      ${inner}${caption}${pill(c.kind === "engine" ? 90 : c.w / 2, labelY, label, fill)}</g>`;
  }
  const ph = `<g class="placeholder" transform="translate(${left} 0)">
    <rect x="0" y="${TOP}" width="${phW}" height="62" rx="8" fill="none" stroke="#C9D0E8" stroke-opacity=".3" stroke-width="2" stroke-dasharray="6 5"/>
    <text x="${phW / 2}" y="328" text-anchor="middle" class="ph-text">next idea</text><text x="${phW / 2}" y="344" text-anchor="middle" class="ph-text">couples on here</text></g>`;

  const svg = `<svg viewBox="0 ${H - VH} ${f(total)} ${VH}" preserveAspectRatio="xMinYMax meet" class="train-svg">${DEFS}${ph}${joins}${body}</svg>`;
  return { svg, width: total };
}
