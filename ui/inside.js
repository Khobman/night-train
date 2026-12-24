// "Go inside the carriage": a warm compartment with the project's papers
// laid out: about, goals, plan, where we're at, the journey log and links.

import { esc, md } from "./md.js";
import { windowSVG, stageFor, mix } from "./scene.js";

const STATUS = { active: "Active", paused: "Paused", idea: "New idea", finished: "Finished" };

function fmt(d) {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function daysSince(d, today) {
  if (!d) return null;
  return Math.round((Date.parse(today) - Date.parse(d)) / 86400000);
}

export function ago(d, today) {
  const n = daysSince(d, today);
  if (n === null) return "never";
  if (n <= 0) return "today";
  if (n === 1) return "yesterday";
  if (n < 14) return `${n} days ago`;
  if (n < 60) return `${Math.round(n / 7)} weeks ago`;
  return `${Math.round(n / 30)} months ago`;
}

function gauge(pct, trim) {
  const a = Math.PI * (1 - pct / 100);
  const x = 60 + 46 * Math.cos(a), y = 60 - 46 * Math.sin(a);
  return `<svg viewBox="0 0 120 70" class="gauge" aria-label="${pct}% done">
    <path d="M14 60 A46 46 0 0 1 106 60" fill="none" stroke="#3a2a1c" stroke-width="9" stroke-linecap="round"/>
    ${pct > 0 ? `<path d="M14 60 A46 46 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${trim}" stroke-width="9" stroke-linecap="round"/>` : ""}
    <circle cx="60" cy="60" r="5" fill="${trim}"/><line x1="60" y1="60" x2="${(60 + 36 * Math.cos(a)).toFixed(1)}" y2="${(60 - 36 * Math.sin(a)).toFixed(1)}" stroke="#f3e6c8" stroke-width="2.5" stroke-linecap="round"/>
    <text x="60" y="44" text-anchor="middle" class="gauge-text">${pct}%</text></svg>`;
}

export const HANDOFF_TEMPLATE = `# Handoff

## Where things stand


## Key decisions


## Next step


## Watch out for


## Where things are
`;

/** The "Context for Claude" card: hand-made files Claude reads before anything else. */
function contextHTML(p, ui) {
  const files = p.context;
  const sel = files.find(c => c.file === ui.ctxSel) || files[0];
  const edit = ui.ctxEdit;
  const tabs = files.map(c => `<button class="ctx-tab${!edit && sel && c.file === sel.file ? " on" : ""}" data-act="ctx-select" data-file="${esc(c.file)}">
      ${c.file === "handoff.md" ? `<span class="start">Start here</span>` : ""}${esc(c.title)}<small>${esc(c.file)}</small></button>`).join("");
  let body;
  if (edit) {
    body = `<div class="ctx-editor">
      <label>File name <input class="ctx-name" value="${esc(edit.name)}" ${edit.file ? "readonly" : ""} placeholder="e.g. architecture" spellcheck="false"></label>
      <textarea class="ctx-text" spellcheck="true" placeholder="Write what Claude should know before it starts…">${esc(edit.text)}</textarea>
      <div class="ctx-actions"><button class="primary" data-act="ctx-save">Save</button><button class="ghost dark" data-act="ctx-cancel">Cancel</button></div>
    </div>`;
  } else if (sel) {
    body = `<div class="ctx-view"><div class="ctx-doc">${md(sel.body) || `<p class="empty">This file is empty.</p>`}</div>
      <div class="ctx-actions"><button class="ghost dark" data-act="ctx-edit" data-file="${esc(sel.file)}">Edit</button><button class="ghost dark" data-act="ctx-remove" data-file="${esc(sel.file)}">Remove</button></div></div>`;
  } else {
    body = `<div class="ctx-empty"><p>No context yet. A handoff file tells Claude where things stand, what was decided and what's next, so it doesn't have to reread old sessions.</p>
      <button class="primary" data-act="ctx-new" data-handoff="1">Start a handoff</button></div>`;
  }
  return `<section class="paper context">
    <div class="ctx-head"><div><h3>Context for Claude</h3><p class="sub">Claude reads these first, starting with the handoff, then carries on from there. Drop .md or .txt files anywhere in the carriage to add them.</p></div>
      <div class="ctx-buttons"><button class="ghost dark" data-act="ctx-copy">Copy prompt for Claude</button><button class="ghost dark" data-act="ctx-new">New file</button></div></div>
    ${files.length || edit ? `<div class="ctx-tabs">${tabs}${edit && !edit.file ? `<button class="ctx-tab on">New file<small>${esc(edit.name || "untitled")}</small></button>` : ""}</div>` : ""}
    ${body}
  </section>`;
}

export function insideHTML(p, train, now, ui = {}) {
  const group = train.groups.find(g => g.key === p.group);
  const livery = group?.livery || "#2b3a67";
  const trim = group?.trim || "#d9b45a";
  const isEngine = p.slug === train.engine;
  const done = p.goals.filter(g => g.done).length;
  const goals = p.goals.length
    ? `<ul class="checks">${p.goals.map(g => `<li class="${g.done ? "done" : ""}"><span class="box">${g.done ? "✓" : ""}</span>${esc(g.text)}</li>`).join("")}</ul>`
    : `<p class="empty">No goals written yet.</p>`;
  const log = p.log.length
    ? p.log.map(l => `<article class="ticket"><div class="stub"><span>${l.date ? esc(fmt(l.date).replace(/,? \d{4}$/, "")) : "—"}</span><small>${l.date ? l.date.slice(0, 4) : ""}</small></div><div class="ticket-body"><h5>${esc(l.title)}</h5>${md(l.body)}</div></article>`).join("")
    : `<p class="empty">No stops logged yet.</p>`;
  const links = [
    ...(p.repo ? [{ label: "GitHub repo", url: p.repo }] : []),
    ...p.links,
  ];
  const tags = links.map(l => `<a href="#" class="tag" data-link="${esc(l.url)}"><span class="hole"></span>${esc(l.label)}</a>`).join("");
  const images = p.images.map(src => `<figure class="frame"><img src="${esc(window.__TAURI__ ? window.__TAURI__.core.convertFileSrc(src) : src)}" alt=""></figure>`).join("");
  const chips = [
    isEngine ? `<span class="chip engine">Pulling the train</span>` : "",
    `<span class="chip st-${p.status}">${STATUS[p.status]}</span>`,
    group ? `<span class="chip" style="background:${livery};color:${mix(trim, "#ffffff", 0.4)}">${esc(group.name)}</span>` : "",
  ].join("");
  const dates = [
    p.started ? `Boarded ${fmt(p.started)}` : "",
    p.finished ? `Arrived ${fmt(p.finished)}` : p.last_touched ? `Last stop ${ago(p.last_touched, train.today)}` : "",
  ].filter(Boolean).join(" · ");

  return `
  <div class="cabin" style="--livery:${livery};--trim:${trim}">
    <div class="cabin-window"><div class="strip slow">${windowSVG(stageFor(train.distance), now)}${windowSVG(stageFor(train.distance), now)}</div><div class="glass"></div></div>
    <div class="lamp l1"></div><div class="lamp l2"></div>
    <div class="rack"></div>
  </div>
  <div class="papers" role="dialog" aria-label="${esc(p.name)}">
    <header class="paper-head">
      <button class="back" data-act="close" aria-label="Back to the train">← Back to the train</button>
      <div class="title-block">
        <h1>${esc(p.name)}</h1>
        ${p.tagline ? `<p class="tagline">${esc(p.tagline)}</p>` : ""}
        <div class="chips">${chips}</div>
        <p class="dates">${esc(dates)}</p>
      </div>
      <button class="ghost" data-act="folder" data-slug="${esc(p.slug)}">Open folder</button>
    </header>
    <div class="grid">
      ${contextHTML(p, ui)}
      <section class="paper about"><h3>What it is</h3>${md(p.about) || `<p class="empty">Nothing written yet.</p>`}</section>
      <section class="paper note"><h3>Where we're at</h3>${md(p.status_note) || `<p class="empty">No status yet.</p>`}</section>
      <section class="paper goals"><div class="goals-head"><h3>Goals</h3>${gauge(p.progress, trim)}</div><p class="sub">${done} of ${p.goals.length} met</p>${goals}</section>
      <section class="paper plan"><h3>The plan</h3>${md(p.plan) || `<p class="empty">No plan yet.</p>`}</section>
      <section class="paper log"><h3>Journey log</h3>${log}</section>
      ${tags || images ? `<section class="paper extras">${tags ? `<h3>Luggage</h3><div class="tags">${tags}</div>` : ""}${images ? `<div class="frames">${images}</div>` : ""}</section>` : ""}
    </div>
  </div>`;
}
