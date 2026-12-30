/* Auto vlog maker. Runs entirely in the browser: no accounts, no servers, nothing uploaded. */
(() => {
"use strict";

/* ============================================================ utils */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const once = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));
const dayKey = (d) => d.toDateString();
const monthKey = (d) => d.getFullYear() * 12 + d.getMonth();
const dayLabel = (d) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const timeLabel = (d) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
let toastT = null;
function toast(msg, ms = 3200) { const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms); }
function busy(msg) { const b = $("busy"); b.hidden = !msg; b.textContent = msg || ""; }
const buzz = (ms = 12) => { try { navigator.vibrate?.(ms); } catch {} };

/* ============================================================ presets */
const STYLES = {
  beat: { name: "Beat cut", photo: 0.9, clipMax: 2.5, trans: "zoom", filter: "vivid", punch: true, kb: 0.05, look: "bold" },
  cinematic: { name: "Cinematic", photo: 3.2, clipMax: 6, trans: "fade", filter: "warm", bars: true, kb: 0.1, look: "film" },
  diary: { name: "Diary", photo: 2.4, clipMax: 5, trans: "slide", filter: "none", kb: 0.07, look: "hand" },
  retro: { name: "Retro cam", photo: 2, clipMax: 4, trans: "cut", filter: "vintage", grain: true, scan: true, kb: 0.04, look: "vhs" },
  dump: { name: "Quick flash", photo: 0.45, clipMax: 1.5, trans: "flash", filter: "none", kb: 0.02, look: "bold" },
  clean: { name: "Clean", photo: 2, clipMax: 5, trans: "fade", filter: "none", kb: 0.06, look: "bold" },
};
const VIBES = {
  trip: { name: "Trip recap", d: "Day cards, route map, upbeat cuts", art: "linear-gradient(135deg,#14b8a6,#f59e0b)", set: { style: "beat", length: 30, cards: "day", tripMap: true, hook: "Best trip ever?", progress: false, stamps: false, subStyle: "pop" }, mood: "travel" },
  recap: { name: "My year in 60s", d: "Month cards, fast and punchy", art: "linear-gradient(135deg,#7c3aed,#ff5b3a)", set: { style: "beat", length: 60, cards: "month", tripMap: false, progress: true, stamps: false, subStyle: "pop" }, mood: "upbeat", recap: true },
  dayinlife: { name: "Day in my life", d: "Time stamps, chill music, karaoke subs", art: "linear-gradient(135deg,#f472b6,#fde68a)", set: { style: "clean", length: "auto", cards: "none", tripMap: false, hook: "A day in my life", stamps: true, progress: false, subStyle: "karaoke" }, mood: "chill" },
  dump: { name: "Photo dump", d: "Every photo in a flash", art: "linear-gradient(135deg,#0ea5e9,#22d3ee)", set: { style: "dump", length: 15, cards: "none", tripMap: false, hook: "Photo dump", stamps: false, progress: false }, mood: "upbeat" },
  cinematic: { name: "Cinematic", d: "Slow push-ins, film bars, big music", art: "linear-gradient(135deg,#1f2937,#b45309)", set: { style: "cinematic", length: "auto", cards: "day", tripMap: true, hook: "", stamps: false, progress: false, subStyle: "clean" }, mood: "cinematic" },
  food: { name: "Food crawl", d: "Vivid colour, quick cuts", art: "linear-gradient(135deg,#ef4444,#f59e0b)", set: { style: "beat", filter: "vivid", length: 30, cards: "none", tripMap: false, hook: "Rating everything I ate", stamps: false, progress: false }, mood: "travel" },
  retro: { name: "Retro cam", d: "Camcorder stamp, grain, scan lines", art: "linear-gradient(135deg,#334155,#a16207)", set: { style: "retro", length: "auto", cards: "day", tripMap: false, hook: "", stamps: true, progress: false }, mood: "retro" },
  clean: { name: "Clean & simple", d: "Fades and natural colour", art: "linear-gradient(135deg,#64748b,#cbd5e1)", set: { style: "clean", length: "auto", cards: "day", tripMap: false, hook: "", stamps: false, progress: false, subStyle: "clean" }, mood: "chill" },
};
const FORMATS = { "9:16": [1080, 1920, "Reels / Shorts"], "16:9": [1920, 1080, "YouTube"], "4:5": [1080, 1350, "Insta feed"], "1:1": [1080, 1080, "Square"] };
const LENGTHS = { auto: "Auto", 15: "15 s", 30: "30 s", 60: "60 s", 90: "90 s" };
const TRANS = { style: "Style default", cut: "Cut", fade: "Fade", zoom: "Zoom", slide: "Slide", whip: "Whip pan", flash: "Flash" };
const TD = { cut: 0, fade: 0.5, zoom: 0.25, slide: 0.35, whip: 0.3, flash: 0.22 };
const FILTERS = {
  style: ["Style default", ""], none: ["Natural", "none"], warm: ["Warm", "sepia(.18) saturate(1.15) contrast(1.05) brightness(1.03)"],
  vivid: ["Vivid", "saturate(1.35) contrast(1.1)"], cool: ["Cool", "saturate(1.05) hue-rotate(-10deg) contrast(1.05)"],
  mono: ["Black & white", "grayscale(1) contrast(1.15)"], vintage: ["Vintage", "sepia(.35) saturate(.85) contrast(.95) brightness(1.05)"],
};
const QUALS = { "1080": "1080p · 30 fps", "1080-60": "1080p · 60 fps (smoother)", "720": "720p · faster" };
const SUBSTYLES = { pop: "Word pop", karaoke: "Karaoke", clean: "Clean line" };
const HOOKS = ["Wait for the end", "POV: best day ever", "Things I did this week", "You won't believe this", "Come with me"];
const EMOJI = [[/\b(food|eat|ate|lunch|dinner|pizza|biryani|tasty|yum)/i, "🍕"], [/\b(beach|sea|ocean|wave)/i, "🏖️"], [/\b(love|cute|heart)/i, "❤️"], [/\b(wow|omg|crazy|insane)/i, "😮"], [/\b(funny|lol|haha|laugh)/i, "😂"], [/\b(party|dance|celebrat)/i, "🎉"], [/\b(coffee|chai|tea)/i, "☕"], [/\b(travel|trip|flight|fly)/i, "✈️"], [/\b(sun|sunny|sunset|sunrise)/i, "☀️"], [/\b(night|moon)/i, "🌙"], [/\b(rain)/i, "🌧️"], [/\b(car|drive|road)/i, "🚗"], [/\b(dog|puppy)/i, "🐶"], [/\b(cat|kitten)/i, "🐱"], [/\b(birthday|cake)/i, "🎂"], [/\b(cricket|wicket)/i, "🏏"], [/\b(football|goal)/i, "⚽"], [/\b(money|rupees|paisa|cash)/i, "💰"], [/\b(gym|workout|strong)/i, "💪"], [/\b(music|song)/i, "🎵"], [/\b(fire|hot|lit)/i, "🔥"]];

const DEF = { vibe: "trip", style: "beat", format: "9:16", length: 30, trans: "style", filter: "style", title: "", sub: "", outro: "", hook: "Best trip ever?", stamps: false, cards: "day", captions: true, subsOn: true, subStyle: "pop", emoji: true, progress: false, smartCrop: true, tripMap: true, freeze: false, grain: false, vignette: true, beatSync: true, clipSound: true, mVol: 80, mStart: 0, qual: "1080" };
let set = { ...DEF };
try { Object.assign(set, JSON.parse(localStorage.getItem("avm_settings") || "{}")); } catch {}
const saveSet = () => { try { localStorage.setItem("avm_settings", JSON.stringify(set)); } catch {} };
const ST = () => STYLES[set.style] || STYLES.beat;
const curTrans = () => (set.trans === "style" ? ST().trans : set.trans);
const curFilter = () => FILTERS[set.filter === "style" ? ST().filter : set.filter]?.[1] || "none";

/* ============================================================ state */
let items = [];
let music = null; // {name,url,buf,beats,bpm,el,gen?,file?}
let takes = []; // voiceover: {id,start,buf,url,el,blob}
let tl = { segs: [], total: 0 };
let playing = false, exporting = false, t = 0, t0 = 0, tStart = 0, selId = null;
const cv = $("cv"), cx = cv.getContext("2d");

/* ============================================================ tabs */
const ICONS = {
  media: '<path d="M4 5h16v14H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 16l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  vibe: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" fill="currentColor"/>',
  text: '<path d="M5 6h14M12 6v13M8 19h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  sound: '<path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/>',
  export: '<path d="M12 15V4M7 9l5-5 5 5M5 15v4h14v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};
const TABS = [["media", "Media"], ["vibe", "Vibe"], ["text", "Text"], ["sound", "Sound"], ["export", "Export"]];
$("tabs").innerHTML = TABS.map(([k, l], i) => `<button role="tab" id="tab-${k}" aria-selected="${i === 0}" aria-controls="p-${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${l}</button>`).join("");
function openTab(k) { for (const [x] of TABS) { $("tab-" + x).setAttribute("aria-selected", x === k); $("p-" + x).classList.toggle("on", x === k); } }
$("tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) openTab(b.id.slice(4)); });

/* ============================================================ controls */
function chips(el, map, key, label = (v) => v) {
  $(el).innerHTML = Object.entries(map).map(([k, v]) => `<button data-k="${esc(k)}" aria-pressed="${String(set[key]) === k}">${esc(label(v, k))}</button>`).join("");
  $(el).onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const k = b.dataset.k; set[key] = key === "length" ? (k === "auto" ? "auto" : +k) : k;
    saveSet(); renderControls(); rebuild();
  };
}
function togs(el, list) {
  $(el).innerHTML = list.map(([k, l, s]) => `<label class="tog"><span>${esc(l)}${s ? `<small>${esc(s)}</small>` : ""}</span><input type="checkbox" id="tg-${k}" ${set[k] ? "checked" : ""}></label>`).join("");
  $(el).onchange = (e) => { const k = e.target.id.replace("tg-", ""); set[k] = e.target.checked; saveSet(); if (k === "smartCrop" && set.smartCrop) runSmartCrop(); rebuild(); };
}
function renderControls() {
  $("vibes").innerHTML = Object.entries(VIBES).map(([k, v]) => `<button class="vibe" data-k="${k}" aria-pressed="${set.vibe === k}"><div class="art" style="background:${v.art}">${esc(v.name)}</div><div class="tx"><b>${esc(v.name)}</b><span>${esc(v.d)}</span></div></button>`).join("");
  chips("formats", FORMATS, "format", (v, k) => `${k} · ${v[2]}`);
  chips("lengths", LENGTHS, "length");
  chips("styles", Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, s.name])), "style");
  chips("transs", TRANS, "trans");
  chips("filters", FILTERS, "filter", (v) => v[0]);
  chips("quals", QUALS, "qual");
  chips("subStyles", SUBSTYLES, "subStyle");
  $("hooks").innerHTML = HOOKS.map((h) => `<button data-h="${esc(h)}" aria-pressed="${set.hook === h}">${esc(h)}</button>`).join("");
  togs("fx", [["smartCrop", "Keep faces in frame", "Finds faces and keeps them in view when the shape changes"], ["tripMap", "Trip route map", "Uses the location saved in photos, if any"], ["freeze", "Freeze frame on the beat", "Clips pause for a moment on big beats"], ["vignette", "Soft vignette"], ["grain", "Film grain"]]);
  togs("txtTogs", [["captions", "Show captions"], ["subsOn", "Show subtitles"], ["emoji", "Add emoji to subtitles"], ["progress", "Progress bar", "A thin bar showing how much is left"], ["stamps", "Date and time stamps"]]);
  const cardSel = `<label class="tog"><span>Chapter cards</span><select id="cardSel" class="in" style="width:auto">${[["day", "Day 1, Day 2…"], ["month", "Months (JAN, FEB…)"], ["none", "None"]].map(([k, l]) => `<option value="${k}" ${set.cards === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
  $("txtTogs").insertAdjacentHTML("beforeend", cardSel);
  $("cardSel").onchange = (e) => { set.cards = e.target.value; saveSet(); rebuild(); };
  togs("mTogs", [["beatSync", "Cut on the beat"], ["clipSound", "Keep sound from video clips", "Music gets quieter under it"]]);
  renderMoods();
}
$("hooks").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; set.hook = set.hook === b.dataset.h ? "" : b.dataset.h; $("tHook").value = set.hook; saveSet(); renderControls(); rebuild(); };
$("vibes").onclick = (e) => { const b = e.target.closest("button"); if (b) { applyVibe(b.dataset.k); buzz(); toast(`${VIBES[b.dataset.k].name} applied`); } };
for (const [id, k] of [["tTitle", "title"], ["tSub", "sub"], ["tOutro", "outro"], ["tHook", "hook"]]) {
  $(id).value = set[k];
  $(id).addEventListener("input", (e) => { set[k] = e.target.value; saveSet(); rebuild(); });
}
$("mVol").value = set.mVol; $("mVol").oninput = (e) => { set.mVol = +e.target.value; saveSet(); if (music) music.el.volume = set.mVol / 100; };
function syncTextInputs() { for (const [id, k] of [["tTitle", "title"], ["tSub", "sub"], ["tOutro", "outro"], ["tHook", "hook"]]) $(id).value = set[k]; $("mVol").value = set.mVol; }

function applyVibe(k) {
  const v = VIBES[k]; if (!v) return;
  Object.assign(set, { trans: "style", filter: "style" }, v.set, { vibe: k });
  const real = items.filter((i) => !i.sample && i.on);
  const years = real.map((i) => i.time.getFullYear());
  const yr = years.length ? Math.max(...years) : new Date().getFullYear();
  if (v.recap) { set.title = `${yr} in 60 seconds`; set.sub = "One year, one video"; set.outro = `Here's to ${yr + 1}`; set.hook = `My ${yr} in 60 seconds`; }
  saveSet(); syncTextInputs(); renderControls(); rebuild();
  if (!music || music.gen) useMood(v.mood);
}

/* ============================================================ sample media */
function sampleScene(n) {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1440; const g = c.getContext("2d");
  const pal = [["#ff9a5a", "#ffd27a", "#3b2a4a"], ["#2ec5d3", "#c9f3f0", "#0d4f63"], ["#ffcf6b", "#ff7a59", "#22323f"], ["#0f1c3f", "#3a4f9a", "#ffd56b"], ["#9bd17a", "#f1f7c9", "#2f5a3a"], ["#1a1033", "#6b3fa0", "#ff8fc7"]][n % 6];
  const gr = g.createLinearGradient(0, 0, 0, 1440); gr.addColorStop(0, pal[0]); gr.addColorStop(1, pal[1]); g.fillStyle = gr; g.fillRect(0, 0, 1080, 1440);
  g.fillStyle = "#fff8"; g.beginPath(); g.arc(300 + n * 90, 420, 130, 0, 7); g.fill();
  g.fillStyle = pal[2]; g.beginPath(); g.moveTo(0, 1100);
  for (let x = 0; x <= 1080; x += 60) g.lineTo(x, 980 - Math.sin(x / 140 + n) * 120 - (n % 2) * 80);
  g.lineTo(1080, 1440); g.lineTo(0, 1440); g.fill();
  g.globalAlpha = 0.35; g.fillStyle = "#fff"; for (let i = 0; i < 40; i++) g.fillRect((i * 97 + n * 31) % 1080, 1150 + ((i * 53) % 260), 40, 6); g.globalAlpha = 1;
  return c;
}
async function loadSamples() {
  const times = ["2026-12-14T07:10", "2026-12-14T09:35", "2026-12-14T13:05", "2026-12-15T08:20", "2026-12-15T18:45", "2026-12-15T21:30"];
  const caps = ["Sunrise start", "Beach walk", "Lunch stop", "Day two", "Golden hour", "Night out"];
  const gps = [[15.55, 73.75], [15.5, 73.77], [15.4, 73.8], [15.2, 73.95], [15.0, 74.02], [14.9, 74.08]];
  items = await Promise.all(times.map(async (tm, i) => {
    const c = sampleScene(i);
    return { id: "s" + i, kind: "image", name: caps[i], thumb: c.toDataURL("image/jpeg", 0.6), bmp: await createImageBitmap(c), w: 1080, h: 1440, time: new Date(tm), timeSrc: "sample", gps: { lat: gps[i][0], lon: gps[i][1] }, caption: caps[i], on: true, sample: true, speed: 1 };
  }));
}

/* ============================================================ import */
async function mp4Created(file) {
  try {
    let off = 0;
    for (let n = 0; n < 64 && off < file.size - 8; n++) {
      const h = new DataView(await file.slice(off, off + 16).arrayBuffer());
      let len = h.getUint32(0), hdr = 8;
      const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
      if (len === 1) { len = Number(h.getBigUint64(8)); hdr = 16; } else if (len === 0) len = file.size - off;
      if (type === "moov") {
        const m = new DataView(await file.slice(off + hdr, off + Math.min(len, 8e6)).arrayBuffer());
        let p = 0;
        while (p < m.byteLength - 16) {
          const l = m.getUint32(p), ty = String.fromCharCode(m.getUint8(p + 4), m.getUint8(p + 5), m.getUint8(p + 6), m.getUint8(p + 7));
          if (ty === "mvhd") { const secs = m.getUint8(p + 8) === 1 ? Number(m.getBigUint64(p + 12)) : m.getUint32(p + 12); return secs > 2082844800 ? new Date((secs - 2082844800) * 1000) : null; }
          if (l < 8) break; p += l;
        }
        return null;
      }
      if (len < 8) break; off += len;
    }
  } catch {}
  return null;
}
function videoEl(url) {
  return new Promise((res, rej) => {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    v.onloadedmetadata = () => res(v); v.onerror = () => rej(new Error("video"));
  });
}
async function seek(v, time) {
  time = clamp(time, 0, Math.max(0, (v.duration || 0) - 0.05));
  if (Math.abs(v.currentTime - time) < 0.012 && v.readyState >= 2) return;
  const p = once(v, "seeked"); v.currentTime = time;
  await Promise.race([p, sleep(1500)]);
}
async function makeItem(f, meta = {}) {
  const url = URL.createObjectURL(f);
  const isVid = meta.kind ? meta.kind === "video" : f.type?.startsWith("video/") || /\.(mov|mp4|m4v|webm)$/i.test(f.name || "");
  const base = { id: meta.id || crypto.randomUUID(), file: f, name: f.name || meta.name || "media", url, caption: meta.caption ?? "", on: meta.on ?? true, speed: meta.speed ?? 1, subs: meta.subs || null, focus: meta.focus || null, track: meta.track || null, gps: meta.gps || null };
  if (isVid) {
    const v = await videoEl(url);
    await seek(v, Math.min(0.2, v.duration / 2));
    const tc = document.createElement("canvas"); tc.width = 160; tc.height = 160; const tg = tc.getContext("2d");
    const sc = Math.max(160 / v.videoWidth, 160 / v.videoHeight); tg.drawImage(v, (160 - v.videoWidth * sc) / 2, (160 - v.videoHeight * sc) / 2, v.videoWidth * sc, v.videoHeight * sc);
    const created = meta.time ? null : await mp4Created(f);
    return { ...base, kind: "video", video: v, w: v.videoWidth, h: v.videoHeight, dur: v.duration, thumb: tc.toDataURL("image/jpeg", 0.7), time: meta.time ? new Date(meta.time) : created || new Date(f.lastModified), timeSrc: meta.timeSrc || (created ? "clip data" : "file date"), trimIn: meta.trimIn ?? 0, len: meta.len ?? null };
  }
  const bmp = await createImageBitmap(f);
  let time = meta.time ? new Date(meta.time) : null, src = meta.timeSrc, gps = base.gps;
  if (!time || !gps) {
    try {
      const ex = await window.exifr?.parse(f);
      const d = ex?.DateTimeOriginal || ex?.CreateDate;
      if (!time && d instanceof Date && !isNaN(d)) { time = d; src = "photo data"; }
      if (!gps && Number.isFinite(ex?.latitude) && Number.isFinite(ex?.longitude) && (ex.latitude || ex.longitude)) gps = { lat: ex.latitude, lon: ex.longitude };
    } catch {}
  }
  return { ...base, gps, kind: "image", bmp, w: bmp.width, h: bmp.height, thumb: url, time: time || new Date(f.lastModified), timeSrc: src || "file date" };
}
async function addFiles(files) {
  const list = [...files].filter((f) => /^(image|video)\//.test(f.type) || /\.(heic|mov|mp4|jpe?g|png|webp|gif)$/i.test(f.name));
  if (!list.length) return;
  if (items.some((i) => i.sample)) items = [];
  $("sampleNote").hidden = true; $("sampletag").hidden = true;
  let skipped = 0, n = 0; const added = [];
  for (const f of list) {
    busy(`Adding ${++n} of ${list.length}…`);
    try { const it = await makeItem(f); items.push(it); added.push(it); } catch { skipped++; }
  }
  busy(""); sortByTime(); renderItems(); rebuild();
  if (added.length) { saveBlobs(added); toast(`Added ${added.length}. Tap Make it for me, or pick a vibe.`); if (set.smartCrop) runSmartCrop(); }
  if (skipped) toast(`${skipped} file(s) couldn't be opened here. iPhone HEIC photos open in Safari, or set the camera to "Most compatible".`, 6000);
}
function sortByTime() { items.sort((a, b) => a.time - b.time); }
$("pickBtn").onclick = () => $("pick").click();
$("pick").onchange = (e) => { addFiles(e.target.files); e.target.value = ""; };
const drop = $("drop");
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); });
$("sortBtn").onclick = () => { sortByTime(); renderItems(); rebuild(); toast("Sorted by the time they were taken"); };

/* ============================================================ media list + selected item */
function renderItems() {
  let last = null, html = "";
  items.forEach((it, i) => {
    if (dayKey(it.time) !== last) { last = dayKey(it.time); html += `<li class="day">${esc(dayLabel(it.time))}</li>`; }
    html += `<li class="it ${it.on ? "" : "off"} ${selId === it.id ? "sel" : ""}" data-sel="${esc(it.id)}"><img src="${esc(it.thumb)}" alt=""><div><div class="nm">${esc(it.caption || (it.kind === "video" ? "Clip" : "Photo"))}</div><div class="meta">${it.kind === "video" ? `Clip ${it.dur.toFixed(0)} s` : "Photo"} · ${esc(timeLabel(it.time))}${it.gps ? " · 📍" : ""}${it.subs?.length ? " · subtitles" : ""}</div></div><button class="eye" data-eye="${i}" aria-label="${it.on ? "Leave out" : "Put back"}">${it.on ? "✓" : "＋"}</button></li>`;
  });
  $("items").innerHTML = html || `<li class="note">No media yet.</li>`;
  renderSel(); renderSubList();
}
$("items").addEventListener("click", (e) => {
  const eye = e.target.closest("[data-eye]");
  if (eye) { const it = items[+eye.dataset.eye]; it.on = !it.on; renderItems(); rebuild(); return; }
  const li = e.target.closest("[data-sel]"); if (li) select(li.dataset.sel);
});
function select(id, jump = true) {
  selId = selId === id && !jump ? null : id; renderItems(); renderStrip();
  const seg = tl.segs.find((s) => s.it?.id === id);
  if (seg && jump) { if (playing) pause(); t = seg.start + Math.min(0.3, seg.dur / 2); updateInfo(); drawAt(t, true); }
}
function renderSel() {
  const it = items.find((i) => i.id === selId), box = $("selCard");
  if (!it) { box.hidden = true; return; }
  box.hidden = false;
  const vid = it.kind === "video";
  box.innerHTML = `<div class="row" style="justify-content:space-between"><b>${vid ? "Clip" : "Photo"} · ${esc(dayLabel(it.time))}, ${esc(timeLabel(it.time))}</b><button class="btn2" id="selClose" style="min-height:36px;padding:4px 10px">Done</button></div>
  <p class="note" style="margin:2px 0 6px">Time from ${esc(it.timeSrc === "sample" ? "sample" : it.timeSrc)}${it.gps ? ", has location" : ""}.</p>
  <input class="in" id="selCap" maxlength="80" placeholder="Caption (optional)" value="${esc(it.caption)}">
  ${vid ? `<div class="row" style="margin-top:8px;font-size:14px">Start <input class="in" style="width:80px" type="number" step="0.5" min="0" id="selIn" value="${it.trimIn}"> Length <input class="in" style="width:80px" type="number" step="0.5" min="0.5" id="selLen" value="${it.len ?? ""}" placeholder="auto"> of ${it.dur.toFixed(1)} s</div>
  <p class="note" style="margin:10px 0 4px">Speed</p><div class="chips" id="selSpeed">${[[0.5, "0.5x slow-mo"], [1, "1x"], [1.5, "1.5x"], [2, "2x"], ["ramp", "Speed ramp"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(it.speed) === String(v)}">${l}</button>`).join("")}</div>` : ""}
  <div class="row" style="margin-top:10px">${vid ? `<button class="btn2" id="selSplit">Split at playhead</button>` : ""}<button class="btn2" id="selUp">Move earlier</button><button class="btn2" id="selDown">Move later</button><button class="btn2" id="selOff">${it.on ? "Leave out" : "Put back"}</button></div>`;
  $("selClose").onclick = () => { selId = null; renderItems(); renderStrip(); };
  $("selCap").oninput = (e) => { it.caption = e.target.value; rebuild(); };
  $("selCap").onchange = () => renderItems();
  if (vid) {
    $("selIn").oninput = (e) => { it.trimIn = clamp(+e.target.value || 0, 0, it.dur - 0.5); it.track = null; rebuild(); };
    $("selLen").oninput = (e) => { it.len = e.target.value ? Math.max(0.5, +e.target.value) : null; rebuild(); };
    $("selSpeed").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; it.speed = b.dataset.v === "ramp" ? "ramp" : +b.dataset.v; renderSel(); rebuild(); };
    $("selSplit").onclick = () => splitAt(it);
  }
  const mv = (d) => { const i = items.indexOf(it), j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; renderItems(); rebuild(); };
  $("selUp").onclick = () => mv(-1); $("selDown").onclick = () => mv(1);
  $("selOff").onclick = () => { it.on = !it.on; renderItems(); rebuild(); };
}
$("selCard").addEventListener("click", (e) => e.stopPropagation());
async function splitAt(it) {
  const seg = tl.segs.find((s) => s.it === it);
  if (!seg || t <= seg.start + 0.3 || t >= seg.start + seg.dur - 0.3) { toast("Move the playhead inside this clip first, then tap Split."); return; }
  const cut = srcTime(seg, t - seg.start);
  const end = it.trimIn + (it.len ?? it.dur - it.trimIn);
  const b = await makeItem(it.file, { kind: "video", time: new Date(it.time.getTime() + 1), timeSrc: it.timeSrc, caption: "", speed: it.speed, gps: it.gps, trimIn: cut, len: Math.max(0.5, end - cut) });
  it.len = Math.max(0.5, cut - it.trimIn);
  items.splice(items.indexOf(it) + 1, 0, b); saveBlobs([b]); selId = b.id; renderItems(); rebuild(); toast("Split into two clips");
}

/* ============================================================ filmstrip timeline */
function renderStrip() {
  const el = $("strip");
  el.innerHTML = tl.segs.map((s, i) => {
    const w = Math.round(clamp(s.dur * 26, 40, 190));
    if (s.type === "item") return `<div class="seg ${selId === s.it.id ? "sel" : ""}" data-i="${i}" style="width:${w}px;background-image:url('${esc(s.it.thumb)}')"><span class="k">${s.it.kind === "video" ? "▶ " : ""}${s.dur.toFixed(1)}s</span></div>`;
    const label = s.type === "title" ? "Title" : s.type === "outro" ? "End" : s.type === "map" ? "Map" : s.type === "card" ? s.label : "";
    return `<div class="seg card" data-i="${i}" style="width:${w}px">${esc(label)}</div>`;
  }).join("");
}
(() => {
  const strip = $("strip"); let st = null;
  strip.addEventListener("pointerdown", (e) => {
    const seg = e.target.closest(".seg"); if (!seg) return;
    st = { seg, i: +seg.dataset.i, x: e.clientX, y: e.clientY, sl: strip.scrollLeft, mode: null, timer: setTimeout(() => { if (st && !st.mode) { st.mode = "drag"; seg.classList.add("drag"); buzz(20); } }, 350) };
    seg.setPointerCapture(e.pointerId);
  });
  strip.addEventListener("pointermove", (e) => {
    if (!st) return; const dx = e.clientX - st.x;
    if (!st.mode && Math.abs(dx) > 8) { clearTimeout(st.timer); st.mode = e.pointerType === "mouse" ? "drag" : "scroll"; if (st.mode === "drag") st.seg.classList.add("drag"); }
    if (st.mode === "scroll") strip.scrollLeft = st.sl - dx;
    if (st.mode === "drag") { st.seg.style.transform = `translateX(${dx}px) scale(1.06)`; }
  });
  const end = (e) => {
    if (!st) return; clearTimeout(st.timer);
    const s0 = tl.segs[st.i];
    if (st.mode === "drag" && s0?.type === "item") {
      const kids = [...strip.children]; let target = null;
      for (const k of kids) { const r = k.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right) target = tl.segs[+k.dataset.i]; }
      if (target?.type === "item" && target.it !== s0.it) {
        const from = items.indexOf(s0.it); items.splice(from, 1);
        let to = items.indexOf(target.it); if (+kids.find((k) => tl.segs[+k.dataset.i] === target).dataset.i > st.i) to++;
        items.splice(to, 0, s0.it); renderItems(); rebuild(); buzz();
      } else renderStrip();
    } else if (!st.mode) {
      if (s0?.type === "item") select(s0.it.id);
      else if (s0) { if (playing) pause(); t = s0.start + 0.4; updateInfo(); drawAt(t, true); openTab(s0.type === "map" ? "vibe" : "text"); }
    } else renderStrip();
    st = null;
  };
  strip.addEventListener("pointerup", end); strip.addEventListener("pointercancel", end);
})();

/* ============================================================ clean-up: blur + duplicates */
let cleanUndo = null;
function analyse(it) {
  const w = 96, h = Math.max(8, Math.round((96 * it.h) / it.w)), c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(it.bmp, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, gr = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gr[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = 4 * gr[i] - gr[i - 1] - gr[i + 1] - gr[i - w] - gr[i + w]; sum += l; sq += l * l; n++; }
  const c2 = document.createElement("canvas"); c2.width = 9; c2.height = 8; const g2 = c2.getContext("2d", { willReadFrequently: true }); g2.drawImage(it.bmp, 0, 0, 9, 8);
  const e = g2.getImageData(0, 0, 9, 8).data, hash = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const a = (y * 9 + x) * 4, b = a + 4; hash.push(e[a] + e[a + 1] + e[a + 2] < e[b] + e[b + 1] + e[b + 2]); }
  return { sharp: sq / n - (sum / n) ** 2, hash };
}
function cleanUp(quiet) {
  const imgs = items.filter((i) => i.on && i.kind === "image");
  if (imgs.length < 2) { if (!quiet) toast("Add a few photos first."); return 0; }
  cleanUndo = items.map((i) => i.on);
  const info = new Map(imgs.map((i) => [i, analyse(i)])), med = [...info.values()].map((x) => x.sharp).sort((a, b) => a - b)[Math.floor(imgs.length / 2)];
  let dup = 0, blur = 0;
  for (let k = 1; k < imgs.length; k++) {
    const a = imgs[k - 1], b = imgs[k], ha = info.get(a).hash, hb = info.get(b).hash;
    const dist = ha.reduce((n, v, i) => n + (v !== hb[i]), 0);
    if (Math.abs(b.time - a.time) < 15 * 60e3 && dist <= 10 && a.on && b.on) { (info.get(a).sharp >= info.get(b).sharp ? b : a).on = false; dup++; }
  }
  for (const it of imgs) if (it.on && info.get(it).sharp < med * 0.3 && info.get(it).sharp < 40 && items.filter((i) => i.on).length > 2) { it.on = false; blur++; }
  $("cleanUndo").hidden = !(dup + blur);
  if (!quiet) toast(dup + blur ? `Left out ${dup} near-duplicate${dup === 1 ? "" : "s"} and ${blur} blurry photo${blur === 1 ? "" : "s"}. Tap ＋ to put any back.` : "All good: nothing blurry or repeated.", 4500);
  renderItems(); rebuild();
  return dup + blur;
}
$("cleanBtn").onclick = () => cleanUp(false);
$("cleanUndo").onclick = () => { if (cleanUndo) items.forEach((it, i) => (it.on = cleanUndo[i] ?? it.on)); cleanUndo = null; $("cleanUndo").hidden = true; renderItems(); rebuild(); toast("Undone"); };

/* ============================================================ smart crop: keep faces in frame */
let faceP = null, cropRunning = false;
function loadFace() {
  return (faceP ||= new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "lib/face-api.js";
    s.onload = async () => { try { await window.faceapi.nets.tinyFaceDetector.loadFromUri("models/face"); res(window.faceapi); } catch (e) { rej(e); } };
    s.onerror = rej; document.head.append(s);
  }));
}
function saliency(c) {
  const g = c.getContext("2d", { willReadFrequently: true }), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
  let sx = 0, sy = 0, sw = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
    const i = (y * w + x) * 4, e = Math.abs(d[i] - d[i + 4]) + Math.abs(d[i] - d[i + w * 4]) + Math.abs(d[i + 1] - d[i + 5]);
    sx += x * e; sy += y * e; sw += e;
  }
  if (!sw) return { x: 0.5, y: 0.5 };
  return { x: 0.5 + (sx / sw / w - 0.5) * 0.6, y: 0.5 + (sy / sw / h - 0.5) * 0.6 };
}
async function focusOf(fa, src, sw, sh) {
  const k = Math.min(1, 416 / Math.max(sw, sh)), c = document.createElement("canvas"); c.width = Math.max(32, Math.round(sw * k)); c.height = Math.max(32, Math.round(sh * k));
  c.getContext("2d", { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
  let dets = [];
  try { dets = await fa.detectAllFaces(c, new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.45 })); } catch {}
  if (!dets.length) return { ...saliency(c), faces: 0 };
  let tx = 0, ty = 0, tw = 0;
  for (const d of dets) { const b = d.box, a = b.width * b.height; tx += (b.x + b.width / 2) * a; ty += (b.y + b.height * 0.45) * a; tw += a; }
  return { x: tx / tw / c.width, y: ty / tw / c.height, faces: dets.length };
}
async function runSmartCrop() {
  if (cropRunning) return; cropRunning = true;
  try {
    const todo = items.filter((i) => !i.sample && (i.kind === "image" ? !i.focus : !i.track));
    if (!todo.length) return;
    busy("Getting face finder ready…");
    const fa = await loadFace();
    let n = 0, faces = 0;
    for (const it of todo) {
      busy(`Keeping faces in frame ${++n} of ${todo.length}…`);
      if (it.kind === "image") { it.focus = await focusOf(fa, it.bmp, it.w, it.h); faces += it.focus.faces ? 1 : 0; }
      else {
        const len = it.len ?? it.dur - it.trimIn, steps = clamp(Math.ceil(len), 2, 24), tr = [];
        for (let k = 0; k <= steps; k++) { const st = it.trimIn + (len * k) / steps; await seek(it.video, st); const f = await focusOf(fa, it.video, it.w, it.h); tr.push({ t: st, x: f.x, y: f.y }); if (f.faces) faces++; }
        for (let k = 1; k < tr.length - 1; k++) { tr[k].x = (tr[k - 1].x + tr[k].x * 2 + tr[k + 1].x) / 4; tr[k].y = (tr[k - 1].y + tr[k].y * 2 + tr[k + 1].y) / 4; }
        it.track = tr;
      }
      await sleep(0);
    }
    busy(""); if (faces) toast("Faces will stay in frame"); scheduleSave(); drawAt(t, true);
  } catch { busy(""); toast("Couldn't load the face finder. Check your connection and try again."); faceP = null; }
  finally { cropRunning = false; }
}
function focusAt(it, src) {
  if (!set.smartCrop) return null;
  if (it.kind === "image") return it.focus;
  const tr = it.track; if (!tr?.length) return null;
  if (src <= tr[0].t) return tr[0];
  for (let k = 1; k < tr.length; k++) if (src <= tr[k].t) { const a = tr[k - 1], b = tr[k], p = (src - a.t) / (b.t - a.t || 1); return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p }; }
  return tr[tr.length - 1];
}

/* ============================================================ music: beats, built-in, own file */
function detectBeats(buf) {
  const sr = buf.sampleRate, a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a;
  const hop = Math.round(sr * 0.01), n = Math.floor(a.length / hop), env = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) { let e = 0; for (let j = i * hop, k = j + hop; j < k; j += 4) { const v = (a[j] + b[j]) / 2; e += v * v; } e = Math.sqrt(e / (hop / 4)); env[i] = Math.max(0, e - prev); prev = e; }
  const m = Math.min(n, 6000); let best = 0, lag = 50;
  for (let L = 30; L <= 100; L++) { let s = 0; for (let i = L; i < m; i++) s += env[i] * env[i - L]; s /= m - L; if (s > best) { best = s; lag = L; } }
  let iv = lag * 0.01; while (iv > 0.75) iv /= 2; while (iv < 0.375) iv *= 2;
  let phase = 0, ps = -1; const steps = Math.round(iv * 100);
  for (let o = 0; o < steps; o++) { let s = 0; for (let k = o; k < m; k += iv * 100) s += env[Math.round(k)] || 0; if (s > ps) { ps = s; phase = o * 0.01; } }
  const beats = []; for (let x = phase; x < buf.duration; x += iv) beats.push(x);
  return { beats, bpm: Math.round(60 / iv) };
}
let actx = null;
const AC = () => (actx ||= new (window.AudioContext || window.webkitAudioContext)());
function setMusic(m) {
  if (music) { music.el.pause(); URL.revokeObjectURL(music.url); }
  music = m;
  if (m) { m.el = new Audio(m.url); m.el.loop = true; m.el.volume = set.mVol / 100; }
  $("mInfo").textContent = m ? `♪ ${m.name} · ${m.bpm} BPM${m.gen ? " · built-in, free to post" : ""}` : "No music yet.";
  renderMoods(); rebuild();
}
async function loadMusicFile(f) {
  $("mInfo").textContent = "Reading the track and finding the beat…";
  try {
    const buf = await AC().decodeAudioData(await f.arrayBuffer());
    const { beats, bpm } = detectBeats(buf);
    setMusic({ name: f.name || "My track", url: URL.createObjectURL(f), buf, beats, bpm, file: f });
    if (proj) try { await tx("blobs", "readwrite", (st) => st.put(f, proj.id + "/music")); } catch {}
  } catch { $("mInfo").textContent = "Couldn't read that file. Try an MP3, M4A or WAV."; }
}
$("mBtn").onclick = () => $("mpick").click();
$("mpick").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadMusicFile(f); };
$("mClear").onclick = () => setMusic(null);

const MOODS = {
  upbeat: { name: "Upbeat pop", d: "Bright, four on the floor", bpm: 118, prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]] },
  chill: { name: "Chill lo-fi", d: "Laid-back keys, soft drums", bpm: 84, prog: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]] },
  travel: { name: "Travel afro", d: "Sunny, bouncy rhythm", bpm: 106, prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]] },
  cinematic: { name: "Cinematic", d: "Big pads and drums", bpm: 90, prog: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]] },
  retro: { name: "Retro synth", d: "80s arps, punchy snare", bpm: 104, prog: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]] },
};
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
async function genMusic(mood, seconds) {
  const M = MOODS[mood], beat = 60 / M.bpm, bar = beat * 4, bars = Math.max(8, Math.ceil(seconds / bar / 4) * 4), dur = bars * bar, sr = 44100;
  const oc = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
  const comp = oc.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(oc.destination);
  const bus = oc.createGain(); bus.gain.value = 0.8; bus.connect(comp);
  const nb = oc.createBuffer(1, sr, sr), nd = nb.getChannelData(0); for (let i = 0; i < sr; i++) nd[i] = Math.random() * 2 - 1;
  const ir = oc.createBuffer(2, sr * 2.2, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
  const verb = oc.createConvolver(); verb.buffer = ir; const vg = oc.createGain(); vg.gain.value = 0.3; verb.connect(vg).connect(comp);
  const env = (g, tt, a, peak, d, sus = 0) => { g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(peak, tt + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), tt + a + d); };
  const kick = (tt, v = 1, low = 45) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(150, tt); o.frequency.exponentialRampToValueAtTime(low, tt + 0.12); env(g, tt, 0.002, v, 0.4); o.connect(g).connect(bus); o.start(tt); o.stop(tt + 0.45); };
  const noise = (tt, type, f, v, d, wet = 0) => { const s = oc.createBufferSource(), fl = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = nb; fl.type = type; fl.frequency.value = f; env(g, tt, 0.002, v, d); s.connect(fl).connect(g).connect(bus); if (wet) g.connect(verb); s.start(tt, Math.random() * 0.5); s.stop(tt + d + 0.05); };
  const snare = (tt, v = 0.5, wet = 0) => { noise(tt, "highpass", 1500, v, 0.18, wet); const o = oc.createOscillator(), g = oc.createGain(); o.type = "triangle"; o.frequency.value = 190; env(g, tt, 0.002, v * 0.6, 0.08); o.connect(g).connect(bus); o.start(tt); o.stop(tt + 0.12); };
  const hat = (tt, v = 0.15, open = false) => noise(tt, "highpass", 7500, v, open ? 0.22 : 0.04);
  const tone = (tt, f, len, type, v, a = 0.01, wet = 0, cut = 0) => {
    const o = oc.createOscillator(), g = oc.createGain(); o.type = type; o.frequency.value = f; let n = o;
    if (cut) { const fl = oc.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.setValueAtTime(cut, tt); fl.frequency.exponentialRampToValueAtTime(Math.max(200, cut / 5), tt + len); o.connect(fl); n = fl; }
    g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(v, tt + a); g.gain.setTargetAtTime(0, tt + Math.max(a, len * 0.6), len * 0.25);
    n.connect(g).connect(bus); if (wet) g.connect(verb); o.start(tt); o.stop(tt + len + 1.2);
  };
  for (let b = 0; b < bars; b++) {
    const s0 = b * bar, ch = M.prog[b % 4], intro = b < 2, B = (k) => s0 + k * beat, root = ch[0] - 24;
    if (mood === "upbeat") {
      for (let k = 0; k < 4; k++) { if (!intro) kick(B(k), 0.9); hat(B(k + 0.5), 0.12, true); }
      if (!intro) { snare(B(1), 0.45, 0.2); snare(B(3), 0.45, 0.2); }
      for (const k of [0, 0.75, 1.5, 2, 2.75, 3.5]) for (const n of ch) tone(B(k), hz(n + 12), beat * 0.45, "sawtooth", 0.05, 0.005, 0.15, 3200);
      for (let k = 0; k < 8; k++) tone(B(k / 2), hz(root), beat * 0.45, "triangle", 0.28, 0.005);
    } else if (mood === "chill") {
      const sw = 0.58;
      kick(B(0), 0.8); kick(B(2 + sw - 0.5), 0.6); if (!intro) { snare(B(1), 0.22, 0.25); snare(B(3), 0.22, 0.25); }
      for (let k = 0; k < 4; k++) { hat(B(k), 0.07); hat(B(k + sw), 0.05); }
      for (const n of ch) { tone(B(0), hz(n), beat * 2.2, "sine", 0.07, 0.02, 0.35); tone(B(0), hz(n + 12), beat * 1.2, "triangle", 0.02, 0.02, 0.3); tone(B(2.5), hz(n), beat * 1.3, "sine", 0.05, 0.02, 0.35); }
      tone(B(0), hz(root), beat * 1.8, "sine", 0.3, 0.01); tone(B(2.5), hz(root), beat * 1.2, "sine", 0.24, 0.01);
    } else if (mood === "travel") {
      for (const k of [0, 1.5, 2, 3.5]) kick(B(k), 0.8);
      for (const k of [0.75, 1.75, 2.75]) noise(B(k), "bandpass", 2500, 0.25, 0.05);
      for (let k = 0; k < 16; k++) noise(B(k / 4), "highpass", 9000, k % 2 ? 0.05 : 0.09, 0.05);
      [0, 0.75, 1.5, 2.5, 3, 3.5].forEach((k, i) => { const n = ch[i % ch.length] + 12; tone(B(k), hz(n), beat * 0.5, "sine", 0.12, 0.003, 0.2); tone(B(k), hz(n) * 4, beat * 0.15, "sine", 0.02, 0.002); });
      tone(B(0), hz(root), beat * 0.9, "triangle", 0.3, 0.005); tone(B(2), hz(root + 7), beat * 0.9, "triangle", 0.26, 0.005);
    } else if (mood === "cinematic") {
      for (const n of ch) { tone(s0, hz(n), bar * 1.05, "sawtooth", 0.025, bar * 0.4, 0.6, 1400); tone(s0, hz(n) * 1.005, bar * 1.05, "sawtooth", 0.02, bar * 0.4, 0.6, 1400); }
      tone(s0, hz(root), bar, "sine", 0.25, 0.3);
      if (!intro) { kick(s0, 1, 35); noise(s0, "lowpass", 400, 0.4, 0.8, 1); }
      if (b % 2 === 1 && !intro) for (const k of [2.5, 3, 3.5]) kick(B(k), 0.6, 70);
      for (let k = 0; k < 4; k++) tone(B(k), hz(ch[k % ch.length] + 24), beat * 0.9, "sine", 0.04, 0.01, 0.7);
    } else {
      for (let k = 0; k < 4; k++) { kick(B(k), 0.85); hat(B(k + 0.5), 0.08); }
      if (!intro) { snare(B(1), 0.5, 0.6); snare(B(3), 0.5, 0.6); }
      for (let k = 0; k < 16; k++) tone(B(k / 4), hz(ch[k % ch.length] + 12), beat * 0.22, "square", 0.035, 0.003, 0.2, 2600);
      for (let k = 0; k < 8; k++) tone(B(k / 2), hz(root), beat * 0.4, "sawtooth", 0.09, 0.005, 0, 900);
      for (const n of ch) tone(s0, hz(n), bar, "sawtooth", 0.012, 0.3, 0.4, 2000);
    }
  }
  const buf = await oc.startRendering();
  const beats = []; for (let x = 0; x < 900; x += beat) beats.push(x);
  return { buf, beats, bpm: M.bpm };
}
function wavBlob(buf) {
  const ch = buf.numberOfChannels, n = buf.length, dv = new DataView(new ArrayBuffer(44 + n * ch * 2)), w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); dv.setUint32(4, 36 + n * ch * 2, true); w(8, "WAVEfmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, buf.sampleRate, true); dv.setUint32(28, buf.sampleRate * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { dv.setInt16(o, clamp(data[c][i], -1, 1) * 32767, true); o += 2; }
  return new Blob([dv], { type: "audio/wav" });
}
function renderMoods() {
  $("moods").innerHTML = Object.entries(MOODS).map(([k, m]) => `<button class="mood" data-k="${k}" aria-pressed="${music?.gen === k}"><b>${esc(m.name)}</b><span>${esc(m.d)} · ${m.bpm} BPM</span></button>`).join("");
}
let moodSeq = 0;
async function useMood(k) {
  const my = ++moodSeq;
  $("mInfo").textContent = `Making ${MOODS[k].name} for your video…`;
  try {
    const { buf, beats, bpm } = await genMusic(k, clamp(tl.total + 6, 30, 180));
    if (my !== moodSeq) return;
    setMusic({ name: MOODS[k].name, gen: k, url: URL.createObjectURL(wavBlob(buf)), buf, beats, bpm });
  } catch { $("mInfo").textContent = "Couldn't make the music on this device."; }
}
$("moods").onclick = (e) => { const b = e.target.closest("button"); if (b) { useMood(b.dataset.k); buzz(); } };

/* ============================================================ voiceover */
let rec = null;
function renderTakes() {
  $("takes").innerHTML = takes.map((k, i) => `<div class="take"><span>Voice ${i + 1} · starts ${fmtT(k.start)} · ${k.buf.duration.toFixed(1)} s</span><span class="row"><button class="btn2" data-tp="${i}" style="min-height:36px;padding:4px 10px">Play</button><button class="btn2" data-td="${i}" style="min-height:36px;padding:4px 10px">Delete</button></span></div>`).join("");
}
$("takes").onclick = (e) => {
  const p = e.target.closest("[data-tp]"), d = e.target.closest("[data-td]");
  if (p) { const k = takes[+p.dataset.tp]; k.el.currentTime = 0; k.el.play().catch(() => {}); }
  if (d) { const k = takes.splice(+d.dataset.td, 1)[0]; k.el.pause(); URL.revokeObjectURL(k.url); if (proj) tx("blobs", "readwrite", (st) => st.delete(proj.id + "/vo-" + k.id)).catch(() => {}); renderTakes(); scheduleSave(); }
};
async function addTake(blob, start, id) {
  const buf = await AC().decodeAudioData(await blob.arrayBuffer());
  const url = URL.createObjectURL(blob), k = { id: id || crypto.randomUUID(), start, buf, url, el: new Audio(url), blob };
  takes.push(k); takes.sort((a, b) => a.start - b.start); renderTakes();
  return k;
}
$("voBtn").onclick = async () => {
  if (rec) { rec.stop(); return; }
  if (!tl.segs.length) { toast("Add photos or clips first."); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { toast("Microphone not allowed. Allow it in your browser settings to record a voiceover.", 5000); return; }
  const startAt = t >= tl.total - 0.5 ? 0 : t;
  const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
  const r = new MediaRecorder(stream, mime ? { mimeType: mime } : {}), parts = [];
  r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  r.onstop = async () => {
    stream.getTracks().forEach((x) => x.stop()); rec = null; pause();
    $("voBtn").innerHTML = '<span class="rec"></span>Record from here'; $("voBtn").parentElement.classList.remove("recording");
    try { const k = await addTake(new Blob(parts, { type: r.mimeType || "audio/webm" }), startAt); if (proj) await tx("blobs", "readwrite", (st) => st.put(k.blob, proj.id + "/vo-" + k.id)); scheduleSave(); rebuild(); toast("Voiceover added"); }
    catch { toast("Couldn't save that recording. Try again."); }
  };
  rec = r; t = startAt; r.start();
  $("voBtn").innerHTML = '<span class="rec"></span>Stop recording'; $("voBtn").parentElement.classList.add("recording");
  if (music) music.el.volume = 0.15;
  play(true);
};

/* ============================================================ timeline */
function haversine(a, b) { const R = 6371, toR = (x) => (x * Math.PI) / 180, dLat = toR(b.lat - a.lat), dLon = toR(b.lon - a.lon); const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function tripInfo(list) {
  const pts = list.filter((i) => i.gps).map((i) => i.gps);
  if (pts.length < 2) return null;
  let km = 0; for (let k = 1; k < pts.length; k++) km += haversine(pts[k - 1], pts[k]);
  if (km < 1) return null;
  const days = new Set(list.map((i) => dayKey(i.time))).size;
  return { pts, km, days, places: pts.length };
}
const RAMP_K = 0.5 + 3 / Math.PI;
function natural(it, st) {
  const avail = Math.max(0.3, (it.len ?? it.dur - it.trimIn));
  const nat = it.speed === "ramp" ? avail / RAMP_K : avail / it.speed;
  const talk = it.subs?.length ? Math.min(90, Math.max(...it.subs.map((c) => c.e)) - it.trimIn + 0.3) / (it.speed === "ramp" ? 1 : it.speed) : 0;
  return Math.min(nat, it.len ? 600 : Math.max(st.clipMax, talk));
}
function rebuild() {
  const st = ST(), list = items.filter((i) => i.on), segs = [];
  const tr = curTrans(), td = TD[tr] ?? 0, fast = st.photo < 1;
  if (set.title.trim()) segs.push({ type: "title", dur: fast ? 1.8 : 2.6 });
  const trip = set.tripMap ? tripInfo(list) : null;
  if (trip) segs.push({ type: "map", dur: 3, trip });
  const multiDay = new Set(list.map((i) => dayKey(i.time))).size > 1, multiMonth = new Set(list.map((i) => monthKey(i.time))).size > 1;
  let last = null, dayN = 0;
  for (const it of list) {
    if (set.cards === "day" && multiDay && dayKey(it.time) !== last) { dayN++; segs.push({ type: "card", dur: fast ? 1 : 1.5, label: `Day ${dayN}`, small: dayLabel(it.time) }); }
    if (set.cards === "month" && multiMonth && monthKey(it.time) !== last) segs.push({ type: "card", dur: fast ? 0.9 : 1.4, label: MONTHS[it.time.getMonth()], small: String(it.time.getFullYear()) });
    last = set.cards === "month" ? monthKey(it.time) : dayKey(it.time);
    segs.push({ type: "item", it, dur: Math.max(0.3, it.kind === "video" ? natural(it, st) : st.photo) });
  }
  if (set.outro.trim()) segs.push({ type: "outro", dur: 2.4 });
  if (set.length !== "auto" && segs.length) {
    const target = +set.length, photos = segs.filter((s) => s.type === "item" && s.it.kind === "image");
    const fixed = segs.reduce((a, s) => a + (s.type === "item" && s.it.kind === "image" ? 0 : s.dur), 0);
    if (photos.length) { const per = clamp((target - fixed) / photos.length, 0.35, 6); photos.forEach((s) => (s.dur = per)); }
    const tot = segs.reduce((a, s) => a + s.dur, 0);
    if (tot > target * 1.05) { const k = target / tot; segs.forEach((s) => (s.dur = Math.max(0.3, s.dur * k))); }
  }
  let start = 0;
  const beats = music && set.beatSync ? music.beats.map((b) => b - set.mStart).filter((b) => b > 0) : null;
  segs.forEach((s, i) => {
    s.start = start; s.trans = i === 0 ? "cut" : tr; s.td = i === 0 ? 0 : Math.min(td, s.dur * 0.45);
    if (beats?.length) {
      const want = start + s.dur, min = start + s.dur * 0.6;
      let bestB = null; for (const b of beats) { if (b < min) continue; if (bestB === null || Math.abs(b - want) < Math.abs(bestB - want)) bestB = b; if (b > want + 2) break; }
      const maxVid = s.type === "item" && s.it.kind === "video" ? s.dur + 0.01 : Infinity;
      if (bestB !== null && bestB - start <= Math.max(maxVid, s.dur)) s.dur = bestB - start;
    }
    s.freezes = [];
    if (set.freeze && beats?.length && s.type === "item" && s.it.kind === "video" && !s.it.subs?.length && s.it.speed !== "ramp") {
      const beatLen = 60 / music.bpm;
      beats.forEach((b, bi) => { if (bi % 4 === 0 && b > s.start + 0.3 && b < s.start + s.dur - 0.6) s.freezes.push({ s: b - s.start, e: b - s.start + beatLen }); });
    }
    start += s.dur;
  });
  tl = { segs, total: start };
  const [W, H] = FORMATS[set.format], sc = Math.min(540 / Math.min(W, H), 1);
  if (cv.width !== Math.round(W * sc) || cv.height !== Math.round(H * sc)) { cv.width = Math.round(W * sc); cv.height = Math.round(H * sc); }
  if (t > tl.total) t = 0;
  drawSafe(); updateInfo(); renderStrip(); renderPosts();
  if (!playing) drawAt(t, true);
  scheduleSave();
}
function srcTime(seg, local) {
  const it = seg.it;
  if (it.speed === "ramp") { const u = clamp(local / seg.dur, 0, 1); return it.trimIn + seg.dur * (0.5 * u + (1.5 * (1 - Math.cos(Math.PI * u))) / Math.PI); }
  let l = clamp(local, 0, seg.dur);
  for (const f of seg.freezes || []) if (l > f.s) l -= Math.min(l, f.e) - f.s;
  return it.trimIn + l * it.speed;
}
function freezeAt(seg, local) { for (const f of seg.freezes || []) if (local >= f.s && local < f.e) return (local - f.s) / (f.e - f.s); return -1; }
function updateInfo() {
  const n = FORMATS[set.format][2];
  $("expInfo").textContent = tl.segs.length ? `${fmtT(tl.total)} long · ${set.format} for ${n} · ${tl.segs.filter((s) => s.type === "item").length} photos and clips · ${VIBES[set.vibe]?.name || ST().name}${music ? " · with music" : ""}${takes.length ? " · voiceover" : ""}.` : "Add photos or clips first.";
  $("tm").textContent = `${fmtT(t)} / ${fmtT(tl.total)}`;
  $("scrub").value = tl.total ? Math.round((t / tl.total) * 1000) : 0;
}

/* ============================================================ drawing */
const off = [document.createElement("canvas"), document.createElement("canvas")];
let noise = null;
function noiseTile() {
  if (noise) return noise;
  noise = document.createElement("canvas"); noise.width = noise.height = 256; const g = noise.getContext("2d"), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return noise;
}
function segAt(time) { const s = tl.segs; let i = 0; while (i < s.length - 1 && s[i + 1].start <= time) i++; return i; }
function cover(g, src, sw, sh, W, H, scale, px, py, focus) {
  const s = Math.max(W / sw, H / sh) * scale, w = sw * s, h = sh * s;
  let x = (W - w) / 2 + px * (w - W) / 2, y = (H - h) / 2 + py * (h - H) / 2;
  if (focus) { x = clamp(W / 2 - focus.x * w + px * (w - W) * 0.15, W - w, 0); y = clamp(H / 2 - focus.y * h + py * (h - H) * 0.15, H - h, 0); }
  g.drawImage(src, x, y, w, h);
}
function font(g, kind, size) {
  g.font = { bold: `900 ${size}px Outfit, sans-serif`, film: `600 ${size}px Outfit, sans-serif`, hand: `600 ${size * 1.25}px Caveat, cursive`, vhs: `${size * 1.15}px VT323, monospace` }[kind] || `800 ${size}px Outfit, sans-serif`;
}
function wrap(g, text, x, y, maxW, lh, align = "center") {
  const words = String(text).split(/\s+/), lines = []; let cur = "";
  for (const w of words) { const tst = cur ? cur + " " + w : w; if (g.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; }
  if (cur) lines.push(cur);
  g.textAlign = align; lines.forEach((l, i) => g.fillText(l, x, y + i * lh)); return lines.length;
}
function bgFor(idx) {
  const s = tl.segs; for (let k = idx + 1; k < s.length; k++) if (s[k].type === "item") return s[k].it;
  for (let k = idx - 1; k >= 0; k--) if (s[k].type === "item") return s[k].it; return null;
}
function mediaSrc(it) { return it.kind === "image" ? [it.bmp, it.w, it.h] : [it.video, it.video.videoWidth || it.w, it.video.videoHeight || it.h]; }
const animate = () => playing || exporting;
function drawMap(g, W, H, seg, local) {
  const u = Math.min(W, H) / 100, tr = seg.trip, p = animate() ? clamp(local / (seg.dur * 0.75), 0, 1) : 1;
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#0f2a2e"); gr.addColorStop(1, "#1c1922"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#ffffff10"; g.lineWidth = 1; for (let x = 0; x < W; x += u * 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += u * 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  const lat0 = tr.pts.reduce((a, b) => a + b.lat, 0) / tr.pts.length, k = Math.cos((lat0 * Math.PI) / 180);
  const xs = tr.pts.map((q) => q.lon * k), ys = tr.pts.map((q) => -q.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const bw = W * 0.72, bh = H * 0.42, sc = Math.min(bw / (maxX - minX || 1e-6), bh / (maxY - minY || 1e-6));
  const ox = W / 2 - ((minX + maxX) / 2) * sc, oy = H * 0.5 - ((minY + maxY) / 2) * sc;
  const P = xs.map((x, i) => [ox + x * sc, oy + ys[i] * sc]);
  const total = P.length - 1, upto = p * total;
  g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#ff5b3a"; g.lineWidth = u * 1.1; g.setLineDash([u * 2.2, u * 1.6]);
  g.beginPath(); g.moveTo(...P[0]);
  for (let i = 1; i <= Math.ceil(upto) && i < P.length; i++) { const f = Math.min(1, upto - (i - 1)); g.lineTo(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f); }
  g.stroke(); g.setLineDash([]);
  P.forEach((q, i) => { if (i > upto + 0.01) return; g.fillStyle = i === 0 ? "#fff" : "#ffd2c4"; g.beginPath(); g.arc(q[0], q[1], u * (i === 0 || i === total ? 1.8 : 1.1), 0, 7); g.fill(); });
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; font(g, "bold", u * 7); g.fillText("The route", W / 2, H * 0.17);
  font(g, "film", u * 4.4); g.fillStyle = "#ffd2c4";
  g.fillText(`${Math.round(tr.km * p).toLocaleString()} km · ${tr.places} stops · ${tr.days} day${tr.days === 1 ? "" : "s"}`, W / 2, H * 0.82);
}
function drawSeg(g, W, H, idx, local) {
  const seg = tl.segs[idx], st = ST(), u = Math.min(W, H) / 100, look = st.look;
  g.save(); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const p = seg.dur ? clamp(local / seg.dur, 0, 1) : 0;
  if (seg.type === "item") {
    const it = seg.it, [src, sw, sh] = mediaSrc(it), dir = idx % 4, fz = it.kind === "video" ? freezeAt(seg, local) : -1;
    let sc = 1 + st.kb * (dir < 2 ? p : 1 - p);
    if (st.punch) sc += 0.12 * (1 - ease(local / 0.28));
    if (fz >= 0) sc += 0.08 * Math.sin(Math.PI * Math.min(1, fz * 1.5));
    g.filter = fz >= 0 ? "grayscale(.6) contrast(1.2)" : curFilter();
    const sTime = it.kind === "video" ? srcTime(seg, local) : 0;
    cover(g, src, sw, sh, W, H, sc, dir % 2 ? 0.4 * (p - 0.5) : -0.4 * (p - 0.5), 0, focusAt(it, sTime));
    g.filter = "none";
    if (fz >= 0 && fz < 0.25) { g.fillStyle = `rgba(255,255,255,${0.6 * (1 - fz / 0.25)})`; g.fillRect(0, 0, W, H); }
  } else if (seg.type === "map") drawMap(g, W, H, seg, local);
  else {
    const it = bgFor(idx);
    if (it) { const [src, sw, sh] = mediaSrc(it); g.filter = "blur(" + Math.round(u * 3) + "px) brightness(.55)"; cover(g, src, sw, sh, W, H, 1.2 + 0.05 * p, 0, 0, null); g.filter = "none"; }
    else { g.fillStyle = "#1c1922"; g.fillRect(0, 0, W, H); }
    g.fillStyle = "#fff"; g.textBaseline = "middle"; g.textAlign = "center"; g.shadowColor = "#0009"; g.shadowBlur = u * 2;
    const a = animate() ? ease(local / 0.4) : 1; g.globalAlpha = a;
    const y = H / 2 + (1 - a) * u * 4;
    if (seg.type === "title") {
      font(g, look, u * 11); const n = wrap(g, set.title, W / 2, y - u * 4, W * 0.86, u * 11.5);
      if (set.sub.trim()) { font(g, look === "hand" ? "hand" : "film", u * 4.6); g.fillStyle = "#ffd2c4"; g.fillText(set.sub, W / 2, y - u * 4 + n * u * 11.5 + u * 2); }
    } else if (seg.type === "card") {
      font(g, look, u * 14); g.fillText(seg.label, W / 2, y - u * 4); font(g, "film", u * 4.6); g.fillStyle = "#ffd2c4"; g.fillText(seg.small, W / 2, y + u * 7);
    } else { font(g, look, u * 8); wrap(g, set.outro, W / 2, y, W * 0.84, u * 9); }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  g.restore();
}
function subWords(it, st) {
  for (const c of it.subs) {
    if (st >= c.s && st < c.e) {
      const w = String(c.text).trim().split(/\s+/).filter(Boolean); if (!w.length) return null;
      const per = set.subStyle === "karaoke" ? 4 : 3, groups = []; for (let i = 0; i < w.length; i += per) groups.push(w.slice(i, i + per));
      const total = w.join("").length || 1; let acc = c.s; const span = c.e - c.s;
      for (const gp of groups) { const len = (gp.join("").length / total) * span; if (st < acc + len) { const times = []; let a2 = acc; for (const ww of gp) { const l2 = (ww.length / gp.join("").length) * len; times.push([a2, a2 + l2]); a2 += l2; } return { words: gp, times, start: acc, chunk: c }; } acc += len; }
      return null;
    }
  }
  return null;
}
const emojiFor = (txt) => { if (!set.emoji) return ""; for (const [re, e] of EMOJI) if (re.test(txt)) return " " + e; return ""; };
function drawSubs(g, W, H, it, st, u, portrait) {
  const cur = subWords(it, st); if (!cur) return;
  const y = portrait ? H * 0.6 : H * 0.76;
  g.save(); g.textBaseline = "middle"; g.lineJoin = "round";
  if (set.subStyle === "clean") {
    g.font = `700 ${u * 4.6}px Outfit, sans-serif`; const txt = cur.chunk.text.trim() + emojiFor(cur.chunk.text);
    const lines = []; let line = ""; for (const w of txt.split(/\s+/)) { const tt = line ? line + " " + w : w; if (g.measureText(tt).width > W * 0.82 && line) { lines.push(line); line = w; } else line = tt; } if (line) lines.push(line);
    const lh = u * 6.2, top = (portrait ? H * 0.74 : H * 0.84) - (lines.length * lh) / 2;
    g.fillStyle = "#000a"; const bw = Math.max(...lines.map((l) => g.measureText(l).width)) + u * 6;
    g.beginPath(); g.roundRect(W / 2 - bw / 2, top - lh / 2 - u, bw, lines.length * lh + u * 2, u * 2); g.fill();
    g.fillStyle = "#fff"; g.textAlign = "center"; lines.forEach((l, i) => g.fillText(l, W / 2, top + i * lh));
  } else if (set.subStyle === "karaoke") {
    g.font = `900 ${u * 6.4}px Outfit, sans-serif`;
    const words = cur.words.map((w) => w.toUpperCase()), sp = u * 1.6, ws = words.map((w) => g.measureText(w).width), tot = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
    let x = W / 2 - tot / 2;
    words.forEach((w, i) => {
      const [a, b] = cur.times[i], on = st >= a && st < b, done = st >= b;
      if (on) { g.fillStyle = "#ff5b3a"; g.beginPath(); g.roundRect(x - u, y - u * 4.6, ws[i] + u * 2, u * 9.2, u * 1.8); g.fill(); }
      g.lineWidth = u * 1.4; g.strokeStyle = "#000"; g.textAlign = "left"; if (!on) g.strokeText(w, x, y);
      g.fillStyle = on ? "#fff" : done ? "#ffe066" : "#fff"; g.fillText(w, x, y); x += ws[i] + sp;
    });
    const em = emojiFor(cur.words.join(" ")); if (em) { g.textAlign = "center"; g.font = `${u * 8}px sans-serif`; g.fillText(em.trim(), W / 2, y - u * 10); }
  } else {
    const pop = animate() ? 1 + 0.18 * (1 - ease((st - cur.start) / 0.12)) : 1;
    g.translate(W / 2, y); g.scale(pop, pop); g.textAlign = "center";
    g.font = `900 ${u * 7.2}px Outfit, sans-serif`; g.lineWidth = u * 1.6; g.strokeStyle = "#000";
    const txt = cur.words.join(" ").toUpperCase() + emojiFor(cur.words.join(" "));
    g.strokeText(txt, 0, 0, W * 0.92); g.fillStyle = "#fff"; g.fillText(txt, 0, 0, W * 0.92);
  }
  g.restore();
}
function overlays(g, W, H, idx, local, time) {
  const st = ST(), seg = tl.segs[idx], u = Math.min(W, H) / 100, look = st.look, portrait = H > W;
  if (st.bars) { const bh = portrait ? H * 0.055 : Math.max(0, (H - W / 2.39) / 2); g.fillStyle = "#000"; g.fillRect(0, 0, W, bh); g.fillRect(0, H - bh, W, bh); }
  if (set.vignette) { const r = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); r.addColorStop(0, "#0000"); r.addColorStop(1, "#0008"); g.fillStyle = r; g.fillRect(0, 0, W, H); }
  if (seg?.type === "item") {
    const it = seg.it, a = animate() ? ease(local / 0.3) : 1;
    if (set.captions && it.caption.trim()) {
      g.save(); g.globalAlpha = a; g.textBaseline = "alphabetic";
      const cy = portrait ? H * 0.72 : H * 0.86;
      font(g, look === "vhs" ? "vhs" : look, u * (look === "hand" ? 6.2 : 5.4));
      g.lineJoin = "round"; g.lineWidth = u * 1.2; g.strokeStyle = "#000c"; g.fillStyle = "#fff"; g.textAlign = "center";
      g.strokeText(it.caption, W / 2, cy, W * 0.9); g.fillText(it.caption, W / 2, cy, W * 0.9);
      g.restore();
    }
    if (set.subsOn && it.subs?.length) drawSubs(g, W, H, it, srcTime(seg, local), u, portrait);
    if (set.stamps || look === "vhs") {
      g.save(); g.textBaseline = "alphabetic";
      if (look === "vhs") {
        font(g, "vhs", u * 5.5); g.fillStyle = "#ffb000"; g.shadowColor = "#000"; g.shadowBlur = u; g.textAlign = "left";
        const by = H - (portrait ? H * 0.2 : u * 8);
        g.fillText(it.time.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase().replace(",", ""), u * 5, by);
        g.fillText(timeLabel(it.time).toUpperCase(), u * 5, by - u * 6);
        const ry = u * 9 + (portrait ? H * 0.04 : 0);
        g.fillStyle = Math.floor(time * 1.5) % 2 ? "#ff3b30" : "#ff3b3000"; g.beginPath(); g.arc(u * 7, ry, u * 1.6, 0, 7); g.fill();
        g.fillStyle = "#fff"; g.fillText("REC", u * 10, ry + u * 1.8);
      } else if (look === "hand") {
        const txt = `${dayLabel(it.time)} · ${timeLabel(it.time)}`; font(g, "film", u * 3.6); const w = g.measureText(txt).width;
        const y = portrait ? H * 0.1 : u * 6; g.fillStyle = "#fff"; g.beginPath(); g.roundRect(u * 5, y, w + u * 5, u * 7, u * 3.5); g.fill();
        g.fillStyle = "#1a1720"; g.textAlign = "left"; g.fillText(txt, u * 7.5, y + u * 4.9);
      } else {
        font(g, "film", u * 3.2); g.fillStyle = "#fffd"; g.textAlign = "right"; g.shadowColor = "#000a"; g.shadowBlur = u;
        g.fillText(`${dayLabel(it.time)} · ${timeLabel(it.time)}`, W - u * 5, portrait ? H * 0.1 : u * 7);
      }
      g.restore();
    }
  }
  // hook: over the first shot, first 2.2 seconds of it
  const first = tl.segs.find((s) => s.type === "item");
  if (set.hook.trim() && first && time >= first.start && time < first.start + Math.min(2.2, first.dur + 1.2)) {
    const lt = time - first.start, a = animate() ? ease(lt / 0.25) * (lt > 1.9 ? 1 - ease((lt - 1.9) / 0.3) : 1) : 1;
    g.save(); g.globalAlpha = a; g.font = `900 ${u * 6.2}px Outfit, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    const txt = set.hook.trim(), tw = Math.min(W * 0.88, g.measureText(txt).width), y = portrait ? H * 0.17 : H * 0.15;
    g.fillStyle = "#ff5b3a"; g.beginPath(); g.roundRect(W / 2 - tw / 2 - u * 3, y - u * 5.2, tw + u * 6, u * 10.4, u * 2.4); g.fill();
    g.fillStyle = "#fff"; g.fillText(txt, W / 2, y + u * 0.3, W * 0.88); g.restore();
  }
  if (st.grain || set.grain) { g.save(); g.globalAlpha = 0.09; g.globalCompositeOperation = "overlay"; const pat = g.createPattern(noiseTile(), "repeat"); g.translate(Math.random() * 256, Math.random() * 256); g.fillStyle = pat; g.fillRect(-256, -256, W + 512, H + 512); g.restore(); }
  if (st.scan) { g.save(); g.globalAlpha = 0.12; g.fillStyle = "#000"; for (let y = 0; y < H; y += Math.max(3, Math.round(u * 0.6))) g.fillRect(0, y, W, Math.max(1, u * 0.2)); g.restore(); }
  if (set.progress && tl.total) { const bh = Math.max(3, u * 0.9); g.fillStyle = "#ffffff40"; g.fillRect(0, 0, W, bh); g.fillStyle = "#ff5b3a"; g.fillRect(0, 0, W * clamp(time / tl.total, 0, 1), bh); }
}
function compose(g, W, H, time) {
  if (!tl.segs.length) { g.fillStyle = "#111"; g.fillRect(0, 0, W, H); g.fillStyle = "#aaa"; g.font = `600 ${Math.min(W, H) / 18}px Outfit`; g.textAlign = "center"; g.fillText("Add photos or clips", W / 2, H / 2); return; }
  const idx = segAt(time), seg = tl.segs[idx], local = time - seg.start;
  for (const o of off) if (o.width !== W || o.height !== H) { o.width = W; o.height = H; }
  const inT = idx > 0 && seg.td > 0 && local < seg.td;
  if (!inT) drawSeg(g, W, H, idx, local);
  else {
    const p = ease(local / seg.td), a = off[0].getContext("2d"), b = off[1].getContext("2d"), prev = tl.segs[idx - 1];
    drawSeg(a, W, H, idx - 1, prev.dur + local); drawSeg(b, W, H, idx, local);
    g.save(); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    switch (seg.trans) {
      case "fade": g.drawImage(off[0], 0, 0); g.globalAlpha = p; g.drawImage(off[1], 0, 0); break;
      case "zoom": { g.globalAlpha = 1 - p; const s1 = 1 + 0.25 * p; g.drawImage(off[0], (W - W * s1) / 2, (H - H * s1) / 2, W * s1, H * s1); g.globalAlpha = p; const s2 = 1.25 - 0.25 * p; g.drawImage(off[1], (W - W * s2) / 2, (H - H * s2) / 2, W * s2, H * s2); break; }
      case "slide": g.drawImage(off[0], -W * p, 0); g.drawImage(off[1], W * (1 - p), 0); break;
      case "whip": g.filter = `blur(${Math.round(Math.sin(p * Math.PI) * Math.min(W, H) / 25)}px)`; g.drawImage(off[0], -W * p, 0); g.drawImage(off[1], W * (1 - p), 0); g.filter = "none"; break;
      case "flash": g.drawImage(off[1], 0, 0); g.globalAlpha = 1 - p; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); break;
      default: g.drawImage(off[1], 0, 0);
    }
    g.restore();
  }
  overlays(g, W, H, idx, local, time);
}
function videosAt(time) {
  const out = []; if (!tl.segs.length) return out;
  const idx = segAt(time), seg = tl.segs[idx], local = time - seg.start;
  const push = (s, l) => { if (s?.type === "item" && s.it.kind === "video") out.push([s.it.video, srcTime(s, l), s]); };
  push(seg, local); if (idx > 0 && local < seg.td) push(tl.segs[idx - 1], tl.segs[idx - 1].dur + local);
  return out;
}
let drawing = false, pend = null;
async function drawAt(time, exact) {
  if (drawing) { pend = time; return; }
  drawing = true;
  try { if (exact) for (const [v, vt] of videosAt(time)) await seek(v, vt); compose(cx, cv.width, cv.height, time); }
  finally { drawing = false; }
  if (pend !== null) { const p = pend; pend = null; drawAt(p, true); }
}
function drawSafe() {
  const el = $("safe"); el.style.display = $("safeBtn").getAttribute("aria-pressed") === "true" ? "block" : "none";
  el.innerHTML = set.format === "9:16" ? `<div style="left:0;right:0;top:0;height:9%">Top bar</div><div style="left:0;right:0;bottom:0;height:22%">Caption and buttons</div><div style="right:0;top:40%;bottom:22%;width:14%">Likes</div>` : set.format === "4:5" ? `<div style="left:0;right:0;bottom:0;height:8%">Feed cuts here on some phones</div>` : `<div style="right:0;bottom:0;width:22%;height:14%">Player controls</div>`;
}
$("safeBtn").onclick = (e) => { const b = e.currentTarget; b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"); drawSafe(); };

/* ============================================================ playback */
function stopAll() { for (const it of items) if (it.video) it.video.pause(); if (music) music.el.pause(); for (const k of takes) k.el.pause(); }
function play(forRec) {
  if (!tl.segs.length) return;
  if (t >= tl.total - 0.05) t = 0;
  playing = true; $("play").textContent = "❚❚"; $("play").setAttribute("aria-label", "Pause");
  tStart = t; t0 = performance.now();
  if (music) { music.el.currentTime = (set.mStart + t) % music.buf.duration; music.el.volume = forRec ? 0.15 : set.mVol / 100; music.el.play().catch(() => {}); }
  requestAnimationFrame(loop);
}
function pause() { playing = false; stopAll(); $("play").textContent = "▶"; $("play").setAttribute("aria-label", "Play"); if (rec && rec.state === "recording") rec.stop(); }
function loop(now) {
  if (!playing) return;
  t = tStart + (now - t0) / 1000;
  if (t >= tl.total) { t = tl.total; pause(); drawAt(t - 0.01, true); updateInfo(); return; }
  const want = new Map(videosAt(t).map(([v, vt, s]) => [v, [vt, s]]));
  for (const it of items) if (it.video && !want.has(it.video) && !it.video.paused) it.video.pause();
  for (const [v, [vt, s]] of want) {
    const rate = s.it.speed === "ramp" ? 1 : s.it.speed, fz = freezeAt(s, t - s.start) >= 0;
    if (fz) { if (!v.paused) v.pause(); continue; }
    if (v.paused || Math.abs(v.currentTime - vt) > 0.3) { v.currentTime = vt; v.playbackRate = rate; v.muted = true; v.play().catch(() => {}); }
  }
  if (!rec) for (const k of takes) { const inK = t >= k.start && t < k.start + k.buf.duration; if (inK && k.el.paused) { k.el.currentTime = t - k.start; k.el.play().catch(() => {}); } else if (!inK && !k.el.paused) k.el.pause(); }
  compose(cx, cv.width, cv.height, t);
  updateInfo();
  requestAnimationFrame(loop);
}
$("play").onclick = () => (playing ? pause() : play());
$("scrub").addEventListener("input", (e) => { if (playing) pause(); t = (+e.target.value / 1000) * tl.total; updateInfo(); drawAt(t, true); });
addEventListener("keydown", (e) => { if (e.code === "Space" && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); playing ? pause() : play(); } });

/* ============================================================ audio mix */
const clipAudio = new Map();
async function decodeClip(it) {
  let buf = clipAudio.get(it.id);
  if (buf === undefined) { try { buf = await AC().decodeAudioData(await it.file.arrayBuffer()); } catch { buf = null; } clipAudio.set(it.id, buf); }
  return buf;
}
async function renderAudio(total) {
  const sr = 48000, clipSegs = set.clipSound ? tl.segs.filter((s) => s.type === "item" && s.it.kind === "video" && s.it.speed !== "ramp") : [];
  if (!music && !clipSegs.length && !takes.length) return null;
  const oc = new OfflineAudioContext(2, Math.ceil(total * sr), sr), vol = set.mVol / 100;
  if (music) {
    const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = music.buf; src.loop = music.buf.duration - set.mStart < total;
    src.connect(g).connect(oc.destination);
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(vol, 0.4);
    const duck = [...clipSegs.map((s) => [s.start, s.start + s.dur]), ...takes.map((k) => [k.start, k.start + k.buf.duration])].sort((a, b) => a[0] - b[0]);
    for (const [a, b] of duck) { g.gain.setTargetAtTime(vol * 0.25, a, 0.08); g.gain.setTargetAtTime(vol, b, 0.15); }
    g.gain.setValueAtTime(vol, Math.max(0.5, total - 2)); g.gain.linearRampToValueAtTime(0, total);
    src.start(0, Math.min(set.mStart, music.buf.duration - 0.1));
  }
  for (const s of clipSegs) {
    const buf = await decodeClip(s.it); if (!buf) continue;
    const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = buf; src.playbackRate.value = s.it.speed;
    src.connect(g).connect(oc.destination);
    g.gain.setValueAtTime(0, s.start); g.gain.linearRampToValueAtTime(1, s.start + 0.08); g.gain.setValueAtTime(1, s.start + s.dur - 0.1); g.gain.linearRampToValueAtTime(0, s.start + s.dur);
    src.start(s.start, s.it.trimIn, s.dur * s.it.speed);
  }
  for (const k of takes) { if (k.start >= total) continue; const src = oc.createBufferSource(), g = oc.createGain(); g.gain.value = 1.2; src.buffer = k.buf; src.connect(g).connect(oc.destination); src.start(k.start, 0, Math.min(k.buf.duration, total - k.start)); }
  return oc.startRendering();
}

/* ============================================================ export */
let outFile = null, thumbBlob = null;
async function pickVideoCfg(W, H, fps) {
  if (!window.VideoEncoder) return null;
  for (const codec of ["avc1.640034", "avc1.640033", "avc1.640028", "avc1.4d0034", "avc1.42003e", "avc1.42002a"]) {
    const cfg = { codec, width: W, height: H, bitrate: (W * H > 1.5e6 ? 10e6 : 5e6) * (fps > 30 ? 1.5 : 1), framerate: fps, avc: { format: "avc" } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
  }
  return null;
}
async function pickAudioCfg() {
  if (!window.AudioEncoder) return null;
  for (const [codec, mux] of [["mp4a.40.2", "aac"], ["opus", "opus"]]) {
    const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return [cfg, mux]; } catch {}
  }
  return null;
}
function setProg(p, msg) { $("prog").hidden = false; $("prog").firstElementChild.style.width = Math.round(p * 100) + "%"; if (msg) $("expMsg").textContent = msg; }
async function outTarget() {
  // Write straight to the phone's private storage when possible, so long videos don't run out of memory.
  try {
    const root = await navigator.storage.getDirectory(), fh = await root.getFileHandle("vlog-export.mp4", { create: true }), ws = await fh.createWritable();
    return { target: new Mp4Muxer.FileSystemWritableFileStreamTarget(ws), fastStart: false, done: async () => { await ws.close(); return await fh.getFile(); } };
  } catch {
    const target = new Mp4Muxer.ArrayBufferTarget();
    return { target, fastStart: "in-memory", done: async () => new Blob([target.buffer], { type: "video/mp4" }) };
  }
}
$("expBtn").onclick = async () => {
  if (!tl.segs.length) { toast("Add photos or clips first."); return; }
  pause(); exporting = true; const btn = $("expBtn"); btn.disabled = true; $("saveBtn").hidden = $("shareBtn").hidden = true;
  let wake = null; try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  try {
    await document.fonts.ready;
    let [W, H] = FORMATS[set.format]; if (set.qual === "720") { const k = 720 / Math.min(W, H); W = Math.round((W * k) / 2) * 2; H = Math.round((H * k) / 2) * 2; }
    const fps = set.qual === "1080-60" ? 60 : 30, total = tl.total, N = Math.ceil(total * fps);
    setProg(0, "Mixing the sound…");
    const audio = await renderAudio(total);
    const vcfg = await pickVideoCfg(W, H, fps);
    outFile = vcfg ? await exportWebCodecs(W, H, fps, N, vcfg, audio) : await exportRecorder(W, H, total, audio);
    const v = $("outVid"); v.src = URL.createObjectURL(outFile); v.style.display = "block";
    const mp4 = (outFile.type || "video/mp4").includes("mp4");
    setProg(1, `Done! ${fmtT(total)}, ${(outFile.size / 1048576).toFixed(1)} MB${mp4 ? "" : ". This browser can only make WebM: use Chrome or Safari for an MP4 that Instagram accepts"}.`);
    $("saveBtn").hidden = false; $("shareBtn").hidden = !canShare(outFile);
    confetti(); buzz(40);
  } catch (e) { $("expMsg").textContent = "Export stopped: " + (e?.message || e) + ". Try 720p, or close other apps and try again."; }
  finally { exporting = false; btn.disabled = false; try { await wake?.release(); } catch {} drawAt(t, true); }
};
async function exportWebCodecs(W, H, fps, N, vcfg, audio) {
  const acfg = audio ? await pickAudioCfg() : null, out = await outTarget();
  const muxer = new Mp4Muxer.Muxer({ target: out.target, fastStart: out.fastStart, firstTimestampBehavior: "offset",
    video: { codec: "avc", width: W, height: H, frameRate: fps }, ...(acfg ? { audio: { codec: acfg[1], numberOfChannels: 2, sampleRate: 48000 } } : {}) });
  let err = null;
  const ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (err = e) });
  ve.configure(vcfg);
  const oc = document.createElement("canvas"); oc.width = W; oc.height = H; const g = oc.getContext("2d");
  const startT = performance.now();
  for (let f = 0; f < N; f++) {
    if (err) throw err;
    const time = f / fps;
    for (const [v, vt] of videosAt(time)) await seek(v, vt);
    compose(g, W, H, time);
    const frame = new VideoFrame(oc, { timestamp: Math.round(time * 1e6), duration: Math.round(1e6 / fps) });
    ve.encode(frame, { keyFrame: f % (fps * 2) === 0 }); frame.close();
    while (ve.encodeQueueSize > 6) await sleep(4);
    if (f % 10 === 0) {
      const el = (performance.now() - startT) / 1000, left = f > 20 ? (el / f) * (N - f) : 0;
      setProg((f / N) * (acfg ? 0.92 : 0.98), `Making your video… ${Math.round((f / N) * 100)}%${left > 3 ? ` · about ${fmtT(left)} left` : ""}`); await sleep(0);
    }
  }
  await ve.flush(); ve.close();
  if (acfg && audio) {
    setProg(0.95, "Adding the sound…");
    const ae = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (err = e) });
    ae.configure(acfg[0]);
    const L = audio.getChannelData(0), R = audio.getChannelData(1), step = 4800;
    for (let i = 0; i < L.length; i += step) {
      const n = Math.min(step, L.length - i), data = new Float32Array(n * 2); data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data });
      ae.encode(ad); ad.close();
    }
    await ae.flush(); ae.close();
    if (err) throw err;
  }
  muxer.finalize();
  return out.done();
}
async function exportRecorder(W, H, total, audio) {
  const oc = document.createElement("canvas"); oc.width = W; oc.height = H; const g = oc.getContext("2d");
  const stream = oc.captureStream(30); let src = null;
  if (audio) { const ctx = AC(); const dest = ctx.createMediaStreamDestination(); src = ctx.createBufferSource(); src.buffer = audio; src.connect(dest); stream.addTrack(dest.stream.getAudioTracks()[0]); }
  const mime = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
  const r = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }), parts = [];
  r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = once(r, "stop"); r.start(500); src?.start();
  const begin = performance.now();
  await new Promise((resolve) => {
    const step = () => {
      const time = (performance.now() - begin) / 1000;
      if (time >= total) return resolve();
      for (const [v, vt] of videosAt(time)) if (v.paused || Math.abs(v.currentTime - vt) > 0.3) { v.currentTime = vt; v.play().catch(() => {}); }
      compose(g, W, H, time); setProg(time / total, `Recording in real time… ${Math.round((time / total) * 100)}%`);
      requestAnimationFrame(step);
    };
    step();
  });
  r.stop(); stopAll(); await done;
  return new Blob(parts, { type: (mime || "video/webm").split(";")[0] });
}
const outName = () => (set.title.trim() || "my-vlog").replace(/[^\w-]+/g, "-").toLowerCase() + ((outFile?.type || "video/mp4").includes("mp4") ? ".mp4" : ".webm");
function canShare(b) { try { return !!navigator.canShare?.({ files: [new File([b], "v.mp4", { type: b.type || "video/mp4" })] }); } catch { return false; } }
function saveBlob(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
$("saveBtn").onclick = () => { if (outFile) { saveBlob(outFile, outName()); toast("Saved. Check your Downloads or Files app."); } };
$("shareBtn").onclick = async () => {
  if (!outFile) return;
  try { await navigator.share({ files: [new File([outFile], outName(), { type: outFile.type || "video/mp4" })], title: set.title || "My vlog" }); }
  catch (e) { if (e?.name !== "AbortError") toast("Sharing didn't work here. Use Save to phone, then post from the app."); }
};
$("thumbBtn").onclick = async () => {
  if (!tl.segs.length) return;
  await document.fonts.ready;
  const W = 1280, H = 720, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  const idx = segAt(t), seg = tl.segs[idx], it = seg.type === "item" ? seg.it : bgFor(idx);
  let st = 0; if (it?.video) { st = seg.it === it ? srcTime(seg, t - seg.start) : it.trimIn; await seek(it.video, st); }
  if (it) { const [src, sw, sh] = mediaSrc(it); g.filter = "saturate(1.3) contrast(1.1)"; cover(g, src, sw, sh, W, H, 1.05, 0, 0, focusAt(it, st)); g.filter = "none"; }
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "#000c"); gr.addColorStop(0.65, "#0000"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const title = (set.title.trim() || set.hook.trim() || "My vlog").toUpperCase();
  g.font = "900 104px Outfit, sans-serif"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.lineWidth = 14; g.strokeStyle = "#000";
  const words = title.split(/\s+/), lines = []; let cur = "";
  for (const w of words) { const tst = cur ? cur + " " + w : w; if (g.measureText(tst).width > 700 && cur) { lines.push(cur); cur = w; } else cur = tst; } if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((l, i) => { const y = 200 + i * 112; g.textAlign = "left"; g.strokeText(l, 60, y); g.fillStyle = i === Math.min(lines.length, 3) - 1 ? "#ffd23a" : "#fff"; g.fillText(l, 60, y); });
  if (set.sub.trim()) { g.font = "800 44px Outfit"; const y0 = 200 + Math.min(lines.length, 3) * 112; g.fillStyle = "#ff5b3a"; g.beginPath(); g.roundRect(60, y0 - 40, g.measureText(set.sub).width + 40, 64, 14); g.fill(); g.fillStyle = "#fff"; g.fillText(set.sub, 80, y0 + 6); }
  thumbBlob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
  const v = $("outVid"); v.style.display = "block"; v.poster = URL.createObjectURL(thumbBlob);
  $("saveThumb").hidden = false;
  toast("Thumbnail made from the current frame. Move the slider and tap again to try another.", 4500);
};
$("saveThumb").onclick = () => thumbBlob && saveBlob(thumbBlob, "thumbnail.jpg");

/* ============================================================ post text (no AI, built from your video) */
const VIBE_TAGS = { trip: ["travelvlog", "travelgram", "tripdiaries", "wanderlust", "explore"], recap: ["yearinreview", "recap", "memories", "photodump", "yearrecap"], dayinlife: ["dayinmylife", "ditl", "dailyvlog", "routine", "minivlog"], dump: ["photodump", "dump", "memories", "camera roll", "weekend"], cinematic: ["cinematic", "cinematicvideo", "filmmaking", "travelfilm", "moodvideo"], food: ["foodvlog", "foodie", "foodreview", "streetfood", "whatieat"], retro: ["vhs", "retro", "camcorder", "nostalgia", "throwback"], clean: ["vlog", "minivlog", "memories", "weekend", "life"] };
function renderPosts() {
  const real = items.filter((i) => i.on && !i.sample), list = real.length ? real : items.filter((i) => i.on);
  if (!list.length) { $("postTexts").innerHTML = ""; return; }
  const first = list[0].time, lastD = list[list.length - 1].time, when = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const days = new Set(list.map((i) => dayKey(i.time))).size, trip = tripInfo(list), title = set.title.trim() || VIBES[set.vibe]?.name || "My vlog";
  const tags = [...(VIBE_TAGS[set.vibe] || VIBE_TAGS.clean), "vlog", "reels", "shorts", `${first.toLocaleDateString("en", { month: "long" }).toLowerCase()}${first.getFullYear()}`].map((x) => x.replace(/\s+/g, ""));
  const facts = [days > 1 ? `${days} days` : dayLabel(first), trip ? `${Math.round(trip.km)} km` : "", `${list.length} moments`].filter(Boolean).join(" · ");
  const yt = `${title} | ${when}${set.format === "9:16" ? " #shorts" : ""}\n\n${set.hook.trim() ? set.hook.trim() + "\n" : ""}${facts}.\n${first.toDateString() !== lastD.toDateString() ? `${dayLabel(first)} to ${dayLabel(lastD)}` : ""}\n\nMade with Auto vlog maker.`;
  const ig = `${set.hook.trim() || title} ${set.vibe === "food" ? "🍜" : set.vibe === "trip" ? "✈️" : "✨"}\n${facts}\n\n${tags.map((x) => "#" + x).join(" ")}`;
  $("postTexts").innerHTML = `<div class="post"><b>YouTube title and description</b><span id="ytT"></span><button class="btn2" data-copy="ytT" style="margin-top:8px;min-height:38px">Copy</button></div><div class="post"><b>Instagram caption</b><span id="igT"></span><button class="btn2" data-copy="igT" style="margin-top:8px;min-height:38px">Copy</button></div>`;
  $("ytT").textContent = yt.replace(/\n{3,}/g, "\n\n").trim(); $("igT").textContent = ig.trim();
}
$("postTexts").addEventListener("click", async (e) => { const b = e.target.closest("[data-copy]"); if (!b) return; try { await navigator.clipboard.writeText($(b.dataset.copy).textContent); b.textContent = "Copied"; buzz(); } catch { b.textContent = "Press and hold the text to copy"; } });

/* ============================================================ subtitles (on-device speech to text) */
let asr = null;
async function getASR(onProg) {
  if (asr) return asr;
  const T = await import(new URL("lib/transformers.min.js", location.href).href);
  T.env.allowLocalModels = false;
  T.env.backends.onnx.wasm.wasmPaths = new URL("ort/", location.href).href;
  T.env.backends.onnx.wasm.numThreads = 1;
  const make = () => T.pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", { dtype: "q8", device: "wasm", progress_callback: onProg });
  try { asr = await make(); } catch { T.env.useBrowserCache = false; asr = await make(); }
  return asr;
}
async function clip16k(it) {
  const buf = await decodeClip(it); if (!buf) return null;
  const len = Math.min(it.len ?? it.dur - it.trimIn, buf.duration - it.trimIn); if (len <= 0.3) return null;
  const oc = new OfflineAudioContext(1, Math.ceil(len * 16000), 16000), src = oc.createBufferSource();
  src.buffer = buf; src.connect(oc.destination); src.start(0, it.trimIn, len);
  return (await oc.startRendering()).getChannelData(0);
}
function renderSubList() {
  const vids = items.filter((i) => i.kind === "video" && i.subs);
  $("subList").innerHTML = vids.map((it) => `<div class="post"><b>${esc(it.caption || it.name)}</b>${it.subs.length ? it.subs.map((c, k) => `<input class="in" style="margin-top:6px" data-sub="${esc(it.id)}:${k}" maxlength="120" value="${esc(c.text.trim())}" aria-label="Subtitle line">`).join("") : `<span class="note">No talking found in this clip.</span>`}</div>`).join("");
}
$("subList").addEventListener("input", (e) => { const [id, k] = (e.target.dataset.sub || "").split(":"); const it = items.find((i) => i.id === id); if (it?.subs?.[k]) { it.subs[k].text = e.target.value; rebuild(); } });
$("subBtn").onclick = async () => {
  const vids = items.filter((i) => i.on && i.kind === "video"), msg = $("subMsg");
  if (!vids.length) { msg.textContent = "Add a video clip with talking in it first. Photos have no sound."; return; }
  $("subBtn").disabled = true;
  try {
    const files = {};
    const pipe = await getASR((p) => {
      if (p.status === "progress" && p.total) { files[p.file] = [p.loaded, p.total]; const L = Object.values(files).reduce((a, x) => a + x[0], 0), Tt = Object.values(files).reduce((a, x) => a + x[1], 0); msg.textContent = `Getting the speech model ready (only the first time)… ${Math.round(L / 1048576)} of ${Math.round(Tt / 1048576)} MB`; }
    });
    let n = 0, found = 0;
    for (const it of vids) {
      msg.textContent = `Listening to clip ${++n} of ${vids.length}…`;
      const audio = await clip16k(it); if (!audio) { it.subs = []; continue; }
      const lang = $("subLang").value;
      const out = await pipe(audio, { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5, task: "transcribe", ...(lang === "auto" ? {} : { language: lang }) });
      const len = audio.length / 16000;
      it.subs = (out.chunks || [{ timestamp: [0, len], text: out.text }]).filter((c) => c.text && c.text.trim() && !/^\s*\[.*\]\s*$/.test(c.text)).map((c) => ({ s: it.trimIn + (c.timestamp[0] ?? 0), e: it.trimIn + (c.timestamp[1] ?? len), text: c.text.trim() }));
      if (it.subs.length) found++;
    }
    msg.textContent = found ? "Subtitles added. Check the words below and fix any it got wrong." : "No talking found in your clips.";
    renderItems(); rebuild(); if (found) toast("Subtitles added");
  } catch (e) { msg.textContent = "Couldn't make subtitles: " + (e?.message || e) + ". The first time needs an internet connection."; }
  finally { $("subBtn").disabled = false; }
};

/* ============================================================ projects (saved on this device) */
let proj = null, saveT = null, dbP = null;
const DB = () => (dbP ||= new Promise((res, rej) => { try { const q = indexedDB.open("avm", 1); q.onupgradeneeded = () => { q.result.createObjectStore("projects", { keyPath: "id" }); q.result.createObjectStore("blobs"); }; q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); } catch (e) { rej(e); } }));
const tx = (store, mode, fn) => DB().then((d) => new Promise((res, rej) => { const x = d.transaction(store, mode), q = fn(x.objectStore(store)); x.oncomplete = () => res(q?.result); x.onerror = () => rej(x.error); }));
function ensureProject() { if (!proj) proj = { id: crypto.randomUUID(), name: set.title.trim() || "Vlog " + new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" }) }; $("projName").textContent = proj.name; }
async function saveBlobs(list) {
  ensureProject();
  try { for (const it of list) await tx("blobs", "readwrite", (st) => st.put(it.file, proj.id + "/" + it.id)); if (music?.file) await tx("blobs", "readwrite", (st) => st.put(music.file, proj.id + "/music")); for (const k of takes) await tx("blobs", "readwrite", (st) => st.put(k.blob, proj.id + "/vo-" + k.id)); } catch {}
  scheduleSave();
}
function scheduleSave() { if (!proj || items.some((i) => i.sample)) return; clearTimeout(saveT); saveT = setTimeout(saveProject, 1200); }
async function saveProject() {
  try {
    const rec2 = { id: proj.id, name: proj.name, updated: Date.now(), set: { ...set }, music: music ? (music.gen ? { gen: music.gen } : { file: true, name: music.name }) : null, takes: takes.map((k) => ({ id: k.id, start: k.start })),
      items: items.map((i) => ({ id: i.id, kind: i.kind, name: i.name, caption: i.caption, on: i.on, trimIn: i.trimIn, len: i.len, speed: i.speed, time: i.time.toISOString(), timeSrc: i.timeSrc, subs: i.subs || null, gps: i.gps || null, focus: i.focus || null, track: i.track || null })) };
    await tx("projects", "readwrite", (st) => st.put(rec2));
    $("projSaved").textContent = "Saved " + timeLabel(new Date()); listProjects();
  } catch { $("projSaved").textContent = "This browser can't save projects"; }
}
async function listProjects() {
  try {
    const all = ((await tx("projects", "readonly", (st) => st.getAll())) || []).sort((a, b) => b.updated - a.updated);
    $("plist").innerHTML = all.map((p) => `<li><span>${esc(p.name)} <span class="note">· ${p.items.length} items · ${esc(new Date(p.updated).toLocaleDateString(undefined, { day: "numeric", month: "short" }))}</span></span><span class="row">${proj?.id === p.id ? `<span class="note">Open</span>` : `<button class="btn2" data-open="${esc(p.id)}">Open</button>`}<button class="btn2" data-del="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">Delete</button></span></li>`).join("");
    return all;
  } catch { return []; }
}
async function openProject(id) {
  pause();
  const r = await tx("projects", "readonly", (st) => st.get(id)); if (!r) return;
  busy("Opening your project…");
  for (const i of items) if (i.url) URL.revokeObjectURL(i.url);
  for (const k of takes) URL.revokeObjectURL(k.url);
  items = []; takes = []; selId = null; proj = { id: r.id, name: r.name }; set = { ...DEF, ...r.set };
  for (const m of r.items) { try { const b = await tx("blobs", "readonly", (st) => st.get(r.id + "/" + m.id)); if (b) items.push(await makeItem(b, m)); } catch {} }
  for (const m of r.takes || []) { try { const b = await tx("blobs", "readonly", (st) => st.get(r.id + "/vo-" + m.id)); if (b) await addTake(b, m.start, m.id); } catch {} }
  syncTextInputs(); $("projRename").value = proj.name; $("projName").textContent = proj.name;
  $("sampleNote").hidden = true; $("sampletag").hidden = true;
  renderControls(); renderItems(); renderTakes(); rebuild();
  if (r.music?.gen) useMood(r.music.gen);
  else if (r.music?.file) { try { const b = await tx("blobs", "readonly", (st) => st.get(r.id + "/music")); if (b) loadMusicFile(b); } catch {} }
  else setMusic(null);
  busy(""); $("projSaved").textContent = "Opened"; listProjects();
}
$("plist").addEventListener("click", async (e) => {
  const o = e.target.closest("[data-open]"), d = e.target.closest("[data-del]");
  if (o) openProject(o.dataset.open);
  if (d) {
    if (d.dataset.confirm !== "1") { d.dataset.confirm = "1"; d.textContent = "Tap again to delete"; return; }
    const id = d.dataset.del;
    try { await tx("projects", "readwrite", (st) => st.delete(id)); await tx("blobs", "readwrite", (st) => st.delete(IDBKeyRange.bound(id + "/", id + "/\uffff"))); } catch {}
    if (proj?.id === id) proj = null; listProjects(); toast("Project deleted");
  }
});
$("projRename").addEventListener("input", (e) => { if (!proj) return; proj.name = e.target.value.trim() || "Untitled vlog"; $("projName").textContent = proj.name; scheduleSave(); });
$("projNew").onclick = () => { pause(); for (const i of items) if (i.url) URL.revokeObjectURL(i.url); items = []; takes = []; selId = null; proj = null; setMusic(null); $("projName").textContent = "Not saved yet"; $("projSaved").textContent = ""; $("projRename").value = ""; renderItems(); renderTakes(); rebuild(); listProjects(); openTab("media"); toast("New project. Add your photos and clips."); };

/* ============================================================ make it for me */
$("magicBtn").onclick = async () => {
  buzz(20);
  if (!items.length) { openTab("media"); $("pick").click(); return; }
  pause(); sortByTime();
  const n = cleanUp(true);
  const list = items.filter((i) => i.on), months = new Set(list.map((i) => monthKey(i.time))).size, days = new Set(list.map((i) => dayKey(i.time))).size;
  const vids = list.filter((i) => i.kind === "video").length, trip = tripInfo(list);
  const v = months >= 3 ? "recap" : days > 1 || (trip && trip.km > 30) ? "trip" : vids > list.length / 2 ? "dayinlife" : list.length >= 12 ? "dump" : "trip";
  applyVibe(v);
  if (set.smartCrop) runSmartCrop();
  renderItems();
  t = 0; await sleep(400); play();
  toast(`Made it a ${VIBES[v].name}${n ? `, left out ${n} weak shot${n === 1 ? "" : "s"}` : ""}. Change the vibe any time, then go to Export.`, 5500);
};

/* ============================================================ confetti + onboarding */
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = $("confetti"), g = c.getContext("2d"); c.hidden = false; c.width = innerWidth; c.height = innerHeight;
  const P = Array.from({ length: 120 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -12 - 4, r: Math.random() * 6 + 3, c: ["#ff5b3a", "#ffd23a", "#22d3ee", "#a78bfa", "#fff"][Math.floor(Math.random() * 5)] }));
  const s = performance.now();
  const step = (now) => { g.clearRect(0, 0, c.width, c.height); for (const p of P) { p.vy += 0.35; p.x += p.vx; p.y += p.vy; g.fillStyle = p.c; g.fillRect(p.x, p.y, p.r, p.r * 0.6); } if (now - s < 1800) requestAnimationFrame(step); else c.hidden = true; };
  requestAnimationFrame(step);
}
try { if (!localStorage.getItem("avm_seen")) $("onboard").hidden = false; } catch {}
$("obGo").onclick = () => { $("onboard").hidden = true; try { localStorage.setItem("avm_seen", "1"); } catch {} };

/* ============================================================ boot */
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
renderControls(); renderTakes();
document.fonts.load("900 40px Outfit").then(() => Promise.all([document.fonts.load("600 40px Caveat"), document.fonts.load("40px VT323")])).catch(() => {}).finally(() => drawAt(t, true));
listProjects().then(async (all) => {
  if (all.length) await openProject(all[0].id);
  else { await loadSamples(); renderItems(); rebuild(); if (!music) useMood(VIBES[set.vibe]?.mood || "travel"); }
}).catch(async () => { await loadSamples(); renderItems(); rebuild(); });
})();
