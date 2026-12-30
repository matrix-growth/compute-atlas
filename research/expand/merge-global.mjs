#!/usr/bin/env node
/**
 * Merge curated base dataset with expansion research files into src/data/centers.json.
 * Re-indexes catalogNo/index and meta.featured deterministically.
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA_PATH = path.join(ROOT, 'src/data/centers.json');
const EXPAND_DIR = path.join(ROOT, 'research/expand');

const base = JSON.parse(await readFile(DATA_PATH, 'utf8'));
const extras = (await readdir(EXPAND_DIR))
  .filter((f) => f.endsWith('-extra.json') || f === 'global-extra-main.json')
  .sort();

// Avoid near-identical city pins where another entry is better sourced or refers to the same campus.
const EXCLUDE_IDS = new Set([
  'eg-cairo-vodafone-ai-dc',
  'gr-attica-kopelouzos-core42-ai-factory',
  'gh-accra-national-ai-computing-centre',
  'ke-nairobi-digital-realty-nbo2',
  'ng-lagos-kasi-los1',
]);

const byId = new Map(base.centers.filter((c) => !EXCLUDE_IDS.has(c.id)).map((c) => [c.id, c]));
let added = 0;
for (const file of extras) {
  const raw = JSON.parse(await readFile(path.join(EXPAND_DIR, file), 'utf8'));
  const items = Array.isArray(raw) ? raw : Array.isArray(raw.items) ? raw.items : [];
  for (const item of items) {
    if (byId.has(item.id) || EXCLUDE_IDS.has(item.id)) continue;
    byId.set(item.id, { ...item, featured: false });
    added += 1;
  }
}

const STATUS_LABELS = { operating: '运营中', construction: '在建', planned: '规划中' };
const REGION_LABELS = {
  'north-america': '北美', 'latin-america': '拉美', 'europe': '欧洲',
  'middle-east': '中东', 'africa': '非洲', 'east-asia': '东亚',
  'southeast-asia': '东南亚', 'south-asia': '南亚', 'central-asia': '中亚',
  oceania: '大洋洲',
};

const REGION_ORDER = [
  'north-america', 'latin-america', 'europe', 'middle-east', 'africa',
  'east-asia', 'southeast-asia', 'south-asia', 'central-asia', 'oceania',
];
const centers = [...byId.values()].sort((a, b) => {
  const ra = REGION_ORDER.indexOf(a.region);
  const rb = REGION_ORDER.indexOf(b.region);
  if (ra !== rb) return ra - rb;
  if (a.country !== b.country) return a.country.localeCompare(b.country, 'zh-Hans-CN');
  return a.name.localeCompare(b.name, 'en');
});

centers.forEach((c, i) => {
  c.index = i + 1;
  c.catalogNo = String(i + 1).padStart(2, '0');
  c.statusLabel = STATUS_LABELS[c.status];
  c.regionLabel = REGION_LABELS[c.region];
});

const out = {
  meta: {
    title: base.meta.title,
    version: '2.0.0',
    updated: '2026-12-30',
    count: centers.length,
    featured: centers.filter((c) => c.featured).map((c) => c.id),
  },
  centers,
};
await writeFile(DATA_PATH, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log(`Merged ${base.centers.length} + ${added} -> ${centers.length} entries (${extras.join(', ')})`);
