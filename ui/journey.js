// The yearly journey map: the year as one winding railway line, with a
// station for every project that boarded or arrived, and a dot per logged session.

import { esc } from "./md.js";
import { STAGES, stageFor } from "./scene.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function years(train) {
  const set = new Set([Number(train.today.slice(0, 4))]);
  for (const p of train.projects) {
    for (const d of [p.started, p.finished, ...p.log.map(l => l.date)]) if (d) set.add(Number(d.slice(0, 4)));
  }
  return [...set].sort();
}

export function journeyHTML(train, year) {
  const W = 1000, X0 = 60, X1 = 940;
  const start = Date.UTC(year, 0, 1), end = Date.UTC(year + 1, 0, 1);
  const xOf = d => X0 + ((Date.parse(d) - start) / (end - start)) * (X1 - X0);
  const yOf = x => 220 + 70 * Math.sin((x - X0) / 140);
  const inYear = d => d && d.startsWith(String(year));
  const groups = Object.fromEntries(train.groups.map(g => [g.key, g]));

  let path = `M${X0} ${yOf(X0).toFixed(1)}`;
  for (let x = X0; x <= X1; x += 8) path += ` L${x} ${yOf(x).toFixed(1)}`;

  let marks = "", labels = "";
  let started = 0, finished = 0, sessions = 0;
  const events = [];
  for (const p of train.projects) {
    const col = groups[p.group]?.livery || "#2b3a67";
    for (const l of p.log) if (inYear(l.date)) {
      sessions++;
      const x = xOf(l.date);
      marks += `<circle cx="${x.toFixed(1)}" cy="${yOf(x).toFixed(1)}" r="4" fill="${col}" stroke="#f3e6c8" stroke-width="1.5"><title>${esc(p.name)}: ${esc(l.title)}</title></circle>`;
    }
    if (inYear(p.started)) { started++; events.push({ d: p.started, name: p.name, kind: "start", col }); }
    if (inYear(p.finished)) { finished++; events.push({ d: p.finished, name: p.name, kind: "finish", col }); }
  }
  events.sort((a, b) => a.d.localeCompare(b.d));
  // Place labels on the free-est lane above or below the line, so busy months stay readable.
  const placed = [];
  const free = (x, ly) => placed.every(q => Math.abs(q.x - x) > 100 || Math.abs(q.y - ly) > 34);
  const place = (x, y) => {
    for (let level = 0; level < 8; level++) {
      for (const side of ["up", "down"]) {
        const ly = side === "up" ? y - 34 - level * 34 : y + 44 + level * 34;
        if (free(x, ly)) { placed.push({ x, y: ly }); return { side, ly }; }
      }
    }
    return { side: "up", ly: y - 34 };
  };
  const isThisYearEarly = String(year) === train.today.slice(0, 4);
  if (isThisYearEarly) { const hx = xOf(train.today); placed.push({ x: hx, y: yOf(hx) + 24 }); }
  events.forEach(e => {
    const x = xOf(e.d), y = yOf(x);
    const best = place(x, y);
    const ly = best.ly;
    const up = best.side === "up";
    marks += e.kind === "finish"
      ? `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="11" fill="#d9b45a" stroke="#5a3e12" stroke-width="2"/><path d="M0 -6 L1.8 -1.8 L6 -1.8 L2.6 .9 L3.8 5.4 L0 2.8 L-3.8 5.4 L-2.6 .9 L-6 -1.8 L-1.8 -1.8 Z" fill="#5a3e12"/></g>`
      : `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="-8" y="-8" width="16" height="16" rx="3" fill="#f3e6c8" stroke="${e.col}" stroke-width="3"/></g>`;
    labels += `<line x1="${x.toFixed(1)}" y1="${(y + (up ? -10 : 10)).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(ly + (up ? 18 : -14)).toFixed(1)}" stroke="#7a5a3a" stroke-width="1" stroke-dasharray="2 3"/>
      <text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" class="map-label">${esc(e.name)}</text>
      <text x="${x.toFixed(1)}" y="${(ly + 14).toFixed(1)}" text-anchor="middle" class="map-sub">${e.kind === "finish" ? "arrived" : "boarded"} ${esc(e.d.slice(5).replace("-", "/"))}</text>`;
  });

  const months = MONTHS.map((m, i) => {
    const x = X0 + (i / 12) * (X1 - X0);
    return `<text x="${(x + (X1 - X0) / 24).toFixed(1)}" y="392" text-anchor="middle" class="map-month">${m}</text><line x1="${x.toFixed(1)}" y1="372" x2="${x.toFixed(1)}" y2="380" stroke="#a88a62"/>`;
  }).join("");

  const isThisYear = String(year) === train.today.slice(0, 4);
  const here = isThisYear ? (() => { const x = xOf(train.today); return `<g transform="translate(${x.toFixed(1)} ${(yOf(x) - 4).toFixed(1)})"><rect x="-13" y="-9" width="26" height="12" rx="3" fill="#7a2e3a"/><circle cx="-7" cy="5" r="3" fill="#2a1d12"/><circle cx="7" cy="5" r="3" fill="#2a1d12"/><text y="24" text-anchor="middle" class="map-sub">you are here</text></g>`; })() : "";
  const all = years(train);
  const stage = STAGES[stageFor(train.distance)];

  return `<div class="map-card" role="dialog" aria-label="${year} journey">
    <header><button class="ghost" data-act="year" data-year="${year - 1}" ${all.includes(year - 1) ? "" : "disabled"}>‹</button>
      <h2>The ${year} journey</h2>
      <button class="ghost" data-act="year" data-year="${year + 1}" ${all.includes(year + 1) ? "" : "disabled"}>›</button>
      <button class="close" data-act="close" aria-label="Close">✕</button></header>
    <svg viewBox="0 0 ${W} 410" class="map">
      <path d="${path}" fill="none" stroke="#5a4030" stroke-width="7" stroke-linecap="round"/>
      <path d="${path}" fill="none" stroke="#f3e6c8" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/>
      ${months}${labels}${marks}${here}
    </svg>
    <div class="stats">
      <div><b>${started}</b><span>boarded</span></div>
      <div><b>${finished}</b><span>arrived</span></div>
      <div><b>${sessions}</b><span>sessions logged</span></div>
      <div><b>${Math.round(train.distance * 10)}</b><span>miles so far · ${esc(stage.name)}</span></div>
    </div>
  </div>`;
}
