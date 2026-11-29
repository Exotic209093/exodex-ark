// Minimal MediaWiki client for ark.wiki.gg. Batches page reads and caches
// responses on disk so re-running the importer does not re-hit the wiki.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const API = 'https://ark.wiki.gg/api.php';
const UA = 'ark-reference-importer/0.1 (static site data build)';
const CACHE_DIR = join(process.cwd(), '.cache', 'wiki');
const DELAY_MS = 400;

let useCache = true;
export function setCache(enabled) { useCache = enabled; }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function apiGet(params) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const key = createHash('sha1').update(qs.toString()).digest('hex');
  const file = join(CACHE_DIR, key + '.json');
  if (useCache && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  for (let attempt = 1; ; attempt++) {
    await sleep(DELAY_MS);
    const res = await fetch(`${API}?${qs}`, { headers: { 'User-Agent': UA } });
    if (res.ok) {
      const json = await res.json();
      if (json.error) throw new Error(`Wiki API error: ${json.error.info}`);
      mkdirSync(CACHE_DIR, { recursive: true });
      writeFileSync(file, JSON.stringify(json));
      return json;
    }
    if (attempt >= 4 || (res.status < 500 && res.status !== 429)) {
      throw new Error(`Wiki API HTTP ${res.status} for ${qs}`);
    }
    await sleep(2000 * attempt);
  }
}

/**
 * Fetch page content for many titles. Follows redirects.
 * Returns Map<requestedTitle, { title, content } | null>.
 */
export async function getPages(titles) {
  const out = new Map();
  const unique = [...new Set(titles)];
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const json = await apiGet({
      action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main',
      redirects: '1', titles: batch.join('|'),
    });
    const q = json.query ?? {};
    // Map requested title -> final title through normalisation and redirects.
    const norm = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
    const redir = new Map((q.redirects ?? []).map((r) => [r.from, r.to]));
    const byTitle = new Map((q.pages ?? []).map((p) => [p.title, p]));
    for (const t of batch) {
      let final = norm.get(t) ?? t;
      final = redir.get(final) ?? final;
      const page = byTitle.get(final);
      const content = page?.revisions?.[0]?.slots?.main?.content;
      out.set(t, page && !page.missing && content != null ? { title: final, content } : null);
    }
  }
  return out;
}

export async function getPage(title) {
  return (await getPages([title])).get(title);
}

/** Run a Cargo query through the API, following offsets until all rows are read. */
export async function cargoQueryAll({ tables, fields, where }) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const json = await apiGet({ action: 'cargoquery', tables, fields, where, limit: '500', offset: String(offset) });
    const batch = (json.cargoquery ?? []).map((r) => r.title);
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

/** Fetch a JSON content page (Data: namespace). Returns parsed JSON or null. */
export async function getJsonPage(title) {
  const page = await getPage(title);
  return page ? JSON.parse(page.content) : null;
}
