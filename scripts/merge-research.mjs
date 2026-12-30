#!/usr/bin/env node
/**
 * Merge curated regional research files into the single source of truth used by the site.
 * Usage: node scripts/merge-research.mjs
 */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REGION_FILES = ['americas.json', 'emea.json', 'apac.json'];
const EXPAND_DIR = path.join(ROOT, 'research', 'expand');
const ENRICHMENTS_PATH = path.join(ROOT, 'research', 'enrichments.json');
const ENRICHMENTS = existsSync(ENRICHMENTS_PATH)
  ? JSON.parse(await readFile(ENRICHMENTS_PATH, 'utf8'))
  : {};

const REGION_ORDER = [
  'north-america',
  'latin-america',
  'europe',
  'middle-east',
  'africa',
  'east-asia',
  'southeast-asia',
  'south-asia',
  'central-asia',
  'oceania',
];

const REGION_LABELS = {
  'north-america': '北美',
  'latin-america': '拉丁美洲',
  europe: '欧洲',
  'middle-east': '中东',
  africa: '非洲',
  'east-asia': '东亚',
  'southeast-asia': '东南亚',
  'south-asia': '南亚',
  'central-asia': '中亚',
  oceania: '大洋洲',
};

const STATUS_LABELS = {
  operating: '运营中',
  construction: '在建',
  planned: '规划中',
};

/**
 * Label pins that stay visible at the global view. Picked after checking the
 * final dataset for geographic spread and avoiding label collisions.
 * IDs are updated deliberately when the dataset changes.
 */
const FEATURED_IDS = [
  'us-abilene-stargate',
  'br-barueri-scala-tambore',
  'se-lulea-meta',
  'fr-bruyeres-mistral',
  'ae-abu-dhabi-stargate',
  'za-cape-town-teraco-ct2',
  'cn-guian-huawei',
  'in-jamnagar-reliance',
  'au-sydney-airtrunk',
];

const TEXT_REPLACEMENTS = [
  ['阿比莱恩', '阿比林'],
];

const DISPLAY_OVERRIDES = {
  'us-abilene-stargate': {
    nameZh: '星际之门 · 阿比林园区',
    city: '得克萨斯州阿比林（Abilene）',
  },
};

function replaceAllStrings(value) {
  if (typeof value === 'string') {
    let result = value;
    for (const [from, to] of TEXT_REPLACEMENTS) result = result.split(from).join(to);
    return result;
  }
  if (Array.isArray(value)) return value.map(replaceAllStrings);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, replaceAllStrings(val)]));
  }
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const all = [];
const seenIds = new Set();

const sourceFiles = [
  ...REGION_FILES.map((file) => path.join(ROOT, 'research', file)),
  ...(existsSync(EXPAND_DIR)
    ? (await readdir(EXPAND_DIR))
        .filter((file) => file.endsWith('.json'))
        .sort()
        .map((file) => path.join(EXPAND_DIR, file))
    : []),
];

for (const fullPath of sourceFiles) {
  const file = path.relative(ROOT, fullPath);
  if (!existsSync(fullPath)) {
    console.warn(`[merge] missing ${file}; continuing without it`);
    continue;
  }
  const parsed = replaceAllStrings(JSON.parse(await readFile(fullPath, 'utf8')));
  const items = Array.isArray(parsed) ? parsed : parsed.items;
  assert(Array.isArray(items), `${file}: items must be an array (or a top-level JSON array)`);
  for (const raw of items) {
    assert(raw.id && /^[a-z0-9-]+$/.test(raw.id), `${file}: invalid id ${raw.id}`);
    assert(!seenIds.has(raw.id), `${file}: duplicate id ${raw.id}`);
    seenIds.add(raw.id);
    assert(STATUS_LABELS[raw.status], `${raw.id}: invalid status ${raw.status}`);
    assert(Number.isFinite(raw.lat) && raw.lat >= -90 && raw.lat <= 90, `${raw.id}: invalid lat`);
    assert(Number.isFinite(raw.lng) && raw.lng >= -180 && raw.lng <= 180, `${raw.id}: invalid lng`);
    assert(Array.isArray(raw.sources) && raw.sources.length >= 1, `${raw.id}: missing sources`);
    for (const source of raw.sources) {
      assert(/^https?:\/\//.test(source.url || ''), `${raw.id}: invalid source url ${source.url}`);
    }
    const override = DISPLAY_OVERRIDES[raw.id] || {};
    const enrich = ENRICHMENTS[raw.id] || {};
    const mergedSources = [...(raw.sources || [])];
    for (const extra of enrich.extraSources || []) {
      if (extra?.url && !mergedSources.some((s) => s.url === extra.url)) mergedSources.push(extra);
    }
    const mergedDetails = [...(raw.details || [])];
    for (const detail of enrich.extraDetails || []) {
      if (detail && !mergedDetails.includes(detail)) mergedDetails.push(detail);
    }
    const item = {
      ...raw,
      ...override,
      partners: [...new Set([...(raw.partners || []), ...(enrich.partners || [])])],
      area: enrich.area || override.area || raw.area,
      details: mergedDetails,
      sources: mergedSources,
      statusLabel: STATUS_LABELS[raw.status],
      regionLabel: REGION_LABELS[raw.region] || raw.region,
      featured: FEATURED_IDS.includes(raw.id),
      catalogNo: '',
      index: 0,
    };
    all.push(item);
  }
}

all.sort((a, b) => {
  const regionDelta = REGION_ORDER.indexOf(a.region) - REGION_ORDER.indexOf(b.region);
  if (regionDelta !== 0) return regionDelta;
  return a.country.localeCompare(b.country, 'zh-CN') || a.name.localeCompare(b.name);
});

all.forEach((center, index) => {
  center.index = index + 1;
  center.catalogNo = String(index + 1).padStart(2, '0');
});

// Warn about pins that sit almost on top of each other at global zoom.
const proximityWarnings = [];
for (let i = 0; i < all.length; i += 1) {
  for (let j = i + 1; j < all.length; j += 1) {
    const d = Math.hypot(all[i].lat - all[j].lat, (all[i].lng - all[j].lng) * Math.cos((all[i].lat * Math.PI) / 180));
    if (d < 1.2) {
      proximityWarnings.push(`${all[i].id} ↔ ${all[j].id} (${d.toFixed(2)}°)`);
    }
  }
}

const missingFeatured = FEATURED_IDS.filter((id) => !seenIds.has(id));
const updated = all.map((item) => item.verifiedAt).sort().at(-1) || '2026-12-30';

const output = {
  meta: {
    title: '算力星图 Compute Atlas',
    version: '1.0.0',
    updated,
    count: all.length,
    featured: all.filter((item) => item.featured).map((item) => item.id),
  },
  centers: all,
};

const outPath = path.join(ROOT, 'src', 'data', 'centers.json');
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

console.log(`[merge] wrote ${all.length} centers → ${path.relative(ROOT, outPath)}`);
const byRegion = Object.fromEntries(
  REGION_ORDER.map((region) => [region, all.filter((item) => item.region === region).length]).filter(([, count]) => count > 0),
);
console.log('[merge] regions:', byRegion);
console.log('[merge] statuses:', {
  operating: all.filter((item) => item.status === 'operating').length,
  construction: all.filter((item) => item.status === 'construction').length,
  planned: all.filter((item) => item.status === 'planned').length,
});
if (missingFeatured.length) console.warn('[merge] featured ids not present:', missingFeatured);
if (proximityWarnings.length) console.warn('[merge] nearby pins (<1.2°):', proximityWarnings);
