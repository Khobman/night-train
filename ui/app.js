import { H, VH, TILE, STAGES, STRIPS, skySVG, glintSVG, stripMarkup, trainSVG, stageFor, phase, season } from "./scene.js";
import { insideHTML, ago, HANDOFF_TEMPLATE } from "./inside.js";
import { journeyHTML, years } from "./journey.js";
import { startSound, stopSound } from "./sound.js";
import { esc } from "./md.js";

const tauri = window.__TAURI__;
const $ = sel => document.querySelector(sel);
const params = new URLSearchParams(location.search);

let train = null;
let sceneKey = "";
let soundOn = localStorage.getItem("sound") === "on";
let openSlug = null;
const ui = { ctxSel: null, ctxEdit: null }; // context card: selected file, and the editor when open
let mapYear = null;

/** The clock, with ?hour= and ?month= overrides for previews. */
function now() {
  const d = new Date();
  if (params.has("month")) d.setMonth(Number(params.get("month")) - 1, 15);
  if (params.has("hour")) d.setHours(Number(params.get("hour")), 0);
  return d;
}

async function fetchTrain() {
  if (tauri) return tauri.core.invoke("get_train");
  const res = await fetch(params.get("data") || "mock.json", { cache: "no-store" });
  return res.json();
}

function scale() { return window.innerHeight / VH; }

function drawScene(force = false) {
  if (!train) return;
  const n = now();
  const s = scale();
  const stage = stageFor(train.distance);
  const key = [Math.round(phase(n).light * 20), Math.round(phase(n).warmth * 10), season(n), stage, window.innerWidth, window.innerHeight].join("|");
  if (key === sceneKey && !force) return;
  sceneKey = key;
  document.body.style.setProperty("--light", phase(n).light.toFixed(2));
  const skyW = (window.innerWidth * VH) / window.innerHeight;
  $("#sky").innerHTML = skySVG(skyW, n);
  $("#glint").innerHTML = glintSVG(skyW, n);
  buildStrips(stage, n);
  $("#snow").hidden = season(n) !== "winter";
}

// ---------- scrolling scenery ----------
// The far mountains, the forest and river, and the viaduct each become one
// image, rendered once at screen resolution, then slide across a canvas.
// Earlier versions animated very wide SVG layers with CSS; WebKit splits those
// into tiles and dropped some of them whenever the page repainted, which made
// parts of the scene vanish and reappear on every hover or click.

const SPEEDS = { far: 300, mid: 110, via: 30 }; // seconds for one full tile
const strips = {}; // key -> { img, y, h, w }
let stripBuild = 0;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

async function buildStrips(stage, n) {
  const build = ++stripBuild;
  const s = scale();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const next = {};
  await Promise.all(Object.keys(SPEEDS).map(async key => {
    const { y0, y1 } = STRIPS[key];
    const w = TILE * s, h = (y1 - y0) * s;
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(stripMarkup(key, stage, n, Math.round(w * dpr), Math.round(h * dpr)));
    try { await img.decode(); } catch { return; }
    next[key] = { img, y: (y0 - (H - VH)) * s, h, w };
  }));
  // Swap only when every new image is ready, so nothing ever blinks out.
  if (build === stripBuild) Object.assign(strips, next);
  paintScenery(performance.now());
}

const canvas = document.getElementById("scenery");
const ctx = canvas.getContext("2d");
let start = performance.now();

function sizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function paintScenery(t) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const secs = reducedMotion.matches ? 0 : (t - start) / 1000;
  for (const key of ["far", "mid", "via"]) {
    const st = strips[key];
    if (!st) continue;
    const off = ((secs * st.w) / SPEEDS[key]) % st.w;
    for (let x = -off; x < window.innerWidth; x += st.w) {
      ctx.drawImage(st.img, Math.round(x * dpr) / dpr, st.y, st.w, st.h);
    }
  }
}

function loop(t) {
  // Rest while the carriage interior or the map covers the scene, or the window is hidden.
  if (!document.hidden && !openSlug && mapYear === null) paintScenery(t);
  requestAnimationFrame(loop);
}
sizeCanvas();
requestAnimationFrame(loop);

function drawTrain() {
  const { svg, width } = trainSVG(train, now());
  const scroller = $("#train");
  const atEnd = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 40 || !scroller.dataset.ready;
  scroller.innerHTML = svg;
  scroller.firstElementChild.style.width = `${(width * scale()).toFixed(1)}px`;
  if (atEnd) scroller.scrollLeft = scroller.scrollWidth;
  scroller.dataset.ready = "1";
}

function drawHeader() {
  const stageI = stageFor(train.distance);
  const stage = STAGES[stageI];
  const next = STAGES[stageI + 1];
  const miles = Math.round(train.distance * 10);
  const n = train.projects.length;
  $("#subtitle").textContent = `${n} ${n === 1 ? "carriage" : "carriages"} · mile ${miles} · ${stage.name}${next ? ` (${next.name} at mile ${next.from * 10})` : ""}`;
  const probs = train.problems || [];
  const chip = $("#problems");
  chip.hidden = probs.length === 0;
  chip.textContent = `${probs.length} ${probs.length === 1 ? "file needs" : "files need"} a look`;
  chip.title = probs.map(p => `${p.file}: ${p.message}`).join("\n");
  $("#empty").hidden = n > 0;
  $("#sound").classList.toggle("on", soundOn);
  $("#sound").setAttribute("aria-pressed", String(soundOn));
}

let lastJson = "";
async function refresh() {
  let next;
  try {
    next = await fetchTrain();
  } catch (err) {
    console.error(err);
    return;
  }
  // The folder watcher fires for any change, even one that alters nothing we draw.
  const json = JSON.stringify(next);
  if (json === lastJson) return;
  lastJson = json;
  train = next;
  drawScene();
  drawTrain();
  drawHeader();
  if (openSlug) {
    const p = train.projects.find(p => p.slug === openSlug);
    if (!p) closeInside();
    else if (!ui.ctxEdit) renderInside(p); // never wipe text that's being typed
  }
  if (mapYear !== null) renderMap();
}

// ---------- hover card ----------

const STATUS_LINE = { active: "Active", paused: "Paused, curtains drawn", idea: "New idea, just coupled on", finished: "Finished" };

function showTip(car) {
  const p = train.projects.find(p => p.slug === car.dataset.slug);
  if (!p) return;
  const tip = $("#tip");
  const firstLine = (p.status_note || "").split("\n").find(l => l.trim()) || "";
  const state = p.slug === train.engine ? "Pulling the train" : p.curtains && p.status === "active" ? "Idle 3+ weeks, curtains drawn" : STATUS_LINE[p.status];
  tip.innerHTML = `<b>${esc(p.name)}</b>${p.tagline ? `<span>${esc(p.tagline)}</span>` : ""}
    <em>${esc(state)} · touched ${esc(ago(p.last_touched, train.today))}${p.progress ? ` · ${p.progress}%` : ""}</em>
    ${firstLine ? `<small>${esc(firstLine)}</small>` : ""}<i>Click to go inside</i>`;
  const r = car.getBoundingClientRect();
  tip.hidden = false;
  const tw = tip.offsetWidth;
  tip.style.left = `${Math.max(12, Math.min(window.innerWidth - tw - 12, r.left + r.width / 2 - tw / 2))}px`;
  tip.style.top = `${Math.max(56, r.top + r.height * 0.05 - tip.offsetHeight - 6)}px`;
}

function hideTip() { $("#tip").hidden = true; }

// ---------- inside the carriage ----------

function renderInside(p) {
  const papers = $("#inside .papers");
  const scrollTop = papers ? papers.scrollTop : 0;
  $("#inside").innerHTML = insideHTML(p, train, now(), ui);
  const fresh = $("#inside .papers");
  if (fresh) fresh.scrollTop = scrollTop;
}

function toast(text, bad = false) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.toggle("bad", bad);
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
}

function openInside(slug) {
  if (openSlug || mapYear !== null) return;
  const p = train.projects.find(p => p.slug === slug);
  const car = document.querySelector(`.car[data-slug="${CSS.escape(slug)}"]`);
  if (!p || !car) return;
  hideTip();
  openSlug = slug;
  ui.ctxSel = null;
  ui.ctxEdit = null;
  const r = car.getBoundingClientRect();
  const world = $("#world");
  world.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height * 0.55}px`;
  world.classList.add("zoom");
  renderInside(p);
  setTimeout(() => {
    if (openSlug !== slug) return;
    $("#inside").hidden = false;
    requestAnimationFrame(() => $("#inside").classList.add("show"));
    $("#inside .back")?.focus();
  }, 520);
}

function closeInside() {
  if (ui.ctxEdit && !confirmDiscard()) return;
  ui.ctxEdit = null;
  const slug = openSlug;
  openSlug = null;
  $("#inside").classList.remove("show");
  setTimeout(() => { if (!openSlug) $("#inside").hidden = true; }, 350);
  $("#world").classList.remove("zoom");
  hideTip();
  if (slug) document.querySelector(`.car[data-slug="${CSS.escape(slug)}"]`)?.focus({ preventScroll: true, focusVisible: false });
}

// ---------- journey map ----------

function renderMap() { $("#map").innerHTML = journeyHTML(train, mapYear); }

function openMap() {
  mapYear = Number(train.today.slice(0, 4));
  const ys = years(train);
  if (!ys.includes(mapYear)) mapYear = ys[ys.length - 1];
  renderMap();
  $("#map").hidden = false;
  requestAnimationFrame(() => $("#map").classList.add("show"));
}

function closeMap() {
  mapYear = null;
  $("#map").classList.remove("show");
  setTimeout(() => { if (mapYear === null) $("#map").hidden = true; }, 300);
}

// ---------- actions ----------

async function openFolder(slug) {
  if (tauri) await tauri.core.invoke("open_folder", { slug: slug || null }).catch(console.error);
}

async function openLink(url) {
  if (tauri) await tauri.core.invoke("open_link", { url }).catch(console.error);
  else window.open(url, "_blank", "noopener");
}

// ---------- context files ----------

function currentProject() { return train.projects.find(p => p.slug === openSlug); }

function readEditor() {
  if (!ui.ctxEdit) return;
  ui.ctxEdit.name = $("#inside .ctx-name")?.value ?? ui.ctxEdit.name;
  ui.ctxEdit.text = $("#inside .ctx-text")?.value ?? ui.ctxEdit.text;
}

function confirmDiscard() {
  readEditor();
  const e = ui.ctxEdit;
  if (!e || e.text === e.original) return true;
  return window.confirm("Discard your unsaved changes to this context file?");
}

async function contextAction(a, el) {
  const p = currentProject();
  if (!p) return;
  if (a === "ctx-select") { ui.ctxSel = el.dataset.file; renderInside(p); return; }
  if (a === "ctx-new") {
    const hasHandoff = p.context.some(c => c.file === "handoff.md");
    const handoff = el.dataset.handoff || !hasHandoff;
    ui.ctxEdit = handoff
      ? { file: null, name: "handoff", text: HANDOFF_TEMPLATE, original: HANDOFF_TEMPLATE }
      : { file: null, name: "", text: "", original: "" };
    renderInside(p);
    $(handoff ? "#inside .ctx-text" : "#inside .ctx-name")?.focus();
    return;
  }
  if (a === "ctx-edit") {
    const c = p.context.find(c => c.file === el.dataset.file);
    if (!c) return;
    const text = `# ${c.title}\n\n${c.body}\n`;
    ui.ctxEdit = { file: c.file, name: c.file, text, original: text };
    renderInside(p);
    $("#inside .ctx-text")?.focus();
    return;
  }
  if (a === "ctx-cancel") {
    if (!confirmDiscard()) return;
    ui.ctxEdit = null;
    renderInside(p);
    return;
  }
  if (a === "ctx-save") {
    readEditor();
    const { name, text } = ui.ctxEdit;
    if (!tauri) { toast("Saving works in the Mac app.", true); return; }
    try {
      const file = await tauri.core.invoke("save_context", { slug: p.slug, name, text });
      ui.ctxEdit = null;
      ui.ctxSel = file;
      toast(`Saved ${file}`);
      lastJson = "";
      await refresh();
    } catch (err) { toast(String(err), true); }
    return;
  }
  if (a === "ctx-remove") {
    if (!tauri) { toast("Removing works in the Mac app.", true); return; }
    try {
      await tauri.core.invoke("remove_context", { slug: p.slug, file: el.dataset.file });
      ui.ctxSel = null;
      toast(`Removed ${el.dataset.file} (kept in context/.removed)`);
      lastJson = "";
      await refresh();
    } catch (err) { toast(String(err), true); }
    return;
  }
  if (a === "ctx-copy") {
    const dir = `${train.root}/projects/${p.slug}/context/`;
    const prompt = `We're continuing work on ${p.name}. Before anything else, read the Night Train context in ${dir} (start with handoff.md), then carry on from there. When we finish, update handoff.md and the project's Night Train files with the night-train skill.`;
    try { await navigator.clipboard.writeText(prompt); toast("Prompt copied. Paste it into Claude."); }
    catch { toast("Couldn't copy to the clipboard.", true); }
  }
}

async function importFiles(slug, paths) {
  let added = 0;
  for (const path of paths) {
    try { await tauri.core.invoke("import_context", { slug, path }); added++; }
    catch (err) { toast(`${path.split("/").pop()}: ${err}`, true); }
  }
  if (added) {
    const p = train.projects.find(p => p.slug === slug);
    toast(`Added ${added} context ${added === 1 ? "file" : "files"} to ${p?.name || slug}`);
    lastJson = "";
    await refresh();
  }
}

// Dropping .md or .txt files: onto the open carriage, or onto a carriage on the train.
if (tauri?.webview?.getCurrentWebview) {
  tauri.webview.getCurrentWebview().onDragDropEvent(e => {
    const { type } = e.payload;
    const target = () => {
      if (openSlug) return openSlug;
      const { x, y } = e.payload.position || {};
      if (x === undefined) return null;
      const dpr = window.devicePixelRatio || 1;
      return document.elementFromPoint(x / dpr, y / dpr)?.closest?.(".car")?.dataset.slug || null;
    };
    document.body.classList.toggle("dropping", (type === "enter" || type === "over") && !!target());
    if (type === "drop") {
      document.body.classList.remove("dropping");
      const slug = target();
      if (slug) importFiles(slug, e.payload.paths || []);
      else toast("Drop files onto a carriage, or open one first.", true);
    }
  });
}

function toggleSound() {
  soundOn = !soundOn;
  localStorage.setItem("sound", soundOn ? "on" : "off");
  soundOn ? startSound() : stopSound();
  drawHeader();
}

document.addEventListener("click", e => {
  const link = e.target.closest("[data-link]");
  if (link) { e.preventDefault(); openLink(link.dataset.link); return; }
  const act = e.target.closest("[data-act]");
  if (!act) return;
  const a = act.dataset.act;
  if (a.startsWith("ctx-")) { contextAction(a, act); return; }
  if (a === "close") (mapYear !== null ? closeMap : closeInside)();
  else if (a === "folder") openFolder(act.dataset.slug);
  else if (a === "year") { mapYear = Number(act.dataset.year); renderMap(); }
  else if (a === "sound") toggleSound();
  else if (a === "map") openMap();
});

document.addEventListener("keydown", e => {
  if (ui.ctxEdit && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); contextAction("ctx-save", e.target); return; }
  if (e.key === "Escape") {
    if (ui.ctxEdit) { contextAction("ctx-cancel", e.target); return; }
    if (mapYear !== null) closeMap();
    else if (openSlug) closeInside();
  } else if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("car")) {
    e.preventDefault();
    openInside(e.target.dataset.slug);
  }
});

// Train: hover, click, drag and wheel to scroll along it.
// Dragging uses pointer capture, so a drag that leaves the window, or one the
// system cancels, always ends cleanly and never leaves the train "stuck" to
// the mouse. A press that moves less than a few pixels is a click.
const scroller = $("#train");
let drag = null;
scroller.addEventListener("dragstart", e => e.preventDefault());
scroller.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  drag = { id: e.pointerId, x: e.clientX, left: scroller.scrollLeft, moved: false, car: e.target.closest(".car") };
});
scroller.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!(e.buttons & 1)) { drag = null; return; }
  const dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(dx) > 6) {
    drag.moved = true;
    scroller.setPointerCapture(e.pointerId);
    scroller.classList.add("dragging");
    hideTip();
  }
  if (drag.moved) scroller.scrollLeft = drag.left - dx;
});
const endDrag = e => {
  const d = drag;
  drag = null;
  scroller.classList.remove("dragging");
  if (!d || e.type === "pointercancel") return;
  if (!d.moved && d.car && d.car === e.target.closest(".car")) openInside(d.car.dataset.slug);
};
scroller.addEventListener("pointerup", endDrag);
scroller.addEventListener("pointercancel", endDrag);
scroller.addEventListener("lostpointercapture", () => { drag = null; scroller.classList.remove("dragging"); });
// A mouse wheel scrolls along the train; trackpad sideways swipes scroll natively.
scroller.addEventListener("wheel", e => {
  if (openSlug || mapYear !== null) return;
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    scroller.scrollLeft += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    e.preventDefault();
  }
}, { passive: false });
scroller.addEventListener("pointerover", e => { const car = e.target.closest(".car"); if (car && !drag?.moved) showTip(car); });
scroller.addEventListener("pointerout", e => { const car = e.target.closest(".car"); if (car && !car.contains(e.relatedTarget)) hideTip(); });
scroller.addEventListener("scroll", hideTip, { passive: true });
// Only keyboard focus shows the card; focus that follows a click or closing a carriage doesn't.
scroller.addEventListener("focusin", e => { if (e.target.classList.contains("car") && e.target.matches(":focus-visible")) showTip(e.target); });
scroller.addEventListener("focusout", hideTip);

window.addEventListener("resize", () => { sizeCanvas(); if (train) { drawScene(); drawTrain(); } });
setInterval(drawScene, 60_000);

// Snowflakes, drawn once.
(() => {
  const snow = $("#snow");
  let html = "";
  for (let i = 0; i < 70; i++) {
    const size = 1.5 + Math.random() * 3;
    html += `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;animation-duration:${(9 + Math.random() * 10).toFixed(1)}s,${(3 + Math.random() * 3).toFixed(1)}s;animation-delay:-${(Math.random() * 18).toFixed(1)}s,-${(Math.random() * 3).toFixed(1)}s;opacity:${(0.4 + Math.random() * 0.5).toFixed(2)}"></i>`;
  }
  snow.innerHTML = html;
})();

if (tauri) tauri.event.listen("train-changed", refresh);
// Browsers block audio until the first click, so resume the saved choice then.
if (soundOn) window.addEventListener("pointerdown", () => { if (soundOn) startSound(); }, { once: true });

refresh().then(() => {
  if (params.has("open")) setTimeout(() => openInside(params.get("open")), 300);
  if (params.has("map")) openMap();
});
