#!/usr/bin/env node
/**
 * Validate the curated dataset before building.
 * Checks schema, coordinates, status vocabulary, source URLs, and that the
 * merged dataset still matches the regional research files.
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_PATH = path.join(ROOT, 'src/data/centers.json');

const STATUS_LABELS = {
  operating: '运营中',
  construction: '在建',
  planned: '规划中',
};
const VALID_REGIONS = new Set([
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
]);

const errors = [];
const fail = (id, msg) => errors.push(`${id}: ${msg}`);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

const dataset = JSON.parse(await readFile(DATA_PATH, 'utf8'));
const { meta, centers } = dataset;

if (!meta || typeof meta !== 'object') errors.push('meta is missing');
if (!Array.isArray(centers) || centers.length === 0) {
  console.error('[validate:data] centers must be a non-empty array');
  process.exit(1);
}
if (meta.count !== centers.length) fail('meta', `count ${meta.count} !== centers.length ${centers.length}`);

const ids = new Set();
const catalogNos = new Set();
const countries = new Set();
const uniqueUrls = new Set();
const byStatus = {};
const byRegion = {};
let areaDisclosed = 0;
let partnersDisclosed = 0;

centers.forEach((c, i) => {
  const label = c?.id || `#${i}`;
  if (!isNonEmptyString(c.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.id)) fail(label, `invalid id "${c.id}"`);
  if (ids.has(c.id)) fail(label, 'duplicate id');
  ids.add(c.id);

  if (c.catalogNo !== String(i + 1).padStart(2, '0') || c.index !== i + 1) {
    fail(label, `catalogNo/index mismatch (${c.catalogNo}, ${c.index} at position ${i + 1})`);
  }
  if (catalogNos.has(c.catalogNo)) fail(label, `duplicate catalogNo ${c.catalogNo}`);
  catalogNos.add(c.catalogNo);

  for (const field of ['name', 'nameZh', 'operator', 'country', 'city', 'area', 'completion', 'summary', 'verifiedAt']) {
    if (!isNonEmptyString(c[field])) fail(label, `missing or empty ${field}`);
  }
  if (typeof c.countryCode !== 'string' || !/^[A-Z]{2}$/.test(c.countryCode)) {
    fail(label, `invalid countryCode ${c.countryCode}`);
  }
  countries.add(c.country);

  if (!VALID_REGIONS.has(c.region)) fail(label, `invalid region ${c.region}`);
  byRegion[c.region] = (byRegion[c.region] || 0) + 1;

  if (!Number.isFinite(c.lat) || c.lat < -90 || c.lat > 90) fail(label, `lat out of range: ${c.lat}`);
  if (!Number.isFinite(c.lng) || c.lng < -180 || c.lng > 180) fail(label, `lng out of range: ${c.lng}`);

  if (!STATUS_LABELS[c.status]) fail(label, `invalid status ${c.status}`);
  else {
    if (c.statusLabel !== STATUS_LABELS[c.status]) fail(label, `statusLabel ${c.statusLabel} != ${STATUS_LABELS[c.status]}`);
    byStatus[c.status] = (byStatus[c.status] || 0) + 1;
  }

  if (!c.scale || typeof c.scale !== 'object') fail(label, 'missing scale object');
  else {
    if (!isNonEmptyString(c.scale.headline)) fail(label, 'missing scale.headline');
    if (!isNonEmptyString(c.scale.note)) fail(label, 'missing scale.note');
    if (c.scale.value !== null && typeof c.scale.value !== 'number') fail(label, 'scale.value must be number or null');
  }

  if (!Array.isArray(c.partners)) fail(label, 'partners must be an array');
  else if (c.partners.length) partnersDisclosed += 1;

  if (!Array.isArray(c.details)) fail(label, 'details must be an array');

  if (!Array.isArray(c.sources) || c.sources.length === 0) {
    fail(label, 'sources must be a non-empty array');
  } else {
    c.sources.forEach((s, j) => {
      if (!isNonEmptyString(s?.title)) fail(label, `sources[${j}] missing title`);
      if (!isNonEmptyString(s?.publisher)) fail(label, `sources[${j}] missing publisher`);
      if (!isNonEmptyString(s?.url) || !/^https?:\/\//i.test(s.url)) {
        fail(label, `sources[${j}] invalid url ${s?.url}`);
      } else {
        try {
          // eslint-disable-next-line no-new
          new URL(s.url);
          uniqueUrls.add(s.url);
        } catch {
          fail(label, `sources[${j}] unparsable URL ${s.url}`);
        }
      }
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.verifiedAt) || Number.isNaN(Date.parse(c.verifiedAt))) {
    fail(label, `invalid verifiedAt ${c.verifiedAt}`);
  }

  if (typeof c.featured !== 'boolean') fail(label, 'featured must be boolean');
  if (isNonEmptyString(c.area) && !c.area.startsWith('未披露')) areaDisclosed += 1;
});

if (!Array.isArray(meta.featured)) {
  errors.push('meta.featured must be an array');
} else {
  const expectedFeatured = centers.filter((c) => c.featured).map((c) => c.id);
  if (JSON.stringify(meta.featured) !== JSON.stringify(expectedFeatured)) {
    errors.push('meta.featured does not match centers with featured=true');
  }
  for (const id of meta.featured) {
    if (!ids.has(id)) errors.push(`meta.featured references unknown id ${id}`);
  }
}

// Cross-check against regional research files when present.
const researchFiles = ['americas.json', 'emea.json', 'apac.json'];
try {
  const expandFiles = await readdir(path.join(ROOT, 'research', 'expand'));
  for (const file of expandFiles.filter((f) => f.endsWith('.json')).sort()) {
    researchFiles.push(`expand/${file}`);
  }
} catch {
  // Optional expansion directory not present.
}
let researchCount = 0;
let researchPresent = 0;
for (const file of researchFiles) {
  const p = path.join(ROOT, 'research', file);
  if (!existsSync(p)) continue;
  researchPresent += 1;
  const parsed = JSON.parse(await readFile(p, 'utf8'));
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  researchCount += items.length;
  const rawItems = Array.isArray(parsed) ? parsed : items;
  for (const item of rawItems) {
    if (!ids.has(item.id)) errors.push(`research/${file} id ${item.id} missing from centers.json`);
  }
}
if (researchPresent === researchFiles.length && researchCount > centers.length) {
  errors.push(`research item count ${researchCount} exceeds centers.json count ${centers.length}`);
}

if (errors.length) {
  console.error(`[validate:data] FAILED with ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('[validate:data] PASS');
console.log(`  节点 ${centers.length} · 国家/地区 ${countries.size} · 来源链接（去重） ${uniqueUrls.size}`);
console.log('  状态分布:', byStatus);
console.log('  区域分布:', byRegion);
console.log(`  有合作企业信息 ${partnersDisclosed}/${centers.length} · 披露占地信息 ${areaDisclosed}/${centers.length} · featured ${meta.featured.length}`);
