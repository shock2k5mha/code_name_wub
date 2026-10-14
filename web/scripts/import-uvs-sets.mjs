/**
 * Pull UniVersus sets from UVS Ultra into src/data/cards.json.
 * Scope: the 2021 My Hero Academia set (extension 99) through the newest
 * extension on the site. Older sets stay out of this catalog.
 *
 * Images stay as URLs on uvsultra.online. This script does not download them.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const HOME = "https://uvsultra.online/";
const LIST = "https://uvsultra.online/listing_cards.php";
const FIRST_SET_ID = 99;
const OUT = new URL("../src/data/cards.json", import.meta.url);

const SYMBOLS = {
  all: "All",
  air: "Air",
  chaos: "Chaos",
  death: "Death",
  earth: "Earth",
  evil: "Evil",
  fire: "Fire",
  good: "Good",
  infinity: "Infinity",
  life: "Life",
  order: "Order",
  void: "Void",
  water: "Water",
};

const RARITIES = {
  common: "common",
  uncommon: "uncommon",
  rare: "rare",
  "ultra rare": "ultra",
  "secret rare": "secret",
  promo: "promo",
  "starter exclusive": "starter",
  starter: "starter",
  se: "starter",
};

function decode(text) {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function strip(html) {
  return decode(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

function statNumber(block, label) {
  const match = block.match(new RegExp(`${label}\\s*:\\s*([^<\\n]+)`, "i"));
  if (!match) return undefined;
  const raw = match[1].replace(/&nbsp;/g, " ").trim();
  if (!raw || raw === "-") return undefined;
  const number = raw.match(/[+-]?\d+/);
  return number ? Number(number[0]) : undefined;
}

function zoneFrom(block, iconPrefix) {
  const match = block.match(
    new RegExp(`<img[^>]+${iconPrefix}[^>]+title="(high|mid|low)"`, "i"),
  );
  return match ? match[1].toLowerCase() : undefined;
}

function parseCard(html, setName) {
  const preview = html.match(/preview2\('([^']+)',\s*'([^']+)',\s*'([^']+)'\)/);
  if (!preview) return null;
  const [, extension, rawNumber, type] = preview;
  const name = decode(html.match(/<h1>([^<]+)<\/h1>/)?.[1] ?? "").trim();
  const rarityText = decode(
    html.match(/card-list-[^"]+">[^<]+<\/span><br \/>\s*([^<\n]+)/)?.[1] ?? "",
  )
    .trim()
    .toLowerCase();
  const rarity = RARITIES[rarityText] ?? "promo";
  const warning =
    !RARITIES[rarityText] && rarityText
      ? `Unmapped rarity "${rarityText}" on ${name || rawNumber}; stored as promo`
      : undefined;

  const cd2 = html.match(/card_division cd2[\s\S]*?>([\s\S]*?)<\/div>/)?.[1] ?? "";
  const cd3 = html.match(/card_division cd3[\s\S]*?>([\s\S]*?)<\/div>/)?.[1] ?? "";
  const firstLine = cd2.split(/<br\s*\/?>/i)[0] ?? "";
  let traits;
  let effectHtml = cd2;
  if (/^(?:\s*<strong>[\s\S]*?<\/strong>\s*(?:-\s*)?)+$/i.test(firstLine.trim())) {
    traits = [...firstLine.matchAll(/<strong>([\s\S]*?)<\/strong>/gi)].map((match) =>
      strip(match[1]),
    );
    effectHtml = cd2.slice(firstLine.length).replace(/^\s*<br\s*\/?>/i, "");
  }

  const symbols = [];
  const attunedSymbols = [];
  for (const alt of cd3.matchAll(/<img[^>]+alt="([^"]+)"/g)) {
    const token = alt[1];
    if (token.startsWith("block") || token.startsWith("attack")) continue;
    const attuned = token.startsWith("at_");
    const key = attuned ? token.slice(3) : token;
    const symbol = SYMBOLS[key];
    if (!symbol) {
      return { error: `Unknown symbol "${token}" on ${name}` };
    }
    (attuned ? attunedSymbols : symbols).push(symbol);
  }

  const attack = cd3.match(/Attack\s*:\s*(\d+)[\s\S]*?\/\s*(\d+)/i);
  const number = rawNumber.padStart(3, "0");
  const card = {
    id: `${extension}-${number}`,
    name,
    type,
    set: extension,
    setName,
    number,
    symbols,
    rarity,
    effect: strip(effectHtml),
    imageUrl: `https://uvsultra.online/images/extensions/${extension}/${rawNumber}-preview.jpg`,
  };
  if (traits?.length) card.traits = traits;
  if (attunedSymbols.length) card.attunedSymbols = attunedSymbols;
  const difficulty = statNumber(cd3, "Difficulty");
  const check = statNumber(cd3, "Control");
  const block = statNumber(cd3, "Block");
  const vitality = statNumber(cd3, "Vitality");
  const handSize = statNumber(cd3, "Hand size");
  const attackZone = zoneFrom(cd3, "attack");
  const blockZone = zoneFrom(cd3, "block");
  if (difficulty != null) card.difficulty = difficulty;
  if (check != null) card.check = check;
  if (block != null) card.block = block;
  if (attack) {
    card.speed = Number(attack[1]);
    card.damage = Number(attack[2]);
  }
  if (vitality != null) card.vitality = vitality;
  if (handSize != null) card.handSize = handSize;
  if (attackZone) card.attackZone = attackZone;
  if (blockZone) card.blockZone = blockZone;
  return { card, warning };
}

async function fetchPage(setId, page) {
  const response = await fetch(LIST, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `extension%5B%5D=${setId}&page=${page}`,
  });
  if (!response.ok) {
    throw new Error(`Set ${setId} page ${page} returned ${response.status}`);
  }
  return response.text();
}

function cardsOnPage(html) {
  return html.split('<div class="card ').slice(1);
}

async function importSet(setId, setName) {
  const cards = [];
  const errors = [];
  for (let page = 0; page < 30; page += 1) {
    const html = await fetchPage(setId, page);
    const chunks = cardsOnPage(html);
    if (chunks.length === 0) break;
    for (const chunk of chunks) {
      const parsed = parseCard(chunk, setName);
      if (!parsed) continue;
      if (parsed.error) {
        errors.push(parsed.error);
        continue;
      }
      if (parsed.warning) errors.push(parsed.warning);
      if (parsed.card) cards.push(parsed.card);
    }
    if (chunks.length < 50) break;
  }
  return { cards, errors };
}

let home = "";
try {
  home = await fetch(HOME).then((response) => response.text());
} catch {
  home = "";
}
if (!home.includes('option value="99"')) {
  home = execFileSync("curl.exe", ["-sL", HOME], {
    encoding: "utf8",
    maxBuffer: 20_000_000,
  });
}
const sets = [...home.matchAll(/<option value="(\d+)">([^<]+)<\/option>/g)]
  .map((match) => ({ id: Number(match[1]), name: decode(match[2].trim()) }))
  .filter((set) => set.id >= FIRST_SET_ID);
const unique = [];
const seen = new Set();
for (const set of sets) {
  if (seen.has(set.id)) continue;
  seen.add(set.id);
  unique.push(set);
}
unique.sort((a, b) => a.id - b.id);
if (unique.length === 0) {
  console.log("no sets found; catalog left unchanged");
  process.exit(1);
}
console.log(`sets ${unique.length}`);

const all = [];
const problems = [];
for (const set of unique) {
  try {
    const result = await importSet(set.id, set.name);
    all.push(...result.cards);
    problems.push(...result.errors.map((error) => `${set.name}: ${error}`));
    console.log(`${set.id} ${set.name}: ${result.cards.length} cards, ${result.errors.length} skipped`);
  } catch (error) {
    problems.push(`${set.name}: ${error.message}`);
    console.log(`${set.id} ${set.name}: FAILED ${error.message}`);
  }
}

const usedIds = new Set();
for (const card of all) {
  let id = card.id;
  let copy = 2;
  while (usedIds.has(id)) {
    id = `${card.id}-${copy}`;
    copy += 1;
  }
  card.id = id;
  usedIds.add(id);
}

const kept = JSON.parse(readFileSync(OUT, "utf8")).filter(
  (card) => !all.some((row) => row.set === card.set),
);
const merged = [...kept, ...all].sort((a, b) =>
  a.set === b.set ? a.number.localeCompare(b.number, "en", { numeric: true }) : a.set.localeCompare(b.set),
);
writeFileSync(OUT, `${JSON.stringify(merged, null, 2)}\n`);
writeFileSync("C:/Users/kevin/AppData/Local/Temp/import-uvs-sets.log", problems.join("\n"));
console.log(`wrote ${merged.length} cards, skipped ${problems.length}`);
