// Draws the Night Train: sky, scenery strips that loop forever, the viaduct
// and the train itself. Everything is SVG built as strings.
// Logical units: the scene is 900 tall; the rail top sits at RAIL.

import { esc } from "./md.js";

export const H = 900;
export const RAIL = 640;
export const TILE = 2400;
export const VH = 1040; // visible height in logical units; larger shows more of the train // scenery strip width; every strip repeats seamlessly at this width

// ---------- small helpers ----------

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
function toHex([r, g, b]) { return "#" + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join(""); }
export function mix(a, b, t) { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); }
const darken = (c, t) => mix(c, "#000000", t);
const lighten = (c, t) => mix(c, "#ffffff", t);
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

// Colours as [night, day]; dusk adds a warm wash.
const PAL = {
  skyTop: ["#0a1130", "#6aa2d8"], skyBot: ["#2b3b70", "#d3e8f6"],
  far: ["#26335f", "#8ea7c8"], farSnow: ["#c4d0ea", "#f6f9fd"],
  pine: ["#0f2420", "#2d553b"], pineFar: ["#1a2c40", "#5d7f78"],
  stone: ["#3a3e5c", "#a59c8d"], stoneDark: ["#272a44", "#7c7568"], stoneLight: ["#4a4f72", "#bdb4a4"],
  sea: ["#14214a", "#4e87b9"], seaLight: ["#3c4f8a", "#a9cbe6"],
  front: ["#10152c", "#45603f"], water: ["#1b2a57", "#6ea0c8"],
  ground: {
    winter: ["#b4c2de", "#eef3f9"], spring: ["#22413a", "#7fb064"],
    summer: ["#1c3a2e", "#5c974c"], autumn: ["#3a3022", "#b08a4c"],
  },
  leaf: {
    winter: ["#0f2420", "#2d553b"], spring: ["#7a4a66", "#f2a9c4"],
    summer: ["#16382a", "#3f7f3e"], autumn: ["#6b3418", "#d4702a"],
  },
};

export function palette(now) {
  const { light, warmth } = phase(now);
  const s = season(now);
  const pick = ([n, d]) => mix(n, d, light);
  const c = {};
  for (const [k, v] of Object.entries(PAL)) if (Array.isArray(v)) c[k] = pick(v);
  c.ground = pick(PAL.ground[s]);
  c.leaf = pick(PAL.leaf[s]);
  c.skyBot = mix(c.skyBot, "#f0a07a", warmth * 0.65);
  c.skyTop = mix(c.skyTop, "#5a4a8a", warmth * 0.35);
  c.far = mix(c.far, "#8a6a8a", warmth * 0.25);
  return { ...c, light, warmth, season: s };
}

// ---------- sky ----------

export function skySVG(w, now) {
  const p = palette(now);
  const { h, light } = phase(now);
  const r = rng(7);
  let stars = "";
  const starAlpha = Math.max(0, 1 - light * 1.8);
  if (starAlpha > 0) {
    for (let i = 0; i < 160; i++) {
      const x = r() * w, y = r() * 520, s = r() < 0.08 ? 1.8 : 0.6 + r() * 0.8;
      const tw = r() < 0.25 ? ` class="twinkle" style="animation-delay:${f(r() * 4)}s"` : "";
      stars += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s)}" fill="#fff8e6"${tw}/>`;
    }
  }
  // Moon by night, sun by day, moving across the sky.
  const t = light > 0.5 ? (h - 6) / 14 : ((h + 24 - 18) % 24) / 12;
  const bx = w * (0.15 + 0.7 * Math.max(0, Math.min(1, t)));
  const by = 210 - Math.sin(Math.PI * Math.max(0, Math.min(1, t))) * 120;
  const body = light > 0.5
    ? `<circle cx="${f(bx)}" cy="${f(by)}" r="120" fill="url(#sunGlow)"/><circle cx="${f(bx)}" cy="${f(by)}" r="34" fill="#fff3cf"/>`
    : `<circle cx="${f(bx)}" cy="${f(by)}" r="150" fill="url(#moonGlow)"/>
       <circle cx="${f(bx)}" cy="${f(by)}" r="38" fill="#f6efd9"/>
       <circle cx="${f(bx - 12)}" cy="${f(by - 8)}" r="7" fill="#e4dcc2"/><circle cx="${f(bx + 10)}" cy="${f(by + 12)}" r="5" fill="#e4dcc2"/><circle cx="${f(bx + 14)}" cy="${f(by - 14)}" r="3.5" fill="#e4dcc2"/>`;
  let clouds = "";
  const rc = rng(11);
  for (let i = 0; i < 5; i++) {
    const cx = rc() * w, cy = 90 + rc() * 220, s = 0.6 + rc() * 0.8;
    const col = mix(mix("#3a4878", "#ffffff", light), "#f4b89a", p.warmth * 0.5);
    clouds += `<g opacity="${f(0.35 + light * 0.4)}" transform="translate(${f(cx)} ${f(cy)}) scale(${f(s)})"><ellipse rx="90" ry="18" fill="${col}"/><ellipse cx="-30" cy="-12" rx="40" ry="20" fill="${col}"/><ellipse cx="22" cy="-16" rx="50" ry="24" fill="${col}"/></g>`;
  }
  return `<svg viewBox="0 0 ${f(w)} ${H}" preserveAspectRatio="none" class="layer">
    <defs>
      <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.skyTop}"/><stop offset="0.75" stop-color="${p.skyBot}"/></linearGradient>
      <radialGradient id="moonGlow"><stop offset="0" stop-color="#fff6dc" stop-opacity=".35"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>
      <radialGradient id="sunGlow"><stop offset="0" stop-color="#fff0c0" stop-opacity=".7"/><stop offset="1" stop-color="#fff0c0" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="100%" height="${H}" fill="url(#g-sky)"/>
    <g opacity="${f(starAlpha)}">${stars}</g>${body}${clouds}
  </svg>`;
}

// ---------- scenery strips ----------

/** A seamless ridge line: a sum of sines whose periods divide TILE. */
function ridge(seed, base, amps) {
  const r = rng(seed);
  const waves = amps.map(([k, a]) => [k, a, r() * Math.PI * 2]);
  return x => base + waves.reduce((y, [k, a, ph]) => y + a * Math.sin((2 * Math.PI * k * x) / TILE + ph), 0);
}

function ridgePath(fn, step = 20, bottom = H) {
  let d = `M0 ${bottom}`;
  for (let x = 0; x <= TILE; x += step) d += ` L${x} ${f(fn(x))}`;
  return d + ` L${TILE} ${bottom} Z`;
}

function pine(x, y, s, col, snow) {
  const w = 14 * s, hgt = 46 * s;
  let g = `<path d="M${f(x)} ${f(y - hgt)} L${f(x + w)} ${f(y)} L${f(x - w)} ${f(y)} Z" fill="${col}"/>`;
  g += `<path d="M${f(x)} ${f(y - hgt * 1.15)} L${f(x + w * 0.75)} ${f(y - hgt * 0.45)} L${f(x - w * 0.75)} ${f(y - hgt * 0.45)} Z" fill="${col}"/>`;
  if (snow) g += `<path d="M${f(x)} ${f(y - hgt * 1.15)} L${f(x + w * 0.32)} ${f(y - hgt * 0.85)} L${f(x - w * 0.32)} ${f(y - hgt * 0.85)} Z" fill="${snow}"/>`;
  return g;
}

function leafy(x, y, s, trunk, leaf) {
  return `<rect x="${f(x - 2 * s)}" y="${f(y - 18 * s)}" width="${f(4 * s)}" height="${f(18 * s)}" fill="${trunk}"/>
    <circle cx="${f(x)}" cy="${f(y - 26 * s)}" r="${f(14 * s)}" fill="${leaf}"/><circle cx="${f(x - 9 * s)}" cy="${f(y - 20 * s)}" r="${f(9 * s)}" fill="${leaf}"/><circle cx="${f(x + 9 * s)}" cy="${f(y - 21 * s)}" r="${f(10 * s)}" fill="${leaf}"/>`;
}

/** Far layer: hills, mountains or the sea, depending on the journey stage. */
export function farSVG(stage, now) { return strip(farContent(stage, now)); }

function farContent(stage, now) {
  const p = palette(now);
  let g = "";
  if (stage >= 3) {
    // The coast: open sea, moon path, a headland with a lighthouse.
    g += `<rect x="0" y="560" width="${TILE}" height="${H - 560}" fill="${p.sea}"/>`;
    const r = rng(3);
    for (let i = 0; i < 70; i++) {
      const x = r() * TILE, y = 565 + r() * 120, w = 20 + r() * 60;
      g += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="1.6" fill="${p.seaLight}" opacity="${f(0.25 + r() * 0.4)}"/>`;
    }
    g += `<path d="M1500 560 Q1620 470 1800 500 Q1950 520 2050 560 Z" fill="${p.far}"/>`;
    g += `<g transform="translate(1760 470)"><rect x="-9" y="-70" width="18" height="70" fill="#efe6d3"/><rect x="-9" y="-52" width="18" height="9" fill="#a23b3b"/><rect x="-9" y="-28" width="18" height="9" fill="#a23b3b"/><rect x="-12" y="-82" width="24" height="12" fill="#2a2d45"/><circle cy="-76" r="5" fill="#ffe9a6"/>
      <path class="beam" d="M0 -76 L-260 -110 L-260 -42 Z" fill="#ffe9a6" opacity="${f(0.35 * (1 - p.light))}"/></g>`;
  } else {
    if (stage >= 1) {
      const lift = stage >= 2 ? 1.35 : 1;
      const peaks = x => 590 - lift * (150 * Math.abs(Math.sin((Math.PI * 5 * x) / TILE + 0.6)) + 70 * Math.abs(Math.sin((Math.PI * 13 * x) / TILE + 1.3)) + 40 * Math.abs(Math.sin((Math.PI * 3 * x) / TILE)));
      const d = ridgePath(peaks, 12, 700);
      // Snow caps follow the ridge: the higher the peak, the deeper the cap.
      const line = 470;
      let cap = "M0 " + f(peaks(0));
      for (let x = 0; x <= TILE; x += 12) cap += ` L${x} ${f(peaks(x))}`;
      for (let x = TILE; x >= 0; x -= 12) { const y = peaks(x); cap += ` L${x} ${f(y < line ? y + (line - y) * 0.45 + 6 * Math.sin((2 * Math.PI * 160 * x) / TILE) : y)}`; }
      cap += " Z";
      g += `<path d="${d}" fill="${p.far}"/><path d="${cap}" fill="${p.farSnow}" opacity=".9"/>`;
    }
    const hills = ridge(5, 580, [[2, 26], [5, 14], [11, 6]]);
    g += `<path d="${ridgePath(hills, 20, 760)}" fill="${mix(p.far, p.ground, 0.35)}"/>`;
    const r = rng(9);
    for (let x = 0; x < TILE; x += 9 + r() * 14) {
      g += pine(x, hills(x) + 6, 0.35 + r() * 0.2, p.pineFar, null);
    }
  }
  return g;
}

/** Middle layer: near hills with trees, in front of the far layer, behind the viaduct. */
export function midSVG(stage, now) { return strip(midContent(stage, now)); }

function midContent(stage, now) {
  const p = palette(now);
  const s = p.season;
  const snow = s === "winter" ? p.farSnow : null;
  let g = "";
  const hills = ridge(21, stage >= 3 ? 690 : 650, [[3, 22], [4, 12], [9, 7]]);
  g += `<path d="${ridgePath(hills, 16)}" fill="${p.ground}"/>`;
  // A stream in the valley, glimpsed under the arches.
  g += `<path d="M0 840 C600 820 1200 860 1800 838 S2400 840 2400 840 L2400 900 L0 900 Z" fill="${p.water}" opacity=".7"/>`;
  const r = rng(stage * 13 + 4);
  const step = stage >= 3 ? 70 : 26;
  for (let x = 0; x < TILE; x += step + r() * step) {
    const y = hills(x) + 10 + r() * 30;
    if (stage >= 3) {
      g += `<path d="M${f(x)} ${f(y)} q4 -18 8 0 M${f(x + 6)} ${f(y)} q5 -22 10 0" stroke="${p.pine}" stroke-width="2" fill="none"/>`;
    } else if ((s === "autumn" || s === "spring") && r() < 0.45) {
      g += leafy(x, y, 1.1 + r() * 0.6, p.pine, p.leaf);
    } else {
      g += pine(x, y, 0.8 + r() * 0.7, p.pine, snow);
    }
  }
  return g;
}

/** The view from a compartment window: sky, far and middle layers, one tile wide. */
export function windowSVG(stage, now) {
  const p = palette(now);
  return `<svg viewBox="0 300 ${TILE} 420" preserveAspectRatio="xMinYMid slice" class="tile">
    <defs><linearGradient id="g-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.skyTop}"/><stop offset="1" stop-color="${p.skyBot}"/></linearGradient></defs>
    <rect x="0" y="300" width="${TILE}" height="420" fill="url(#g-win)"/>${farContent(stage, now)}${midContent(stage, now)}</svg>`;
}

/** The stone viaduct the train runs on. */
export function viaductSVG(now) {
  const p = palette(now);
  const snow = p.season === "winter";
  const span = 200;
  let arches = "";
  let joints = "";
  for (let x = 0; x < TILE; x += span) {
    arches += `M${x + 30} ${H} L${x + 30} 750 A70 70 0 0 1 ${x + 170} 750 L${x + 170} ${H} Z `;
    for (let y = 690; y < H; y += 28) {
      const off = (y / 28) % 2 ? 0 : 20;
      joints += `M${x + off} ${y} h40 M${x + off + 60} ${y} h40 M${x + off + 120} ${y} h40 `;
    }
  }
  let g = `<rect x="0" y="690" width="${TILE}" height="${H - 690}" fill="${mix(p.ground, p.front, 0.6)}"/><path d="M0 850 C600 830 1200 870 1800 846 S2400 850 2400 850 L2400 900 L0 900 Z" fill="${p.water}"/>`;
  g += `<defs><mask id="archMask"><rect width="${TILE}" height="${H}" fill="#fff"/><path d="${arches}" fill="#000"/></mask></defs>`;
  g += `<g mask="url(#archMask)"><rect x="0" y="${RAIL + 18}" width="${TILE}" height="${H - RAIL}" fill="${p.stone}"/>
    <path d="${joints}" stroke="${p.stoneDark}" stroke-width="2" opacity=".55"/></g>`;
  // Deck, parapet and rails.
  g += `<rect x="0" y="${RAIL + 4}" width="${TILE}" height="16" fill="${p.stoneLight}"/>`;
  g += `<rect x="0" y="${RAIL + 18}" width="${TILE}" height="5" fill="${p.stoneDark}"/>`;
  if (snow) g += `<rect x="0" y="${RAIL + 2}" width="${TILE}" height="5" fill="${p.farSnow}" rx="2"/>`;
  for (let x = 0; x < TILE; x += 24) g += `<rect x="${x}" y="${RAIL + 1}" width="14" height="5" fill="${p.stoneDark}"/>`;
  g += `<rect x="0" y="${RAIL - 3}" width="${TILE}" height="4" fill="#8b8fa6"/>`;
  return strip(g);
}

function strip(content) {
  return `<svg viewBox="0 ${H - VH} ${TILE} ${VH}" preserveAspectRatio="xMinYMax meet" class="tile">${content}</svg>`;
}

// ---------- the train ----------

const CAR_W = 300, IDEA_W = 250, ENGINE_W = 360, GAP = 22;

const WIN = ["plant", "reader", "cat", "lamp", "books", "mug"];

function windowArt(kind, x, y) {
  const c = "#7a4520";
  switch (kind) {
    case "plant": return `<g fill="${c}" opacity=".6"><rect x="${x + 28}" y="${y + 30}" width="11" height="12" rx="1"/><ellipse cx="${x + 29}" cy="${y + 24}" rx="4" ry="8" transform="rotate(-25 ${x + 29} ${y + 24})"/><ellipse cx="${x + 37}" cy="${y + 22}" rx="4" ry="9" transform="rotate(20 ${x + 37} ${y + 22})"/><ellipse cx="${x + 33}" cy="${y + 19}" rx="3" ry="9"/></g>`;
    case "reader": return `<g fill="${c}" opacity=".6"><circle cx="${x + 18}" cy="${y + 19}" r="6"/><path d="M${x + 7} ${y + 42} Q${x + 8} ${y + 27} ${x + 18} ${y + 27} Q${x + 28} ${y + 27} ${x + 29} ${y + 42} Z"/><rect x="${x + 22}" y="${y + 27}" width="11" height="8" rx="1" transform="rotate(-12 ${x + 27} ${y + 31})"/></g>`;
    case "cat": return `<g fill="${c}" opacity=".65"><ellipse cx="${x + 15}" cy="${y + 37}" rx="9" ry="6"/><circle cx="${x + 22}" cy="${y + 29}" r="5"/><path d="M${x + 18} ${y + 26} l1 -6 l3 4 Z M${x + 24} ${y + 25} l2 -6 l2 5 Z"/><path d="M${x + 6} ${y + 38} q-5 -2 -3 -8" stroke="${c}" stroke-width="2" fill="none"/></g>`;
    case "lamp": return `<g><circle cx="${x + 23}" cy="${y + 18}" r="12" fill="#fff2c4" opacity=".5"/><path d="M${x + 16} ${y + 16} L${x + 30} ${y + 16} L${x + 27} ${y + 7} L${x + 19} ${y + 7} Z" fill="${c}" opacity=".6"/><rect x="${x + 22}" y="${y + 16}" width="2" height="20" fill="${c}" opacity=".6"/><rect x="${x + 17}" y="${y + 36}" width="12" height="3" fill="${c}" opacity=".6"/></g>`;
    case "books": return `<g fill="${c}" opacity=".6"><rect x="${x + 6}" y="${y + 24}" width="6" height="18"/><rect x="${x + 13}" y="${y + 20}" width="5" height="22"/><rect x="${x + 19}" y="${y + 27}" width="7" height="15"/><rect x="${x + 27}" y="${y + 23}" width="4" height="19" transform="rotate(12 ${x + 29} ${y + 42})"/></g>`;
    case "mug": return `<g fill="none" stroke="${c}" opacity=".6" stroke-width="2"><rect x="${x + 16}" y="${y + 30}" width="11" height="10" fill="${c}"/><path d="M${x + 27} ${y + 32} q5 1 0 6"/><path class="steam" d="M${x + 19} ${y + 26} q-3 -5 0 -9 q3 -4 0 -8 M${x + 24} ${y + 26} q-3 -5 0 -9"/></g>`;
    default: return "";
  }
}

function coachWindows(p, w, kind) {
  const n = 4, ww = 46, wh = 42, wy = 496;
  const gap = (w - 56 - n * ww) / (n - 1);
  const r = rng(p.slug);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = f(28 + i * (ww + gap));
    const pane = kind === "idea" ? "url(#glassDark)" : kind === "finished" ? "url(#gold)" : p.lit ? "url(#lit)" : "url(#warm)";
    if (p.lit || kind === "finished") out += `<rect x="${x - 16}" y="${wy - 16}" width="${ww + 32}" height="${wh + 32}" fill="url(#halo)" class="halo"/>`;
    out += `<rect x="${x}" y="${wy}" width="${ww}" height="${wh}" rx="5" fill="${pane}"/>`;
    if (kind === "idea") {
      out += `<path d="M${x + 8} ${wy + 34} L${x + 30} ${wy + 8}" stroke="#ffffff" stroke-opacity=".12" stroke-width="5"/>`;
    } else if (p.curtains) {
      const cur = mix(p.__livery, "#e8d6b0", 0.35);
      out += `<path d="M${x} ${wy} h${ww / 2 - 3} q-6 ${wh / 2} 2 ${wh} h-${ww / 2 - 1} Z" fill="${cur}"/><path d="M${x + ww} ${wy} h-${ww / 2 - 3} q6 ${wh / 2} -2 ${wh} h${ww / 2 - 1} Z" fill="${cur}"/><rect x="${x}" y="${wy}" width="${ww}" height="5" rx="2" fill="${darken(cur, 0.3)}"/>`;
    } else if (r() < 0.7) {
      out += windowArt(WIN[Math.floor(r() * WIN.length)], +x, wy);
    }
    out += `<rect x="${x}" y="${wy}" width="${ww}" height="${wh}" rx="5" fill="none" stroke="${p.__trimDark}" stroke-width="2.5"/>`;
  }
  return out;
}

function wheels(xs, r, fill) {
  return xs.map(x => `<g class="wheel"><circle cx="${x}" cy="${RAIL - r}" r="${r}" fill="#1a1820"/><circle cx="${x}" cy="${RAIL - r}" r="${r - 4}" fill="${fill}"/>
    <path d="M${x - r + 5} ${RAIL - r} H${x + r - 5} M${x} ${RAIL - 2 * r + 5} V${RAIL - 5}" stroke="#1a1820" stroke-width="2.5"/><circle cx="${x}" cy="${RAIL - r}" r="3.5" fill="#c9a24e"/></g>`).join("");
}

function nameplate(cx, y, text, fill, ink, extra = "") {
  const w = Math.max(96, text.length * 8.6 + 30);
  return `<g class="plate"><rect x="${f(cx - w / 2)}" y="${y}" width="${f(w)}" height="22" rx="4" fill="${fill}" stroke="${darken(fill, 0.35)}" stroke-width="1.5"/>
    <text x="${cx}" y="${y + 15.5}" text-anchor="middle" class="plate-text" fill="${ink}">${esc(text)}</text>${extra}</g>`;
}

function coach(p, w, kind) {
  const liv = kind === "finished" ? darken(p.__livery, 0.3) : p.__livery;
  const trim = kind === "finished" ? "#d9b45a" : p.__trim;
  const roof = darken(liv, 0.55);
  const idea = kind === "idea";
  let g = "";
  // Running gear.
  g += `<rect x="14" y="${RAIL - 48}" width="${w - 28}" height="12" fill="#1d1a22"/>`;
  for (const bx of [62, w - 62]) g += `<rect x="${bx - 34}" y="${RAIL - 34}" width="68" height="10" rx="3" fill="#24212b"/>`;
  g += wheels([40, 84, w - 84, w - 40], 14, idea ? "#3a3650" : "#2e2a36");
  // Body.
  g += `<g class="body">`;
  g += `<path d="M-5 486 Q-5 460 22 458 L${w - 22} 458 Q${w + 5} 460 ${w + 5} 486 Z" fill="${idea ? "none" : roof}" ${idea ? `stroke="#f3e6c8" stroke-opacity=".55" stroke-dasharray="7 6" stroke-width="2"` : ""}/>`;
  if (!idea) g += `<path d="M14 463 L${w - 14} 463" stroke="${lighten(roof, 0.18)}" stroke-width="2"/>`;
  g += idea
    ? `<rect x="0" y="480" width="${w}" height="114" rx="9" fill="${liv}" fill-opacity=".28" stroke="#f3e6c8" stroke-opacity=".6" stroke-dasharray="7 6" stroke-width="2"/>`
    : `<rect x="0" y="480" width="${w}" height="114" rx="9" fill="${liv}"/>
       <rect x="0" y="480" width="${w}" height="8" rx="4" fill="${lighten(liv, 0.12)}"/>
       <rect x="0" y="552" width="${w}" height="7" fill="${trim}"/>
       <rect x="6" y="490" width="10" height="96" rx="3" fill="${darken(liv, 0.15)}"/><rect x="${w - 16}" y="490" width="10" height="96" rx="3" fill="${darken(liv, 0.15)}"/>`;
  if (kind === "finished") {
    g += `<rect x="0" y="489" width="${w}" height="2" fill="${trim}"/><rect x="0" y="584" width="${w}" height="2" fill="${trim}"/>`;
    for (const sx of [32, w - 32]) g += `<g transform="translate(${sx} 575)"><circle r="8" fill="${trim}"/><path d="M0 -5 L1.5 -1.5 L5 -1.5 L2.2 .8 L3.2 4.5 L0 2.3 L-3.2 4.5 L-2.2 .8 L-5 -1.5 L-1.5 -1.5 Z" fill="${liv}"/></g>`;
  }
  g += coachWindows(p, w, kind);
  const plateText = p.name;
  if (kind === "finished") {
    const yr = p.finished ? ` · ${p.finished.slice(0, 4)}` : "";
    g += nameplate(w / 2, 562, plateText + yr, "#d9b45a", "#2a1d0c");
  } else if (idea) {
    g += nameplate(w / 2, 562, plateText, "#f3e6c8", "#3a2f22");
    g += `<g transform="translate(${w - 30} 452)" class="lantern"><path d="M0 -14 V-4" stroke="#f3e6c8" stroke-width="1.5"/><rect x="-6" y="-4" width="12" height="15" rx="3" fill="#ffd98a"/><circle cy="4" r="14" fill="url(#halo)"/></g>`;
  } else {
    const bar = p.progress > 0 ? `<rect x="${f(w / 2 - 40)}" y="586" width="80" height="3" rx="1.5" fill="${darken(liv, 0.4)}"/><rect x="${f(w / 2 - 40)}" y="586" width="${f(0.8 * p.progress)}" height="3" rx="1.5" fill="${trim}"/>` : "";
    g += nameplate(w / 2, 561, plateText, "#f3e6c8", darken(liv, 0.2)) + bar;
  }
  g += `</g>`;
  return g;
}

function engine(p) {
  const w = ENGINE_W;
  const cab = p.__livery, trim = "#d9b45a";
  const boiler = "#1f2335";
  let g = "";
  // Headlight beam first, so it sits behind everything else.
  g += `<path d="M352 476 L352 488 L900 420 L900 620 Z" fill="url(#beam)" class="beam-light"/>`;
  g += `<rect x="20" y="${RAIL - 48}" width="${w - 30}" height="12" fill="#1d1a22"/>`;
  g += wheels([60], 14, "#2e2a36");
  g += `<g class="drivers">${wheels([160, 222, 284], 24, "#8b2f2f")}</g>`;
  g += `<g class="rod"><rect x="158" y="${RAIL - 28}" width="128" height="6" rx="3" fill="#c9a24e"/></g>`;
  g += `<g class="body">`;
  // Cab.
  g += `<path d="M-6 456 Q-6 440 14 438 L118 438 Q132 440 132 456 Z" fill="${darken(cab, 0.55)}"/>`;
  g += `<rect x="0" y="452" width="122" height="142" rx="8" fill="${cab}"/><rect x="0" y="552" width="122" height="7" fill="${trim}"/>`;
  g += `<rect x="4" y="460" width="104" height="92" rx="6" fill="url(#halo)" class="halo"/>`;
  g += `<rect x="20" y="468" width="80" height="54" rx="6" fill="url(#lit)" stroke="${darken(trim, 0.4)}" stroke-width="2.5"/>`;
  g += `<g fill="#7a4520" opacity=".6"><circle cx="70" cy="490" r="8"/><path d="M58 484 h24 v-4 q-12 -8 -24 0 Z"/><path d="M54 522 q2 -20 16 -20 q14 0 16 20 Z"/></g>`;
  // Boiler, bands, dome, chimney, smokebox.
  g += `<rect x="118" y="498" width="210" height="84" rx="8" fill="${boiler}"/><rect x="118" y="504" width="210" height="10" fill="#323852"/>`;
  for (const bx of [168, 228, 288]) g += `<rect x="${bx}" y="498" width="6" height="84" fill="${trim}"/>`;
  g += `<path d="M198 498 Q198 474 222 474 Q246 474 246 498 Z" fill="${trim}"/>`;
  g += `<rect x="296" y="452" width="26" height="48" fill="#15182a"/><rect x="289" y="444" width="40" height="12" rx="3" fill="#15182a"/>`;
  g += `<rect x="318" y="492" width="30" height="94" rx="10" fill="#15182a"/><circle cx="340" cy="539" r="13" fill="${trim}"/><text x="340" y="544" text-anchor="middle" class="plate-text" fill="#2a1d0c">1</text>`;
  g += `<rect x="342" y="470" width="16" height="22" rx="4" fill="${trim}"/><circle cx="355" cy="481" r="6" fill="#fff4c8"/>`;
  g += `<path d="M118 586 H352" stroke="${trim}" stroke-width="3"/>`;
  g += `<path d="M334 596 L380 ${RAIL - 4} L334 ${RAIL - 4} Z" fill="#2a2d3c"/><path d="M340 604 L374 ${RAIL - 6}" stroke="${trim}" stroke-width="2"/>`;
  g += `<text x="223" y="556" text-anchor="middle" class="engine-name" fill="${trim}">${esc(p.name.toUpperCase())}</text>`;
  g += `</g>`;
  // Steam.
  let steam = "";
  for (let i = 0; i < 6; i++) steam += `<circle cx="309" cy="440" r="14" class="puff" style="animation-delay:${f(i * 0.55)}s"/>`;
  g += `<g class="steam-cloud">${steam}</g>`;
  return g;
}

function groupSign(name, cx, livery) {
  const w = Math.max(90, name.length * 8 + 32);
  return `<g class="group-sign"><path d="M${f(cx - w / 2 + 14)} 458 V432 M${f(cx + w / 2 - 14)} 458 V432" stroke="#2a2530" stroke-width="3"/>
    <rect x="${f(cx - w / 2)}" y="410" width="${f(w)}" height="26" rx="5" fill="#f3e6c8" stroke="${livery}" stroke-width="2.5"/>
    <text x="${cx}" y="428" text-anchor="middle" class="sign-text" fill="${darken(livery, 0.2)}">${esc(name)}</text></g>`;
}

const DEFS = `<defs>
  <linearGradient id="lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0bf"/><stop offset="1" stop-color="#f4ad55"/></linearGradient>
  <linearGradient id="warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9a062"/><stop offset="1" stop-color="#9a6234"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6"/><stop offset="1" stop-color="#e8c06a"/></linearGradient>
  <linearGradient id="glassDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a6a"/><stop offset="1" stop-color="#18203f"/></linearGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
  <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff1c2" stop-opacity=".55"/><stop offset="1" stop-color="#fff1c2" stop-opacity="0"/></linearGradient>
</defs>`;

/** Lays out the whole train. Returns the SVG, its width and each car's slot. */
export function trainSVG(train) {
  const groups = Object.fromEntries(train.groups.map(g => [g.key, g]));
  const bySlug = Object.fromEntries(train.projects.map(p => [p.slug, p]));
  const cars = train.order.map(slug => {
    const p = bySlug[slug];
    const g = groups[p.group] || { livery: "#2b3a67", trim: "#d9b45a", name: "" };
    p.__livery = g.livery;
    p.__trim = g.trim;
    p.__trimDark = darken(g.trim, 0.45);
    const kind = slug === train.engine ? "engine" : p.status === "finished" ? "finished" : p.status === "idea" ? "idea" : "coach";
    return { p, g, kind, w: kind === "engine" ? ENGINE_W : kind === "idea" ? IDEA_W : CAR_W };
  });

  const left = 120, right = 420;
  const placeholderW = IDEA_W;
  const total = left + placeholderW + GAP + cars.reduce((s, c) => s + c.w + GAP, 0) - GAP + right;

  let x = total - right;
  const slots = [];
  let body = "";
  let prevGroup = null;
  const placed = [];
  for (const c of cars) {
    x -= c.w;
    placed.push({ ...c, x });
    x -= GAP;
  }
  // Couplings and gangways, drawn behind the cars.
  let joins = "";
  for (let i = 0; i < placed.length; i++) {
    const back = placed[i];
    const nextX = i + 1 < placed.length ? placed[i + 1].x + placed[i + 1].w : left + placeholderW;
    const gx = nextX, gw = back.x - nextX;
    joins += `<rect x="${f(gx - 4)}" y="${RAIL - 54}" width="${f(gw + 8)}" height="6" fill="#2a2730"/>`;
    if (i + 1 < placed.length && back.kind !== "engine") joins += `<rect x="${f(gx)}" y="494" width="${f(gw)}" height="92" fill="#1b1a24"/><path d="M${f(gx + gw / 3)} 498 V582 M${f(gx + (2 * gw) / 3)} 498 V582" stroke="#2f2d3a" stroke-width="2"/>`;
  }
  // Cars, back to front so group signs read left to right.
  for (let i = placed.length - 1; i >= 0; i--) {
    const c = placed[i];
    const inner = c.kind === "engine" ? engine(c.p) : coach(c.p, c.w, c.kind);
    const sign = c.kind === "coach" && c.p.group && c.p.group !== prevGroup ? groupSign(c.g.name || c.p.group, c.w / 2, c.g.livery) : "";
    if (c.kind === "coach") prevGroup = c.p.group;
    const delay = f((hash(c.p.slug) % 100) / 60);
    body += `<g class="car car-${c.kind}${c.p.curtains ? " curtains" : ""}" data-slug="${esc(c.p.slug)}" transform="translate(${f(c.x)} 0)" style="--d:${delay}s" tabindex="0" role="button" aria-label="${esc(c.p.name)}">
      <rect class="hit" x="-6" y="400" width="${c.w + 12}" height="${RAIL - 400}" fill="transparent"/>${inner}${sign}</g>`;
    slots.push({ slug: c.p.slug, x: c.x, w: c.w });
  }
  // The empty slot at the back, where the next idea will couple on.
  const ph = `<g class="placeholder" transform="translate(${left} 0)">
    <rect x="0" y="480" width="${placeholderW}" height="114" rx="9" fill="none" stroke="#f3e6c8" stroke-opacity=".28" stroke-dasharray="7 7" stroke-width="2"/>
    <text x="${placeholderW / 2}" y="532" text-anchor="middle" class="ph-text">Next idea</text><text x="${placeholderW / 2}" y="554" text-anchor="middle" class="ph-text small">couples on here</text></g>`;

  const svg = `<svg viewBox="0 ${H - VH} ${f(total)} ${VH}" preserveAspectRatio="xMinYMax meet" class="train-svg">${DEFS}${ph}${joins}${body}</svg>`;
  return { svg, width: total, slots };
}
