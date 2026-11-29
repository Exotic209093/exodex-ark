// Small, dependency-free helpers for the parts of wikitext the importer reads.

/** Find every top-level {{Name ...}} call. Returns [{ name, params, raw }]. */
export function findTemplates(text, name) {
  const out = [];
  const needle = '{{' + name;
  let from = 0;
  for (;;) {
    const start = text.indexOf(needle, from);
    if (start < 0) break;
    const after = text[start + needle.length];
    // Require the name to end here (avoid matching {{Mission}} inside {{Missions...}}).
    if (after !== undefined && !/[\s|}]/.test(after)) { from = start + 2; continue; }
    const end = matchBraces(text, start);
    if (end < 0) break;
    const raw = text.slice(start, end);
    out.push({ name, params: parseParams(raw), raw });
    from = end;
  }
  return out;
}

/** Index just past the matching "}}" for a "{{" at `start`, or -1. */
export function matchBraces(text, start) {
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === '{' && text[i + 1] === '{') { depth++; i++; }
    else if (text[i] === '}' && text[i + 1] === '}') { depth--; i++; if (depth === 0) return i + 1; }
  }
  return -1;
}

/** Split template body on top-level "|" and read key = value pairs. */
export function parseParams(raw) {
  const body = raw.slice(2, -2);
  const parts = splitTopLevel(body, '|');
  const params = {};
  let positional = 1;
  for (const part of parts.slice(1)) {
    const eq = indexOfTopLevel(part, '=');
    if (eq >= 0) params[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    else params[String(positional++)] = part.trim();
  }
  return params;
}

export function splitTopLevel(s, sep) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if ((two === '}}' || two === ']]') && depth > 0) { depth--; cur += two; i++; continue; }
    if (s[i] === sep && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  parts.push(cur);
  return parts;
}

function indexOfTopLevel(s, ch) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; i++; continue; }
    if (two === '}}' || two === ']]') { depth--; i++; continue; }
    if (s[i] === ch && depth === 0) return i;
  }
  return -1;
}

/** Turn a wikitext fragment into plain text for display. */
export function toPlainText(s) {
  if (!s) return '';
  let t = s;
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]+>/g, '');
  // {{ItemLink|Name|...}} and similar link templates -> Name
  t = t.replace(/\{\{(?:ItemLink|Il|Link)\|([^|}]+)[^}]*\}\}/gi, (_, a) => stripQualifier(a));
  t = t.replace(/\{\{[^{}]*\}\}/g, '');
  t = t.replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1');
  t = t.replace(/'''?/g, '');
  t = t.replace(/&nbsp;/g, ' ');
  return t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

/** "Mutagen Bulb (Genesis: Part 2)" -> "Mutagen Bulb" */
export function stripQualifier(name) {
  return name.replace(/\s*\((?:Genesis: Part [12]|[^)]*Genesis[^)]*)\)\s*$/, '').trim();
}

/** Read the items of an {{ItemList|a|b|key=v}} call. */
export function itemListNames(raw) {
  const p = parseParams(raw);
  return Object.entries(p)
    .filter(([k]) => /^\d+$/.test(k))
    .map(([, v]) => stripQualifier(toPlainText(v)))
    .filter(Boolean);
}

export function toNumber(s) {
  if (s == null) return null;
  const n = Number(String(s).replace(/,/g, '').trim());
  return Number.isFinite(n) && String(s).trim() !== '' ? n : null;
}

export function slugify(s) {
  return s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
}
