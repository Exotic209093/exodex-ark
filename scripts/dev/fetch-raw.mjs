// Dev helper: save raw wiki page source to .cache/raw/ for inspection.
// Usage: node scripts/dev/fetch-raw.mjs "Title A" "Title B"
import { mkdirSync, writeFileSync } from 'node:fs';
const UA = 'ark-reference-importer/0.1 (static site data build)';
mkdirSync('.cache/raw', { recursive: true });
for (const t of process.argv.slice(2)) {
  const r = await fetch('https://ark.wiki.gg/index.php?action=raw&title=' + encodeURIComponent(t), { headers: { 'User-Agent': UA } });
  const txt = await r.text();
  const f = '.cache/raw/' + t.replace(/[^A-Za-z0-9]/g, '_') + '.txt';
  writeFileSync(f, txt);
  console.log(r.status, t, '->', f, txt.length);
}
