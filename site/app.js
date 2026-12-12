import {
  hexToRgb, rgbToHex, srgbToLinear, linearToSrgb, linearToLab, rgbToLab, labToHex,
  prepareCatalog, nearest, matchLabel, dominantColors,
} from "./color.js";

const MAX_SIDE = 1000;
const LIST_KEY = "thread-match:list";

const $ = (id) => document.getElementById(id);
const drop = $("drop"), file = $("file"), stage = $("stage");
const canvas = $("photo"), ctx = canvas.getContext("2d", { willReadFrequently: true });
const loupe = $("loupe");

let threads = [];
let brand = "DMC";
let pixels = null;
let picker = null;
let list = loadList();
let shown = null;

init();

async function init() {
  const res = await fetch("data/dmc.json");
  const catalog = await res.json();
  brand = catalog.brand;
  threads = prepareCatalog(catalog);
  renderList();
}

file.addEventListener("change", () => file.files[0] && loadFile(file.files[0]));

["dragenter", "dragover"].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) =>
  drop.addEventListener(ev, () => drop.classList.remove("over")));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  const f = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
  if (f) loadFile(f);
});

document.addEventListener("paste", (e) => {
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
  if (item) loadFile(item.getAsFile());
});

$("new-photo").addEventListener("click", () => {
  file.value = "";
  file.click();
});

async function loadFile(f) {
  const bitmap = await createImageBitmap(f, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) {
    alert("hmm, that file didn't open as a picture. try a JPG or PNG?");
    return;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

  drop.hidden = true;
  stage.hidden = false;
  $("palette-card").hidden = true;
  picker = { x: canvas.width / 2, y: canvas.height / 2 };
  showPalette();
  canvas.focus({ preventScroll: true });
}

function radius() {
  return Number(document.querySelector('input[name="size"]:checked').value);
}

function sampleAt(cx, cy) {
  const r = radius();
  const lin = [0, 0, 0];
  let n = 0;
  for (let y = Math.max(0, Math.round(cy - r)); y <= Math.min(canvas.height - 1, Math.round(cy + r)); y++) {
    for (let x = Math.max(0, Math.round(cx - r)); x <= Math.min(canvas.width - 1, Math.round(cx + r)); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r + 0.5) continue;
      const i = (y * canvas.width + x) * 4;
      lin[0] += srgbToLinear(pixels[i]);
      lin[1] += srgbToLinear(pixels[i + 1]);
      lin[2] += srgbToLinear(pixels[i + 2]);
      n++;
    }
  }
  if (!n) return null;
  const avg = lin.map((v) => v / n);
  return { lab: linearToLab(avg), hex: rgbToHex(avg.map(linearToSrgb)) };
}

function pickAt(x, y) {
  picker = { x, y };
  placeLoupe();
  const s = sampleAt(x, y);
  if (!s) return;
  showMatches(s.hex, s.lab);
  const [{ thread, dE }] = nearest(s.lab, threads, 1);
  const quick = $("quick");
  quick.innerHTML = `<i style="background:${thread.hex}"></i><span><b>${brand} ${esc(thread.id)}</b> · ${matchLabel(dE)}</span><a href="#result-card">all matches ↓</a>`;
  quick.hidden = false;
  document.querySelectorAll(".palette button").forEach((b) => b.setAttribute("aria-pressed", "false"));
}

function placeLoupe() {
  const k = canvas.clientWidth / canvas.width;
  const d = Math.max(14, radius() * 2 * k + 6);
  Object.assign(loupe.style, {
    left: `${picker.x * k}px`,
    top: `${picker.y * k}px`,
    width: `${d}px`,
    height: `${d}px`,
  });
  loupe.hidden = false;
}

canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  pickAt(
    ((e.clientX - rect.left) / rect.width) * canvas.width,
    ((e.clientY - rect.top) / rect.height) * canvas.height,
  );
});

canvas.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 40 : 8;
  const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  if (moves[e.key]) {
    e.preventDefault();
    picker.x = Math.min(canvas.width - 1, Math.max(0, picker.x + moves[e.key][0]));
    picker.y = Math.min(canvas.height - 1, Math.max(0, picker.y + moves[e.key][1]));
    placeLoupe();
  } else if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    pickAt(picker.x, picker.y);
  }
});

document.querySelectorAll('input[name="size"]').forEach((r) =>
  r.addEventListener("change", () => { if (picker && !loupe.hidden) pickAt(picker.x, picker.y); }));

window.addEventListener("resize", () => { if (!loupe.hidden) placeLoupe(); });

$("color-pick").addEventListener("input", (e) => {
  const hex = e.target.value.toUpperCase();
  showMatches(hex, rgbToLab(hexToRgb(hex)));
});

$("palette-btn").addEventListener("click", () => {
  showPalette();
  $("palette-card").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

function showPalette() {
  const total = canvas.width * canvas.height;
  const n = Math.min(total, 6000);
  const labs = [];
  for (let j = 0; j < n; j++) {
    // Jittered, not a fixed stride: a stride can line up with a woven repeat and only see one stripe.
    const i = Math.floor(((j + Math.random()) * total) / n) * 4;
    if (pixels[i + 3] < 128) continue;
    labs.push(rgbToLab([pixels[i], pixels[i + 1], pixels[i + 2]]));
  }
  const clusters = dominantColors(labs, 6).filter((c) => c.share >= 0.02);

  const ul = $("palette");
  ul.replaceChildren();
  for (const c of clusters) {
    const hex = labToHex(c.lab);
    const [best] = nearest(c.lab, threads, 1);
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", `${Math.round(c.share * 100)} percent of photo, closest ${brand} ${best.thread.id} ${best.thread.name}`);
    btn.innerHTML = `
      <span class="pal-swatches"><span style="background:${hex}"></span><span style="background:${best.thread.hex}"></span></span>
      <span class="pal-text"><b>${brand} ${esc(best.thread.id)}</b>${Math.round(c.share * 100)}% of photo</span>`;
    btn.addEventListener("click", () => {
      ul.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      loupe.hidden = true;
      showMatches(hex, c.lab);
    });
    li.append(btn);
    ul.append(li);
  }
  $("palette-card").hidden = clusters.length === 0;
}

function showMatches(hex, lab) {
  if (!threads.length) return;
  shown = { hex, lab };
  $("result-card").hidden = false;
  $("sample-swatch").style.background = hex;
  $("sample-hex").textContent = hex;

  const ol = $("matches");
  ol.replaceChildren();
  for (const { thread, dE } of nearest(lab, threads, 5)) {
    const label = matchLabel(dE);
    const li = document.createElement("li");
    li.className = "match";
    li.innerHTML = `
      <span class="pair" aria-hidden="true"><span style="background:${hex}"></span><span style="background:${thread.hex}"></span></span>
      <span class="match-name">
        <b>${brand} ${esc(thread.id)}</b><span class="y2k-badge ${label.replace(" ", "-")}">${label}</span>
        <small>${esc(thread.name)} · ΔE ${dE.toFixed(1)}</small>
      </span>`;
    const add = document.createElement("button");
    add.type = "button";
    add.className = "add y2k-btn";
    syncAdd(add, thread);
    add.addEventListener("click", () => {
      toggleList(thread);
      syncAdd(add, thread);
    });
    li.append(add);
    ol.append(li);
  }
}

function syncAdd(btn, thread) {
  const on = list.some((t) => t.id === thread.id);
  btn.setAttribute("aria-pressed", String(on));
  btn.textContent = on ? "✓" : "+";
  btn.setAttribute("aria-label", `${on ? "Remove" : "Add"} ${brand} ${thread.id} ${on ? "from" : "to"} my thread list`);
}

function toggleList(thread) {
  const i = list.findIndex((t) => t.id === thread.id);
  if (i >= 0) list.splice(i, 1);
  else list.push({ id: thread.id, name: thread.name, hex: thread.hex });
  saveList();
  renderList();
}

function renderList() {
  $("list-card").hidden = list.length === 0;
  const ul = $("list");
  ul.replaceChildren();
  for (const t of list) {
    const li = document.createElement("li");
    li.className = "chip";
    li.innerHTML = `<i style="background:${t.hex}"></i><span>${brand} ${esc(t.id)}</span>`;
    const x = document.createElement("button");
    x.type = "button";
    x.textContent = "×";
    x.setAttribute("aria-label", `Remove ${brand} ${t.id}`);
    x.addEventListener("click", () => {
      toggleList(t);
      refreshMatches();
    });
    li.append(x);
    ul.append(li);
  }
}

$("copy-list").addEventListener("click", async () => {
  const text = list.map((t) => `${brand} ${t.id}  ${t.name}`).join("\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copied").textContent = "copied!";
  } catch {
    $("copied").textContent = "couldn't copy, sorry";
  }
  setTimeout(() => ($("copied").textContent = ""), 2000);
});

$("clear-list").addEventListener("click", () => {
  list = [];
  saveList();
  renderList();
  refreshMatches();
});

function refreshMatches() {
  if (shown) showMatches(shown.hex, shown.lab);
}

function loadList() {
  try {
    return JSON.parse(localStorage.getItem(LIST_KEY)) || [];
  } catch {
    return [];
  }
}

function saveList() {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
  } catch {}
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
