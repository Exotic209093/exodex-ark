import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAsync } from '../hooks';
import {
  DIFFICULTIES, DIFFICULTY_LABEL, formatChance, loadIndex, loadItems,
  type ItemIndex, type ItemRow, type MapSummary,
} from '../data';
import { LoadError, Loading, Notice, ToolGlyph, type ToolName } from '../components/Glyphs';

const SUGGESTIONS = ['Tek Rifle', 'Rex Saddle', 'Fabricated Sniper Rifle', 'Riot Chestpiece', 'Electric Prod'];

// What each tool answers, in the player's words. Links fill in per map below.
const TOOLS: { name: ToolName; title: string; text: string; to: string }[] = [
  { name: 'missions', title: 'Mission loot', text: 'Hexagons and drop chances for every Genesis mission at Gamma, Beta and Alpha.', to: '/missions/gen1' },
  { name: 'resources', title: 'Resource maps', text: 'Where metal, crystal, obsidian, oil and every other node sits on each map.', to: '/resources/the-island' },
  { name: 'spawns', title: 'Creature spawns', text: 'Where a creature spawns and how common it is there, plus spots where it can’t be tamed.', to: '/spawns/the-island' },
  { name: 'calculator', title: 'Dino calculator', text: 'Turn in-game stats into level points and plan where the next level-ups go.', to: '/calculator' },
];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const item = params.get('item');
  const [query, setQuery] = useState(item ?? '');
  // Keep the box in step with the URL (back button, shared links).
  useEffect(() => setQuery(item ?? ''), [item]);
  const items = useAsync(loadItems, []);
  const index = useAsync(loadIndex, []);
  const maps = index.status === 'ready' ? index.data.maps : [];

  const choose = (name: string) => {
    setQuery(name);
    setParams(name ? { item: name } : {}, { replace: false });
  };

  const matches = useMemo(() => {
    if (items.status !== 'ready') return [];
    const q = query.trim().toLowerCase();
    if (!q || q === item?.toLowerCase()) return [];
    const names = Object.keys(items.data.items);
    const starts = names.filter((n) => n.toLowerCase().startsWith(q));
    const contains = names.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, 12);
  }, [items, query, item]);

  return (
    <div className="page home">
      <section className="finder" aria-labelledby="finder-title">
        <h1 id="finder-title" className="finder-title">What are you farming?</h1>
        <p className="finder-lede">Type an item to see which Genesis missions drop it, and how often at Gamma, Beta and Alpha.</p>
        <form className="finder-form" role="search" onSubmit={(e) => { e.preventDefault(); if (matches[0]) choose(matches[0]); }}>
          <label htmlFor="item-q" className="sr-only">Item name</label>
          <input
            id="item-q"
            className="finder-input"
            value={query}
            autoComplete="off"
            placeholder="Item name, like Tek Rifle"
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        {items.status === 'loading' && query && <Loading label="Loading item list" />}
        {items.status === 'error' && <LoadError error={items.error} />}
        {matches.length > 0 && (
          <ul className="suggest" aria-label="Matching items">
            {matches.map((n) => <li key={n}><button onClick={() => choose(n)}>{n}</button></li>)}
          </ul>
        )}
        {!item && !query && (
          <p className="finder-try">
            Try{' '}
            {SUGGESTIONS.map((s, i) => (
              <span key={s}>
                <button className="link-button" onClick={() => choose(s)}>{s}</button>
                {i < SUGGESTIONS.length - 1 ? ', ' : '.'}
              </span>
            ))}
          </p>
        )}
      </section>

      {item && items.status === 'ready' && <ItemResults name={item} index={items.data} maps={maps} />}

      <section className="tools" aria-labelledby="tools-title">
        <h2 id="tools-title" className="sr-only">Tools</h2>
        <ul className="tool-list">
          {TOOLS.map((t) => (
            <li key={t.name}>
              <Link to={t.to} className="tool">
                <ToolGlyph name={t.name} size={26} />
                <span className="tool-title">{t.title}</span>
                <span className="tool-text">{t.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="atlas" aria-labelledby="atlas-title">
        <div className="atlas-head">
          <h2 id="atlas-title">Pick a map</h2>
          <p className="muted">Every ARK: Survival Evolved map, drawn the way the explorer notes draw it.</p>
        </div>
        {index.status === 'error' && <LoadError error={index.error} />}
        <ul className="map-grid">
          {maps.map((m) => (
            <li key={m.id} className="map-card">
              <Link to={`/resources/${m.id}`} className="map-thumb" tabIndex={-1} aria-hidden="true">
                <img src={`maps/thumbs/${m.id}.webp`} alt="" width={480} height={360} loading="lazy" decoding="async" />
              </Link>
              <h3>{m.name}</h3>
              <p className="map-links">
                <Link to={`/resources/${m.id}`}>Resources</Link>
                <Link to={`/spawns/${m.id}`}>Spawns</Link>
                {m.missions > 0 && <Link to={`/missions/${m.id}`}>{m.missions} missions</Link>}
              </p>
            </li>
          ))}
        </ul>
        {index.status === 'ready' && (
          <p className="browse-meta">
            Data imported from the ARK Wiki on {new Date(index.data.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
          </p>
        )}
      </section>
    </div>
  );
}

function ItemResults({ name, index, maps }: { name: string; index: ItemIndex; maps: MapSummary[] }) {
  const rows = index.items[name];
  if (!rows) return <Notice>No mission lists “{name}” as a reward.</Notice>;
  const sorted = [...rows].sort((a, b) => b[3] - a[3] || b[2] - a[2] || b[1] - a[1]);
  const mapName = (id: string) => maps.find((m) => m.id === id)?.name ?? id;

  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title">{name}</h2>
      <p className="results-lede">
        Drops in {rows.length} mission{rows.length > 1 ? 's' : ''}. Percentages are the chance per clear, worked out the same way as the ARK Wiki’s loot tables.
      </p>
      <table className="results-table">
        <thead>
          <tr>
            <th scope="col">Mission</th>
            <th scope="col">Map</th>
            {DIFFICULTIES.map((d) => <th scope="col" key={d} className={`num diff-${d}`}>{DIFFICULTY_LABEL[d]}</th>)}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => <ResultRow key={r[0]} row={r} index={index} mapName={mapName} />)}
        </tbody>
      </table>
    </section>
  );
}

function ResultRow({ row, index, mapName }: { row: ItemRow; index: ItemIndex; mapName: (id: string) => string }) {
  const m = index.missions[row[0]];
  return (
    <tr>
      <th scope="row">
        <Link to={`/missions/${m.map}/${m.id}`}>{m.name}</Link>
        {row[4] & 2 ? <span className="tag tag-special">Special drop</span> : null}
        {row[4] & 1 ? <span className="tag">Blueprint possible</span> : null}
      </th>
      <td>{mapName(m.map)}</td>
      {[row[1], row[2], row[3]].map((x, i) => <td key={i} className="num">{x ? formatChance(x / 10000) : <span className="muted">none</span>}</td>)}
    </tr>
  );
}
