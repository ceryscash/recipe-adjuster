console.log("app.js loaded");

let items = loadItems();
let eggSnapScaleOverride = null; 
let ingredientDB = [];
const suggestionsEl = document.getElementById("suggestions");
async function loadIngredientDB() {
  console.log("loading ingredients.json...");
  try {
    const res = await fetch("./ingredients.json", { cache: "no-store" });
    console.log("ingredients.json status:", res.status);

    const text = await res.text();
    console.log("ingredients.json raw:", text);

    ingredientDB = JSON.parse(text);
    console.log("Loaded ingredientDB:", ingredientDB);
  } catch (err) {
    console.warn("ingredient DB failed to load", err);
    ingredientDB = [];
  }
}

function showSuggestions() {
  suggestionsEl.style.display = "block";
}

function hideSuggestions() {
  suggestionsEl.style.display = "none";
  suggestionsEl.innerHTML = "";
}


const addForm = document.getElementById("addForm");
const nameEl = document.getElementById("name");
const amountEl = document.getElementById("amount");
const unitEl = document.getElementById("unit");

const listLeft = document.getElementById("listLeft");
const listRight = document.getElementById("listRight");

const clearAllBtn = document.getElementById("clearAll");
const makePctEl = document.getElementById("makePct");
const limitingTextEl = document.getElementById("limitingText");

const howBtn = document.getElementById("howBtn");
const howPanel = document.getElementById("howPanel");
const closeHow = document.getElementById("closeHow");

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[c]));
}


function isEggName(name) {
  const n = (name || "").trim().toLowerCase();
  return n === "egg" || n === "eggs";
}

function formatAmount(n) {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function pluralize(word, n) {
  return n === 1 ? word : `${word}s`;
}

function singularize(name) {
  if (name.toLowerCase().endsWith("s"))
    return name.slice(0, -1);
  return name;
}

function formatUnitIngredient(amount, name) {
  const rounded = Math.round(amount * 100) / 100;

  const singular = singularize(name);
  const plural = singular + "s";

  if (rounded === 1) return `1 ${singular.toLowerCase()}`;
  return `${formatAmount(rounded)} ${plural.toLowerCase()}`;
}


function formatCupFraction(quarters) {
  if (quarters === 0) return "";
  if (quarters === 1) return "1/4";
  if (quarters === 2) return "1/2";
  return "3/4";
}

function formatVolume(amount, unit) {
  let tspTotal;
  if (unit === "tsp") tspTotal = amount;
  else if (unit === "tbsp") tspTotal = amount * 3;
  else if (unit === "cup") tspTotal = amount * 48;
  else return `${formatAmount(amount)} ${unit}`;

  tspTotal = Math.round(tspTotal * 1000) / 1000;

  const quarterCupsTotal = Math.floor((tspTotal + 1e-9) / 12);
  let tspRemainder = tspTotal - quarterCupsTotal * 12;


  const tbsp = Math.floor((tspRemainder + 1e-9) / 3);
  let tsp = tspRemainder - tbsp * 3;

  tsp = Math.round(tsp * 1000) / 1000;

  const cupsWhole = Math.floor(quarterCupsTotal / 4);
  const cupsQuarters = quarterCupsTotal % 4;

  const parts = [];

  if (cupsWhole > 0 || cupsQuarters > 0) {
    const frac = formatCupFraction(cupsQuarters);
    if (cupsWhole > 0 && frac) parts.push(`${cupsWhole} ${frac} ${pluralize("cup", cupsWhole)}`);
    else if (cupsWhole > 0) parts.push(`${cupsWhole} ${pluralize("cup", cupsWhole)}`);
    else parts.push(`${frac} cup`);
  }

  if (tbsp > 0) parts.push(`${tbsp} ${pluralize("tbsp", tbsp)}`);
  if (tsp > 0) parts.push(`${formatAmount(tsp)} tsp`);

  return parts.length ? parts.join(" + ") : `0 ${unit}`;
}




function formatMass(amount, unit) {
  let grams = unit === "kg" ? amount * 1000 : amount;
  grams = Math.round(grams * 1000) / 1000;

  const kg = Math.floor(grams / 1000);
  const g = grams - kg * 1000;

  const parts = [];
  if (kg > 0) parts.push(`${kg} kg`);
  if (g > 0) parts.push(`${formatAmount(g)} g`);
  return parts.length ? parts.join(" + ") : "0 g";
}

function formatMetricVolume(amount, unit) {
  let ml = unit === "l" ? amount * 1000 : amount;
  ml = Math.round(ml * 1000) / 1000;

  const l = Math.floor(ml / 1000);
  const mlRemain = ml - l * 1000;

  const parts = [];
  if (l > 0) parts.push(`${l} l`);
  if (mlRemain > 0) parts.push(`${formatAmount(mlRemain)} ml`);
  return parts.length ? parts.join(" + ") : "0 ml";
}

function formatDisplay(amount, unit, name = "") {
  if (unit === "cup") return formatCups(amount);
  if (unit === "tsp" || unit === "tbsp") return formatVolume(amount, unit);

  if (unit === "g" || unit === "kg")
    return formatMass(amount, unit);

  if (unit === "ml" || unit === "l")
    return formatMetricVolume(amount, unit);

  if (unit === "unit")
    return formatUnitIngredient(amount, name);

  return `${formatAmount(amount)} ${unit}`;
}


function computeScale() {
  const candidates = items
    .filter((it) => typeof it.have === "number" && Number.isFinite(it.have) && it.amount > 0)
    .map((it) => ({ it, ratio: it.have / it.amount }));

  if (candidates.length === 0) return { scale: 1, limiting: null };

  candidates.sort((a, b) => a.ratio - b.ratio);
  const limiting = candidates[0];
  const scale = Math.max(0, limiting.ratio);

  return { scale, limiting: limiting.it };
}
howBtn.addEventListener("click", () => {
  howPanel.hidden = false;
});

closeHow.addEventListener("click", () => {
  howPanel.hidden = true;
});



function parseQuantity(value) {
  value = value.trim().replace(/\s+/g, " "); 

  let m = value.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) {
    const whole = Number(m[1]);
    const num = Number(m[2]);
    const den = Number(m[3]);
    if (den === 0) return NaN;
    return whole + num / den;
  }

  m = value.match(/^(\d+)\/(\d+)$/);
  if (m) {
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (den === 0) return NaN;
    return num / den;
  }

  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function formatNiceFraction(x, denoms = [2, 3, 4, 6, 8, 12]) {
  const sign = x < 0 ? "-" : "";
  x = Math.abs(x);

  const whole = Math.floor(x + 1e-9);
  const frac = x - whole;

  if (frac < 1e-6) return sign + String(whole);

  let best = null;
  for (const d of denoms) {
    const n = Math.round(frac * d);
    const err = Math.abs(frac - n / d);
    if (!best || err < best.err) best = { n, d, err };
  }

  if (!best || best.err > 0.03) return sign + formatAmount(x);

  if (best.n === best.d) return sign + String(whole + 1);

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const g = gcd(best.n, best.d);
  const n = best.n / g;
  const d = best.d / g;

  if (whole === 0) return `${sign}${n}/${d}`;
  return `${sign}${whole} ${n}/${d}`;
}

function formatCups(amount) {
  const s = formatNiceFraction(amount);
  const n = Number(amount);
  const isOne = Math.abs(n - 1) < 1e-6;
  return `${s} ${isOne ? "cup" : "cups"}`;
}


function computeEggSnapScaleForItem(item, baseScale) {
  if (item.unit !== "unit" || item.amount <= 0) return null;
  if (!isEggName(item.name)) return null;

  const scaled = item.amount * baseScale;

  if (scaled < 1) return null;

  const whole = Math.floor(scaled + 1e-9);

  if (Math.abs(scaled - whole) < 1e-6) return null;

  const newScale = whole / item.amount; 
  return { newScale, whole };
}

function isEggFraction(amount, unit, name) {
  if (unit !== "unit") return false;
  if (!isEggName(name)) return false;

  const nearest = Math.round(amount);
  return Math.abs(amount - nearest) > 1e-6;
}



listRight.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-snap-egg]");
  if (!btn) return;

  const snapScale = Number(btn.getAttribute("data-snap-scale"));
  if (!Number.isFinite(snapScale) || snapScale < 0) return;

  eggSnapScaleOverride = snapScale;
  renderRight();
});

addForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const name = nameEl.value.trim();
  const amount = parseQuantity(amountEl.value);
  const unit = unitEl.value;

  if (!name) return;
  if (!Number.isFinite(amount) || amount <= 0) return;

  items.push({ id: uid(), name, amount, unit, have: null });

  eggSnapScaleOverride = null;

  nameEl.value = "";
  amountEl.value = "";
  unitEl.value = "g";
  nameEl.focus();

  renderAll();
});

nameEl.addEventListener("input", () => {
  const q = nameEl.value.toLowerCase().trim();
  suggestionsEl.innerHTML = "";

  if (!q) {
    hideSuggestions();
    return;
  }

  const matches = ingredientDB
    .filter((item) => item.name.toLowerCase().includes(q))
    .slice(0, 6);

  if (matches.length === 0) {
    hideSuggestions();
    return;
  }

  for (const item of matches) {
    const div = document.createElement("div");
    div.className = "suggestion";
    div.textContent = item.name;

    div.addEventListener("mousedown", (e) => {
      e.preventDefault();
      nameEl.value = item.name;
      if (item.defaultUnit) unitEl.value = item.defaultUnit;
      hideSuggestions();
      amountEl.focus();
    });

    suggestionsEl.appendChild(div);
  }

  showSuggestions();
});

document.addEventListener("mousedown", (e) => {
  if (!e.target.closest(".autocomplete")) hideSuggestions();
});



listLeft.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-remove]");
  if (!btn) return;

  const id = btn.getAttribute("data-remove");
  items = items.filter((it) => it.id !== id);

  eggSnapScaleOverride = null;

  renderAll();
});

listLeft.addEventListener("input", (e) => {
  const input = e.target.closest("[data-have]");
  if (!input) return;

  const id = input.getAttribute("data-have");
  const it = items.find((x) => x.id === id);
  if (!it) return;

  if (input.value === "") it.have = null;
  else it.have = Number(input.value);

  eggSnapScaleOverride = null; 

  renderRight();
});


clearAllBtn.addEventListener("click", () => {
  items = [];
  eggSnapScaleOverride = null;
  renderAll();
});


function saveItems() {
  localStorage.setItem("recipe_adjuster_items", JSON.stringify(items));
}

function loadItems() {
  try {
    const raw = localStorage.getItem("recipe_adjuster_items");
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      return parsed.map((it) => ({
        ...it,
        have: typeof it.have === "number" ? it.have : null,
      }));
    }
    return [];
  } catch {
    return [];
  }
}


function renderAll() {
  renderLeft();
  renderRight();
}

function renderLeft() {
  listLeft.innerHTML = "";

  for (const it of items) {
    const li = document.createElement("li");
    li.className = "row";

    const haveVal =
      typeof it.have === "number" && Number.isFinite(it.have) ? it.have : "";

    li.innerHTML = `
      <div class="rowMain">
        <div class="title">${escapeHtml(it.name)}</div>
        <div class="sub">Recipe: ${formatDisplay(it.amount, it.unit, it.name)}</div>
      </div>

      <div style="display:flex; gap:8px; align-items:center;">
        <input
          class="haveInput"
          type="number"
          step="0.01"
          min="0"
          placeholder="I have..."
          value="${haveVal}"
          data-have="${it.id}"
        />
        <button class="ghost" data-remove="${it.id}" title="Remove">✕</button>
      </div>
    `;
    listLeft.appendChild(li);
  }
}
function eggWord(n) {
  return n === 1 ? "egg" : "eggs";
}


function renderRight() {
  const { scale: baseScale, limiting } = computeScale();

  const scale =
    typeof eggSnapScaleOverride === "number" && eggSnapScaleOverride <= baseScale
      ? eggSnapScaleOverride
      : baseScale;

  const pct = Math.round(scale * 100);
  makePctEl.textContent = `You can make: ${pct}% of the original serving size`;

  limitingTextEl.textContent = limiting
    ? `Limiting Ingredient: ${limiting.name}`
    : "Limiting Ingredient: —";

  listRight.innerHTML = "";

  for (const it of items) {
    const li = document.createElement("li");
    li.className = "row";

    const scaledAmount = it.amount * scale;

    const warn = isEggFraction(scaledAmount, it.unit, it.name);

    const isLimit = limiting && limiting.id === it.id;

    if (warn) li.classList.add("warnRow");
    if (isLimit) li.classList.add("limitRow");

    let snapButtonHtml = "";
    if (warn && it.unit === "unit") {
      const snap = computeEggSnapScaleForItem(it, baseScale);
      if (snap) {
        snapButtonHtml = `
          <button class="snapBtn warnBadgeBtn" type="button"
            data-snap-egg="${it.id}"
            data-snap-scale="${snap.newScale}"
            data-snap-whole="${snap.whole}">
            adjust to suit ${snap.whole} ${eggWord(snap.whole)}?
          </button>
        `;
      }
    }

    li.innerHTML = `
      <div class="rowMain">
        <div class="title">
          ${escapeHtml(it.name)}
          ${isLimit ? `<span class="limitBadge">limiting ingredient</span>` : ""}
          ${warn ? `<span class="warnBadge"> ${formatAmount(scaledAmount)} eggs</span>` : ""}
          ${snapButtonHtml}
        </div>
        <div class="sub">${formatDisplay(scaledAmount, it.unit, it.name)}</div>
      </div>
    `;

    listRight.appendChild(li);
  }

  saveItems();
}

loadIngredientDB();
renderAll();
